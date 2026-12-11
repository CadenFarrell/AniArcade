// Starting a game: who judges, and the opening state. Pure, with an
// injectable rng. The prompts themselves are dealt round by round
// (prompts.js), by whoever deals: the one device locally, the judge's phone
// online.
import { promptMode } from './prefs';
import { MODES, aliveIds, offerOptions, setRung, startGame } from './rules';
import { dealRung, offerRungs } from './prompts';

/** "Random", or a seated player's id. */
export const RANDOM_JUDGE = 'random';

/** The judge's id: the pick when it is seated, else someone at random. */
export function pickJudge(players, pick, rng = Math.random) {
  if (pick && pick !== RANDOM_JUDGE && players.some((p) => p.id === pick)) return pick;
  return players[Math.floor(rng() * players.length)]?.id ?? null;
}

/**
 * The opening game for `players` (seat order) with `settings` (prefs.js) and
 * the judge pick. Everyone but the judge dodges, in seat order.
 */
export function openGame(players, settings, pick, rng = Math.random) {
  const judgeId = pickJudge(players, pick, rng);
  return startGame({
    id: `g${Math.floor(rng() * 1e9).toString(36)}`,
    judgeId,
    dodgerIds: players.map((p) => p.id).filter((id) => id !== judgeId),
    lives: settings?.lives ?? 3,
    mode: promptMode(settings),
    answerMs: (settings?.seconds ?? 30) * 1000,
  });
}

/**
 * The round's prompt, on the dealing device: the ladder's next rung, or the
 * judge's three to pick from. Nothing in "judge writes", which waits on the
 * judge. `{ patch }` like a rule, refused (empty) once the round has one.
 */
export function dealRound(game, index, { off = new Set(), recent = null, rng = Math.random, now = null } = {}) {
  if (!game || game.phase !== 'prompt' || game.rung || game.options.length) return { patch: {} };
  const opts = { alive: aliveIds(game).length, rng, off, recent };
  if (game.mode === MODES.PICK) return offerOptions(game, game.round, offerRungs(index, game.prevRung, opts));
  if (game.mode === MODES.WRITE) return { patch: {} };
  return setRung(game, game.round, dealRung(index, game.prevRung, opts), now);
}
