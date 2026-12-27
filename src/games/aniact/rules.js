// AniAct's rules: pure functions over the game state, no React, no storage, no
// network. Each move returns `{ patch }` for the caller to apply; an empty
// patch means "refused", which the online hook relies on to abort its
// transaction rather than rewrite the same value.
//
//   { order, teams, teamScores, turns, turn, team, actor, phase, deal, dealt,
//     actMs, choices, kinds, sounds, showsOff, kind, startedAt, deadlineAt,
//     guesses, got, reveal, void, gaveUp, log }
//
//   phase: 'choosing' → 'acting' → 'revealed' → 'choosing' … → 'finished'
//
// Two teams take turns, Red first. One player acts; only their OWN team may
// guess; a right guess before the clock is one point for the team, and there
// is no speed bonus, because "we got it" is the whole of charades.
//
// `actMs`, `choices`, `kinds` and `showsOff` ride on the game because the
// ACTOR's device deals the offer (online, every phone in turn), and only the
// host's saw the settings card.
//
// **The card is never in this object until the turn is over.** The actor's
// device holds the offer and the pick beside the game — locally in the hook's
// own state, online in `secrets/{actorId}` — and the game learns only its
// KIND when the acting starts, and the card itself at the end (publishReveal).
// So only the actor's device can judge a typed guess (settleGuesses takes the
// judge as a function).
//
// **Time.** Nothing here reads a clock. A rule that needs "now" takes it, in
// server-corrected epoch ms online and Date.now() locally, and state stores
// absolute instants, so every device agrees on WHEN the acting ends.
import { award, clearBest, clearLeader, sumBy, tally } from '../../shared/utils/awards';
import { clampLaps } from '../../shared/utils/match';
import { cleanShowsOff } from '../../shared/utils/showFilter';
import { TEAMS, other, teamOf } from '../../shared/utils/teams';
import { DEFAULT_PREFS, KINDS } from './prefs';

/** Somebody to act and somebody to guess, on each side. */
export const MIN_TEAM = 2;
export const MIN_PLAYERS = MIN_TEAM * 2;
export const POINT = 1;
/** A guess sent in the last instant still lands: the clock closes this long after the deadline. */
export const GRACE_MS = 1500;
/** Long enough for the longest title anyone would type. */
export const MAX_GUESS = 60;
/** A turn's feed stops taking guesses past this, so a spammer cannot grow the room. */
export const MAX_GUESSES = 200;

export const PHASES = ['choosing', 'acting', 'revealed', 'finished'];
const LIVE = ['choosing', 'acting'];

/**
 * How many turns a game is: both teams act equally often, whatever their sizes,
 * and every player acts at least once a lap. Three against two is six turns,
 * and one of the two acts twice.
 */
export function turnsFor(laps, teams) {
  const biggest = Math.max(1, ...TEAMS.map((t) => teams?.[t]?.length ?? 0));
  return clampLaps(laps) * biggest * TEAMS.length;
}

export const teamAt = (turn) => TEAMS[turn % TEAMS.length];

/**
 * Who acts on a turn: their team's next seat, round and round. A departed
 * player's turn goes to the next teammate still here (online), so the team
 * keeps its turns. Null when nobody on the team is left.
 */
export function actorAt(teams, turn, activeIds = null) {
  const members = teams?.[teamAt(turn)] ?? [];
  const seat = Math.floor(turn / TEAMS.length);
  for (let i = 0; i < members.length; i++) {
    const id = members[(seat + i) % members.length];
    if (!activeIds || activeIds.includes(id)) return id;
  }
  return null;
}

// Everything a turn resets. `deal` numbers the offers, so a stale secret is
// recognisable by its stamp (online-rooms.md, "Stamp each card").
function freshTurn(teams, turn, deal, activeIds) {
  return {
    turn,
    team: teamAt(turn),
    actor: actorAt(teams, turn, activeIds),
    phase: 'choosing',
    deal,
    dealt: false,
    kind: null,
    startedAt: null,
    deadlineAt: null,
    guesses: [],
    got: null,
    reveal: null,
    void: false,
    gaveUp: false,
  };
}

const cleanKinds = (raw) => {
  const kept = KINDS.filter((k) => listOf(raw).includes(k));
  return kept.length ? kept : [...KINDS];
};

export function startGame({
  teams, laps = 1, actSeconds = DEFAULT_PREFS.actSeconds, choices = DEFAULT_PREFS.choices, kinds = KINDS, sounds = false, showsOff = [],
}) {
  const sides = { red: [...(teams?.red ?? [])], blue: [...(teams?.blue ?? [])] };
  return {
    order: [...sides.red, ...sides.blue],
    teams: sides,
    teamScores: { red: 0, blue: 0 },
    turns: turnsFor(laps, sides),
    ...freshTurn(sides, 0, 0, null),
    actMs: Math.max(10, Number(actSeconds) || DEFAULT_PREFS.actSeconds) * 1000,
    choices: Math.max(1, Number(choices) || DEFAULT_PREFS.choices),
    kinds: cleanKinds(kinds),
    sounds: sounds === true,
    // RTDB drops it when empty; normalizeGame restores [].
    showsOff: cleanShowsOff(showsOff),
    log: [],
  };
}

/** Who may guess this turn: the actor's own team, bar the actor. */
export function guessersOf(game, activeIds = null) {
  return (game.teams?.[game.team] ?? []).filter((id) => id !== game.actor && (!activeIds || activeIds.includes(id)));
}

/** The actor's offer has gone out (to secrets/, or the hook's own state). */
export function markDealt(game, deal) {
  if (game.phase !== 'choosing' || game.dealt || game.deal !== deal) return { patch: {} };
  return { patch: { dealt: true } };
}

/** The clock starts. Only the actor, only once the offer is out. `kind` is what everybody is told. */
export function startActing(game, by, now, kind) {
  if (game.phase !== 'choosing' || !game.dealt || by !== game.actor || now == null || !KINDS.includes(kind)) return { patch: {} };
  return { patch: { phase: 'acting', kind, startedAt: now, deadlineAt: now + game.actMs } };
}

/**
 * A typed guess (online). Refused from anyone but the actor's teammates, from
 * someone with one still waiting, after the clock (plus GRACE_MS), and once the
 * feed is full. It waits as 'pending' for the actor's device to judge.
 */
export function guess(game, by, text, { now }) {
  const clean = String(text ?? '').trim().slice(0, MAX_GUESS);
  if (game.phase !== 'acting' || !clean || now == null) return { patch: {} };
  if (!guessersOf(game).includes(by)) return { patch: {} };
  if (now > game.deadlineAt + GRACE_MS || game.guesses.length >= MAX_GUESSES) return { patch: {} };
  if (game.guesses.some((g) => g.by === by && g.verdict === 'pending')) return { patch: {} };
  const entry = { by, text: clean, at: Math.min(now, game.deadlineAt), n: game.guesses.length, verdict: 'pending' };
  return { patch: { guesses: [...game.guesses, entry] } };
}

// The point, and the end of the turn. `by` is null when the table only said
// "they got it" and more than one teammate could have.
function score(game, by, at) {
  const when = Math.min(at, game.deadlineAt);
  return {
    phase: 'revealed',
    got: { by, left: Math.max(0, Math.ceil((game.deadlineAt - when) / 1000)) },
    teamScores: { ...game.teamScores, [game.team]: (game.teamScores[game.team] ?? 0) + POINT },
  };
}

/**
 * The actor's device judges what is waiting, oldest first, with `isRight`
 * (text → boolean, against its own card). The first right one ends the turn;
 * anything behind it is 'late', neither right nor wrong.
 */
export function settleGuesses(game, isRight) {
  if (game.phase !== 'acting') return { patch: {} };
  const pending = game.guesses.filter((g) => g.verdict === 'pending').sort((a, b) => a.at - b.at || a.n - b.n);
  if (!pending.length) return { patch: {} };
  const verdicts = new Map();
  let winner = null;
  for (const p of pending) {
    if (winner) verdicts.set(p.n, 'late');
    else if (isRight(p.text)) { winner = p; verdicts.set(p.n, 'right'); } else verdicts.set(p.n, 'wrong');
  }
  const guesses = game.guesses.map((g) => (verdicts.has(g.n) ? { ...g, verdict: verdicts.get(g.n) } : g));
  return { patch: { guesses, ...(winner ? score(game, winner.by, winner.at) : {}) } };
}

/**
 * "They got it": said out loud. Locally whoever holds the device taps it;
 * online only the actor may, for a table that shouts rather than types. With
 * one teammate guessing it can only have been them.
 */
export function markGot(game, now) {
  if (game.phase !== 'acting' || now == null || now > game.deadlineAt + GRACE_MS) return { patch: {} };
  const able = guessersOf(game);
  return { patch: score(game, able.length === 1 ? able[0] : null, now) };
}

/**
 * The clock has run out. Waits GRACE_MS past the deadline, and for any guess
 * still waiting on the judge, so one sent in the last instant is judged before
 * the turn closes on it.
 */
export function timeUp(game, now) {
  if (game.phase !== 'acting' || now == null || now < game.deadlineAt + GRACE_MS) return { patch: {} };
  if (game.guesses.some((g) => g.verdict === 'pending')) return { patch: {} };
  return { patch: { phase: 'revealed' } };
}

/** The actor skips their turn: straight to the reveal, no point. */
export function giveUp(game, by) {
  if (!LIVE.includes(game.phase) || by !== game.actor) return { patch: {} };
  return { patch: { phase: 'revealed', gaveUp: true } };
}

/** The actor's device says what it was, once the turn is over. */
export function publishReveal(game, turn, card) {
  const clean = normalizeCard(card);
  if (game.phase !== 'revealed' || game.turn !== turn || game.reveal || game.void || !clean) return { patch: {} };
  return { patch: { reveal: clean } };
}

/**
 * Re-checks the turn after the roster changed (online). The actor gone voids
 * it — only their phone held the card. So does nobody left to guess.
 */
export function settleIfComplete(game, activeIds) {
  if (!LIVE.includes(game?.phase)) return { patch: {} };
  if (activeIds.includes(game.actor) && guessersOf(game, activeIds).length) return { patch: {} };
  return { patch: { phase: 'revealed', void: true } };
}

/** Whether both teams can still act and guess. Below it, online, the game ends. */
export const enoughPlayers = (game, activeIds) => TEAMS.every(
  (t) => (game.teams?.[t] ?? []).filter((id) => activeIds.includes(id)).length >= MIN_TEAM,
);

// The turn just revealed, as one line of the game's story: plain values, so it
// survives RTDB.
function logLine(game, activeIds) {
  const wrong = {};
  for (const g of game.guesses) if (g.verdict === 'wrong') wrong[g.by] = (wrong[g.by] ?? 0) + 1;
  return {
    turn: game.turn,
    team: game.team,
    actor: game.actor,
    card: game.reveal ?? null,
    got: game.got ? { by: game.got.by ?? null, left: game.got.left } : null,
    wrong,
    guessers: guessersOf(game, activeIds),
    void: Boolean(game.void),
    gaveUp: Boolean(game.gaveUp),
  };
}

/** From the reveal to the other team's turn, or the end. */
export function nextTurn(game, activeIds) {
  if (game.phase !== 'revealed') return { patch: {} };
  const log = [...game.log, logLine(game, activeIds)];
  const turn = game.turn + 1;
  if (turn >= game.turns || !actorAt(game.teams, turn, activeIds)) return { patch: { phase: 'finished', log } };
  return { patch: { ...freshTurn(game.teams, turn, game.deal + 1, activeIds), log } };
}

/** Straight to the results: a team too small to go on, or nothing left to act. */
export function endGame(game) {
  if (game.phase === 'finished') return { patch: {} };
  return { patch: { phase: 'finished' } };
}

/** Every card acted this game, so none comes round twice. */
export const usedKeys = (game) => game.log.map((l) => l.card?.key).filter(Boolean);

/** The winning team, or both on a tie. */
export function winningTeams(teamScores) {
  const red = teamScores?.red ?? 0;
  const blue = teamScores?.blue ?? 0;
  if (red === blue) return [...TEAMS];
  return [red > blue ? 'red' : other('red')];
}

/**
 * The final screen's superlatives, from the log: five good, five roasts, each
 * a clear leader or nothing (a tie drops it). The card shows two of each.
 * Who guessed is only known when it was typed, or one teammate was guessing,
 * so the guessers' awards read nothing else.
 *
 *   Oscar bait        acted the most cards their team got, two or more
 *   Say no more       acted the card named with the most time left
 *   Front row         named the most of their team's cards, two or more
 *   Stunt double      acted the most moves their team got, two or more
 *   Curtain call      acted the card named latest, ten seconds or less to go
 *   Wooden            acted the most cards nobody named (roast)
 *   Stage fright      skipped the most turns (roast)
 *   Wrong theatre     named none of three or more cards (roast)
 *   Lost in translation  one card that drew the most wrong guesses, four or more (roast)
 *   Heckler           made the most wrong guesses, five or more (roast)
 */
export function actAwards(log = [], players = []) {
  const byId = (id) => players.find((p) => p.id === id) ?? null;
  const lines = (log ?? []).filter((l) => l && !l.void);
  const actor = (l) => l.actor;
  const what = (l) => l.card?.name || 'their card';
  const latest = (list, id) => list.filter((l) => l.actor === id).at(-1);
  const out = [];

  const hits = lines.filter((l) => l.got);
  const oscar = clearLeader(tally(hits, (l) => l.actor), { min: 2 });
  if (oscar) out.push(award('Oscar bait', byId(oscar.id), `Got ${oscar.n} cards across, ${what(latest(hits, oscar.id))} among them`, { weight: 2 }));

  const fast = clearBest(hits, (l) => l.got.left, { whoOf: actor });
  if (fast) out.push(award('Say no more', byId(fast.actor), `${what(fast)}, named with ${fast.got.left}s to go`, { weight: 2 }));

  const named = hits.filter((l) => l.got.by);
  const reader = clearLeader(tally(named, (l) => l.got.by), { min: 2 });
  if (reader) out.push(award('Front row', byId(reader.id), `Named ${reader.n} cards for their team`));

  const stunts = hits.filter((l) => l.card?.kind === 'moves');
  const stunt = clearLeader(tally(stunts, (l) => l.actor), { min: 2 });
  if (stunt) out.push(award('Stunt double', byId(stunt.id), `Pulled off ${stunt.n} moves, ${what(latest(stunts, stunt.id))} among them`, { weight: 3 }));

  const close = clearBest(hits.filter((l) => l.got.left <= 10), (l) => l.got.left, { dir: 'min', whoOf: actor });
  if (close) out.push(award('Curtain call', byId(close.actor), `${what(close)}, named with ${close.got.left}s left`));

  const flops = lines.filter((l) => !l.got && !l.gaveUp);
  const wooden = clearLeader(tally(flops, (l) => l.actor));
  if (wooden) out.push(award('Wooden', byId(wooden.id), `Nobody saw ${what(latest(flops, wooden.id))} in it`, { roast: true }));

  const quits = lines.filter((l) => l.gaveUp);
  const quit = clearLeader(tally(quits, (l) => l.actor));
  if (quit) out.push(award('Stage fright', byId(quit.id), `Skipped ${what(latest(quits, quit.id))}`, { roast: true }));

  // A turn somebody unknown got might have been theirs, so it rules them out.
  const chances = (id) => lines.filter((l) => (l.guessers ?? []).includes(id));
  const lost = players.filter((p) => chances(p.id).length >= 3
    && chances(p.id).every((l) => !l.got || (l.got.by && l.got.by !== p.id)));
  if (lost.length === 1) out.push(award('Wrong theatre', lost[0], `Named none of ${chances(lost[0].id).length} cards`, { roast: true }));

  const misses = (l) => Object.values(l.wrong ?? {}).reduce((n, x) => n + x, 0);
  const muddle = clearBest(lines.filter((l) => misses(l) >= 4), misses, { whoOf: actor });
  if (muddle) out.push(award('Lost in translation', byId(muddle.actor), `${what(muddle)} drew ${misses(muddle)} wrong guesses`, { roast: true }));

  const heckler = clearLeader(sumBy(lines, (l) => l.wrong ?? {}), { min: 5 });
  if (heckler) out.push(award('Heckler', byId(heckler.id), `${heckler.n} wrong guesses`, { roast: true }));

  return out.filter(Boolean);
}

// ── Repair ───────────────────────────────────────────────────────────────
//
// RTDB drops empty objects and arrays and can return an array as an object
// keyed by index, so every value from a room passes through these before a
// rule sees it. Named fields only: a stray field from an older build never
// reaches the rules.

const numberOr = (v, fallback) => (v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : fallback);

export function listOf(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter((v) => v != null);
  if (typeof raw === 'object') {
    return Object.keys(raw)
      .filter((k) => Number.isInteger(Number(k)))
      .sort((a, b) => Number(a) - Number(b))
      .map((k) => raw[k])
      .filter((v) => v != null);
  }
  return [];
}

const objectOf = (raw) => (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {});

export function normalizeCard(raw) {
  if (!raw || typeof raw !== 'object' || !raw.name || !KINDS.includes(raw.kind)) return null;
  return {
    key: String(raw.key ?? ''), kind: raw.kind, name: String(raw.name), detail: String(raw.detail ?? ''), imageUrl: String(raw.imageUrl ?? ''),
  };
}

const normalizeGot = (raw) => (raw && typeof raw === 'object' ? { by: raw.by ?? null, left: numberOr(raw.left, 0) } : null);

export function normalizeGame(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const teams = { red: listOf(raw.teams?.red), blue: listOf(raw.teams?.blue) };
  const turn = numberOr(raw.turn, 0);
  return {
    order: listOf(raw.order),
    teams,
    teamScores: { red: numberOr(raw.teamScores?.red, 0), blue: numberOr(raw.teamScores?.blue, 0) },
    turns: numberOr(raw.turns, 0),
    turn,
    team: TEAMS.includes(raw.team) ? raw.team : teamAt(turn),
    actor: raw.actor ?? null,
    phase: PHASES.includes(raw.phase) ? raw.phase : 'choosing',
    deal: numberOr(raw.deal, 0),
    dealt: Boolean(raw.dealt),
    actMs: numberOr(raw.actMs, DEFAULT_PREFS.actSeconds * 1000),
    choices: numberOr(raw.choices, DEFAULT_PREFS.choices),
    kinds: cleanKinds(raw.kinds),
    sounds: raw.sounds === true,
    showsOff: cleanShowsOff(raw.showsOff),
    kind: KINDS.includes(raw.kind) ? raw.kind : null,
    startedAt: raw.startedAt == null ? null : numberOr(raw.startedAt, null),
    deadlineAt: raw.deadlineAt == null ? null : numberOr(raw.deadlineAt, null),
    guesses: listOf(raw.guesses)
      .filter((g) => g && typeof g === 'object' && typeof g.by === 'string')
      .map((g) => ({
        by: g.by,
        text: typeof g.text === 'string' ? g.text : '',
        at: numberOr(g.at, 0),
        n: numberOr(g.n, 0),
        verdict: ['pending', 'right', 'wrong', 'late'].includes(g.verdict) ? g.verdict : 'pending',
      })),
    got: normalizeGot(raw.got),
    reveal: normalizeCard(raw.reveal),
    void: Boolean(raw.void),
    gaveUp: Boolean(raw.gaveUp),
    log: listOf(raw.log)
      .filter((l) => l && typeof l === 'object')
      .map((l) => ({
        turn: numberOr(l.turn, 0),
        team: teamOf({ teams }, l.actor) ?? (TEAMS.includes(l.team) ? l.team : 'red'),
        actor: l.actor ?? null,
        card: normalizeCard(l.card),
        got: normalizeGot(l.got),
        wrong: Object.fromEntries(Object.entries(objectOf(l.wrong)).map(([id, n]) => [id, numberOr(n, 0)])),
        guessers: listOf(l.guessers),
        void: Boolean(l.void),
        gaveUp: Boolean(l.gaveUp),
      })),
  };
}
