import { useEffect, useLayoutEffect, useRef } from 'react';

// What the browser's back button (and a phone's back swipe) does here: it presses whatever way
// back is already on the screen. Each of those registers itself with this hook, and
// services/browserBack.js runs the top one. Nothing registered means back leaves the site.
//
// The highest level wins, and the newest within a level. ASK is above STEP because some
// mid-round back buttons ("← Quit game") do not ask first, and a stray swipe would end the game.
// SAFE is for a step that loses nothing even mid-game or in a room.
//
// Only this file is in the startup bundle, so it stays small.
export const BACK = { HOME: 1, STEP: 2, ASK: 3, SAFE: 4, DIALOG: 5 };

// For a dialog that back must not close: it takes the press and does nothing.
export const swallow = () => {};

export const backStack = [];

/** `handler` null registers nothing. */
export function useBrowserBack(handler, level) {
  const latest = useRef(handler);
  useLayoutEffect(() => { latest.current = handler; });
  const on = Boolean(handler);
  useEffect(() => {
    if (!on) return undefined;
    const entry = { level, run: () => latest.current?.() };
    backStack.push(entry);
    backStack.changed?.();
    return () => {
      backStack.splice(backStack.indexOf(entry), 1);
      backStack.changed?.();
    };
  }, [on, level]);
}
