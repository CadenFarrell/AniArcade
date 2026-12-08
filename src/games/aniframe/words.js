import { TUNE_WORDS } from '../../shared/showGuess/words';

// What the shared round screens say about AniFrame's prompt (see
// shared/showGuess/words.js): a frame you look at, not a clip you hear.
export const FRAME_WORDS = {
  ...TUNE_WORDS,
  missLine: "Miss it and you're out for this frame — it keeps widening for everyone else.",
  outLabel: "You're out for this frame",
  waitToStart: 'Wait for the frame to load…',
  gather: 'Pass the device round — each of you gets the frame from its tightest crop, in private.',
  waitOnline: 'Wait for the frame — you’ll get to guess.',
  keepGoing: '← Keep looking',
};
