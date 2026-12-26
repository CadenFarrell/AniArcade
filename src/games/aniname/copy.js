import { MIN_PLAYERS, ONLINE_MIN_PLAYERS } from './rules';
import { roundsFor } from './prefs';

export const TAGLINE = 'Bid how many you can name, then name them';

/**
 * The StartBar line for setup and the lobby, and whether Start is open — one
 * function, so the two screens cannot disagree about why a game will not start.
 *
 * `trial` is a deal made from the table as it stands (`{ deal }` or
 * `{ error, found }`): how many categories the lists hold has no cheaper
 * answer than dealing. The pack holds Start while it loads, since it supplies
 * most of the answers a category is checked against.
 */
export function setupStatus({ count, trial, settings, packStatus, online = false }) {
  const min = online ? ONLINE_MIN_PLAYERS : MIN_PLAYERS;
  const loading = packStatus === 'loading';
  const short = !loading && count >= min && Boolean(trial?.error);
  const rounds = roundsFor(settings, count);
  let status;
  if (count < min) status = online ? 'Waiting for more players to join.' : 'Add at least one player.';
  else if (loading) status = 'Loading show facts…';
  else if (short) status = `Need ${rounds} categories, and these lists have ${trial.found}.`;
  else status = `${count} player${count === 1 ? '' : 's'} · ${rounds} rounds · ${settings.seconds} seconds to name`;
  return { status, ready: count >= min && !loading && !short, short, rounds };
}
