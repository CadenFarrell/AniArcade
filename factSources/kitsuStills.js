// Kitsu's episode frames, for the stills pack (generateStills.js).
//
// WHY A SECOND SOURCE. AniList's `streamingEpisodes` hands most shows' SEASON
// ONE list to every one of their seasons (Demon Slayer, Jujutsu Kaisen, One
// Punch Man; measured 2026-12-26: 14 shows of 438 had any later-season frame).
// Kitsu keeps an entry a season, mapped to AniList's ids, with its own episodes
// and thumbnails. Its `seasonNumber` is 1 on nearly everything, so the season
// is still seasonNumber.js's to say.
//
// No key. Pages hold 20 at most.
const API = 'https://kitsu.app/api/edge';
const PAGE = 20;
const AT_ONCE = 4;
// A long-runner (One Piece: 1,421) is sampled, never walked.
const MAX_PAGES = 4;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(path) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${API}/${path}`, {
        headers: { Accept: 'application/vnd.api+json', 'User-Agent': 'AniArcade-stills-generator' },
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (attempt >= 4) throw err;
      await sleep(1500 * attempt);
    }
  }
}

/** Which pages of `total` episodes to read: all of them, or an even sample. */
export function pageOffsets(total) {
  const pages = Math.ceil(total / PAGE);
  if (pages <= MAX_PAGES) return Array.from({ length: pages }, (_, i) => i * PAGE);
  return Array.from({ length: MAX_PAGES }, (_, i) => Math.round((i * (pages - 1)) / (MAX_PAGES - 1)) * PAGE);
}

async function episodesOf(kitsuId) {
  const page = (offset) => get(`anime/${kitsuId}/episodes?sort=number&page[limit]=${PAGE}&page[offset]=${offset}`);
  const first = await page(0);
  const total = first.meta?.count ?? first.data?.length ?? 0;
  const rows = [...(first.data ?? [])];
  for (const offset of pageOffsets(total).slice(1)) rows.push(...((await page(offset)).data ?? []));
  return {
    total,
    episodes: rows
      .map(({ attributes: a }) => ({ n: a?.number, title: a?.canonicalTitle ?? '', url: a?.thumbnail?.original ?? '' }))
      .filter((e) => Number.isInteger(e.n) && e.n > 0 && e.url),
  };
}

async function pool(items, work) {
  let at = 0;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    while (at < items.length) await work(items[at++]);
  }));
}

/** AniList ids → Map<id, { total, episodes: [{ n, title, url }] }>; an id Kitsu lacks is left out. */
export async function kitsuEpisodes(ids, { cache, log }) {
  const file = (id) => `kitsu-stills-v1-${id}.json`;
  const out = new Map();
  const missing = [];
  for (const id of ids) {
    const hit = cache.read(file(id));
    if (hit) out.set(id, hit);
    else missing.push(id);
  }
  const batches = [];
  for (let i = 0; i < missing.length; i += PAGE) batches.push(missing.slice(i, i + PAGE));
  const kitsuIds = new Map();
  await pool(batches, async (batch) => {
    try {
      const j = await get(`mappings?filter[externalSite]=anilist/anime&filter[externalId]=${batch.join(',')}&include=item&page[limit]=${PAGE}`);
      for (const m of j.data ?? []) {
        const item = m.relationships?.item?.data;
        if (item?.type === 'anime') kitsuIds.set(Number(m.attributes.externalId), item.id);
      }
    } catch (err) { log(`  kitsu mappings SKIPPED for ${batch.length}: ${err.message}`); }
  });
  let done = 0;
  await pool([...kitsuIds], async ([id, kitsuId]) => {
    try {
      const found = await episodesOf(kitsuId);
      cache.write(file(id), found);
      out.set(id, found);
    } catch (err) { log(`  kitsu episodes SKIPPED for ${id}: ${err.message}`); }
    if (++done % 200 === 0) log(`  kitsu: ${done}/${kitsuIds.size} seasons`);
  });
  // On a refresh, a show that failed keeps the frames it had.
  for (const id of missing) { const old = !out.has(id) && cache.last(file(id)); if (old) out.set(id, old); }
  return out;
}
