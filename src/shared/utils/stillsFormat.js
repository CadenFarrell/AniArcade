// The stills pack's shape: episode frames for AniFrame, one small file per show
// plus one index of every show that has any. Pure and Node-safe — the generator
// (generateStills.js) writes through it and the game (aniframe/services/
// stillsPack.js) reads through it, so the two cannot disagree on what a file
// means. Explicit `.js` extensions for the same reason facts.js carries them:
// plain Node imports this module, and it does no extensionless resolution.
//
// Where the frames come from: Kitsu's episode thumbnails and AniList's
// `streamingEpisodes` (Crunchyroll's CDN, 640×360, 35–90 KB); generateStills.js
// says which when. The images are never copied here — the pack holds links, and
// a player's browser loads the frame as a plain <img>, exactly as every
// portrait in the arcade loads from AniList's.
//
// WHY ONE FILE A SHOW and not one pack: a frame link is a 32-digit hash, which
// does not compress, and a thousand shows of them came to well over a megabyte.
// A game shows ten frames, so it downloads the index (titles and stats, which
// the deal needs for every show) and then only the ten files it dealt.
import { EPISODE_TITLE_PATTERN } from './facts.js';

// Stored paths drop these prefixes, the way castPackFormat.js drops AniList's
// portrait prefix: every link in the pack starts with one of them, so writing
// it a few thousand times is the whole size of the file for nothing. A link
// that does NOT start with its prefix is stored whole (it starts "http"), so another site's (Kitsu's)
// costs size, never correctness.
export const STILL_PREFIX = 'https://img1.ak.crunchyroll.com/i/';
export const COVER_PREFIX = 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/';

const compact = (url, prefix) => (typeof url === 'string' && url.startsWith(prefix) ? url.slice(prefix.length) : url);
const expand = (path, prefix) => {
  if (typeof path !== 'string' || !path) return null;
  return /^https?:\/\//.test(path) ? path : `${prefix}${path}`;
};

export const compactStill = (url) => compact(url, STILL_PREFIX);
export const expandStill = (path) => expand(path, STILL_PREFIX);
export const compactCover = (url) => compact(url, COVER_PREFIX);
export const expandCover = (path) => expand(path, COVER_PREFIX);

// Frames kept per season. A dozen is plenty of variety for one show over
// many games (the deal steers away from frames already shown), and the
// number is what sets a show file's size.
export const STILLS_PER_GROUP = 12;
// And per show, so a ten-season show's file stays a couple of KB.
export const STILLS_PER_SHOW = 60;

// The spoiler guard: a season's last episodes are where its ending is, so a
// frame from one can give away the ending to a player who has not watched it —
// and the "Any popular show" pool deals shows nobody at the table has seen.
// Only on a season long enough that dropping two still leaves most of it.
export const SKIP_LAST_EPISODES = 2;
const SKIP_MIN_EPISODES = 6;

/**
 * One media's `streamingEpisodes` → up to `max` stills `[n, title, path]`, by
 * episode number, spread across the season (first, last-allowed and evenly
 * between, like facts.js's episodeTitlesFrom).
 *
 * An entry whose title does not parse as "Episode N - Title" keeps n = 0 and no
 * title: the frame is still a frame of the show, which is all the game asks,
 * and the reveal simply has no episode line for it. Two sites listing one
 * episode count once (by number), as do two entries sharing one image.
 */
export function stillsFrom(streamingEpisodes, { max = STILLS_PER_GROUP, skipLast = SKIP_LAST_EPISODES } = {}) {
  const seen = new Set();
  const byNumber = new Map();
  const unnumbered = [];
  for (const e of Array.isArray(streamingEpisodes) ? streamingEpisodes : []) {
    const url = typeof e?.thumbnail === 'string' ? e.thumbnail.trim() : '';
    if (!/^https?:\/\//.test(url) || seen.has(url)) continue;
    seen.add(url);
    const m = typeof e?.title === 'string' ? EPISODE_TITLE_PATTERN.exec(e.title.trim()) : null;
    const n = m ? Number(m[1]) : 0;
    const title = m ? m[2].trim() : '';
    if (n > 0) {
      if (!byNumber.has(n)) byNumber.set(n, [n, /^\d+$/.test(title) ? '' : title, compactStill(url)]);
    } else {
      unnumbered.push([0, '', compactStill(url)]);
    }
  }
  let all = [...byNumber.values()].sort((a, b) => a[0] - b[0]);
  if (all.length >= SKIP_MIN_EPISODES && skipLast > 0) {
    const lastN = all[all.length - 1][0];
    all = all.filter(([n]) => n <= lastN - skipLast);
  }
  // Unnumbered frames only when nothing numbered exists: their place in the
  // season is unknown, so the spoiler guard cannot vouch for them.
  if (!all.length) all = unnumbered;
  return spread(all, max);
}

// Up to `max` items: the first, the last, and evenly between.
export function spread(items, max) {
  if (items.length <= max) return items;
  const last = items.length - 1;
  const picks = new Set();
  for (let k = 0; k < max; k++) picks.add(Math.round((k * last) / (max - 1)));
  return [...picks].sort((a, b) => a - b).map((i) => items[i]);
}

// ── The index ─────────────────────────────────────────────────────────────
//
// { version, shows: { [key]: [file, title, alt, year, popularity, rank, cover] },
//   aliases: { [memberKey]: key } }
//
// An array per show rather than an object: the index is the one file every
// game downloads whole, and eight hundred repetitions of seven field names were
// a third of it. `key` is franchiseTitleKey of the franchise's canonical title,
// the same fold a profile and the fact pack key on, so "is this show from my
// list in the pack" is a lookup. `file` is the franchise's AniList id (a key
// holds spaces and any script, which are no file name). `alt` is the romaji
// title when it differs from `title` (English first, like toListEntry), because
// the title matcher accepts either. Missing numbers are null, never 0: a show
// AniList has no popularity for is unknown, not unpopular.

export function encodeShow({ file, title, alt, year, popularity, rank, cover }) {
  return [file, title, alt && alt.toLowerCase() !== title.toLowerCase() ? alt : null, year ?? null, popularity ?? null, rank ?? null, compactCover(cover) || null];
}

const num = (v) => (Number.isFinite(v) ? v : null);

/** A stored index → `{ shows: Map<key, show>, aliases: Map<key, key> }`, dropping anything malformed. */
export function decodeIndex(raw) {
  const shows = new Map();
  for (const [key, row] of Object.entries(raw?.shows ?? {})) {
    if (!Array.isArray(row) || !key) continue;
    const [file, title, alt, year, popularity, rank, cover] = row;
    if ((typeof file !== 'number' && typeof file !== 'string') || typeof title !== 'string' || !title) continue;
    shows.set(key, {
      key,
      file: String(file),
      title,
      alt: typeof alt === 'string' && alt ? alt : null,
      year: num(year),
      popularity: num(popularity),
      rank: num(rank),
      cover: expandCover(cover),
    });
  }
  const aliases = new Map();
  for (const [from, to] of Object.entries(raw?.aliases ?? {})) {
    if (typeof to === 'string' && shows.has(to) && !shows.has(from)) aliases.set(from, to);
  }
  return { shows, aliases };
}

/** The pack's entry for a franchise key, through its aliases, or null. */
export function showFor(index, key) {
  if (!index || typeof key !== 'string' || !key) return null;
  return index.shows.get(key) ?? index.shows.get(index.aliases.get(key)) ?? null;
}

// ── A show's file ─────────────────────────────────────────────────────────
//
// { f: [[n, title, path, season], …], l: [[n, title, path, season], …] }
//
// `f` is the franchise's first season (its canonical member, as an import
// groups it), `l` every later season's frames together. The game deals from
// both (Caden, 2026-12-26). They stay two lists because a tab still open on an
// app from before that reads them as two. `season` is seasonNumber.js's, left
// off where it could not say; an older app ignores it, and a file from before
// it existed reads as "unknown".

const decodeStill = (row) => {
  if (!Array.isArray(row)) return null;
  const [n, title, path, season] = row;
  const url = expandStill(path);
  if (!url) return null;
  return { n: Number.isInteger(n) && n > 0 ? n : null, title: typeof title === 'string' && title ? title : null, season: Number.isInteger(season) && season > 0 ? season : null, url };
};

/** A stored show file → `{ first: Still[], later: Still[] }`. */
export function decodeShowFile(raw) {
  const list = (rows) => (Array.isArray(rows) ? rows.map(decodeStill).filter(Boolean) : []);
  return { first: list(raw?.f), later: list(raw?.l) };
}

/** One frame as a file stores it, with its season where that is known. */
export const withSeason = (still, season) => (season ? [...still.slice(0, 3), season] : still);

/**
 * The frames a deal may choose from: every season's. `numbered` (the season
 * setting is on) keeps to frames whose season is known, unless the show has none.
 */
export function stillsToDeal(file, { numbered = false } = {}) {
  if (!file) return [];
  const all = [...file.first, ...file.later];
  const known = numbered ? all.filter((s) => s.season != null) : [];
  return known.length ? known : all;
}
