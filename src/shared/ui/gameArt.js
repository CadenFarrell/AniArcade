// The print behind each game's screens (Backdrop.jsx), by game id: the file and
// where to hold it. Every game has one, matched to what the game IS — the
// prologue-reader for the quiz, sumo wrestlers and their judge for the ranking,
// a cat demon in an old woman's skin for the one about finding the fake — and
// gameArt.test.js fails a registered game without one.
//
// `focus` is the object-position on a wide screen, where the print is cropped to
// a tall strip beside the content column: aim it at the part worth seeing (a
// face), because the rest is cut. A phone shows the whole sheet behind the
// column and uses the same point. `sun` is where the disc sits, [left, top] of
// the strip: over open paper where the print has some, since a disc over a face
// is a dark face.
//
// This file is in the hub's startup bundle, so it holds nothing but that. Who
// made each print, and the licence, is gameArtCredits.js, which only the
// Credits dialog loads.
const at = (id, focus, sun = ['50%', '12%']) => ({ src: `/art/games/${id}-v1.webp`, focus, sun });

// -v1 because firebase.json serves /art/games/ immutable for a year, as it does
// the music: a re-crop or a different print ships under a NEW name, or a device
// holding the old file keeps it.
export const GAME_ART = {
  aniguess: at('aniguess', '88% 30%', ['60%', '10%']),
  anitune: at('anitune', '26% 40%', ['66%', '56%']),
  anirank: at('anirank', '50% 50%', ['64%', '42%']),
  anifake: at('anifake', '80% 50%', ['60%', '40%']),
  aniwave: at('aniwave', '86% 50%', ['50%', '54%']),
  anitag: at('anitag', '70% 50%', ['88%', '30%']),
  aniquiz: at('aniquiz', '55% 40%', ['55%', '44%']),
  aniturf: at('aniturf', '14% 50%', ['60%', '10%']),
  anipeek: at('anipeek', '62% 50%', ['56%', '66%']),
  aniout: at('aniout', '40% 50%', ['60%', '34%']),
  aniname: at('aniname', '44% 40%', ['60%', '10%']),
  anichain: at('anichain', '62% 50%', ['60%', '10%']),
  anidraft: at('anidraft', '45% 60%', ['60%', '10%']),
  aniframe: at('aniframe', '60% 60%', ['60%', '14%']),
  anisketch: at('anisketch', '88% 50%', ['60%', '14%']),
  anidodge: at('anidodge', '45% 40%', ['60%', '10%']),
};
