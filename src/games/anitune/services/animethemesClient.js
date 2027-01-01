// Low-level AnimeThemes.moe client for the browser, over its GRAPHQL API. No
// auth or API key — the whole API is public. Throttles from the
// x-ratelimit-limit header the API actually returns (90/min as of writing) and
// backs off on 429 and 5xx.
//
// **Why GraphQL, not the REST API this file used to call.** On 2026-11-29 every
// `api.animethemes.moe` REST route answered 503 (a Cloudflare page, every
// path, with or without a User-Agent) while `graphql.animethemes.moe` answered
// normally — and AniTune, which swallowed each failed batch, told a table with
// hundreds of shows "No playable songs found… had no themes on AnimeThemes".
// The GraphQL endpoint serves the same records (it is what animethemes.moe's
// own site reads), sends `Access-Control-Allow-Origin: *` on the preflight and
// on the POST, and takes a LIST of AniList ids in one field, so the batching
// below survived the move intact. Verified live that day: 25 ids in one query,
// 1.8s, 57 KB; nested lists are not paged (One Piece's 73 themes in one go).
//
// Every response is mapped back into the REST record shape the rest of AniTune
// was written against (`toRestAnime`), so matchAnime, resolveAnime, slimThemes
// and the pool builder could not tell the move happened — and the theme cache
// written by the REST build is the same shape as the one written now.
//
// Things learned the hard way, all verified against the live API:
//
//  1. The API bot-filters on User-Agent. A request with no UA (Node's built-in
//     fetch) gets a 403 HTML error page instead of JSON. Browsers send a real
//     UA, so this is a non-issue here — fetch() in the browser cannot set
//     User-Agent at all (a forbidden header) — but a Node caller must set one,
//     which is why factSources/animethemes.js does not share this module.
//
//  2. A GraphQL error is a 200 with an `errors` array (an unknown field, a bad
//     argument). With no `data` that is a failure like any other; with partial
//     data it is still a failure here, because a half-answered batch would read
//     as "these shows have no music".
//
//  3. The audio CDN (a.animethemes.moe) answers OPTIONS preflight with CORS
//     headers but omits them on the actual GET. Plain <audio src> playback and
//     Range seeking both work; fetch()/decodeAudioData/crossOrigin="anonymous"
//     do not. Do not try to pull audio bytes into JS without a proxy.
//
//  4. CORS hides `Retry-After` from the page, and Number(null) is 0 — the REST
//     build read every hidden header as "retry now", spent its four attempts in
//     about three seconds and gave up. headerNumber says null for a header that
//     is not there, exactly as anilistClient.js learned first.
const ENDPOINT = 'https://graphql.animethemes.moe/';
const FALLBACK_MIN_INTERVAL_MS = 750; // ~80 req/min, under the observed 90 limit
const MAX_ATTEMPTS = 4;

let nextSlotAt = 0;
let minIntervalMs = FALLBACK_MIN_INTERVAL_MS;

const abortError = () => new DOMException('Aborted', 'AbortError');

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(abortError()); return; }
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(abortError());
    }, { once: true });
  });
}

// Spaces request STARTS, not request lifetimes: each caller reserves the next
// free slot synchronously, before it awaits anything. That is what lets
// buildQuestions keep several batches in flight — a 25-show batch spends ~2s
// on the server, and waiting for each before starting the next tripled a cold
// deal — while the per-minute count stays where the limit wants it. The old
// form read a shared "last request" stamp and wrote it after the wait, so
// callers arriving together all saw the same stamp and fired at once.
async function throttle(signal) {
  const now = Date.now();
  const slot = Math.max(now, nextSlotAt);
  nextSlotAt = slot + minIntervalMs;
  const wait = slot - now;
  if (wait > 0) await sleep(wait, signal);
}

function headerNumber(res, name) {
  const raw = res.headers.get(name);
  if (raw == null || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function updateThrottleFromHeaders(res) {
  const limit = headerNumber(res, 'x-ratelimit-limit');
  if (limit != null && limit > 0) {
    minIntervalMs = Math.max(Math.ceil(60000 / limit) + 100, 300);
  }
}

/**
 * One GraphQL request, throttled and retried. Resolves to `data`; throws on a
 * network failure that outlasts its retries, a non-2xx, or any GraphQL error
 * (note 2). An AbortError passes straight through, so a cancelled deal stops.
 */
export async function graphqlRequest(query, variables = {}, { signal } = {}) {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    await throttle(signal);

    let res;
    try {
      res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables }),
        signal,
      });
    } catch (err) {
      if (err.name === 'AbortError') throw err;
      if (attempt === MAX_ATTEMPTS) throw new Error(`AnimeThemes request failed: ${err.message}`);
      await sleep(Math.min(1000 * 2 ** attempt, 30000), signal);
      continue;
    }

    updateThrottleFromHeaders(res);

    if (res.status === 429 || res.status >= 500) {
      if (attempt === MAX_ATTEMPTS) break;
      const retryAfterSec = headerNumber(res, 'Retry-After');
      const waitMs = retryAfterSec != null
        ? Math.min(retryAfterSec * 1000, 60000)
        : Math.min(1000 * 2 ** attempt, 30000);
      await sleep(waitMs, signal);
      continue;
    }

    // A 403 here is almost always the bot filter (see note 1 above) and the
    // body is HTML, so surface it as something recognisable rather than
    // letting res.json() throw a bare SyntaxError.
    if (res.status === 403) {
      throw new Error('AnimeThemes returned 403 (likely User-Agent bot filter)');
    }

    const json = await res.json().catch(() => null);
    if (!res.ok || !json) {
      throw new Error(`AnimeThemes error: HTTP ${res.status}`);
    }
    if (json.errors?.length || !json.data) {
      throw new Error(`AnimeThemes error: ${json.errors?.[0]?.message ?? 'no data'}`);
    }
    return json.data;
  }
  throw new Error('AnimeThemes request failed after retries');
}

// --- the query fragments -----------------------------------------------------
//
// Only what resolvedFromAniList, matchAnime, slimThemes and buildQuestionPool
// read — the GraphQL form of the REST build's sparse fieldsets, which cut a
// 50-show response from 343 KB to 111 KB. A field read anywhere downstream that
// is missing here comes back absent, silently, so add it here first, and map it
// in toRestAnime.
//
// Changing THEMES changes the shape of what buildQuestions caches, which is why
// that cache key carries a version; bump it alongside any change here.
const ANIME_FIELDS = 'slug title { romaji } format year';
const THEMES = `themes {
  type sequence slug
  song { title { romaji } staff { role artist { name { main } } } }
  entries { version videos { nodes { audio { link } } } }
}`;

// A song's credits cover its writers too, and a group sung by five of its members is listed five
// times. Only who PERFORMS it, once each, is an artist here.
const performers = (staff) => [...new Set((staff ?? [])
  .filter((s) => s?.role === 'Performance')
  .map((s) => s.artist?.name?.main)
  .filter(Boolean))];

// GraphQL enums are SCREAMING_CASE where REST sent "AniList" and "TV_SHORT"
// already matched. Only `site` differs among what is read.
const SITE_NAMES = { ANILIST: 'AniList' };

/**
 * A GraphQL anime record in the REST shape the rest of AniTune reads:
 * `name`, `media_format`, `resources[{ site, external_id }]`, and themes whose
 * `song.title` is a string, `song.artists` a list of `{ name }`, and entries'
 * `videos` a plain array. Exported for the tests, which pin that a recorded
 * GraphQL answer reaches slimThemes exactly as a REST one did.
 */
export function toRestAnime(anime) {
  if (!anime) return null;
  const out = {
    slug: anime.slug,
    name: anime.title?.romaji ?? anime.slug,
    media_format: anime.format ?? null,
    year: anime.year ?? null,
  };
  if (anime.resourcesV2) {
    out.resources = anime.resourcesV2.map((r) => ({
      site: SITE_NAMES[r?.site] ?? r?.site,
      external_id: r?.externalId,
    }));
  }
  if (anime.themes) {
    out.animethemes = anime.themes.map((t) => ({
      type: t?.type,
      slug: t?.slug,
      sequence: t?.sequence ?? null,
      song: t?.song
        ? {
          title: t.song.title?.romaji ?? null,
          artists: performers(t.song.staff).map((name) => ({ name })),
        }
        : null,
      animethemeentries: (t?.entries ?? []).map((e) => ({
        version: e?.version ?? 1,
        videos: (e?.videos?.nodes ?? []).map((v) => ({ audio: v?.audio ?? null })),
      })),
    }));
  }
  return out;
}

// Free-text search. The API does the English->romaji work ("Demon Slayer"
// finds "Kimetsu no Yaiba"), but its ordering is unreliable — see
// scoreCandidate in matchAnime.js.
const SEARCH_QUERY = `query Search($q: String!) {
  search(search: $q, first: 15, page: 1) { anime { data { ${ANIME_FIELDS} } } }
}`;

export async function searchAnime(query, { signal } = {}) {
  const data = await graphqlRequest(SEARCH_QUERY, { q: query }, { signal });
  return (data?.search?.anime?.data ?? []).map(toRestAnime).filter(Boolean);
}

// How many shows go in one request. Server time grows with the batch — the
// REST build measured 2.6s for 10 ids, 3.2s for 25, 7.7s for 50; GraphQL did 25
// in 1.8s — so 25 a request, with buildQuestions keeping several in flight
// (the throttle spaces their starts).
export const BATCH_SIZE = 25;

// AnimeThemes changes this API without notice: by 2026-12-31 it had renamed this field and every
// theme, credit and resource field, and AniTune found no songs at all. If that happens again, ask
// the API for its schema first (`{ __schema { types { name fields { name } } } }`).
const BY_ANILIST_QUERY = `query ByAniList($ids: [Int!]!) {
  filterAnimeByExternalSite(site: ANILIST, id: $ids) {
    ${ANIME_FIELDS}
    resourcesV2 { site externalId }
    ${THEMES}
  }
}`;

/**
 * Up to BATCH_SIZE shows by AniList media id, in ONE request: the match and its
 * themes together.
 *
 * Returns Map<anilistId, anime>. A record can carry several AniList resources (a
 * split cour), so it serves every requested id among them; an id that matched
 * nothing is simply absent. `resourcesV2` lists every site's ids, and a MAL id can
 * equal another show's AniList id, so only AniList's are checked below.
 */
export async function fetchAnimeByAniListIds(ids, { signal } = {}) {
  const wanted = new Set(ids.map(Number).filter(Number.isFinite));
  const byId = new Map();
  if (!wanted.size) return byId;
  const data = await graphqlRequest(BY_ANILIST_QUERY, { ids: [...wanted] }, { signal });
  for (const raw of data?.filterAnimeByExternalSite ?? []) {
    const anime = toRestAnime(raw);
    for (const r of anime?.resources ?? []) {
      if (r?.site !== 'AniList') continue;
      const id = Number(r.external_id);
      if (wanted.has(id) && !byId.has(id)) byId.set(id, anime);
    }
  }
  return byId;
}

/**
 * Up to BATCH_SIZE shows by AnimeThemes slug, with their themes, in one request
 * — for shows matched by title search, which have a slug but no AniList id.
 *
 * GraphQL has no slug-list filter (the anime `where` columns are id, titles,
 * format, season, year and dates), so it is one aliased `anime(slug:)` field per
 * slug in a single query: `s0: anime(slug: $s0) {...} s1: ...`. A slug that
 * matches nothing comes back null and is simply absent from the map.
 *
 * Returns Map<slug, anime>.
 */
export async function fetchAnimeBySlugs(slugs, { signal } = {}) {
  const bySlug = new Map();
  const unique = [...new Set(slugs)].filter(Boolean);
  if (!unique.length) return bySlug;
  const vars = Object.fromEntries(unique.map((s, i) => [`s${i}`, s]));
  const params = unique.map((_, i) => `$s${i}: String!`).join(', ');
  const fields = unique.map((_, i) => `s${i}: anime(slug: $s${i}) { ${ANIME_FIELDS} ${THEMES} }`).join('\n');
  const data = await graphqlRequest(`query Slugs(${params}) {\n${fields}\n}`, vars, { signal });
  for (const raw of Object.values(data ?? {})) {
    const anime = toRestAnime(raw);
    if (anime?.slug) bySlug.set(anime.slug, anime);
  }
  return bySlug;
}
