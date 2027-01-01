// "Surprise me": which game the hub picks when nobody can decide. Pure but for the one
// localStorage key; the clock is useSurprise.js and the button SurpriseMe.jsx.
//
// It asks how many people there are first (settled with Caden, 2026-12-31): about a third of the
// games need three or more, so a pick from everything kept handing a pair a game they could
// not play. The counts are the descriptors' own, which are the one-device minimums.
//
// One key per DEVICE, like the pins beside it, and like them not in PRESERVED_KEYS.
export const SURPRISE_KEY = 'aniarcade_surprise';

/** What the row offers. The last is "4 or more": no game needs over four (surprise.test.js). */
export const GROUP_SIZES = [1, 2, 3, 4];

export function readSurprise() {
  try {
    const { players, last } = JSON.parse(localStorage.getItem(SURPRISE_KEY) || '{}') ?? {};
    return {
      players: GROUP_SIZES.includes(players) ? players : null,
      last: typeof last === 'string' ? last : null,
    };
  } catch {
    return { players: null, last: null };
  }
}

export function writeSurprise(value) {
  try {
    localStorage.setItem(SURPRISE_KEY, JSON.stringify(value));
  } catch {
    // Only the marked answer and "not the same one twice" are lost.
  }
}

/** The open games this many people can play. */
export const gamesFor = (games, players) => games.filter((g) => (
  g.available && g.players.min <= players && (!g.players.max || players <= g.players.max)
));

/** One of them, never `last` unless it is the only one. Null when nothing fits. */
export function pickSurprise(games, { players, last = null }, random = Math.random) {
  const fits = gamesFor(games, players);
  const fresh = fits.filter((g) => g.id !== last);
  const from = fresh.length ? fresh : fits;
  return from[Math.floor(random() * from.length)] ?? null;
}

// How long the light rests on each tile on its way, slowing down, and then on the one it
// picked: long enough there to read the title, and for a phone to scroll to it.
export const HOPS_MS = [60, 60, 70, 85, 100, 120, 150, 185, 230];
export const LAND_MS = 750;

/** The tiles the light crosses, ending on `pick`. Never the same one twice running. */
export function hopPath(ids, pick, random = Math.random) {
  const path = [pick];
  while (path.length <= HOPS_MS.length) {
    const from = ids.filter((id) => id !== path[0]);
    if (!from.length) break;
    path.unshift(from[Math.floor(random() * from.length)]);
  }
  return path;
}
