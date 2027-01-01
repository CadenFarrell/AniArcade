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

// The winner's takeover of the final results (Celebrate.jsx, Celebrate.css): how long it holds, and
// how long the winner takes to drop back into their own panel.
export const TAKEOVER_MS = 1800;
export const LAND_MS = 420;

// THE UNLOCK CHIME WAITS FOR THE WIN JINGLE (Caden, 2026-12-31), and for the takeover the card is
// under, whichever ends later. Only the chime: its card lands when it always did.
export const WIN_AT_MS = 150; // clear of the stamp's thud
const WIN_MS = 1410; // win.mp3
const GAP_MS = 150;
let jingleOver = 0;

/** Returns how to forget it, for when its screen closes. */
export function jingleStarts() {
  jingleOver = Date.now() + Math.max(WIN_AT_MS + WIN_MS, TAKEOVER_MS + LAND_MS) + GAP_MS;
  return () => { jingleOver = 0; };
}
export const jingleLeft = () => Math.max(0, jingleOver - Date.now());

// "YOUR TURN" WAITS FOR THE ANSWER YOU JUST GAVE (Caden, 2027-01-01). Pressing Yes or No sounds it,
// and with two players it also makes it your turn: the chime landed on top and a No came out bright.
const ANSWER_MS = 533; // wrong.mp3, the longer of the two
const ANSWER_GAP_MS = 500;
let answerOver = 0;

/** This device just pressed Yes or No. */
export function answerSounds() {
  answerOver = Date.now() + ANSWER_MS + ANSWER_GAP_MS;
}
export const answerLeft = () => Math.max(0, answerOver - Date.now());
