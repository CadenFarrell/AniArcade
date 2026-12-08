// The few lines a "name the show" round screen says about its PROMPT — the only
// thing the shared screens in this folder do not know. AniTune plays a clip, so
// you listen and are out "for this song"; AniFrame shows a frame, so you look
// and are out "for this frame". Everything else on those screens (the buzz
// pads, the pass-the-device strip, the reveal's rows) reads the same in both.
//
// Each screen takes a `words` prop and falls back to AniTune's, which is what
// the screens said before they were shared. The playtest bots press none of
// these lines (they press buttons, whose words are fixed in the screens), but a
// player who knows one game should read the other the same way.
export const TUNE_WORDS = {
  // Under the guess box once you have buzzed.
  missLine: "Miss it and you're out for this song — the clip picks back up for everyone else.",
  // The online buzz button once you have missed.
  outLabel: "You're out for this song",
  // Race, before anything can be buzzed.
  waitToStart: 'Wait for the clip to start…',
  // Pass the device, before the first hand-over.
  gather: "Everyone listen — you'll each get to answer.",
  // Online everyone-guesses, before the window opens.
  waitOnline: "Listen for the clip — you'll get to guess.",
  // Shout-it race: backing out of "who said it first?".
  keepGoing: '← Keep listening',
};
