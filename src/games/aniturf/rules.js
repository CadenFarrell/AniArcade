// AniTurf's whole game as pure functions: no React, no storage, no network.
// Both hooks (local useState, online RTDB) apply these patches, which is what
// keeps a guess meaning the same thing on one couch and across six phones.
//
// The board is 25 characters. Some belong to Red, some to Blue and the rest to
// nobody, except a few RIVALS, which count for whichever team finds them first.
// Only the two clue-givers know which is which: that is the KEY, one per game,
// `{ red: [cells], blue: [cells], rival: [cells] }`. A clue is one word and a number; the
// team guesses up to that number plus one, and a wrong guess ends its turn.
// A team wins on finding as many as it has of its own, rivals included, so a
// rival is always a short cut and never needed.
//
// marks[i] is the public board, one of:
//   null            open
//   'red' / 'blue'  found, and whose it counts for (whoever guessed it)
//   'miss'          guessed, and nobody's
import { award, clearBest, clearLeader, longestRuns, tally, times } from '../../shared/utils/awards';
import { characterNameKey } from '../../shared/utils/character';
import { TEAMS, other, teamsReady as teamsReadyFor } from '../../shared/utils/teams';

// The team split itself is shared (AniChain has the same two teams).
export { TEAMS, TEAM_NAMES, other, splitTeams, teamOf } from '../../shared/utils/teams';

export const CELLS = 25;
export const MIN_TEAM = 2; // a clue-giver and at least one guesser
export const MIN_PLAYERS = MIN_TEAM * 2;
// How many characters the team that goes first has to find (the setting). The
// other team always finds HEAD_START fewer: moving first is an advantage, and
// this is what pays it back. At the top, 9 and 8 still leave 8 for nobody.
export const MIN_FIND = 5;
export const MAX_FIND = 9;
export const DEFAULT_FIND = 8;
export const HEAD_START = 1;
// Rivals on the board (the setting). At the most, 9 + 8 + 3 still leaves 5
// characters for nobody.
export const MAX_RIVALS = 3;
export const DEFAULT_RIVALS = 2;
// Guesses a clue allows beyond its number: room to go back for a character an
// earlier clue pointed at.
export const EXTRA_GUESSES = 1;
export const MAX_CLUE_LENGTH = 24;

const ALL = Array.from({ length: CELLS }, (_, i) => i);

// --- the key ------------------------------------------------------------------

/** How many characters each team has of its own, and so has to find. */
export function targetsFor(toFind, startTeam) {
  const n = Math.min(MAX_FIND, Math.max(MIN_FIND, Math.round(Number(toFind)) || DEFAULT_FIND));
  return { [startTeam]: n, [other(startTeam)]: n - HEAD_START };
}

/** How many characters `team` still has to find. */
export function remaining(game, team) {
  return Math.max(0, (game.targets[team] ?? 0) - game.marks.filter((m) => m === team).length);
}

/** The rivals found so far: the log says so, since a mark only says for whom. */
export const rivalsFound = (game) => game.log.filter((e) => e.rival).map((e) => e.cell);

/** How many rivals are still on the board, which the whole table may know. */
export const rivalsLeft = (game) => game.rivals - rivalsFound(game).length;

/**
 * A key that agrees with everything the table has seen: each team keeps the
 * characters already found, rivals found stay rivals, nothing already shown to be nobody's is on it, and
 * the rest is dealt at random from the open board. On a new game that is simply
 * the deal. Mid-game it is the replacement when BOTH clue-givers have gone and
 * taken the only two copies with them (see promoteGiver). There is always room:
 * a miss is only ever marked on a character that was nobody's.
 */
export function dealKey(game, rng = Math.random) {
  const open = ALL.filter((i) => game.marks[i] == null);
  for (let i = open.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [open[i], open[j]] = [open[j], open[i]];
  }
  const rivals = rivalsFound(game);
  // Dealt to each group's full size, whatever the score: a rival a team took
  // leaves one of its own characters it no longer has to find.
  const fill = (found, size) => [...found, ...open.splice(0, size - found.length)].sort((a, b) => a - b);
  const key = {};
  for (const team of TEAMS) {
    key[team] = fill(ALL.filter((i) => game.marks[i] === team && !rivals.includes(i)), game.targets[team]);
  }
  key.rival = fill(rivals, game.rivals);
  return key;
}

/** Whose character is on this square: 'red', 'blue', 'rival', or null for nobody's. */
export const ownerOf = (key, cell) => [...TEAMS, 'rival'].find((t) => key?.[t]?.includes(cell)) ?? null;

// --- teams ------------------------------------------------------------------

/** Seats alternate Red, Blue, Red… — the setup screen's starting split. */
export function assignTeams(ids) {
  return {
    red: ids.filter((_, i) => i % 2 === 0),
    blue: ids.filter((_, i) => i % 2 === 1),
  };
}

/** Whether a split can start: two a side, so each team has a guesser. */
export function teamsReady(teams) {
  return teamsReadyFor(teams, MIN_TEAM);
}

/**
 * The clue-giver each team plays with: the chosen one when they are still on
 * the team, else its first seat. A chosen giver who moved teams must not stay
 * the other side's giver.
 */
export function resolveGivers(teams, chosen = {}) {
  const out = {};
  for (const team of TEAMS) {
    const ids = teams?.[team] ?? [];
    out[team] = ids.includes(chosen?.[team]) ? chosen[team] : (ids[0] ?? null);
  }
  return out;
}

/** Play again: the role moves to the next seat on each team. */
export function rotateGivers(teams, givers) {
  const out = {};
  for (const team of TEAMS) {
    const ids = teams?.[team] ?? [];
    const at0 = ids.indexOf(givers?.[team]);
    out[team] = ids.length ? ids[(at0 + 1) % ids.length] : null;
  }
  return out;
}

/** Who moves first: a coin flip, seeded by whatever `rng` the caller has. */
export const pickStartTeam = (rng = Math.random) => TEAMS[Math.floor(rng() * TEAMS.length)];

// --- clues ------------------------------------------------------------------

/**
 * Whether a clue is one word and not a name on the board. A clue that IS a
 * character's name ("Levi: 1") is the one move that needs no skill, and the
 * table should not have to police it — so any word of any board name, folded
 * the way character names fold, is refused with the reason.
 */
export function validClue(word, board = []) {
  const w = String(word ?? '').trim();
  if (!w) return { ok: false, reason: 'Type a one-word clue.' };
  if (/\s/.test(w)) return { ok: false, reason: 'One word only.' };
  if (w.length > MAX_CLUE_LENGTH) return { ok: false, reason: 'That clue is too long.' };
  const key = characterNameKey(w).replace(/[^\p{L}\p{N}]/gu, '');
  if (!key) return { ok: false, reason: 'Type a one-word clue.' };
  for (const ch of board) {
    const words = characterNameKey(ch?.name ?? '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    if (words.includes(key) || words.join('') === key) {
      return { ok: false, reason: `“${w}” is part of ${ch.name}'s name.` };
    }
  }
  return { ok: true, reason: null };
}

// --- the game ---------------------------------------------------------------

const emptyMarks = () => Array(CELLS).fill(null);

/**
 * A new game. `teams` and `clueGivers` are settled by the setup screen;
 * `startTeam` is the caller's coin flip, so a seeded run replays.
 *
 * It opens in 'deal', which lasts until both clue-givers have the key. Locally
 * that is at once; online the key has to reach two phones first.
 */
export function startGame({ board, teams, clueGivers, startTeam = 'red', toFind = DEFAULT_FIND, rivals = DEFAULT_RIVALS, round = 1, keyNo = 1 }) {
  return {
    board,
    teams: { red: [...teams.red], blue: [...teams.blue] },
    clueGivers: { ...clueGivers },
    startTeam,
    turn: startTeam,
    phase: 'deal', // deal | clue | guess | over
    targets: targetsFor(toFind, startTeam),
    rivals: Math.min(MAX_RIVALS, Math.max(0, Math.round(Number(rivals)) || 0)),
    marks: emptyMarks(),
    clue: null,
    claimsLeft: 0,
    claimsMade: 0,
    log: [],
    winner: null,
    winBy: null, // found | gift (the other team guessed the last one) | forfeit
    loser: null,
    round,
    // Which deal of the key counts, and which clue-givers hold it. A key left
    // in secrets/ from an earlier deal fails the number — a stamp, never a clear.
    // Online the room starts it somewhere random, so no two deals share one.
    keyNo,
    hasKey: { red: false, blue: false },
    pending: null,
    seq: 0,
  };
}

/** A team's clue-giver has key number `keyNo`. Clues open once both do. */
export function confirmKey(game, team, keyNo) {
  if (game.phase === 'over' || game.keyNo !== keyNo || game.hasKey[team]) return { patch: {} };
  const hasKey = { ...game.hasKey, [team]: true };
  return {
    patch: { hasKey, ...(game.phase === 'deal' && hasKey.red && hasKey.blue ? { phase: 'clue' } : {}) },
  };
}

/**
 * The team whose clue-giver deals the key, or null when somebody holds it
 * already (they copy it across instead, so the two can never differ).
 */
export const dealingTeam = (game) => (game.hasKey.red || game.hasKey.blue ? null : game.startTeam);

/** The most a clue may be for: what the team has left, which the table can see. */
export const clueLimit = (game, team) => remaining(game, team);

export function giveClue(game, team, word, number, by = null) {
  if (game.phase !== 'clue' || game.turn !== team) return { patch: {} };
  if (!validClue(word, game.board).ok) return { patch: {} };
  const n = Number(number);
  if (!Number.isInteger(n) || n < 1 || n > clueLimit(game, team)) return { patch: {} };
  const clue = { team, word: String(word).trim(), number: n, by: by ?? null };
  return {
    patch: {
      phase: 'guess',
      clue,
      claimsLeft: n + EXTRA_GUESSES,
      claimsMade: 0,
      log: [...game.log, { kind: 'clue', ...clue }],
    },
  };
}

/** Whether square `i` can still be guessed: any character nobody has guessed. */
export const canClaim = (game, i) => i >= 0 && i < CELLS && game.marks[i] == null;

/** Whether the guess about to be made is past the clue's number: the extra one. */
export const onExtraGuess = (game) => Boolean(game.clue) && game.claimsMade >= game.clue.number;

/**
 * Online only: a guesser asks about a square. Their own phone does not know
 * whose it is, so the guess waits in `pending` for their clue-giver's, which
 * does — see useAniTurfRoom. One at a time, which is what stops two teammates'
 * taps racing each other into two answers.
 */
export function requestClaim(game, team, cell, by) {
  if (game.phase !== 'guess' || game.turn !== team || game.pending) return { patch: {} };
  if (game.claimsLeft < 1 || !canClaim(game, cell) || hasSeenKey(game, by)) return { patch: {} };
  const seq = game.seq + 1;
  return { patch: { seq, pending: { cell, team, by: by ?? null, seq } } };
}

const endTurn = (team) => ({
  turn: other(team),
  phase: 'clue',
  clue: null,
  claimsLeft: 0,
  claimsMade: 0,
  pending: null,
});

/**
 * A guess lands. `owner` is the key's answer (ownerOf), supplied by whoever
 * holds the key: the one device locally, the team's clue-giver's online.
 *
 *   their own        → found; play on while the clue allows
 *   a rival          → the same, and the other team can no longer have it
 *   the other team's → found for THEM, turn over (it can win them the game)
 *   nobody's         → marked, turn over
 */
export function resolveClaim(game, { cell, owner, by = null }) {
  const team = game.turn;
  if (game.phase !== 'guess' || !canClaim(game, cell)) return { patch: {}, outcome: null };
  const rival = owner === 'rival';
  const finder = rival ? team : owner; // whose count it goes on
  const outcome = finder === team ? 'claim' : finder ? 'other' : 'miss';
  const marks = [...game.marks];
  marks[cell] = finder ?? 'miss';
  const base = {
    marks,
    pending: null,
    log: [...game.log, {
      kind: outcome, team, cell, by: by ?? null,
      ...(outcome === 'claim' && onExtraGuess(game) ? { extra: true } : {}),
      ...(rival ? { rival: true } : {}),
    }],
  };
  if (finder && remaining({ ...game, marks }, finder) === 0) {
    return {
      patch: {
        ...base, phase: 'over', winner: finder, loser: other(finder), claimsLeft: 0,
        winBy: finder === team ? 'found' : 'gift',
      },
      outcome,
    };
  }
  const claimsLeft = game.claimsLeft - 1;
  if (outcome !== 'claim' || claimsLeft <= 0) return { patch: { ...base, ...endTurn(team) }, outcome };
  return { patch: { ...base, claimsLeft, claimsMade: game.claimsMade + 1 }, outcome };
}

/** The guessers may stop, but only after at least one guess. */
export function canStop(game, team) {
  return game.phase === 'guess' && game.turn === team && !game.pending && game.claimsMade > 0;
}

// `by` is the guesser who pressed it, online, for the awards — null on one
// shared device, where nobody knows who tapped. `short` marks a stop with the
// clue's own number not reached: passing on the extra guess is not timid.
export function stopGuessing(game, team, by = null) {
  if (!canStop(game, team)) return { patch: {} };
  return {
    patch: {
      ...endTurn(team),
      log: [...game.log, { kind: 'stop', team, by: by ?? null, ...(onExtraGuess(game) ? {} : { short: true }) }],
    },
  };
}

export function forfeit(game, team) {
  if (game.phase === 'over') return { patch: {} };
  return { patch: { phase: 'over', winner: other(team), loser: team, winBy: 'forfeit', pending: null } };
}

/**
 * Whether this player has seen the key: a clue-giver now, or one who left, lost
 * the job and came back. The key does not change when a clue-giver is replaced,
 * so somebody who has read it can never guess again this game.
 */
export function hasSeenKey(game, playerId) {
  return TEAMS.some((t) => game.clueGivers[t] === playerId)
    || game.log.some((e) => e.kind === 'migrate' && e.from === playerId);
}

/** Who on `team` is still here to guess — everyone present who has not seen the key. */
export function guessersLeft(game, team, activeIds) {
  return (game.teams[team] ?? []).filter((id) => activeIds.includes(id) && !hasSeenKey(game, id));
}

/**
 * Online only: a team's clue-giver has gone for good. A teammate still here takes
 * the role: one who has seen the key before if there is one, since they cannot
 * guess anyway, else the next in seat order. The other clue-giver holds the same key and copies it to
 * them, so nothing about the board changes. Only when neither clue-giver has it
 * any more does the key number move on and a new one get dealt (dealKey).
 * A team left with nobody to guess forfeits instead.
 */
export function promoteGiver(game, team, activeIds) {
  if (game.phase === 'over') return { patch: {} };
  const from = game.clueGivers[team];
  const here = (game.teams[team] ?? []).filter((id) => id !== from && activeIds.includes(id));
  const heir = here.find((id) => hasSeenKey(game, id)) ?? here[0];
  if (!heir || !guessersLeft(game, team, activeIds).some((id) => id !== heir)) return forfeit(game, team);
  const hasKey = { ...game.hasKey, [team]: false };
  const lost = !hasKey[other(team)];
  return {
    patch: {
      clueGivers: { ...game.clueGivers, [team]: heir },
      hasKey,
      ...(lost ? { keyNo: game.keyNo + 1 } : {}),
      log: [...game.log, { kind: 'migrate', team, from, to: heir }],
    },
  };
}

/**
 * Once the game is over the key is a secret no more: a clue-giver publishes it,
 * so the results can show whose everybody was. Online only the two of them can
 * (secrets/ is read-gated), and either will do since they hold the same one.
 */
export function publishKey(game, key) {
  if (game.phase !== 'over' || game.reveal || !key) return { patch: {} };
  return { patch: { reveal: { red: [...key.red], blue: [...key.blue], rival: [...key.rival] } } };
}

/** Banks a finished game: every player on the winning team scores a win. */
export function applyWin(totals, game) {
  const next = { ...totals };
  if (!game?.winner) return next;
  for (const id of game.teams[game.winner] ?? []) next[id] = (next[id] ?? 0) + 1;
  return next;
}

// --- RTDB repair ------------------------------------------------------------

function toArray(raw) {
  if (Array.isArray(raw)) return raw.filter((x) => x != null);
  if (!raw || typeof raw !== 'object') return [];
  return Object.keys(raw)
    .sort((a, b) => Number(a) - Number(b))
    .map((k) => raw[k])
    .filter((x) => x != null);
}

/**
 * The 25 marks from whatever RTDB hands back. A board with gaps comes back in
 * one of three shapes — dense, sparse (holes where nulls were), or an object
 * keyed by index once it is mostly empty — and an all-open board not at all.
 * A plain index loop, never .map, because map skips holes. Same repair as
 * anirank/rules.js's normalizeBoard.
 */
export function normalizeMarks(raw) {
  const out = emptyMarks();
  if (!raw || typeof raw !== 'object') return out;
  for (let i = 0; i < CELLS; i++) {
    const v = raw[i] ?? raw[String(i)];
    out[i] = v == null ? null : v;
  }
  return out;
}

/**
 * Repairs a stored game at every point it enters a hook. Null for one saved
 * without `targets`: a room left over from the old route game, whose board
 * means nothing to these rules.
 */
export function normalizeGame(raw) {
  if (!raw?.targets) return null;
  return {
    ...raw,
    board: toArray(raw.board),
    teams: { red: toArray(raw.teams?.red), blue: toArray(raw.teams?.blue) },
    clueGivers: { red: raw.clueGivers?.red ?? null, blue: raw.clueGivers?.blue ?? null },
    marks: normalizeMarks(raw.marks),
    rivals: raw.rivals ?? 0,
    keyNo: raw.keyNo ?? 1,
    hasKey: { red: Boolean(raw.hasKey?.red), blue: Boolean(raw.hasKey?.blue) },
    clue: raw.clue ?? null,
    claimsLeft: raw.claimsLeft ?? 0,
    claimsMade: raw.claimsMade ?? 0,
    log: toArray(raw.log),
    winner: raw.winner ?? null,
    winBy: raw.winBy ?? null,
    loser: raw.loser ?? null,
    pending: raw.pending ?? null,
    reveal: normalizeKey(raw.reveal),
    seq: raw.seq ?? 0,
  };
}

/** A key as RTDB hands it back, or null when there is none. */
export function normalizeKey(raw) {
  return raw ? { red: toArray(raw.red), blue: toArray(raw.blue), rival: toArray(raw.rival) } : null;
}

// --- the game's story ----------------------------------------------------------

/**
 * The final screen's superlatives, from the game's log: five good, five
 * roasts, each a clear leader or nothing (a tie drops it rather than picking
 * by seat). The card (shared/utils/awards.js's pickAwards) shows two of each.
 *
 * Who did it: a clue is its clue-giver's (`by`); a guess or a stop is the
 * guesser who tapped online (`by`). On one shared device nobody knows who
 * tapped (`by` is null), so a guess falls to the team's clue-giver — the clue
 * they were acting on — and the line says "their team", while an unattributed
 * stop counts for nobody.
 *
 *   Finishing move    found their team's last character
 *   Best clue         the clue that found the most characters (3+)
 *   Bonus round       found the most characters with the extra guess
 *   Unstoppable       the longest run of right guesses (4+)
 *   Speedrun          won in four clues or fewer
 *   Overpromised      the biggest clue (2+) that found nothing (roast)
 *   Double agent      found the most characters for the other team (roast)
 *   Wild goose chase  guessed the most characters who were nobody's (2+, roast)
 *   Played it safe    stopped short of the clue's number most (2+, roast)
 *   So close          lost with one character left to find (roast)
 */
export function turfAwards(game, players = []) {
  const byId = (id) => players.find((p) => p.id === id) ?? null;
  const log = game?.log ?? [];
  const nameAt = (i) => game?.board?.[i]?.name ?? 'a character';
  const said = (c) => `“${c.word} · ${c.number}”`;
  const giver = (team) => game?.clueGivers?.[team] ?? null;
  const out = [];

  // Every guess and stop under the clue it was acting on.
  const clues = [];
  const acts = [];
  for (const e of log) {
    if (e?.kind === 'clue') clues.push({ ...e, claims: 0 });
    else if (e && ['claim', 'other', 'miss', 'stop'].includes(e.kind)) {
      const clue = clues.at(-1) ?? null;
      if (e.kind === 'claim' && clue) clue.claims += 1;
      acts.push({ ...e, clue });
    }
  }
  const actor = (e) => e.by ?? e.clue?.by ?? null;
  const guesses = acts.filter((e) => e.kind !== 'stop' && actor(e));
  const tapped = (id, list) => list.filter((e) => actor(e) === id).some((e) => e.by);

  if (game?.winBy === 'found') {
    const last = guesses.at(-1);
    if (last) {
      out.push(award('Finishing move', byId(actor(last)), last.by
        ? `Found ${nameAt(last.cell)}, the last character their team needed`
        : `Their clue ${said(last.clue)} found the last character`, { weight: 3 }));
    }
  }
  const best = clearBest(clues.filter((c) => c.by), (c) => c.claims);
  if (best && best.claims >= 3) out.push(award('Best clue', byId(best.by), `${said(best)} found ${best.claims} characters`, { weight: 2 }));

  const extras = guesses.filter((e) => e.kind === 'claim' && e.extra);
  const bonus = clearLeader(tally(extras, actor));
  if (bonus) {
    const e = extras.filter((x) => actor(x) === bonus.id).at(-1);
    out.push(award('Bonus round', byId(bonus.id), bonus.n === 1
      ? `${e.by ? 'Found' : 'Their team found'} ${nameAt(e.cell)} with the extra guess`
      : `${e.by ? 'Found' : 'Their team found'} ${bonus.n} characters with extra guesses`, { weight: 2 }));
  }
  // Each player's own guesses in order: somebody else's turn does not break a
  // run, only a wrong guess of theirs does.
  const runs = {};
  for (const id of new Set(guesses.map(actor))) {
    const mine = guesses.filter((e) => actor(e) === id);
    runs[id] = longestRuns(mine, (e) => (e.kind === 'claim' ? [id] : []))[id] ?? 0;
  }
  const run = clearLeader(runs, { min: 4 });
  if (run) {
    out.push(award('Unstoppable', byId(run.id), tapped(run.id, guesses)
      ? `Guessed ${run.n} right in a row`
      : `Their team guessed ${run.n} right in a row`));
  }
  if (game?.winBy === 'found') {
    const used = clues.filter((c) => c.team === game.winner).length;
    if (used && used <= 4) out.push(award('Speedrun', byId(giver(game.winner)), `Won in ${times(used, 'clue')}`, { weight: 2 }));
  }

  const dud = clearBest(clues.filter((c) => c.by && c.number >= 2 && c.claims === 0
    && acts.some((e) => e.clue === c)), (c) => c.number);
  if (dud) out.push(award('Overpromised', byId(dud.by), `${said(dud)} found nothing`, { roast: true }));

  const gifts = guesses.filter((e) => e.kind === 'other');
  const agent = clearLeader(tally(gifts, actor));
  if (agent) {
    const e = gifts.filter((x) => actor(x) === agent.id).at(-1);
    const who = e.by ? 'Found' : 'Their team found';
    out.push(award('Double agent', byId(agent.id), agent.n === 1
      ? `${who} ${nameAt(e.cell)} for the other team`
      : `${who} ${agent.n} characters for the other team`, { roast: true, weight: 2 }));
  }
  const misses = guesses.filter((e) => e.kind === 'miss');
  const goose = clearLeader(tally(misses, actor), { min: 2 });
  if (goose) {
    out.push(award('Wild goose chase', byId(goose.id), tapped(goose.id, misses)
      ? `Guessed ${goose.n} characters who were on nobody’s team`
      : `Their team guessed ${goose.n} characters who were on nobody’s team`, { roast: true }));
  }
  const safe = clearLeader(tally(acts, (e) => (e.kind === 'stop' && e.short ? e.by : null)), { min: 2 });
  if (safe) out.push(award('Played it safe', byId(safe.id), `Stopped early ${safe.n} times`, { roast: true }));
  if (game?.loser && game.winBy !== 'forfeit' && remaining(game, game.loser) === 1) {
    out.push(award('So close', byId(giver(game.loser)), 'Their team lost with one character left to find', { roast: true }));
  }
  return out.filter(Boolean);
}
