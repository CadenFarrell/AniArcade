import { readSurprise, writeSurprise } from './surprise';
import { playSound } from '../shared/services/sound';
import { prefersStill } from '../shared/utils/motion';

// The pick behind "Surprise me" and the light that hops to it. Loaded with the hub's other
// on-demand pieces; useSurprise.js starts it and can call it off.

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

const tileOf = (id) => document.querySelector(`[data-tile="${id}"]`);
const onScreen = (id) => {
  const box = tileOf(id)?.getBoundingClientRect();
  return Boolean(box) && box.bottom > 0 && box.top < window.innerHeight;
};

/**
 * Picks a game for `players`, hops the light over the board and stops on it, then `onPick`s it.
 * Returns the timers, for calling it off. Timers, not animation events, for useWipe.js's reasons,
 * and a hidden tab or reduced motion goes straight to the game.
 */
export function runSurprise({ games, players, setLit, onLand, onPick }) {
  const timers = [];
  const pick = pickSurprise(games, { players, last: readSurprise().last });
  if (!pick) return timers;
  writeSurprise({ players, last: pick.id });
  if (prefersStill()) {
    onPick(pick.id);
    return timers;
  }
  // Only over tiles that can be seen: a phone shows a third of the board, and a light
  // hopping below the fold is a button that did nothing. The pick itself is scrolled to.
  const ids = gamesFor(games, players).map((g) => g.id);
  const seen = ids.filter(onScreen);
  const path = hopPath(seen.length > 1 ? seen : ids, pick.id);
  let at = 0;
  path.forEach((id, i) => {
    const last = i === path.length - 1;
    timers.push(setTimeout(() => {
      setLit(id);
      // Climbing as the light slows, and done well before the game opens (LAND_MS).
      if (last) playSound('tada');
      else playSound('hop', 0.8 + i * 0.075);
      if (!last) return;
      onLand(pick.id);
      tileOf(id)?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    }, at));
    at += last ? LAND_MS : HOPS_MS[i];
  });
  // The light stays on as the tile opens; the game opening is what puts it out.
  timers.push(setTimeout(() => onPick(pick.id), at));
  return timers;
}
