// The pictures behind the arcade: covers from the player's own list, for the
// wall that PosterWall draws (the title screen, the hub's banner, every game's
// Backdrop). Pure, so a plain .test.js covers it.
//
// The player's own covers, and never a stock banner, is the decision (settled
// with Caden, 2026-12-23): every player's arcade looks like theirs, nothing of a
// studio's ships with the app, and it is art the page already loads from
// AniList's CDN (.claude/rules/network.md). A profile imported before covers were
// kept has none, so its characters' portraits stand in.

// Under this many different pictures a wall is visibly the same few repeated, and
// PosterWall draws the arcade's own print instead.
export const MIN_POSTERS = 6;
// How many different pictures one wall loads. Each is a request, so this is the
// ceiling on what a new screen costs; the wall repeats them to fill itself.
export const WALL_POSTERS = 18;

const url = (v) => (typeof v === 'string' ? v.trim() : '');

/** Every picture a profile could hang, deduplicated: covers, else portraits. */
export function posterPool(profile) {
  const shows = Array.isArray(profile?.animeList) ? profile.animeList : [];
  const covers = [...new Set(shows.map((a) => url(a?.coverImageUrl)).filter(Boolean))];
  if (covers.length >= MIN_POSTERS) return covers;
  const faces = shows.flatMap((a) => (Array.isArray(a?.characters) ? a.characters : []))
    .map((c) => url(c?.imageUrl)).filter(Boolean);
  return [...new Set([...covers, ...faces])];
}

// FNV-1a: a spread-out number from a short string.
function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * The pictures for one wall. The same `seed` always hangs the same ones, so a game
 * keeps its wall from its cover through to its results, while two games on one list
 * look different. PosterWall's seed is the game's id plus HubScreen's draw number,
 * which is what makes the next visit's wall a new one. [] when there are too few to make a wall.
 */
export function hangPosters(pool, seed, count = WALL_POSTERS) {
  if (!Array.isArray(pool) || pool.length < MIN_POSTERS) return [];
  return pool
    .map((src) => [hash(`${seed}|${src}`), src])
    .sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : 1))
    .slice(0, count)
    .map(([, src]) => src);
}
