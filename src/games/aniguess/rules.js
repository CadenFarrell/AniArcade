// Pure, framework- and backend-free game rules: assignment rotation, turn
// advancement, scoring/positions, round resets. Extracted from useGameFlow.js
// so the same logic can back both local (useState) and online (Firebase)
// persistence without duplicating the turn/scoring math.
//
// These functions never touch React state or storage directly — callers pass
// in whatever slice of the state bundle they need and apply the returned
// patch/values however their persistence layer works.

import { award, clearBest, clearLeader, sumBy, tally, times } from '../../shared/utils/awards';

// One guesser and one asker at the least — a table of one has nobody to answer.
export const MIN_PLAYERS = 2;

// A match: this many rounds, then the final leaderboard (shared/utils/match.js;
// 0 is the old endless loop). Two, because a round runs ten to twenty minutes
// and one round is too few to call a winner over.
export const DEFAULT_MATCH_ROUNDS = 2;

// Final chances. Once everyone else has solved, the last player used to take
// turn after turn alone while the table, already done, only answered — the
// longest and dullest stretch of the game. Now they get as many turns as the
// slowest solver took, plus this many, and are then out of turns: unsolved,
// no points, their character shown. Enough to finish a good line of
// questioning, never an open-ended grind.
export const LAST_STANDING_TURNS = 3;

// Whether nobody who could answer this question knows the answer, so the asker
// gets to ask something else and keeps the turn. Counts the players still here
// other than the asker: one who left mid-question can never say "Not sure", and
// would hold the turn open for good.
export function everyoneUnsure(pending, activeIds) {
  if (!pending || pending.resolved || pending.kind !== 'question') return false;
  const answerers = activeIds.filter((id) => id !== pending.askedBy);
  return answerers.length > 0 && answerers.every((id) => pending.unsure?.[id]);
}

// What a lock carries about the character — the solve screen shows who you
// were, which was the punchline the game never delivered. Only the fields that
// picture: everyone but the solver already knew it, so it is safe in state/,
// and every OTHER character stays in its read-gated assignments/ node.
function characterCard(character) {
  if (!character?.name) return null;
  return {
    name: character.name,
    series: character.series ?? '',
    imageUrl: character.imageUrl ?? '',
  };
}

const isLocked = (state, id) => state.lockedPositions.some((lp) => lp.playerId === id);

/**
 * Turns the last unsolved player has left, or null when final chances do not
 * apply: only once exactly one player still here is unsolved and somebody has
 * solved. `skipIds` are players who left (online), who are neither the last
 * player nor a reason to wait.
 */
export function turnsLeft(state, skipIds = []) {
  const here = state.gameSession.players.filter((p) => !skipIds.includes(p.id));
  const open = here.filter((p) => !isLocked(state, p.id));
  const solved = state.lockedPositions.filter((lp) => !lp.unsolved);
  if (open.length !== 1 || !solved.length) return null;
  const allowed = Math.max(...solved.map((lp) => lp.turnsUsed)) + LAST_STANDING_TURNS;
  return Math.max(0, allowed - (state.turnCounts[open[0].id] || 0));
}

// What a player's round looked like, stamped on their lock for the final
// screen's awards: `questionLogs` is cleared by `newRound`, and a lock is the
// one record of a round that reaches the leaderboard. Counted from the log
// the lock is made from (newest first; online an RTDB array may come back
// keyed by index, hence the Object.values).
function roundStats(questionLogs, playerId) {
  const raw = questionLogs?.[playerId];
  const log = Array.isArray(raw) ? raw : Object.values(raw ?? {});
  const wrong = log.find((e) => e?.type === 'guess' && !e.correct && e.text);
  return {
    questions: log.filter((e) => e?.type === 'question').length,
    noes: log.filter((e) => e?.type === 'question' && e.answer === 'No').length,
    wrongGuesses: log.filter((e) => e?.type === 'guess' && !e.correct).length,
    // The latest wrong guess's words (the log is newest first), for the
    // awards to quote; absent when there was none, or it was a timer.
    ...(wrong ? { wrongText: String(wrong.text).slice(0, 60) } : {}),
  };
}

// The current player is out — out of final chances, or they gave up. Locked
// like a solve so the round can end, but unsolved: no place, no points.
function lockUnsolved(state, player, turnsUsed, character, { gaveUp = false } = {}) {
  return {
    playerId: player.id, name: player.name, position: null, points: 0, turnsUsed,
    unsolved: true, character: characterCard(character),
    ...roundStats(state.questionLogs, player.id),
    ...(gaveUp ? { gaveUp: true } : {}),
  };
}

export function startGame(session) {
  return {
    gameSession: session,
    assignmentIndex: 0,
    assignments: [],
    currentPlayerIndex: 0,
    lockedPositions: [],
    peekedPlayers: [],
    questionLogs: {},
    turnCounts: Object.fromEntries(session.players.map((p) => [p.id, 0])),
    roundNumber: 1,
    totalScores: {},
  };
}

// Get next non-locked player index after fromIndex (round-robin wraparound).
// Returns -1 only when every player is locked.
//
// `skipIds` is online-only: players who have left the room. Nobody can take a
// turn on their behalf, so the rotation has to step over them or the game stops
// dead on a player who will never act. Local play passes nothing.
export function getNextPlayerIndex(players, fromIndex, locked, skipIds = []) {
  const total = players.length;
  for (let i = 1; i <= total; i++) {
    const idx = (fromIndex + i) % total;
    const player = players[idx];
    if (locked.find((lp) => lp.playerId === player.id)) continue;
    if (skipIds.includes(player.id)) continue;
    return idx;
  }
  return -1;
}

// First player who can still act, for the phase boundaries that would otherwise
// hand the opening turn to whoever happens to sit at index 0.
export function firstActiveIndex(players, skipIds = []) {
  const idx = players.findIndex((p) => !skipIds.includes(p.id));
  return idx === -1 ? 0 : idx;
}

// Every player still in the room has been placed, so the round is over. Counts
// the active roster rather than lockedPositions.length, since a player who left
// mid-round will never be locked and would hold the round open forever.
export function roundComplete(lockedPositions, activePlayers) {
  return activePlayers.length > 0
    && activePlayers.every((p) => lockedPositions.some((lp) => lp.playerId === p.id));
}

// Called when a character is assigned to the current player in assignment phase.
export function characterAssigned(state, character) {
  const player = state.gameSession.players[state.assignmentIndex];
  return { assignments: [...state.assignments, { playerId: player.id, character }] };
}

// Called after reveal — move to next player assignment or start the game.
// Steps over anyone who has left: there's no point choosing a character for a
// player who isn't there to guess it.
export function revealDone(state, skipIds = []) {
  const players = state.gameSession.players;
  let nextIndex = state.assignmentIndex + 1;
  while (nextIndex < players.length && skipIds.includes(players[nextIndex].id)) nextIndex++;
  if (nextIndex >= players.length) {
    return { patch: { currentPlayerIndex: firstActiveIndex(players, skipIds) }, next: 'game' };
  }
  return { patch: { assignmentIndex: nextIndex }, next: 'assignment' };
}

// The player being assigned a character has left mid-assignment. Jump to the
// next one who is still here — or straight into the game if there is none.
export function skipDepartedAssignment(state, departedIds) {
  const players = state.gameSession.players;
  const current = players[state.assignmentIndex];
  if (!current || !departedIds.includes(current.id)) return { patch: {}, next: null };

  let idx = state.assignmentIndex;
  while (idx < players.length && departedIds.includes(players[idx].id)) idx++;
  if (idx >= players.length) {
    return { patch: { currentPlayerIndex: firstActiveIndex(players, departedIds) }, next: 'game' };
  }
  return { patch: { assignmentIndex: idx }, next: 'assignment' };
}

// The player whose turn it is has left. Only their own device can ask or guess,
// so the turn has to move on without them; their log and turn count are left
// exactly as they were in case they come back.
export function skipDepartedTurn(state, departedIds) {
  const players = state.gameSession.players;
  const current = players[state.currentPlayerIndex];
  if (!current || !departedIds.includes(current.id)) return { patch: {} };

  const next = getNextPlayerIndex(players, state.currentPlayerIndex, state.lockedPositions, departedIds);
  if (next === -1 || next === state.currentPlayerIndex) return { patch: {} };
  // Anything they left hanging can never be answered to them now.
  return { patch: { currentPlayerIndex: next, turnState: { pendingAction: null } } };
}

// After a turn that did not solve: if that was the last player's final chance,
// lock them out (see LAST_STANDING_TURNS) and show who they were.
function afterMiss(state, patch, player, skipIds, character) {
  const next = { ...state, ...patch };
  if (turnsLeft(next, skipIds) !== 0) return { patch };
  const out = lockUnsolved(next, player, next.turnCounts[player.id] || 0, character);
  return { patch: { ...patch, lockedPositions: [...state.lockedPositions, out] }, lastLocked: out, next: 'correctGuess' };
}

// The current player gives up (confirmed on screen): out of the round,
// unsolved, at any point. The same lock as running out of final chances.
export function giveUp(state, skipIds = [], character = null) {
  const player = state.gameSession.players[state.currentPlayerIndex];
  if (!player || isLocked(state, player.id)) return { patch: {} };
  const out = lockUnsolved(state, player, state.turnCounts[player.id] || 0, character, { gaveUp: true });
  const lockedPositions = [...state.lockedPositions, out];
  const next = getNextPlayerIndex(state.gameSession.players, state.currentPlayerIndex, lockedPositions, skipIds);
  const patch = { lockedPositions };
  if (next !== -1) patch.currentPlayerIndex = next;
  return { patch, lastLocked: out, next: 'correctGuess' };
}

// Called when the current player asks a question / a timer expires (turn
// passes without a guess). `character` is the current player's, when the
// caller can read it (never the guesser's own device online): it is shown if
// this turn turns out to be their last.
export function turnComplete(state, logEntry, skipIds = [], character = null) {
  const player = state.gameSession.players[state.currentPlayerIndex];
  const questionLogs = {
    ...state.questionLogs,
    [player.id]: [logEntry, ...(state.questionLogs[player.id] || [])],
  };
  const turnCounts = {
    ...state.turnCounts,
    [player.id]: (state.turnCounts[player.id] || 0) + 1,
  };
  // A player who just took a normal turn is never in lockedPositions yet, so
  // getNextPlayerIndex always finds at least themself via wraparound — it
  // can't return -1 from this call site.
  const currentPlayerIndex = getNextPlayerIndex(state.gameSession.players, state.currentPlayerIndex, state.lockedPositions, skipIds);
  const patch = { questionLogs, turnCounts };
  // -1 means everyone else has left; keep the turn where it is rather than
  // writing a nonsense index.
  if (currentPlayerIndex !== -1) patch.currentPlayerIndex = currentPlayerIndex;
  return afterMiss(state, patch, player, skipIds, character);
}

// A mis-tapped Yes or No put right after the fact, in the asker's own log. It
// sets the answer rather than flipping it, so two people correcting at once
// cannot flip it back, and it never rewinds a turn: the next player may already
// be asking. Before the lock, so roundStats counts the corrected answer.
// Takes the log in either shape RTDB hands back (see roundStats).
export function correctAnswer(log, entryId, answer) {
  const fix = (e) => (e?.id === entryId && e.type === 'question' ? { ...e, answer } : e);
  return Array.isArray(log)
    ? log.map(fix)
    : Object.fromEntries(Object.entries(log ?? {}).map(([k, e]) => [k, fix(e)]));
}

// Called when the current player guesses correctly. `character` is who they
// were, for the solve screen (see characterCard).
export function correctGuess(state, logEntry, skipIds = [], character = null) {
  const player = state.gameSession.players[state.currentPlayerIndex];
  const turnsUsed = (state.turnCounts[player.id] || 0) + 1;

  // Places count solves only: a player who ran out of turns or gave up holds
  // no place for anyone to finish behind.
  const playersWithFewerTurns = state.lockedPositions.filter(
    (lp) => !lp.unsolved && lp.turnsUsed < turnsUsed
  ).length;
  const position = playersWithFewerTurns + 1;
  const { pointsPerPosition } = state.gameSession.settings;
  const points = pointsPerPosition[Math.min(position - 1, pointsPerPosition.length - 1)] || 0;

  const questionLogs = {
    ...state.questionLogs,
    [player.id]: [logEntry, ...(state.questionLogs[player.id] || [])],
  };
  const lastLocked = {
    playerId: player.id, name: player.name, position, points, turnsUsed, character: characterCard(character),
    ...roundStats(questionLogs, player.id),
  };
  const lockedPositions = [...state.lockedPositions, lastLocked];
  const turnCounts = { ...state.turnCounts, [player.id]: turnsUsed };

  // Always show the celebration screen — the Continue button decides
  // whether to go back to the game or finish the round.
  const next = getNextPlayerIndex(state.gameSession.players, state.currentPlayerIndex, lockedPositions, skipIds);
  const patch = { questionLogs, turnCounts, lockedPositions };
  if (next !== -1) patch.currentPlayerIndex = next;

  return { patch, lastLocked, next: 'correctGuess' };
}

// Called when the current player guesses wrong — just advance the turn (and
// lock them out if it was their final chance; see turnComplete).
export function wrongGuess(state, logEntry, skipIds = [], character = null) {
  const player = state.gameSession.players[state.currentPlayerIndex];
  const questionLogs = {
    ...state.questionLogs,
    [player.id]: [logEntry, ...(state.questionLogs[player.id] || [])],
  };
  const turnCounts = {
    ...state.turnCounts,
    [player.id]: (state.turnCounts[player.id] || 0) + 1,
  };
  const next = getNextPlayerIndex(state.gameSession.players, state.currentPlayerIndex, state.lockedPositions, skipIds);
  const patch = { questionLogs, turnCounts };
  if (next !== -1) patch.currentPlayerIndex = next;
  return afterMiss(state, patch, player, skipIds, character);
}

// Applies a completed round's points onto the running totals.
export function applyRoundScores(totalScores, locked) {
  const updated = { ...totalScores };
  locked.forEach((lp) => {
    updated[lp.playerId] = (updated[lp.playerId] || 0) + lp.points;
  });
  return updated;
}

// Resets assignment/turn state for a new round (keeps totalScores/roundNumber
// building on what came before).
export function newRound(state, skipIds = []) {
  const start = firstActiveIndex(state.gameSession.players, skipIds);
  return {
    patch: {
      assignmentIndex: start,
      assignments: [],
      currentPlayerIndex: start,
      lockedPositions: [],
      peekedPlayers: [],
      questionLogs: {},
      turnCounts: Object.fromEntries(state.gameSession.players.map((p) => [p.id, 0])),
      roundNumber: state.roundNumber + 1,
    },
    next: 'assignment',
  };
}

// Determines who (if anyone) should be credited a win at session end.
export function computeSessionEnd(totalScores, players) {
  const scores = Object.values(totalScores);
  const maxScore = scores.length ? Math.max(...scores) : 0;
  const winners = maxScore > 0
    ? players.filter((p) => (totalScores[p.id] || 0) === maxScore).map((p) => p.name)
    : [];
  return { maxScore, winners };
}

/**
 * The final leaderboard's superlatives, from every round's locks: five good,
 * five roasts, each a clear leader or nothing (a tie drops it rather than
 * picking by seat). The card (shared/utils/awards.js's pickAwards) shows two
 * of each.
 *
 *   Sharpest           the fewest turns any single solve took
 *   Lucky shot         solved after two questions or fewer
 *   Cold read          solved having asked three or more and heard no No
 *   Sole survivor      the only one at the table to solve a round
 *   Clean slate        solved every round, never a wrong guess (2+ rounds)
 *   Slow burner        the slowest solve, well behind the quickest (roast)
 *   Mistaken identity  a wrong guess, quoted beside who they really were (roast)
 *   The interrogator   the most questions asked across the game, 10+ (roast)
 *   Identity crisis    ran out of chances without working it out (roast)
 *   Rage quit          gave up (roast)
 *
 * The question counts ride on each lock (roundStats); a lock from a build
 * before them has none, and the awards that need them simply skip it.
 */
export function matchAwards(rounds = [], players = []) {
  const byRound = (rounds ?? []).map((r) => (r ?? []).filter(Boolean));
  const all = byRound.flat();
  const locks = all.filter((lp) => !lp.unsolved);
  const byId = (id) => players.find((p) => p.id === id) ?? null;
  const who = (lp) => lp?.character?.name ?? 'their character';
  const counted = (lp) => Number.isFinite(lp.questions);
  const pid = { whoOf: (lp) => lp.playerId };
  const out = [];

  const quick = clearBest(locks, (lp) => lp.turnsUsed, { dir: 'min', ...pid });
  if (quick) out.push(award('Sharpest', byId(quick.playerId), `Worked out ${who(quick)} in ${times(quick.turnsUsed, 'turn')}`, { weight: 2 }));
  const lucky = clearBest(locks.filter(counted), (lp) => lp.questions, { dir: 'min', ...pid });
  if (lucky && lucky.questions <= 2) {
    out.push(award('Lucky shot', byId(lucky.playerId), lucky.questions === 0
      ? `Guessed ${who(lucky)} without asking a thing`
      : `Got ${who(lucky)} after ${times(lucky.questions, 'question')}`, { weight: 2 }));
  }
  const cold = clearBest(locks.filter((lp) => counted(lp) && Number.isFinite(lp.noes) && lp.noes === 0 && lp.questions >= 3),
    (lp) => lp.questions, pid);
  if (cold) out.push(award('Cold read', byId(cold.playerId), `${cold.questions} questions, not one No, then ${who(cold)}`));
  const solos = byRound.filter((r) => r.length > 1).map((r) => r.filter((lp) => !lp.unsolved)).filter((s) => s.length === 1).map((s) => s[0]);
  const sole = clearLeader(tally(solos, (lp) => lp.playerId));
  if (sole) {
    const lp = solos.filter((x) => x.playerId === sole.id).at(-1);
    out.push(award('Sole survivor', byId(sole.id), sole.n === 1
      ? `The only one to work it out, as ${who(lp)}`
      : `The only one to work it out, ${times(sole.n, 'round')}`, { weight: 2 }));
  }
  if (byRound.length > 1) {
    const clean = players.filter((p) => byRound.every((r) => r.some((lp) => (
      lp.playerId === p.id && !lp.unsolved && lp.wrongGuesses === 0
    ))));
    if (clean.length === 1) out.push(award('Clean slate', clean[0], `Solved all ${byRound.length} rounds without a wrong guess`, { weight: 2 }));
  }

  const slow = clearBest(locks, (lp) => lp.turnsUsed, pid);
  if (slow && quick !== slow && locks.length > 1 && slow.turnsUsed >= Math.max(6, (quick?.turnsUsed ?? 1) * 2)) {
    out.push(award('Slow burner', byId(slow.playerId), `${slow.turnsUsed} turns to find out they were ${who(slow)}`, { roast: true }));
  }
  const misses = all.filter((lp) => lp.wrongText);
  const mistaken = clearLeader(sumBy(all, (lp) => ({ [lp.playerId]: lp.wrongGuesses })));
  if (mistaken) {
    const lp = misses.filter((x) => x.playerId === mistaken.id).at(-1);
    out.push(award('Mistaken identity', byId(mistaken.id), lp
      ? `Guessed ${lp.wrongText}, but they were ${who(lp)}`
      : times(mistaken.n, 'wrong guess', 'wrong guesses'), { roast: true }));
  }
  const asked = clearLeader(sumBy(all, (lp) => ({ [lp.playerId]: lp.questions })), { min: 10 });
  if (asked) out.push(award('The interrogator', byId(asked.id), `Asked ${asked.n} questions`, { roast: true }));
  const lost = all.filter((lp) => lp.unsolved && !lp.gaveUp);
  const crisis = clearLeader(tally(lost, (lp) => lp.playerId));
  if (crisis) {
    const lp = lost.filter((x) => x.playerId === crisis.id).at(-1);
    out.push(award('Identity crisis', byId(crisis.id), crisis.n === 1
      ? `Never worked out they were ${who(lp)}`
      : `Never worked out who they were, ${crisis.n} rounds`, { roast: true }));
  }
  const quits = all.filter((lp) => lp.gaveUp);
  const quit = clearLeader(tally(quits, (lp) => lp.playerId));
  if (quit) {
    const lp = quits.filter((x) => x.playerId === quit.id).at(-1);
    out.push(award('Rage quit', byId(quit.id), quit.n === 1 ? `Gave up as ${who(lp)}` : `Gave up ${times(quit.n)}`, { roast: true }));
  }
  return out.filter(Boolean);
}
