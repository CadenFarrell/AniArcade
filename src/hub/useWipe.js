import { useCallback, useEffect, useRef, useState } from 'react';

// The change of scene between the title, the hub and a game: the lights go down, the screen
// swaps in the dark, the lights come up. `wipe(swap, scene)` starts it and runs `swap` (the state
// change that replaces the screen) while it is fully dark, so nobody sees one become the other.
//
// It was a slab of pink sweeping across until 2026-12-31, the same for everything. `scene` is what
// makes each one its own: `{ kind: 'open' | 'close', game, character }` has the tapped tile
// fly into the game's sign, or the sign back into its tile (SceneGhost.jsx), and `{ kind: 'enter' }`
// walks in off the start screen, which takes a little longer. With none it is only the lights.
//
// TIMERS, NOT `animationend`. jsdom never fires animation events, so a swap
// hung on one would never happen in a component test; and a backgrounded tab
// can freeze CSS animations outright, which would strand a real player on the
// old screen. A timer fires either way.
//
// Reduced motion swaps at once with no overlay at all.
const TIMING = { enter: { swapMs: 400, totalMs: 760 } };
export const USUAL = { swapMs: 230, totalMs: 660 };

function prefersReducedMotion() {
  try {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  } catch {
    return false;
  }
}

export function useWipe() {
  // The one on screen: `{ id, scene, swapMs, totalMs }`. An id, so the overlay can be keyed on it
  // and a second wipe restarts the animation instead of inheriting the first one's frame.
  const [wiping, setWiping] = useState(null);
  const count = useRef(0);
  // A press during a wipe is ignored: two quick taps on two tiles would
  // otherwise queue two swaps and open whichever landed last.
  const busy = useRef(false);
  const timers = useRef([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Returns whether the swap was taken: a caller that must not be dropped (a
  // device following its table into the next game) runs it itself when not.
  const wipe = useCallback((swap, scene = null) => {
    if (busy.current) return false;
    if (prefersReducedMotion()) {
      swap();
      return true;
    }
    busy.current = true;
    const { swapMs, totalMs } = TIMING[scene?.kind] ?? USUAL;
    count.current += 1;
    setWiping({ id: count.current, scene, swapMs, totalMs });
    timers.current.push(
      setTimeout(swap, swapMs),
      setTimeout(() => {
        busy.current = false;
        setWiping(null);
      }, totalMs),
    );
    return true;
  }, []);

  return { wipe, wiping };
}
