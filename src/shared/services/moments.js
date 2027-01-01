// What the animations' sounds need to know about each other. No React, and never imported by the
// hub's startup code.

// A SCREEN YOU CAME BACK TO IS NOT NEWS. Resuming a saved game or rejoining a room can land
// straight on a pass-the-device card or the final results, and their sounds would announce something
// that happened a while ago. Whoever brings you back calls `arrive` just before that first screen
// mounts, and the screen asks `isArriving` as it does. It lasts only until the next task.
let arriving = false;

export function arrive() {
  arriving = true;
  setTimeout(() => { arriving = false; }, 0);
}
export const isArriving = () => arriving;

// THE UNLOCK CHIME WAITS FOR THE WIN JINGLE (Caden, 2026-12-31). Only the chime: its card lands
// when it always did.
export const WIN_AT_MS = 150; // clear of the stamp's thud
const WIN_MS = 1410; // win.mp3
const GAP_MS = 150;
let jingleOver = 0;

/** Returns how to forget it, for when its screen closes. */
export function jingleStarts() {
  jingleOver = Date.now() + WIN_AT_MS + WIN_MS + GAP_MS;
  return () => { jingleOver = 0; };
}
export const jingleLeft = () => Math.max(0, jingleOver - Date.now());
