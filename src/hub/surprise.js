// "Surprise me": which game the hub picks when nobody can decide. This file is
// what the button (SurpriseMe.jsx) needs to ask, and the one localStorage key. The pick and its
// clock are surpriseRun.js, on demand, because the startup bundle has no room for them.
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
