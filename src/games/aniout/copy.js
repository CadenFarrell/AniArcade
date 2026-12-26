import { MIN_PLAYERS, ONLINE_MIN_PLAYERS } from './rules';

export const TAGLINE = 'Five belong. Spot the one who doesn’t';

/** The match's length in its own unit: "8 rounds", or "3 boards" in "Groups of four". */
export const matchLength = (settings) => (settings.mode === 'groups'
  ? `${settings.boards} board${settings.boards === 1 ? '' : 's'}`
  : `${settings.rounds} rounds`);

// What the status line says a match is.
const matchShape = (settings) => (settings.mode === 'groups'
  ? `${matchLength(settings)} to sort`
  : `${settings.rounds} rounds of ${settings.cards}`);

/**
 * The StartBar line for setup and the lobby, and whether Start is open — one
 * function, so the two screens cannot disagree about why a game will not start.
 *
 * `trial` is a deal made from the table as it stands (`{ deal }` or
 * `{ error, found }`), because "how many rounds do these lists hold" has no
 * cheaper answer than trying: a round needs five characters from five shows
 * sharing a value and a sixth that is out on that alone. `short` is the banner's
 * cue. The pack holds Start while it loads — it supplies most of what a round
 * is built on (studios, tags, voice actors).
 */
export function setupStatus({ count, trial, settings, packStatus, online = false }) {
  const min = online ? ONLINE_MIN_PLAYERS : MIN_PLAYERS;
  const loading = packStatus === 'loading';
  // A boards-only match with no boards is not a short LIST: the fix is to
  // build a board, so it says that rather than offering the list banner.
  const noBoards = !loading && count >= min && Boolean(trial?.error) && trial.custom === true;
  const short = !loading && count >= min && Boolean(trial?.error) && !noBoards;
  let status;
  if (count < min) {
    status = online ? 'Waiting for more players to join.' : 'Seat at least one player.';
  } else if (loading) status = 'Loading show facts…';
  else if (noBoards) status = trial.error;
  else if (short) status = `Need ${matchLength(settings)}, and these lists have ${trial.found}.`;
  else if (trial?.deal?.customOnly) {
    const n = trial.deal.sets.length;
    status = `${count} player${count === 1 ? '' : 's'} · ${n} of your board${n === 1 ? '' : 's'}`;
  }
  else if (trial?.deal?.sharedFallback) status = `${count} players · ${matchShape(settings)} · not enough shared, so from everyone’s lists`;
  else status = `${count} player${count === 1 ? '' : 's'} · ${matchShape(settings)}`;
  const ready = count >= min && !loading && !short && !noBoards;
  return { status, ready, short };
}
