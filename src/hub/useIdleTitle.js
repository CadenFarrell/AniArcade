import { useEffect, useRef } from 'react';
import { AWAY_MS, markTitleSeen } from './titleSeen';

const TICK_MS = 60_000;
const TOUCHES = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'scroll'];

// Brings the start screen back after 30 minutes without a touch (titleSeen.js).
//
// `seen` is "past the start screen", and `allowed` is "on the plain menu": a game, a lobby or an
// open list is never covered, however long somebody watches it without touching the screen.
//
// Three ways it notices, because no one of them covers every return: the tab coming back into
// view, a clock for a tab left showing on a desk, and the first touch itself, which can beat both
// after a laptop wakes up. That touch is why the check comes before the time is moved on. A tap's
// pointerdown takes the board away before its click, so it never opens a game as well.
export function useIdleTitle({ seen, allowed, onAway }) {
  const last = useRef(0);
  const latest = useRef({});
  useEffect(() => { latest.current = { seen, allowed, onAway }; });

  useEffect(() => {
    last.current = Date.now();
    const check = () => {
      if (document.visibilityState === 'hidden' || Date.now() - last.current < AWAY_MS) return;
      if (!latest.current.seen || !latest.current.allowed) return;
      last.current = Date.now();
      latest.current.onAway();
    };
    const touched = () => {
      check();
      last.current = Date.now();
    };
    // Kept for a refresh, or a phone that drops the tab. Not from the start screen itself, which
    // a refresh should show again.
    const leaving = () => { if (latest.current.seen) markTitleSeen(last.current); };
    const onVisibility = () => (document.visibilityState === 'hidden' ? leaving() : check());

    const passive = { passive: true, capture: true };
    TOUCHES.forEach((type) => window.addEventListener(type, touched, passive));
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', leaving);
    const timer = setInterval(check, TICK_MS);
    return () => {
      TOUCHES.forEach((type) => window.removeEventListener(type, touched, passive));
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', leaving);
      clearInterval(timer);
    };
  }, []);
}
