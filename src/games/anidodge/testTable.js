// A made-up table for the pure tests: forty shows spread over four genres,
// three decades, four studios, two formats and three sources, six characters
// each, three players holding overlapping halves. Big enough for a ladder to
// narrow four times; nothing in it is real.
const GENRES = ['Action', 'Comedy', 'Drama', 'Romance'];
const STUDIOS = ['Studio Alpha', 'Studio Beta', 'Studio Gamma', 'Studio Delta'];
const FORMATS = ['TV', 'TV', 'MOVIE'];
const SOURCES = ['MANGA', 'ORIGINAL', 'LIGHT_NOVEL'];

export const SHOW_TITLES = Array.from({ length: 40 }, (_, i) => `Show ${String.fromCharCode(65 + (i % 26))}${i >= 26 ? 'x' : ''} Story`);

const show = (i) => ({
  id: `s${i}`,
  title: SHOW_TITLES[i],
  studio: STUDIOS[i % 4],
  seasonYear: 1990 + ((i * 7) % 30),
  format: FORMATS[i % 3],
  source: SOURCES[i % 3],
  characters: Array.from({ length: 6 }, (_, c) => ({
    id: `c${i}-${c}`,
    name: `Hero${i} Clan${c}`,
    role: c < 2 ? 'MAIN' : 'SUPPORTING',
    gender: c % 2 ? 'Male' : 'Female',
    genres: [GENRES[i % 4], ...(i % 5 === 0 ? [GENRES[(i + 1) % 4]] : [])],
  })),
});

const range = (a, b) => Array.from({ length: b - a }, (_, i) => show(a + i));

export const PLAYERS = [
  { id: 'ann', name: 'Ann', animeList: range(0, 20) },
  { id: 'bo', name: 'Bo', animeList: range(10, 30) },
  { id: 'cy', name: 'Cy', animeList: range(20, 40) },
  { id: 'di', name: 'Di', animeList: range(5, 25) },
];
