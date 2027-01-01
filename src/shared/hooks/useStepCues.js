import { useEffect, useRef } from 'react';
import { playCue } from '../services/sound';
import { buzzForTurn } from '../services/settings';
import { prefersStill } from '../utils/motion';

/**
 * Sounds timed to a staged reveal's steps: `steps` is `[{ atMs, name }]`, read
 * when `key` changes and played once per key (useSoundCue's promise, for a
 * sequence). Steps still pending are dropped when the reveal is skipped, the
 * screen unmounts, or the tab is hidden — a sting that arrives after the picture
 * already finished, or from a tab nobody is looking at, is noise.
 *
 * A step's `hold()` is asked when it is due, for how many more ms to wait.
 *
 * Under reduced motion only the first step sounds, at once: the picture arrives
 * whole, and one cue is what an unstaged reveal would have played.
 */
export function useStepCues(steps, key, { skip = false } = {}) {
  const sounded = useRef(undefined);
  const timers = useRef([]);
  const stepsRef = useRef(steps);
  useEffect(() => { stepsRef.current = steps; });

  useEffect(() => {
    if (key == null || key === false || sounded.current === key) return;
    sounded.current = key;
    const all = stepsRef.current ?? [];
    const list = prefersStill() ? all.slice(0, 1).map((s) => ({ ...s, atMs: 0 })) : all;
    timers.current.forEach(clearTimeout);
    timers.current = list.map(({ atMs, name, hold }, i) => {
      const due = () => {
        const more = hold?.() ?? 0;
        if (more > 0) timers.current[i] = setTimeout(due, more);
        else if (typeof document === 'undefined' || !document.hidden) playCue(name);
      };
      return setTimeout(due, Math.max(0, atMs));
    });
  }, [key]);

  useEffect(() => {
    if (!skip) return;
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, [skip]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);
}

// useSoundCue (once per new non-null key, the same promise) for a sound that may have to wait for
// another one. `hold()` is asked as the key changes, for how many ms to wait (moments.js's
// answerLeft), and a held sound is dropped if the screen closes first. Unlike useStepCues it still
// plays in a background tab, where "your turn" matters most.
//
// Here and not in useSoundCue.js because the hub loads that file before its menu paints
// (ui/TimerBar.jsx), on a startup budget with nothing to spare, and only games hold a sound.
export function useHeldCue(name, key, hold) {
  const last = useRef(undefined);
  const waiting = useRef(null);
  const holdRef = useRef(hold);
  useEffect(() => { holdRef.current = hold; });
  useEffect(() => () => clearTimeout(waiting.current), []);
  useEffect(() => {
    if (key == null || key === false || last.current === key) return;
    last.current = key;
    clearTimeout(waiting.current);
    const ms = holdRef.current();
    const sound = () => {
      playCue(name);
      if (name === 'turn') buzzForTurn(); // as useSoundCue does
    };
    if (ms > 0) waiting.current = setTimeout(sound, ms);
    else sound();
  }, [name, key]);
}
