// Every sound but the hub's own clicks: what each plays at, from 0 to 1. Apart from sound.js, which
// is in the startup bundle and has no room for it: prefetchSounds adds these once the page is idle.
// Until then a name here is silence, like every other failure in that file.
//
// Where each file came from is in shared/ui/credits.js.
export default {
  // The games' sounds. Louder than the clicks on purpose: they are events in
  // the game, not acknowledgements of a press, and have to read as such from
  // across a table. All played through playCue, from state, not from a press.
  // Right and wrong, and so yes and no (AniGuess's answers, AniTag's rulings). Those had files of
  // their own until 2027-01-01, and "no" was a thud too low and short for a phone's speaker.
  correct: 0.6,
  wrong: 0.55,
  turn: 0.6, // online: it has just become YOUR go
  buzz: 0.6, // AniTune's race: somebody buzzed in
  tick: 0.35, // each of a countdown's last five seconds, and nothing else
  timeup: 0.6, // a countdown running out
  reveal: 0.55, // an answer coming out (AniWave's dial, AniFake's vote, AniRank's order)
  stamp: 0.65, // the results splash's stamp landing
  unlock: 0.6, // an achievement unlocking, a beat after that stamp

  // The animations' sounds (Caden picked each by ear, 2027-01-01). Quiet, and each goes with
  // something moving, so none plays where reduced motion keeps that still.
  win: 0.5, // the winner taking over the screen (Celebrate.jsx)
  ready: 0.45, // the game's name as a match begins (matchCall.js): one sound, low then high
  go: 0.5,
  lights: 0.5, // a tile tapped: the lights going off
  whoosh: 0.35, // ...and the tile flying to the sign (SceneGhost.jsx)
  home: 0.3, // the flight back to the menu: the same whoosh, shorter and backwards
  hum: 0.45, // a neon lamp coming on, under the walk in after Press start (Doorway.jsx)
  blip: 0.3, // the menu's tiles switching on after Press start (Doorway.jsx)
  flip: 0.45, // the pass-the-device card turning over (Handoff.jsx)
  ding: 0.4, // somebody joining the lobby (Lobby.jsx), you joining (RoomSetup.jsx), or somebody back (RoomShell.jsx)
  hop: 0.35, // Surprise me's light on its way, rising as it slows (surpriseRun.js)
  tada: 0.45, // ...and landing
};
