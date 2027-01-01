#!/usr/bin/env node
// Writes the stills pack: episode frames for AniFrame, served from
// public/stills/ so a game deals from this site rather than asking AniList at
// the table. The reader is src/games/aniframe/services/stillsPack.js; the shape
// is src/shared/utils/stillsFormat.js.
//
//   npm run generate:stills                 # top 1000 by popularity + the catalog
//   npm run generate:stills -- --limit 500
//
// THE SAME SHOWS, KEYED THE SAME WAY, AS THE FACT PACK. The subjects are
// generateFacts.js's (AniList's top N by popularity plus animeCatalog.js), read
// through the same cached popularity pages, and grouped into franchises by
// groupIntoFranchises — the import's own function — keyed on the canonical
// season's title with facts.js's subjectKeyForShow. So a show on a player's
// list finds its frames by the key their profile already folds to, and the
// popularity rank the "Any popular show" pool sorts by is the fact pack's.
//
// The frames are LINKS, never copies: Kitsu's episode thumbnails (its header,
// factSources/kitsuStills.js, says why it comes first), or, where it has none,
// a streaming site's from AniList's `streamingEpisodes` (Crunchyroll's CDN,
// nearly always). A player's browser loads each as a plain <img>. Nothing from the images ships.
//
// Caches in .facts-cache/ beside the fact generator's, under their own names:
// `anilist-stills-v1-<id>.json` (the query below; bump the suffix if it
// changes) and `stills-head-v1.json` (which links answered). The popularity
// pages are generateFacts.js's own cache files, so a warm fact cache means no
// discovery requests at all.
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { anilistRequest } from './src/shared/services/anilistClient.js';
import { fetchMediaByIds } from './src/shared/services/anilist.js';
import { groupIntoFranchises } from './src/shared/utils/franchise.js';
import { summarizeGroupStats } from './src/shared/utils/anilistFormat.js';
import { subjectKeyForShow } from './src/shared/utils/facts.js';
import { encodeShow, expandStill, spread, stillsFrom, withSeason, SKIP_LAST_EPISODES, STILLS_PER_SHOW } from './src/shared/utils/stillsFormat.js';
import { episodesBefore, seasonNumbers } from './src/shared/utils/seasonNumber.js';
import { STILLS_SEASONS } from './stillsSeasons.js';
import { ANIME_CATALOG } from './animeCatalog.js';
import { popularIds } from './factSources/anilist.js';
import { clearPendingShows, openCache, pendingShows } from './factSources/cache.js';
import { kitsuEpisodes } from './factSources/kitsuStills.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, 'public', 'stills');
const CACHE_DIR = process.env.FACTS_CACHE_DIR || path.join(ROOT, '.facts-cache');

const limitFlag = process.argv.indexOf('--limit');
const LIMIT = limitFlag >= 0 ? Number(process.argv[limitFlag + 1]) : 1000;
if (!Number.isInteger(LIMIT) || LIMIT < 1) throw new Error('--limit takes a whole number');

const log = (msg) => console.log(msg);

const cache = openCache(CACHE_DIR);
// `--refresh`, after generateFacts.js's: ask again about the shows it found unfinished.
const REFRESH = process.argv.includes('--refresh');
if (REFRESH) cache.markStale(pendingShows(cache));

// Fifty media a request, like the fact generator's EPISODES_QUERY: the episode
// list is a plain field, not a connection, so a full page stays inside
// AniList's complexity cap. Both title spellings come along because the game's
// title matcher accepts either, and the list entry carries only one.
const STILLS_QUERY = `
query ($ids: [Int]) {
  Page(perPage: 50) {
    media(id_in: $ids, type: ANIME) { id title { romaji english } streamingEpisodes { title thumbnail site } }
  }
}`;
const STILLS_CACHE = (id) => `anilist-stills-v1-${id}.json`;

async function stillsMedia(ids) {
  const out = new Map();
  const missing = [];
  for (const id of ids) {
    const hit = cache.read(STILLS_CACHE(id));
    if (hit) out.set(id, hit);
    else missing.push(id);
  }
  for (let i = 0; i < missing.length; i += 50) {
    const batch = missing.slice(i, i + 50);
    try {
      const data = await anilistRequest(STILLS_QUERY, { ids: batch });
      const found = new Map((data?.Page?.media ?? []).map((m) => [m.id, m]));
      for (const id of batch) {
        // A miss is cached as an empty record, so a show with no streaming
        // link is not re-asked every run.
        const media = found.get(id) ?? { id, title: {}, streamingEpisodes: [] };
        cache.write(STILLS_CACHE(id), media);
        out.set(id, media);
      }
    } catch (err) {
      for (const id of batch) { const old = cache.last(STILLS_CACHE(id)); if (old) out.set(id, old); }
      log(`  stills batch at ${i} SKIPPED: ${err.message}`);
    }
    log(`  stills: ${Math.min(i + 50, missing.length)}/${missing.length} fetched`);
  }
  return out;
}

// Whether a link still answers, checked once and remembered. An old show's
// thumbnails can sit on a CDN path that has since gone, and a game that deals
// a dead frame shows a table nothing. Checking every frame would be twenty
// thousand requests to somebody else's CDN, so it spot-checks each season's
// first and last kept frame and drops the season if either fails — the frames
// of one season live and die together on one path.
//
// Kitsu's are uploads, each its own file and some of them 2 MB PNGs, so every
// one of those is checked, and one too big for a phone's connection is dropped.
const MAX_BYTES = 500 * 1024;
const HEAD_CACHE = 'stills-head-v1.json';
const headCache = cache.read(HEAD_CACHE) ?? {};
let headChecks = 0;

async function answers(url) {
  if (url in headCache) return headCache[url];
  headChecks++;
  let ok = false;
  try {
    const res = await fetch(url, { method: 'HEAD', headers: { 'User-Agent': 'AniArcade-stills-generator' } });
    ok = res.ok && /^image\//.test(res.headers.get('content-type') ?? '')
      && Number(res.headers.get('content-length') ?? 0) <= MAX_BYTES;
  } catch { ok = false; }
  headCache[url] = ok;
  return ok;
}

const endsOf = (stills) => (stills.length ? [stills[0], stills[stills.length - 1]] : []);

// Every season's check up front, a few at a time: one after another they are
// half an hour of waiting on a cold cache. Saved as it goes, so a stopped run
// keeps what it learned.
const HEAD_AT_ONCE = 8;
async function checkLinks(allMedia, kitsu) {
  const rows = [
    ...allMedia.flatMap((m) => endsOf(stillsFrom(m?.streamingEpisodes))),
    ...[...kitsu.values()].flatMap(kitsuRows),
  ];
  const urls = [...new Set(rows.map(([, , p]) => expandStill(p)))].filter((url) => !(url in headCache));
  let at = 0;
  await Promise.all(Array.from({ length: HEAD_AT_ONCE }, async () => {
    while (at < urls.length) {
      const n = ++at;
      await answers(urls[n - 1]);
      if (n % 200 === 0) { cache.write(HEAD_CACHE, headCache); log(`  links: ${n}/${urls.length} checked`); }
    }
  }));
  cache.write(HEAD_CACHE, headCache);
}

// Kitsu's episodes as pack rows: a season's dozen, by stillsFrom's own rules.
// The spoiler guard counts from the season's real length, because the frames
// Kitsu has may stop well short of it.
function kitsuRows({ total, episodes }) {
  const safe = total >= 6 ? episodes.filter((e) => e.n <= total - SKIP_LAST_EPISODES) : episodes;
  return stillsFrom(safe.map((e) => ({
    thumbnail: e.url,
    title: `Episode ${e.n} - ${/^episode \d+$/i.test(e.title) || !e.title ? e.n : e.title}`,
  })), { skipLast: 0 });
}

async function liveKitsu(found) {
  const out = [];
  for (const row of found ? kitsuRows(found) : []) if (await answers(expandStill(row[2]))) out.push(row);
  return out;
}

async function liveSeason(stills) {
  if (!stills.length) return [];
  const ends = endsOf(stills);
  for (const [, , p] of ends) if (!(await answers(expandStill(p)))) return [];
  return stills;
}

// Sortable number for an AniList FuzzyDate; missing parts sort last.
const airDateKey = (d) => (d?.year ?? 9999) * 10000 + (d?.month ?? 99) * 100 + (d?.day ?? 99);

function nextVersion() {
  try {
    const current = JSON.parse(fs.readFileSync(path.join(OUT, 'index.json'), 'utf8')).current;
    const n = Number(/^v(\d+)$/.exec(current)?.[1]);
    return `v${Number.isInteger(n) ? n + 1 : 1}`;
  } catch {
    return 'v1';
  }
}

// Fewer than this from Kitsu, and AniList's list is worth a look.
const MIN_KITSU = 4;

async function main() {
  const started = Date.now();
  log(`Subjects: top ${LIMIT} by popularity + ${Object.keys(ANIME_CATALOG).length} catalog shows…`);
  const popular = await popularIds(LIMIT, { cache, log });
  const ranks = new Map();
  popular.forEach((id, i) => { if (!ranks.has(id)) ranks.set(id, i + 1); });
  const ids = [...new Set([...popular, ...Object.values(ANIME_CATALOG).map((c) => c.anilistId)])];
  log(`  ${ids.length} unique shows`);

  log('Grouping into franchises…');
  const { byAnilistId } = await fetchMediaByIds({ anilistIds: ids });
  const entries = ids.map((id) => byAnilistId.get(id)).filter(Boolean);
  const groups = groupIntoFranchises(entries);
  log(`  ${groups.length} franchises`);

  log('Episode frames (AniList streamingEpisodes)…');
  const media = await stillsMedia(entries.map((e) => e.id));
  log('Episode frames (Kitsu)…');
  const kitsu = await kitsuEpisodes(entries.map((e) => e.id), { cache, log });
  log(`  ${kitsu.size} seasons on Kitsu`);
  await checkLinks([...media.values()], kitsu);

  const version = nextVersion();
  const dir = path.join(OUT, version);
  fs.mkdirSync(dir, { recursive: true });
  const index = { version, shows: {}, aliases: {} };
  let files = 0;
  let bytes = 0;
  let gzipped = 0;
  let withLater = 0;
  const numbering = [];

  let done = 0;
  for (const group of groups) {
    done++;
    const key = subjectKeyForShow(group.title);
    if (!key || index.shows[key]) continue;
    // The canonical season first, then the rest by air date — collect()'s
    // order in factSources/anilist.js. Films are skipped: a film has no
    // episodes of its own, and AniList hands one its parent series' list.
    const ordered = [...group.members]
      .filter((m) => m.format !== 'MOVIE')
      .sort((a, b) => (a.id === group.key ? -1 : b.id === group.key ? 1 : airDateKey(a.startDate) - airDateKey(b.startDate)));
    if (!ordered.length) continue;

    const parts = ordered.map((m) => ({
      id: m.id,
      titles: [m.title, media.get(m.id)?.title?.romaji],
      format: m.format,
      startDate: m.startDate,
      episodes: m.episodes ?? media.get(m.id)?.streamingEpisodes?.length ?? 0,
    }));
    const seasons = seasonNumbers(parts, STILLS_SEASONS);
    const before = episodesBefore(parts, seasons);
    // Kitsu's frames for a season, or AniList's where it has next to none.
    //
    // AniList's list is often another season's, so it counts only once (`used`
    // starts with the first season's, whichever source that season's frames
    // come from), and it gets a season number only where there is no other
    // season it could be: one run, and no more episodes listed than it has.
    const used = new Set();
    const alone = ordered.filter((m) => seasons.get(m.id) != null).length === 1;
    const seasonStills = async (m) => {
      const own = await liveKitsu(kitsu.get(m.id));
      const listed = stillsFrom(media.get(m.id)?.streamingEpisodes);
      const theirs = own.length >= MIN_KITSU ? [] : (await liveSeason(listed)).filter(([, , p]) => !used.has(p));
      for (const [, , p] of listed) used.add(p);
      if (own.length >= theirs.length) return own.map(([n, ...rest]) => withSeason([n + before.get(m.id), ...rest], seasons.get(m.id)));
      const sure = alone && theirs.every(([n]) => n > 0)
        && (media.get(m.id)?.streamingEpisodes?.length ?? 0) <= (m.episodes ?? 0);
      return theirs.map((s) => withSeason(s, sure ? seasons.get(m.id) : null));
    };

    // "First season" is the first member, in that order, that has frames.
    let firstAt = -1;
    let first = [];
    for (let i = 0; i < ordered.length && !first.length; i++) {
      first = await seasonStills(ordered[i]);
      firstAt = i;
    }
    if (!first.length) continue;
    const laterAll = [];
    for (const m of ordered.slice(firstAt + 1)) {
      laterAll.push(...await seasonStills(m));
    }
    const later = spread(laterAll, STILLS_PER_SHOW - first.length);

    const canonical = media.get(group.key)?.title ?? {};
    const stats = summarizeGroupStats(group);
    const rank = Math.min(...group.memberIds.map((id) => ranks.get(id) ?? Infinity));
    const body = JSON.stringify(later.length ? { f: first, l: later } : { f: first });
    fs.writeFileSync(path.join(dir, `${group.key}.json`), body);
    files++;
    bytes += body.length;
    gzipped += zlib.gzipSync(body).length;
    if (later.length) {
      withLater++;
      numbering.push({ rank: Math.min(...group.memberIds.map((id) => ranks.get(id) ?? Infinity)), lines: ordered
        .filter((m) => m.format === 'TV' || m.format === 'ONA')
        .map((m) => `      ${m.id}  S${seasons.get(m.id) ?? '-'}  ${m.startDate?.year ?? '?'}  ${m.title}`) });
    }

    index.shows[key] = encodeShow({
      file: group.key,
      title: group.title,
      alt: canonical.romaji ?? null,
      year: stats.startDate?.year ?? null,
      popularity: stats.popularity ?? null,
      rank: Number.isFinite(rank) ? rank : null,
      cover: stats.coverImageUrl || group.coverImageUrl || null,
    });
    for (const m of group.members) {
      const alias = subjectKeyForShow(m.title);
      if (alias && alias !== key && !index.aliases[alias]) index.aliases[alias] = key;
    }
    if (done % 100 === 0) log(`  [${done}/${groups.length}] ${files} shows with frames`);
  }
  cache.write(HEAD_CACHE, headCache);

  // Aliases only to shows that made it, and never shadowing a show's own key.
  for (const [from, to] of Object.entries(index.aliases)) {
    if (index.shows[from] || !index.shows[to]) delete index.aliases[from];
  }
  // Sorted, so a re-run over an unchanged cache writes a byte-identical index.
  const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  index.shows = sorted(index.shows);
  index.aliases = sorted(index.aliases);
  const indexBody = JSON.stringify(index);
  fs.writeFileSync(path.join(dir, 'index.json'), indexBody);

  const manifest = { current: version, generatedAt: new Date().toISOString().slice(0, 10), shows: files };
  fs.writeFileSync(path.join(OUT, 'index.json'), `${JSON.stringify(manifest)}\n`);

  // Older versions are deleted, as old fact packs and casts are: the manifest is
  // the only thing that names a version, and it now names this one.
  for (const old of fs.readdirSync(OUT)) {
    if (old !== version && /^v\d+$/.test(old)) fs.rmSync(path.join(OUT, old), { recursive: true, force: true });
  }

  // To read by eye: no source checks these, and stillsSeasons.js is the fix.
  log('\nSeason numbers, best-known shows first:');
  for (const { rank, lines } of numbering.sort((a, b) => a.rank - b.rank)) log(`  #${rank}\n${lines.join('\n')}`);

  const kb = (n) => `${Math.round(n / 1024)} KB`;
  // Coverage printed every run: the frames come from a source this repo does
  // not control, and a quiet drop looks exactly like a working run.
  if (REFRESH) clearPendingShows(cache);
  log(`\nWrote public/stills/${version}/: ${files} of ${groups.length} franchises have frames`
    + ` (${Math.round((100 * files) / Math.max(1, groups.length))}%), ${withLater} with later seasons`);
  log(`  index ${kb(indexBody.length)} (${kb(zlib.gzipSync(indexBody).length)} gzipped);`
    + ` show files ${kb(bytes)} in all, ${kb(gzipped / Math.max(1, files))} gzipped each on average`);
  log(`  ${headChecks} links checked this run (${Object.values(headCache).filter((v) => !v).length} dead in the cache)`
    + ` in ${Math.round((Date.now() - started) / 1000)}s`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
