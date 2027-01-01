// How long the game's name is across the screen as a match begins (components/matchCall.js), for
// whatever opens on a clock. The card passes every press through, so nothing has to wait for it, but
// a clock or a song that started under it would take a second from whoever goes first.

export const CALL_MS = 1000;

// ONLINE the first clock of a game is set this much later, in the room, so every phone still has one
// deadline. Never wait for the card itself there: each phone finishes its own at a slightly different
// moment, and a phone with reduced motion has none. A little over the card, since it starts when the
// news reaches a phone. Only the first clock: later rounds have no card.
export const FIRST_CLOCK_MS = CALL_MS + 200;

// ON ONE DEVICE there is only this screen to ask, so what opens the match waits out what is left:
// 0 with no card up, which is every later round, a resumed game and reduced motion.
let over = 0;
export function callStarts() { over = Date.now() + CALL_MS; }
export const callLeft = () => Math.max(0, over - Date.now());
