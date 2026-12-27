// "Ready" between rounds (HostNext.jsx). Only the host moves a room on; everyone
// else says they are done reading, and the host sees who has.
//
// `state/ready/{playerId}` holds the KEY of the screen that player is ready on
// ("3" for round four's reveal, whatever the game passes), not `true`: the next
// screen has another key, so nobody has to clear anything between rounds, and a
// tap that lands after the table moved on counts for nothing. useRoomCore
// clears the node back in the lobby, or a rematch's first round would find last
// game's answers.

/** The repaired node, from the raw snapshot: only string keys survive. */
export function normalizeReady(raw) {
  if (!raw || typeof raw !== 'object') return {};
  return Object.fromEntries(Object.entries(raw).filter(([, key]) => typeof key === 'string' && key));
}

/**
 * Who the host is waiting for on the screen `key`: everyone active but the
 * host. A player mid-drop or gone is not waited for.
 */
export function readyCount({ players, statuses, hostId, ready, key }) {
  const asked = (players ?? []).filter((p) => p.id !== hostId && statuses?.[p.id] === 'active');
  const waiting = asked.filter((p) => ready?.[p.id] !== String(key));
  return { total: asked.length, ready: asked.length - waiting.length, waiting: waiting.map((p) => p.name) };
}

/**
 * The ids in `ids` who are not ready on `key`: for a screen with no host to
 * press Next, which moves on by itself when this is empty (AniGuess's reveal,
 * where the host may be the one player who cannot look).
 */
export function notReady(ids, ready, key) {
  return ids.filter((id) => ready?.[id] !== String(key));
}

/** That count as the host's line, or '' with nobody to wait for. */
export function readyLine({ total, ready, waiting }) {
  if (!total) return '';
  if (!waiting.length) return total === 1 ? 'They’re ready.' : 'Everyone’s ready.';
  const who = waiting.length <= 2 ? waiting.join(' and ') : `${waiting.length} players`;
  return `${ready} of ${total} ready. Waiting for ${who}.`;
}
