import { useEffect, useRef, useState } from 'react';
import { HOPS_MS, LAND_MS, gamesFor, hopPath, pickSurprise, readSurprise, writeSurprise } from './surprise';
import { playSound } from '../shared/services/sound';
import { prefersStill } from '../shared/utils/motion';

const tileOf = (id) => document.querySelector(`[data-tile="${id}"]`);
const onScreen = (id) => {
  const box = tileOf(id)?.getBoundingClientRect();
  return Boolean(box) && box.bottom > 0 && box.top < window.innerHeight;
};

// The light that hops over the board and stops on a game, which then opens.
//
// `paused` is anything that covers or replaces the board. It calls a pick off for good: a game
// must not open from under a dialog the player went to instead. Timers, not animation events,
// for useWipe.js's reasons, and a hidden tab or reduced motion goes straight to the game.
export function useSurprise({ games, paused, onLand, onPick }) {
  const [lit, setLit] = useState(null);
  const timers = useRef([]);

  const stop = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setLit(null);
  };
  useEffect(() => (paused ? undefined : stop), [paused]);

  const start = (players) => {
    if (timers.current.length) return;
    const pick = pickSurprise(games, { players, last: readSurprise().last });
    if (!pick) return;
    writeSurprise({ players, last: pick.id });
    if (prefersStill()) {
      onPick(pick.id);
      return;
    }
    // Only over tiles that can be seen: a phone shows a third of the board, and a light
    // hopping below the fold is a button that did nothing. The pick itself is scrolled to.
    const ids = gamesFor(games, players).map((g) => g.id);
    const seen = ids.filter(onScreen);
    const path = hopPath(seen.length > 1 ? seen : ids, pick.id);
    let at = 0;
    path.forEach((id, i) => {
      const last = i === path.length - 1;
      timers.current.push(setTimeout(() => {
        setLit(id);
        playSound('tick');
        if (!last) return;
        onLand(pick.id);
        tileOf(id)?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
      }, at));
      at += last ? LAND_MS : HOPS_MS[i];
    });
    // The light stays on under the wipe; the game opening is what puts it out.
    timers.current.push(setTimeout(() => onPick(pick.id), at));
  };

  return { lit, start, stop };
}
