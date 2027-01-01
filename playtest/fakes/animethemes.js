// A canned AnimeThemes GraphQL API, so AniTune can be played by bots with no
// network.
//
// Answers the three queries animethemesClient.js posts (told apart by their
// operation names), in the GraphQL shapes the real API sends:
//
//   query Search { search(search: $q) }  → { search: { anime: { data: [{ slug, title: { romaji }, format, year }] } } }
//   query ByAniList { filterAnimeByExternalSite } → []  (fixture ids are not
//                                          AniList's, so the AniList batch always
//                                          misses and the title search does the
//                                          work — the hand-entered path)
//   query Slugs { s0: anime(slug: $s0) … } → { s0: { slug, title, themes: [...] }, … }
//
// Shared by both layers: the jsdom runner's fetch stub calls
// `respondAnimeThemes(url, init)`, and Playwright's page.route calls
// `animethemesJson(url, postData)` and fulfils with it. The audio links point
// at AUDIO_HOST, which jsdom's media stub never loads and the browser layer
// routes to a silent WAV.
//
// Deterministic by title, not random: the same show always resolves the same
// way, so a seed replays. A few titles are deliberately broken — one in eleven
// has no search hit, one in nine has no themes — because "some of your shows
// have no music" is a real setup-screen state the bots should pass through.

export const API_HOST = 'graphql.animethemes.moe';
export const AUDIO_HOST = 'a.animethemes.moe';

export const isAnimeThemes = (url) => url.includes(API_HOST);
export const isThemeAudio = (url) => url.includes(AUDIO_HOST);

const hash = (s) => [...s].reduce((h, ch) => (Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0), 2166136261);
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'untitled';
// slugs round-trip back to a display name for the slug list route.
const nameFor = new Map();

function theme(slug, type, sequence, i) {
  return {
    slug: `${type}${sequence}`,
    type,
    sequence,
    song: {
      title: { romaji: `${type === 'OP' ? 'Opening' : 'Ending'} ${sequence} of ${slug}` },
      staff: i % 3 ? [{ role: 'Performance', artist: { name: { main: `Band ${hash(slug) % 97}` } } }] : [],
    },
    entries: [{
      version: 1,
      videos: { nodes: [{ audio: { link: `https://${AUDIO_HOST}/${slug}-${type}${sequence}.ogg` } }] },
    }],
  };
}

function animeRecord(slug) {
  const h = hash(slug);
  const themes = h % 9 === 0 ? [] : [
    theme(slug, 'OP', 1, h), theme(slug, 'ED', 1, h + 1),
    ...(h % 2 ? [theme(slug, 'OP', 2, h + 2)] : []),
  ];
  return { slug, title: { romaji: nameFor.get(slug) ?? slug }, format: 'TV', year: 2000 + (h % 24), themes };
}

/**
 * The `data` the API would answer a posted query with, or null for a request
 * this fake does not know. `body` is the POST body (a JSON string, or the
 * parsed object).
 */
export function animethemesGraphql(body) {
  const { query = '', variables = {} } = typeof body === 'string' ? JSON.parse(body || '{}') : (body ?? {});
  const op = /query\s+(\w+)/.exec(query)?.[1];
  if (op === 'Search') {
    const q = variables.q ?? '';
    if (hash(q) % 11 === 0) return { search: { anime: { data: [] } } };
    const slug = slugify(q);
    nameFor.set(slug, q);
    return {
      search: {
        anime: { data: [
          // A decoy ranked first, the way the real API puts a spin-off ahead of
          // the series — scoreCandidate is meant to see past it.
          { slug: `${slug}_movie`, title: { romaji: `${q} Movie` }, format: 'MOVIE', year: 2010 },
          { slug, title: { romaji: q }, format: 'TV', year: 2000 + (hash(q) % 24) },
        ] },
      },
    };
  }
  if (op === 'ByAniList') return { filterAnimeByExternalSite: [] };
  if (op === 'Slugs') {
    return Object.fromEntries(Object.entries(variables).map(([alias, slug]) => [alias, animeRecord(slug)]));
  }
  return null;
}

// The whole response body, as the browser layer fulfils it.
export function animethemesJson(_url, body) {
  const data = animethemesGraphql(body);
  return data ? { data } : null;
}

export function respondAnimeThemes(url, init = {}) {
  const json = animethemesJson(url, init.body);
  return json
    ? new Response(JSON.stringify(json), { status: 200, headers: { 'content-type': 'application/json', 'x-ratelimit-limit': '600' } })
    : new Response(JSON.stringify({ errors: [{ message: 'unknown query' }] }), { status: 200 });
}
