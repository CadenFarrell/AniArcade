// prepareQuestions against a canned AnimeThemes: how many requests a deal costs,
// what it caches, and the two API shapes that would fail silently if broken.
import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach, vi } from 'vitest';
import { popularEntries, popularSampleSize, prepareQuestions, slimThemes } from './buildQuestions';
import { decodeIndex } from '../../../shared/utils/stillsFormat';
import { loadStillsIndex } from '../../../shared/services/stillsPack';

// The popular pool's show list is a same-origin file; here it is a canned index.
vi.mock('../../../shared/services/stillsPack', () => ({ loadStillsIndex: vi.fn() }));

// Forty pack shows, AniList ids 1..40, years 1981..2020, popularity rising with the id.
const packIndex = decodeIndex({
  shows: Object.fromEntries(Array.from({ length: 40 }, (_, i) => [
    `pack show ${i + 1}`,
    [i + 1, `Pack Show ${i + 1}`, `Pakku ${i + 1}`, 1981 + i, (i + 1) * 1000, i + 1, null],
  ])),
});
import { toRestAnime } from './animethemesClient';
import { buildQuestionPool, pickAudioForTheme } from '../utils/questionPool';

// A Map-backed localStorage: the node environment has none, and storage.js
// swallows its absence, which would make every cache assertion vacuous.
function memoryStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(k, String(v)); },
    removeItem: (k) => { data.delete(k); },
    clear: () => data.clear(),
    key: (i) => [...data.keys()][i] ?? null,
    get length() { return data.size; },
    data,
  };
}

// A raw theme as the API sends it: two versions, the later one first, and a
// video carrying far more than AniTune reads — so the slim cache has something
// to drop and pickAudioForTheme's version order something to get right.
const rawTheme = (slug, type, sequence) => ({
  id: 9, slug: `${type}${sequence}`, type, sequence, group: null,
  song: { id: 3, title: `${slug} ${type}${sequence}`, artists: [{ id: 1, name: 'Band', as: null }] },
  animethemeentries: [
    { version: 2, episodes: '13-24', videos: [{ basename: 'x', size: 1, audio: { link: `https://a.animethemes.moe/${slug}-${type}${sequence}v2.ogg`, size: 9 } }] },
    { version: 1, episodes: '1-12', nsfw: false, videos: [{ basename: 'y', resolution: 1080, audio: { link: `https://a.animethemes.moe/${slug}-${type}${sequence}.ogg`, size: 9 } }] },
  ],
});
const rawAnime = (slug, anilistId) => ({
  slug, name: slug.toUpperCase(), media_format: 'TV', year: 2010,
  resources: anilistId == null ? [] : [{ site: 'AniList', external_id: anilistId }],
  animethemes: [rawTheme(slug, 'OP', 1), rawTheme(slug, 'ED', 1)],
});

const imported = (n, from = 1) => Array.from({ length: n }, (_, i) => ({
  id: `anilist_anime_${from + i}`, title: `Show ${from + i}`,
}));
const handAdded = (title) => ({ id: `p_anime_${title}`, title });
const table = (animeList) => [{ id: 'p1', animeList }];

// The same records as the GraphQL API sends them: titles and names are
// objects, connections carry `nodes`, enums are SCREAMING_CASE. The client
// maps them back to the REST shape above (toRestAnime), which is what the
// toRestAnime block pins.
const gqlTheme = (slug, type, sequence) => ({
  type, sequence, slug: `${type}${sequence}`,
  song: { title: { romaji: `${slug} ${type}${sequence}` }, staff: [{ role: 'Performance', artist: { name: { main: 'Band' } } }] },
  entries: [
    { version: 2, videos: { nodes: [{ audio: { link: `https://a.animethemes.moe/${slug}-${type}${sequence}v2.ogg` } }] } },
    { version: 1, videos: { nodes: [{ audio: { link: `https://a.animethemes.moe/${slug}-${type}${sequence}.ogg` } }] } },
  ],
});
const gqlAnime = (slug, anilistId) => ({
  slug, title: { romaji: slug.toUpperCase() }, format: 'TV', year: 2010,
  resourcesV2: anilistId == null ? [] : [{ site: 'MAL', externalId: anilistId + 1 }, { site: 'ANILIST', externalId: anilistId }],
  themes: [gqlTheme(slug, 'OP', 1), gqlTheme(slug, 'ED', 1)],
});

// The API as a function of the posted query. `missing` ids have no AniList
// link on AnimeThemes; titles in `searchable` are found by the title search.
// Each call is recorded as { url, op, query, variables }, `op` being the
// operation name the client gives each query (ByAniList, Search, Slugs).
function fakeApi({ missing = new Set(), searchable = new Set(), latencyMs = 0 } = {}) {
  const calls = [];
  const startedAt = [];
  const fetch = vi.fn(async (input, init = {}) => {
    const { query, variables = {} } = JSON.parse(init.body ?? '{}');
    const op = /query\s+(\w+)/.exec(query ?? '')?.[1];
    calls.push({ url: String(input), op, query, variables });
    startedAt.push(Date.now());
    let data;
    if (op === 'ByAniList') {
      data = { filterAnimeByExternalSite: variables.ids.filter((id) => !missing.has(id)).map((id) => gqlAnime(`show_${id}`, id)) };
    } else if (op === 'Slugs') {
      data = Object.fromEntries(Object.entries(variables).map(([alias, slug]) => {
        const { resourcesV2: _omit, ...anime } = gqlAnime(slug, null);
        return [alias, anime];
      }));
    } else if (op === 'Search') {
      const q = variables.q;
      data = { search: { anime: { data: searchable.has(q) ? [{ slug: q.toLowerCase().replace(/\W+/g, '_'), title: { romaji: q }, format: 'TV', year: 2001 }] : [] } } };
    } else {
      return new Response(JSON.stringify({ errors: [{ message: 'unknown query' }] }), { status: 200 });
    }
    // A generous limit keeps the client's throttle at its 300ms floor.
    // Slow enough that sequential batches would visibly queue behind each other.
    await new Promise((r) => setTimeout(r, latencyMs));
    return new Response(JSON.stringify({ data }), { status: 200, headers: { 'x-ratelimit-limit': '6000' } });
  });
  return { fetch, calls, startedAt };
}

// The client really does space its requests 300ms apart, and waiting that out was 12s of
// every run. So the whole file runs on fake time. The clock and the timers TOGETHER, and
// from start to finish: the client's throttle keeps its next free slot at module level, so
// a clock faked for one test alone would leave that slot far from the time the next reads.
beforeAll(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }));
afterAll(() => vi.useRealTimers());

// prepareQuestions, moving time on to each timer it is waiting for.
async function deal(...args) {
  let done = false;
  const dealt = prepareQuestions(...args).finally(() => { done = true; });
  dealt.catch(() => {}); // the caller's await reports it
  while (!done) await vi.advanceTimersToNextTimerAsync();
  return dealt;
}

let store;
beforeEach(() => {
  store = memoryStorage();
  vi.stubGlobal('localStorage', store);
});
afterEach(() => vi.unstubAllGlobals());

describe('prepareQuestions', () => {
  it('deals a cold 120-show pool in five requests, not two per show', async () => {
    const api = fakeApi();
    vi.stubGlobal('fetch', api.fetch);
    const out = await deal(table(imported(120)), { roundSize: 10 });

    expect(api.calls).toHaveLength(5);
    expect(api.calls.every((c) => c.op === 'ByAniList')).toBe(true);
    expect(api.calls.every((c) => c.url === 'https://graphql.animethemes.moe/')).toBe(true);
    expect(out.questions).toHaveLength(240);
    expect(out.round).toHaveLength(10);
    expect(out.unresolved).toEqual([]);
    expect(out.themeless).toEqual([]);
    // The original version's audio, not the first entry listed.
    expect(out.questions[0].audioUrl).toBe('https://a.animethemes.moe/show_1-OP1.ogg');
    expect(out.questions[0].artists).toEqual(['Band']);
  }, 15000);

  it('keeps batches in flight together, with their starts still spaced', async () => {
    // Each answer takes 1s. One after another, four batches would take ~4s;
    // overlapped, the last starts ~0.9s in and lands ~1s later.
    const api = fakeApi({ latencyMs: 1000 });
    vi.stubGlobal('fetch', api.fetch);
    const t = Date.now();
    await deal(table(imported(100)));
    const elapsed = Date.now() - t;

    expect(api.calls).toHaveLength(4);
    expect(elapsed).toBeLessThan(3000);
    const gaps = api.startedAt.slice(1).map((at, i) => at - api.startedAt[i]);
    // The client's 300ms floor, exactly: fake time has no slop.
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(300);
  }, 15000);

  it('asks only for the fields AniTune reads', async () => {
    const api = fakeApi();
    vi.stubGlobal('fetch', api.fetch);
    await deal(table(imported(1)));
    const { query, variables } = api.calls[0];
    expect(variables).toEqual({ ids: [1] });
    expect(query).toContain('audio { link }');
    expect(query).toContain('resourcesV2 { site externalId }');
    // The video's size, resolution, tags and paths are most of a full record's
    // bytes and none of what a clip needs.
    expect(query).not.toMatch(/resolution|size|basename/);
  });

  it('makes no request at all on a warm cache', async () => {
    const first = fakeApi();
    vi.stubGlobal('fetch', first.fetch);
    const cold = await deal(table(imported(5)));

    const second = fakeApi();
    vi.stubGlobal('fetch', second.fetch);
    const warm = await deal(table(imported(5)));

    expect(second.calls).toHaveLength(0);
    expect(warm.questions.map((q) => q.id)).toEqual(cold.questions.map((q) => q.id));
  });

  it('searches an id-less show by title, then batches its themes by slug', async () => {
    const api = fakeApi({ searchable: new Set(['Cowboy Bebop', 'Trigun']) });
    vi.stubGlobal('fetch', api.fetch);
    const out = await deal(table([handAdded('Cowboy Bebop'), handAdded('Trigun')]));

    expect(api.calls.map((c) => c.op)).toEqual(['Search', 'Search', 'Slugs']);
    expect(out.questions.map((q) => q.animeTitle)).toEqual(['Cowboy Bebop', 'Cowboy Bebop', 'Trigun', 'Trigun']);
  });

  it('asks for several slugs in one query, one alias each', async () => {
    // GraphQL has no slug-list filter, so the batch is aliased anime(slug:)
    // fields — and a slug that matches nothing comes back null, not an error.
    const api = fakeApi({ searchable: new Set(['Trigun', 'Cowboy Bebop']) });
    vi.stubGlobal('fetch', api.fetch);
    await deal(table([handAdded('Trigun'), handAdded('Cowboy Bebop')]));

    const slugCall = api.calls.find((c) => c.op === 'Slugs');
    expect(Object.values(slugCall.variables).sort()).toEqual(['cowboy_bebop', 'trigun']);
    expect(slugCall.query).toContain('s0: anime(slug: $s0)');
  });

  it('falls back to the title search when AnimeThemes has no AniList link', async () => {
    const api = fakeApi({ missing: new Set([2]), searchable: new Set(['Show 2']) });
    vi.stubGlobal('fetch', api.fetch);
    const out = await deal(table(imported(3)));

    expect(api.calls.map((c) => c.op)).toEqual(['ByAniList', 'Search', 'Slugs']);
    expect(out.unresolved).toEqual([]);
    expect(new Set(out.questions.map((q) => q.animeTitle))).toEqual(new Set(['Show 1', 'Show 2', 'Show 3']));
  });

  it('does not repeat a title search that already came up empty', async () => {
    vi.stubGlobal('fetch', fakeApi().fetch);
    const first = await deal(table([handAdded('Nothing Here')]));
    expect(first.unresolved.map((a) => a.title)).toEqual(['Nothing Here']);

    const again = fakeApi();
    vi.stubGlobal('fetch', again.fetch);
    const second = await deal(table([handAdded('Nothing Here')]));
    expect(again.calls).toHaveLength(0);
    expect(second.unresolved.map((a) => a.title)).toEqual(['Nothing Here']);
  });

  it('caches nothing for a dropped request, so the next game tries again', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('down', { status: 404 })));
    const out = await deal(table(imported(2)));
    expect(out.unresolved).toHaveLength(2);
    // ...and says the network failed, so the screen does not blame the shows.
    expect(out.networkFailed).toBe(true);
    expect(JSON.parse(store.getItem('anitune_animethemes_map') ?? '{}')).toEqual({});

    const api = fakeApi();
    vi.stubGlobal('fetch', api.fetch);
    const retry = await deal(table(imported(2)));
    expect(api.calls).toHaveLength(1);
    expect(retry.unresolved).toEqual([]);
  });

  it('reports a clean deal as no network failure', async () => {
    vi.stubGlobal('fetch', fakeApi().fetch);
    const out = await deal(table(imported(3)));
    expect(out.networkFailed).toBe(false);
  });

  it('re-checks a cached "no themes" after a day, not a fortnight', async () => {
    const day = 1000 * 60 * 60 * 24;
    store.setItem('anitune_animethemes_map', JSON.stringify({
      'title:trigun': { slug: 'trigun', name: 'Trigun', matchType: 'exact', confidence: 1 },
    }));
    store.setItem('anitune_theme_cache_v3', JSON.stringify({
      trigun: { themes: [], cachedAt: Date.now() - 2 * day },
    }));
    const api = fakeApi();
    vi.stubGlobal('fetch', api.fetch);
    const out = await deal(table([handAdded('Trigun')]));
    expect(api.calls.map((c) => c.op)).toEqual(['Slugs']);
    expect(out.themeless).toEqual([]);
    expect(out.questions.length).toBeGreaterThan(0);
  });

  it('deletes the oversized v2 theme cache', async () => {
    store.setItem('anitune_theme_cache_v2', JSON.stringify({ big: { themes: [], cachedAt: 0 } }));
    vi.stubGlobal('fetch', fakeApi().fetch);
    await deal(table(imported(1)));
    expect(store.getItem('anitune_theme_cache_v2')).toBeNull();
    expect(store.getItem('anitune_theme_cache_v3')).not.toBeNull();
  });
});

describe('toRestAnime', () => {
  // The GraphQL answer must reach the pool builder exactly as the REST one
  // did, or every downstream reader (and the theme cache) changes meaning.
  it('maps a GraphQL record onto the REST shape the pool builder reads', () => {
    const mapped = toRestAnime(gqlAnime('bebop', 1));
    expect(mapped).toMatchObject({
      slug: 'bebop', name: 'BEBOP', media_format: 'TV', year: 2010,
      resources: [{ site: 'MAL', external_id: 2 }, { site: 'AniList', external_id: 1 }],
    });
    expect(slimThemes(mapped.animethemes)).toEqual(slimThemes(rawAnime('bebop', 1).animethemes));
  });

  it('names who performs a song, once each, and never who wrote it', () => {
    const credit = (role, main) => ({ role, artist: { name: { main } } });
    const mapped = toRestAnime({
      slug: 'x', title: { romaji: 'X' },
      themes: [{ type: 'ED', slug: 'ED1', song: { title: { romaji: 'Redo' }, staff: [
        credit('Performance', 'Konomi Suzuki'), credit('Performance', 'Konomi Suzuki'), credit('Lyrics', 'Genki Mizuno'), credit('Composition', 'Makoto Miyazaki'),
      ] }, entries: [] }],
    });
    expect(mapped.animethemes[0].song.artists).toEqual([{ name: 'Konomi Suzuki' }]);
  });

  it('survives a theme with no song, no performers or no videos', () => {
    const mapped = toRestAnime({
      slug: 'x', title: { romaji: 'X' },
      themes: [{ type: 'OP', slug: 'OP1', song: null, entries: [{ version: 1, videos: { nodes: [] } }] }],
    });
    expect(mapped.animethemes[0].song).toBeNull();
    expect(slimThemes(mapped.animethemes)).toEqual([]);
    expect(toRestAnime(null)).toBeNull();
  });
});

describe('slimThemes', () => {
  it('keeps exactly what the pool builder reads, choosing the same audio', () => {
    const raw = rawAnime('bebop', 1).animethemes;
    const slim = slimThemes(raw);
    const resolved = { slug: 'bebop', name: 'Bebop', year: 1998 };
    const entry = { title: 'Cowboy Bebop' };

    expect(buildQuestionPool([{ entry, resolved, themes: slim, owners: [] }]))
      .toEqual(buildQuestionPool([{ entry, resolved, themes: raw, owners: [] }]));
    expect(pickAudioForTheme(slim[0]).link).toBe(pickAudioForTheme(raw[0]).link);
    expect(JSON.stringify(slim).length).toBeLessThan(JSON.stringify(raw).length / 2);
  });

  it('drops a theme with no playable audio', () => {
    expect(slimThemes([{ type: 'OP', slug: 'OP1', animethemeentries: [{ videos: [{}] }] }])).toEqual([]);
    expect(slimThemes(undefined)).toEqual([]);
  });
});

describe('a failing API', () => {
  it('backs off on a 503 even when Retry-After is hidden, then reports it', async () => {
    // CORS hides Retry-After, and Number(null) is 0: the REST build retried a
    // 503 instantly four times in ~3s. Now a missing header means backoff.
    const fetch = vi.fn(async () => new Response('<html>503</html>', { status: 503 }));
    vi.stubGlobal('fetch', fetch);
    const pending = prepareQuestions(table(imported(1)));
    await vi.advanceTimersByTimeAsync(1500);
    // Two attempts inside the first 1.5s means no backoff happened.
    expect(fetch.mock.calls.length).toBeLessThanOrEqual(1);
    await vi.advanceTimersByTimeAsync(60000);
    const out = await pending;
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(out.networkFailed).toBe(true);
    expect(out.unresolved).toHaveLength(1);
  });
});

describe('the popular pool', () => {
  it('turns a sample of pack shows into AniList-id entries, owners and stats included', () => {
    const players = [{ id: 'p1', animeList: [{ title: 'Pack Show 3' }] }];
    const entries = popularEntries(packIndex, { roundSize: 10 }, players, { rng: () => 0.5 });
    expect(entries).toHaveLength(popularSampleSize(10));
    const third = popularEntries(packIndex, { roundSize: 100 }, players).find((e) => e.anime.id === 'anilist_anime_3');
    expect(third.anime).toMatchObject({ title: 'Pack Show 3', startDate: { year: 1983 }, popularity: 3000 });
    expect(third.owners).toEqual(['p1']);
  });

  it('applies the year dial before sampling', () => {
    const entries = popularEntries(packIndex, { roundSize: 100, yearFrom: 2011, yearTo: 2020 }, []);
    expect(entries.map((e) => e.anime.startDate.year).sort()).toEqual([2011, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020]);
  });

  it('deals with no list at all, suggesting and guarding against the whole pack', async () => {
    loadStillsIndex.mockResolvedValue(packIndex);
    const api = fakeApi();
    vi.stubGlobal('fetch', api.fetch);
    const out = await deal([{ id: 'p1', animeList: [] }], { pool: 'popular', roundSize: 10 });

    // A sample of 30 shows: two id batches, no title search.
    expect(api.calls.map((c) => c.op)).toEqual(['ByAniList', 'ByAniList']);
    expect(out.round).toHaveLength(10);
    expect(out.suggestions).toHaveLength(40);
    expect(out.round[0].animeTitle).toMatch(/^Pack Show \d+$/);
    // Every other pack show shares "Pack Show", so each is a lookalike —
    // including shows the sample left out.
    expect(out.round[0].lookalikes.length).toBeGreaterThan(0);
  }, 15000);

  it('says the pack failed, not AnimeThemes, when the show list will not load', async () => {
    loadStillsIndex.mockResolvedValue(null);
    const api = fakeApi();
    vi.stubGlobal('fetch', api.fetch);
    const out = await deal([], { pool: 'popular' });
    expect(out).toMatchObject({ round: [], packFailed: true, networkFailed: false });
    expect(api.calls).toHaveLength(0);
  });
});
