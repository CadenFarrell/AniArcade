import { teamsReady } from '../../shared/utils/teams';
import { MIN_PLAYERS, MIN_TEAM, turnsFor } from './rules';
import { kindsOf } from './prefs';

export const TAGLINE = 'Act it out. Your team has to name it in time';

/** One card's kind, as a tag and in a sentence ("It’s a move"). */
export const KIND_WORD = { characters: 'Character', shows: 'Show', moves: 'Move' };
export const kindLine = (kind) => (kind ? `It’s a ${KIND_WORD[kind].toLowerCase()}.` : '');

/** The one rule the app cannot check, said on every acting screen. */
export const soundRule = (sounds) => (sounds ? 'Sounds are fine, but no words.' : 'No talking and no sounds.');

/**
 * The StartBar line for setup and the lobby, and whether Start is open — one
 * function, so the two screens cannot disagree about why a game will not
 * start. `poolSize` is how many cards the lists hold: every turn uses one,
 * never the same twice, and the actor needs a choice. `problem` names the one
 * the screen explains in a banner.
 */
export function setupStatus({ count, teams, settings, poolSize, online = false }) {
  const no = (status, problem = null) => ({ ready: false, problem, status });
  if (count < MIN_PLAYERS) {
    return no(online ? `Waiting for more players to join. AniAct needs ${MIN_PLAYERS}.` : `AniAct needs ${MIN_PLAYERS} players.`);
  }
  const sides = teamsReady(teams, MIN_TEAM);
  if (!sides.ok) return no(sides.reason);
  if (!kindsOf(settings).length) return no('Pick at least one thing to act out.', 'kinds');
  const turns = turnsFor(settings.laps, teams);
  const need = turns + Math.max(0, settings.choices - 1);
  if (poolSize < need) return no(`These lists have ${poolSize} cards to act, and the game needs ${need}.`, 'short');
  return { ready: true, problem: null, status: `${count} players, ${turns} turns, ${settings.actSeconds} seconds each` };
}

/** The heading for how a turn ended. */
export function revealTitle(game) {
  if (game.void) return 'Turn Void';
  if (game.got) return 'They Got It!';
  return game.gaveUp ? 'Turn Skipped' : 'Time’s Up';
}
