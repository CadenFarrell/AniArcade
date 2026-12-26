import { TUNE_WORDS } from '../../shared/showGuess/words';

// What the shared round screens say about AniFrame's prompt (see
// shared/showGuess/words.js): a frame you look at, not a clip you hear.
export const FRAME_WORDS = {
  ...TUNE_WORDS,
  missLine: "Get it wrong and you’re out for this frame. Everyone else keeps going.",
  outLabel: "You're out for this frame",
  waitToStart: 'Wait for the frame to load…',
  gather: 'Pass the device round. Each player sees the frame in private.',
  waitOnline: 'Wait for the frame. You’ll get to guess.',
  keepGoing: '← Keep looking',
};
