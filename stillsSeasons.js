// Hand corrections to the season numbers generateStills.js works out from
// titles and air dates (src/shared/utils/seasonNumber.js): AniList media id ->
// the season fans and streaming sites call it, or null for "no fair number".
// Later seasons count on from a corrected one, so usually one entry fixes the
// rest of a show. The generator prints every show with several seasons; read
// that list after a run and correct it here.
export const STILLS_SEASONS = {
  // Demon Slayer: Mugen Train and Entertainment District are one season.
  142329: 2,
  // Tokyo Ghoul:re 2 is the second half of the third.
  102351: 3,
  // Sword Art Online: Gun Gale is a spin-off, and sites split over whether War
  // of Underworld is season 3 or 4.
  100183: null,
  100182: 3,
  108759: null,
  114308: null,
  // Kaguya-sama: The First Kiss is a film cut into episodes.
  151384: null,
  // Konosuba: Explosion is a spin-off.
  150075: null,
  136804: 3,
  // JoJo: Battle in Egypt is season 2's second half. Stone Ocean went straight
  // to streaming, which the rule does not count.
  20799: 2,
  131942: 5,
  146722: 5,
  // The Slime Diaries, Sword Oratoria, Railgun, Handa-kun, Sinbad: spin-offs.
  116741: null,
  21676: null,
  6213: null,
  16049: null,
  21626: null,
  21394: null,
  // Food Wars: the train arc is the third season's second half.
  100773: 3,
  // Danganronpa 3 and Higurashi Gou are shows of their own.
  21825: null,
  114446: null,
  // Fate and Monogatari: a franchise of separate shows, numbered by nobody.
  356: null,
  10087: null,
  11741: null,
  19603: null,
  20792: null,
  5081: null,
  11597: null,
  15689: null,
  17074: null,
  20593: null,
  20918: null,
  21262: null,
  21745: null,
};
