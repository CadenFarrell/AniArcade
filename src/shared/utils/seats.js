// A room's players list as the database holds it, and who sits where in it.
//
// Each player is written to a slot of their own, never as part of the whole
// list: a write to the list sends every player's anime list to every device
// again, which was four fifths of what a lobby downloaded (measured 2026-12-22,
// .claude/rules/online-rooms.md).
//
// The price is that the list can have a gap. AniGuess's Start replaces it with
// whoever was dealt in, and somebody taking slot 4 as it shrinks to three
// leaves slot 3 empty. The database hands a gappy list back as a sparse array,
// or as an object keyed by slot once it is mostly gaps.

/** The list with its gaps closed, in slot order. The same array when there are none. */
export function tidySeats(raw) {
  if (raw == null || typeof raw !== 'object') return [];
  // Index loop, not `every`: array methods skip a sparse array's holes.
  if (Array.isArray(raw)) {
    for (let i = 0; i < raw.length; i++) if (!raw[i]) return raw.filter(Boolean);
    return raw;
  }
  return Object.keys(raw).sort((a, b) => a - b).map((k) => raw[k]).filter(Boolean);
}

/**
 * Where a player goes: `{ slot, seated }`. Their own slot when they have one,
 * else the one after the last in use. Gaps are left alone, so that a list only
 * ever grows at the end and nobody's place in the order moves.
 *
 * Takes the RAW list. A slot number read off a tidied one is somebody else's.
 */
export function seatFor(raw, id) {
  let last = -1;
  for (const [key, player] of Object.entries(raw ?? {})) {
    if (!player) continue;
    const slot = Number(key);
    if (player.id === id) return { slot, seated: true };
    last = Math.max(last, slot);
  }
  return { slot: last + 1, seated: false };
}
