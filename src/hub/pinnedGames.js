// Which games this device has pinned to the front of the hub's board.
//
// Pinning, not free rearranging, was a decision (2026-12-08, with Caden): the
// menu's order is curated — the games that matter most come first, which is
// what a newcomer handed the phone should meet — and a drag-to-reorder board
// fights a phone's scroll, needs a keyboard path of its own and leaves every
// new game needing a slot in everyone's saved order. A pin is one tap, and the
// curated order survives under it: pinned games come first IN MENU ORDER, then
// the rest in menu order, so a new game simply arrives unpinned in its place.
//
// Per DEVICE, not per profile, because the board is a shared one at a game
// night: whoever holds the phone sees the same front row.
//
// One key holding a list of ids, like howToSeen.js. localStorage, guarded: a
// browser that throws on storage shows the plain menu order rather than
// crashing the hub. Not in PRESERVED_KEYS — a crash reset clearing pins costs
// a tap a game to redo.
export const PINS_KEY = 'aniarcade_pinned_games';

export function readPinnedGames() {
  try {
    const list = JSON.parse(localStorage.getItem(PINS_KEY) || '[]');
    return Array.isArray(list) ? [...new Set(list.filter((id) => typeof id === 'string' && id))] : [];
  } catch {
    return [];
  }
}

export function writePinnedGames(ids) {
  try {
    localStorage.setItem(PINS_KEY, JSON.stringify(ids));
  } catch {
    // The pin holds for this visit and is simply gone next time.
  }
}

// The list with `id` added, or taken out if it was there.
export function togglePinned(ids, id) {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

// The board's order: pinned games first, then the rest, each half in the
// registry's own order — so the order pins were TAPPED in never matters, and a
// stored id for a game this build no longer has pins nothing.
export function pinnedFirst(games, ids) {
  const pinned = new Set(ids);
  return [...games.filter((g) => pinned.has(g.id)), ...games.filter((g) => !pinned.has(g.id))];
}
