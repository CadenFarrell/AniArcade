import { useCallback, useEffect, useRef, useState } from 'react';
import { prefersStill } from '../shared/utils/motion';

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
//
// THE DARK LASTS AS LONG AS IT HAS TO. Building the next screen can hold the page up for a tenth of
// a second or more, and while the lights ran on one fixed total that came out of the flight: it
// stuttered and then rushed (Caden, 2027-01). So the lights come up (`upMs`) only once the new
// screen is built and painted: two timers in a row, since one set before the build is already due
// when it ends. The overlay is told by class and event, not state, which would draw the board again.
const SETTLE_MS = 32;
const TIMING = { enter: { swapMs: 1100, upMs: 450 } };
export const USUAL = { swapMs: 280, upMs: 640 };

export function useWipe() {
  // The one on screen: `{ scene, swapMs, upMs }`.
  const [wiping, setWiping] = useState(null);
  // A press during a wipe is ignored: two quick taps on two tiles would
  // otherwise queue two swaps and open whichever landed last.
  const busy = useRef(false);
  const timers = useRef([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Returns whether the swap was taken: a caller that must not be dropped (a
  // device following its table into the next game) runs it itself when not.
  const wipe = useCallback((swap, scene = null) => {
    if (busy.current) return false;
    if (prefersStill()) {
      swap();
      return true;
    }
    busy.current = true;
    const { swapMs, upMs } = TIMING[scene?.kind] ?? USUAL;
    setWiping({ scene, swapMs, upMs });
    const after = (ms, next) => timers.current.push(setTimeout(next, ms));
    after(swapMs, () => {
      swap();
      after(SETTLE_MS, () => after(SETTLE_MS, () => {
        const lights = document.querySelector('[data-wipe]');
        lights?.classList.add('lights-up');
        lights?.dispatchEvent(new Event('lightsup'));
        after(upMs, () => {
          busy.current = false;
          setWiping(null);
        });
      }));
    });
    return true;
  }, []);

  return { wipe, wiping };
}
