#!/usr/bin/env node
/**
 * Builds the fact pack — the answers a profile cannot derive.
 *
 * Regenerate with: npm run generate:facts  [-- --limit 1000]
 * Only overrides.json changed: npm run generate:facts -- --overrides-only
 * Today's numbers and unfinished shows asked for again: -- --refresh (npm run refresh does it)
 *
 * Writes public/facts/pack-v<N>.json and public/facts/index.json. Both are checked
 * in: public/ is copied verbatim into dist/, so `firebase deploy --only hosting`
 * carries them with no bundler involvement, and the manifest indirection means a
 * data fix is two files rather than an app release.
 *
 * Unlike generateProfiles.js this does NOT carry its own throttle. It imports
 * anilistClient.js, which is the only place that knows AniList's real ~30/min
 * limit and its Retry-After / X-RateLimit-Reset backoff; that file predates the
 * client, and a third copy is how a rate-limit fix reaches two callers out of
 * three.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { validateFact, META_FIELDS, SECTION_FOR } from './src/shared/utils/facts.js';
import { nextPackVersion } from './src/shared/utils/factRefresh.js';
import { ANIME_CATALOG } from './animeCatalog.js';
import { collect, popularIds, refreshCached, refreshPopular } from './factSources/anilist.js';
import { addPendingShows, openCache } from './factSources/cache.js';
import { collectThemes } from './factSources/animethemes.js';
import { collectOrigins } from './factSources/wikidata.js';
import { collectLooks } from './factSources/deepghs.js';
import { dropWrongLooks } from './factSources/fandomLooks.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Deliberately NOT .anilist-cache/. That directory holds anime-<id>-p<n>.json
// from generateProfiles.js's very different query, and somebody clearing it to
// force a profile refetch should not silently reset an hour of fact fetching.
// FACTS_CACHE_DIR lets a worktree use the main checkout's cache (gitignored, so not copied).
const CACHE_DIR = process.env.FACTS_CACHE_DIR || path.join(__dirname, '.facts-cache');
const OUT_DIR = path.join(__dirname, 'public', 'facts');
const REVIEW_DIR = path.join(__dirname, 'facts');
const OVERRIDES = path.join(REVIEW_DIR, 'overrides.json');
const REJECTED = path.join(REVIEW_DIR, 'rejected.json');
// Colours a show's wiki disagreed with. Read it after a run: a wiki can be the wrong one.
const LOOKS_DROPPED = path.join(REVIEW_DIR, 'looks-dropped.json');

// The next number after the live pack's, every run: the FILE NAME has to move with
// the content, since browsers keep a pack for a year (firebase.json).
//
// v2 added popularityRank; v3 pages past the first 20 staff entries, filling
// composer and series-composition credits v2 never reached. A new file rather
// than a rewrite, because the pack file is the half that is cached hard — see
// factPack.js. The file it replaces can simply be deleted: the loader fetches
// index.json with `no-store`, so no browser ever asks for a superseded pack by
// name.
//
// v4 groups franchises by AniList relations the way an import does (plus an
// `aliases` section for member titles), widens the director and composer
// patterns, carries the numbers a profile import stores (popularity, score,
// first-aired year, show favourites) so an old profile can be repaired from
// here, adds the best-known supporting characters under `supportingIn`, and
// roughly doubles the catalog.
//
// v5 is the first pack with facts from outside AniList: theme songs from
// AnimeThemes (`themes`) and the source work's magazine, publisher and start
// year from Wikidata (`serializedIn`, `originalPublisher`, `originalYear`).
// Nothing AniList supplied changed.
//
// v6 adds episode titles (`episodeTitles`, AniList's streamingEpisodes) for
// AniQuiz's Episode Titles topic. Nothing else changed.
//
// v7 adds character looks (`looks`: hair and eye colours, glasses) from
// DeepGHS's character index, for AniQuiz's Looks topic and AniOut's hair check.
//
// v8 corrects character looks through overrides.json. No new field: the number
// moved because the file name had to.
//
// v9 is the first with looks checked against each show's own wiki, and the first the
// refresh command numbers by itself.
const PACK_VERSION = nextPackVersion(readJson(path.join(OUT_DIR, 'index.json'), null)?.current);
const PACK_FILE = `pack-v${PACK_VERSION}.json`;
// Top 1000 by popularity, which after franchise grouping is a few hundred fewer
// subjects. 500 left most of what a player actually imports outside the pack,
// and a show outside the pack is a show AniQuiz cannot ask about and an old
// profile entry the backfill cannot repair.
const DEFAULT_LIMIT = 1000;

const log = (msg) => console.log(msg);

const cache = openCache(CACHE_DIR);

function readJson(file, fallback) {
  try {
    return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback;
  } catch (err) {
    console.error(`⚠️  could not read ${path.basename(file)}: ${err.message}`);
    return fallback;
  }
}

function argLimit() {
  const i = process.argv.indexOf('--limit');
  const n = i >= 0 ? Number(process.argv[i + 1]) : NaN;
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_LIMIT;
}

// `--ids 16498,1` skips discovery entirely and fetches exactly those AniList
// ids. Two uses: re-pulling one show after correcting an override, and running
// the whole assembly offline against a warm cache — which is the only way to
// exercise this script while AniList itself is down.
//
// It writes a pack containing ONLY those subjects, so it is a diagnostic, not
// an incremental update.
function argIds() {
  const i = process.argv.indexOf('--ids');
  if (i < 0) return null;
  const ids = String(process.argv[i + 1] ?? '')
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
  return ids.length ? ids : null;
}

// Sorted on the way out so a re-run over an unchanged cache produces a
// byte-identical pack. Without it the file churns on every regeneration and a
// real data change is invisible in the diff.
function sortedObject(obj) {
  return Object.fromEntries(Object.entries(obj).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/**
 * Applies the hand-maintained corrections, last, so a regeneration can never
 * clobber one. A null value SUPPRESSES a fact — the way to delete something the
 * source is simply wrong about.
 *
 * Shape: { "<section>": { "<subjectKey>": { "<field>": value | null } } }
 */
function applyOverrides(pack, overrides) {
  let applied = 0;
  let suppressed = 0;
  // What the manifest's fact count should move by: a correction replaces a fact
  // that was already counted, so only an override that fills an empty field adds
  // one, and only a suppression that found something removes one.
  let net = 0;
  for (const section of ['shows', 'characters']) {
    for (const [key, fields] of Object.entries(overrides?.[section] ?? {})) {
      if (!fields || typeof fields !== 'object') continue;
      const entry = pack[section][key] ?? (pack[section][key] = {});
      for (const [field, value] of Object.entries(fields)) {
        const had = field in entry;
        if (value === null) { delete entry[field]; suppressed++; if (had) net--; continue; }
        entry[field] = value;
        applied++;
        if (!had) net++;
      }
      // An override that only ever suppressed leaves an entry with nothing but
      // its own name, which is not a subject anything can ask about.
      const facts = Object.keys(entry).filter((f) => !META_FIELDS.has(f));
      if (facts.length === 0) delete pack[section][key];
    }
  }
  return { applied, suppressed, net };
}

/**
 * `--overrides-only`: applies overrides.json to the pack already in public/facts
 * and writes the result as PACK_FILE, fetching nothing. For a hand correction: a
 * full run without its cache takes hours, and may bring in unrelated upstream
 * changes. It can only
 * apply what overrides.json says NOW: taking an override out does not bring
 * back the generated value, which needs a full run.
 */
function reapplyOverrides() {
  const manifest = readJson(path.join(OUT_DIR, 'index.json'), null);
  if (!manifest?.current) throw new Error('public/facts/index.json names no pack');
  const old = path.join(OUT_DIR, manifest.current);
  const pack = JSON.parse(fs.readFileSync(old, 'utf8'));
  pack.version = PACK_VERSION;
  const overrides = readJson(OVERRIDES, {});
  // A typo here would otherwise ship, since overrides skip the check generated rows get.
  for (const [key, fields] of Object.entries(overrides.characters ?? {})) {
    if (!pack.characters[key]) console.log(`  ⚠️  no character "${key}" in the pack`);
    for (const [field, value] of Object.entries(fields)) {
      const verdict = value === null ? { ok: true } : validateFact({ kind: 'character', key, field, value });
      if (!verdict.ok) throw new Error(`overrides.json: ${key}.${field}: ${verdict.reason}`);
    }
  }
  const { applied, suppressed, net } = applyOverrides(pack, overrides);
  for (const section of ['shows', 'characters']) pack[section] = sortedObject(pack[section]);
  fs.writeFileSync(path.join(OUT_DIR, PACK_FILE), `${JSON.stringify(pack, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'index.json'), `${JSON.stringify({
    ...manifest,
    current: PACK_FILE,
    generatedAt: new Date().toISOString().slice(0, 10),
    shows: Object.keys(pack.shows).length,
    characters: Object.keys(pack.characters).length,
    facts: manifest.facts + net,
  }, null, 2)}\n`, 'utf8');
  fs.rmSync(old);
  console.log(`✅  ${manifest.current} → ${PACK_FILE}: ${applied} set, ${suppressed} suppressed`);
}

async function main() {
  if (process.argv.includes('--overrides-only')) { reapplyOverrides(); return; }
  const limit = argLimit();
  const explicitIds = argIds();
  const refresh = process.argv.includes('--refresh') && !explicitIds;
  console.log('🎌  AniArcade Fact Pack Generator (sources: AniList, AnimeThemes, Wikidata)\n');

  let subjects;
  // Popularity rank, by AniList id. Only the discovery path knows it; an --ids
  // run is a diagnostic and simply ships unranked.
  const ranks = new Map();
  if (explicitIds) {
    console.log(`Resolving subjects (--ids: ${explicitIds.length} given)…`);
    subjects = [...new Set(explicitIds)];
  } else {
    // The union is what makes ONE pack serve both ends of the targeting filter:
    // top-N popularity covers a table playing globally, and this group's own
    // catalog guarantees the shows they actually watch are present regardless of
    // where they fall on that curve.
    console.log(`Resolving subjects (top ${limit} by popularity + ${Object.keys(ANIME_CATALOG).length} catalog shows)…`);
    if (refresh) refreshPopular(limit, { cache });
    const popular = await popularIds(limit, { cache, log });
    popular.forEach((id, i) => { if (!ranks.has(id)) ranks.set(id, i + 1); });
    const catalog = Object.values(ANIME_CATALOG).map((c) => c.anilistId);
    subjects = [...new Set([...popular, ...catalog])];
  }
  console.log(`  ${subjects.length} unique subjects\n`);

  if (refresh) {
    console.log('Refreshing…');
    const stale = await refreshCached(subjects, { cache, log });
    cache.markStale(stale);
    addPendingShows(cache, stale);
  }

  console.log('Fetching…');
  const { rows, meta } = await collect(subjects, { cache, log, ranks });

  // The outside sources come AFTER AniList's rows on purpose: first-write-wins
  // below means that where they overlap (a Wikidata author against AniList's
  // Original Creator credit) AniList's value is the one that ships, and the
  // outside one only fills a gap. Each is handed collect()'s franchise groups,
  // so it adds to the subjects AniList defined and can never create one.
  console.log('\nTheme songs (AnimeThemes)…');
  rows.push(...await collectThemes(meta.groups, { cache, log }));
  console.log('Source works (Wikidata)…');
  rows.push(...await collectOrigins(meta.groups, { cache, log }));
  console.log('Character looks (DeepGHS)…');
  const genders = new Map(rows.filter((r) => r.kind === 'character' && r.field === 'gender').map((r) => [r.key, r.value]));
  const looks = await collectLooks(meta.cast, meta.groups, genders, { cache, log });
  rows.push(...await dropWrongLooks(looks, meta.cast, { cache, log, report: LOOKS_DROPPED }));

  // Validation is not a formality — it is the only thing standing between a
  // source adapter's bad day and a clue read aloud to a table. Rejects are
  // WRITTEN, because a generator that silently drops a tenth of its rows looks
  // exactly like one that worked.
  const pack = { version: PACK_VERSION, shows: {}, characters: {}, aliases: {} };
  for (const [section, source] of [['shows', meta.shows], ['characters', meta.characters]]) {
    for (const [key, identity] of Object.entries(source)) pack[section][key] = { ...identity };
  }

  // FIRST write wins, per field. A franchise folds to one key, so every sequel
  // emits rows against the season already collected — and collect() emits each
  // franchise's canonical season first (see its header), which is the one the
  // identity block (anilistId, title) names. Last-wins paired that identity with
  // the LAST season fetched:
  // `attack on titan` called itself the 2013 WIT season while reporting MAPPA,
  // 2022 and 12 episodes. 42 of 441 keys are built from more than one media, and
  // they are the largest franchises in the pack, so this is the common case for
  // exactly the shows a clue is most likely to be about.
  //
  // Per FIELD rather than per subject, so a later season still backfills what an
  // earlier one had no value for — which is what "merges into the season already
  // collected" was always meant to say.
  const rejected = [];
  let accepted = 0;
  let shadowed = 0;
  for (const row of rows) {
    const verdict = validateFact(row);
    if (!verdict.ok) { rejected.push({ ...row, reason: verdict.reason }); continue; }
    const entry = pack[SECTION_FOR[row.kind]][row.key];
    if (Object.hasOwn(entry, row.field)) { shadowed++; continue; }
    entry[row.field] = row.value;
    accepted++;
  }

  const overrides = readJson(OVERRIDES, {});
  const { applied, suppressed, net } = applyOverrides(pack, overrides);

  // Drop subjects left holding nothing but their own name.
  for (const section of ['shows', 'characters']) {
    for (const [key, entry] of Object.entries(pack[section])) {
      if (Object.keys(entry).every((f) => META_FIELDS.has(f))) delete pack[section][key];
    }
    pack[section] = sortedObject(pack[section]);
  }

  // Aliases last, against the shows that survived — the same check
  // normalizePack makes on the way in, done here too so the file never ships an
  // alias the loader would only throw away.
  for (const [from, to] of Object.entries(meta.aliases ?? {})) {
    if (!pack.shows[from] && pack.shows[to]) pack.aliases[from] = to;
  }
  pack.aliases = sortedObject(pack.aliases);

  const showCount = Object.keys(pack.shows).length;
  const charCount = Object.keys(pack.characters).length;

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(REVIEW_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, PACK_FILE), `${JSON.stringify(pack, null, 2)}\n`, 'utf8');

  // Date only, not a timestamp: the manifest is the one file that changes on
  // every run, and a full clock reading would churn the diff for nothing.
  const manifest = {
    current: PACK_FILE,
    generatedAt: new Date().toISOString().slice(0, 10),
    shows: showCount,
    characters: charCount,
    facts: accepted + net,
  };
  fs.writeFileSync(path.join(OUT_DIR, 'index.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  // The manifest is the only thing that names a pack, and it now names this one. An --ids
  // pack holds only those shows, so it never takes the real one's place on disk.
  if (!explicitIds) {
    for (const old of fs.readdirSync(OUT_DIR)) {
      if (old !== PACK_FILE && /^pack-v\d+\.json$/.test(old)) fs.rmSync(path.join(OUT_DIR, old));
    }
  }
  fs.writeFileSync(REJECTED, `${JSON.stringify(rejected, null, 2)}\n`, 'utf8');

  console.log(`\n✅  ${showCount} shows · ${charCount} characters · ${manifest.facts} facts`);
  // The outside fields' coverage, printed every run: these come from sources
  // this repo does not control, and a field that quietly drops to a tenth of
  // its usual coverage looks exactly like a working run otherwise.
  const shows = Object.values(pack.shows);
  const pct = (n, of) => `${n}/${of} (${of ? Math.round((100 * n) / of) : 0}%)`;
  const adapted = shows.filter((s) => s.source === 'MANGA' || s.source === 'LIGHT_NOVEL');
  const manga = shows.filter((s) => s.source === 'MANGA');
  console.log(`   themes ${pct(shows.filter((s) => s.themes).length, showCount)}`
    + ` · magazine ${pct(manga.filter((s) => s.serializedIn).length, manga.length)} of manga`
    + ` · publisher ${pct(adapted.filter((s) => s.originalPublisher).length, adapted.length)}`
    + ` · source year ${pct(adapted.filter((s) => s.originalYear).length, adapted.length)} of manga + light novels`
    + ` · episode titles ${pct(shows.filter((s) => s.episodeTitles).length, showCount)}`
    + ` · looks ${pct(Object.values(pack.characters).filter((c) => c.looks).length, charCount)} of characters`);
  if (applied || suppressed) console.log(`   overrides: ${applied} set, ${suppressed} suppressed`);
  // Reported rather than merely dropped: a sequel's rows losing to the season
  // already collected is the intended outcome, but a number that suddenly
  // doubles means the fold started collapsing shows it should not.
  if (shadowed) console.log(`   ${shadowed} later-season rows shadowed by the canonical entry`);
  if (rejected.length) {
    console.log(`   ⚠️  ${rejected.length} rows rejected — see facts/rejected.json`);
    const byReason = {};
    for (const r of rejected) byReason[r.reason] = (byReason[r.reason] ?? 0) + 1;
    for (const [reason, count] of Object.entries(byReason).sort((a, b) => b[1] - a[1]).slice(0, 5)) {
      console.log(`      ${count}× ${reason}`);
    }
  }
  console.log(`   Wrote: public/facts/${PACK_FILE} + index.json`);
}

main().catch((err) => { console.error('\n❌  Fatal:', err); process.exit(1); });
