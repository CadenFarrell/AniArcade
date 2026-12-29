import { judgeTurns, takesTurns } from './prefs';
import { MIN_PLAYERS, ONLINE_MIN_PLAYERS } from './rules';

const TIMES = { 1: 'once', 2: 'twice', 3: '3 times' };

export const TAGLINE = 'Say anything except what the judge says';

/**
 * The StartBar line for setup and the lobby, and whether Start is open — one
 * function, so the two screens cannot disagree about why a game will not
 * start. The pack holds Start while it loads: it supplies most of the answers
 * a prompt is checked against, and the ladder's facts.
 */
export function setupStatus({ count, dealable = true, rooted = true, settings, packStatus, judgeName = null, online = false }) {
  const min = online ? ONLINE_MIN_PLAYERS : MIN_PLAYERS;
  const loading = packStatus === 'loading';
  let status;
  if (count < min) {
    status = online
      ? `Waiting for more players. You need a judge and at least ${min - 1} dodgers.`
      : `Add at least ${min}: a judge and ${min - 1} dodgers.`;
  } else if (loading) status = 'Loading show facts…';
  else if (!dealable) status = 'These lists are too small. Add a player with a list.';
  else if (!rooted) status = 'No show is on everyone’s list. Turn off “Shared shows only” in More settings.';
  else if (takesTurns(settings)) {
    const turns = judgeTurns(settings);
    status = `${judgeName ? `${judgeName} judges first` : 'Random first judge'} · ${count * turns} rounds · everyone judges ${TIMES[turns]}`;
  } else status = `${judgeName ? `${judgeName} judges` : 'Random judge'} · ${count - 1} dodgers · ${settings.lives} ${settings.lives === 1 ? 'life' : 'lives'} each`;
  return { status, ready: count >= min && !loading && dealable && rooted };
}
