#!/usr/bin/env node
// Writes two lists of AniList character ids, both applied by src/shared/utils/dubNames.js:
//   - src/shared/utils/familyFirst.js: whose family name comes first in Japanese
//     ("Yagami Light"), for a device that reads names the Japanese way;
//   - src/shared/utils/shortNames.js: whose long vowels English drops ("Satoru
//     Gojou" is Satoru Gojo), for everybody.
//
//   npm run generate:names                          # top 2000 shows, a few minutes
//   npm run generate:names -- --limit 500
//   npm run generate:names -- --review names.txt    # also list the ones to check by hand
//
// AniList hands every name over given-name-first, so which names turn round has
// to come from the native spelling. 夜神月 runs together and is family-first;
// エドワード・エルリック keeps its two parts apart with a dot, which is how
// Japanese writes a Western name, and that one is given-name-first there too.
// The names that break the rule (One Piece's) are in dubNameTable.js by hand.
//
// The native spelling says who to shorten as well (longVowels.js's shortens). The
// official spellings that go their own way ("Tohru Honda") are rows in
// dubNameTable.js too; --review marks the likely ones with a "?".
//
// Every answer is kept in .anilist-cache/names/, so a run that dies picks up where
// it stopped. `--refresh` (npm run refresh) asks for them all again.
//
// Airing shows are included, unlike generateCasts.js: a name does not change as
// a cast grows. A character nobody had heard of on the day this ran simply reads
// given-name-first until it runs again, and does so on every device alike.
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { anilistRequest } from './src/shared/services/anilistClient.js';
import { preferEnglishName } from './src/shared/utils/anilistFormat.js';
import { characterNameKey } from './src/shared/utils/character.js';
import './src/shared/utils/dubNameTable.js';
import { shortName, shortens, spelledByHand } from './src/shared/utils/longVowels.js';
import { familyWords, packFamilyFirst } from './src/shared/utils/nameOrder.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(ROOT, 'src', 'shared', 'utils', 'familyFirst.js');
const SHORT_OUT = path.join(ROOT, 'src', 'shared', 'utils', 'shortNames.js');

const CACHE = path.join(ROOT, '.anilist-cache', 'names');

const flag = (name) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : null;
};
const LIMIT = Number(flag('--limit') ?? 2000);
if (!Number.isInteger(LIMIT) || LIMIT < 1) throw new Error('--limit takes a whole number');
const REVIEW = flag('--review');
// `--refresh` asks again for any answer over a day old, so a run that dies still picks up.
const REFRESH = process.argv.includes('--refresh');
const DAY = 86_400_000;

// Anybody an import can bring in at its default settings, and a margin: every
// lead, and supporting characters at half the default favourites threshold.
const MIN_SUPPORTING = 50;
const MAX_PAGES = 8;
const BATCH = 50;

async function ask(query, variables = {}) {
  const key = crypto.createHash('sha1').update(JSON.stringify([query, variables])).digest('hex');
  const file = path.join(CACHE, `${key}.json`);
  const cached = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
  if (cached && !(REFRESH && Date.now() - fs.statSync(file).mtimeMs > DAY)) return cached;
  let data;
  try { data = await anilistRequest(query, variables); } catch (err) {
    if (!cached) throw err;
    return cached;
  }
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data));
  return data;
}

// Fifty shows through ONE Page, never one alias a show: AniList counts every
// aliased Media against its 30 a minute (measured 2026-12-29: five aliases cost
// five, a Page of fifty costs one).
const CAST = `id countryOfOrigin title { romaji } characters(sort: [ROLE, FAVOURITES_DESC], perPage: 25, page: $cast) {
  pageInfo { hasNextPage }
  edges { role node { id favourites name { first middle last full native alternative } } } }`;
const POPULAR = `query ($page: Int, $cast: Int) { Page(page: $page, perPage: 50) {
  media(type: ANIME, sort: POPULARITY_DESC, isAdult: false) { ${CAST} } } }`;
const BY_ID = `query ($ids: [Int], $cast: Int) { Page(perPage: 50) { media(id_in: $ids, type: ANIME) { ${CAST} } } }`;

const wanted = (e) => e.role === 'MAIN' || (e.role === 'SUPPORTING' && (e.node?.favourites ?? 0) >= MIN_SUPPORTING);

async function main() {
  const people = new Map();
  // Show id → everyone in it, and whoever is in a Japanese show: 周 is a name in
  // Chinese too, and "Zhou" has no long vowel.
  const casts = new Map();
  const inJapan = new Set();
  let open = [];
  for (let cast = 1; cast <= MAX_PAGES && (cast === 1 || open.length); cast++) {
    const jobs = [];
    if (cast === 1) for (let page = 1; page <= Math.ceil(LIMIT / BATCH); page++) jobs.push([POPULAR, { page, cast }]);
    else for (let i = 0; i < open.length; i += BATCH) jobs.push([BY_ID, { ids: open.slice(i, i + BATCH), cast }]);
    const next = [];
    // All at once: anilistClient.js decides how many are really in flight.
    await Promise.all(jobs.map(async ([query, variables]) => {
      for (const show of (await ask(query, variables))?.Page?.media ?? []) {
        const edges = show.characters?.edges ?? [];
        for (const e of edges) {
          if (!wanted(e)) continue;
          if (!casts.has(show.id)) casts.set(show.id, new Set());
          casts.get(show.id).add(e.node.id);
          if (show.countryOfOrigin === 'JP') inJapan.add(e.node.id);
          if (!people.has(e.node.id)) people.set(e.node.id, { ...e.node, show: show.title?.romaji ?? '' });
        }
        // Leads first, then by favourites: a page ending below the line is the last.
        if (show.characters?.pageInfo?.hasNextPage && edges.length && wanted(edges[edges.length - 1])) next.push(show.id);
      }
    }));
    console.log(`  cast page ${cast}: ${jobs.length} requests, ${people.size} characters so far`);
    open = next.sort((a, b) => a - b);
  }

  const flips = new Map();
  for (const p of people.values()) {
    const n = familyWords(p.name);
    if (n) flips.set(p.id, n);
  }
  fs.writeFileSync(OUT, `// Generated by generateNames.js (npm run generate:names). Do not edit or read.
import { addFamilyFirst } from './dubNames.js';

addFamilyFirst('${packFamilyFirst(flips)}');
`);
  console.log(`${flips.size} of ${people.size} characters are family-first; ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB`);

  // A name the import swaps for an English one ("Princess of the Klaxosaurs")
  // is not romanized Japanese any more.
  const short = new Map();
  for (const p of people.values()) {
    if (inJapan.has(p.id) && !spelledByHand(p.id) && preferEnglishName(p.name) === p.name.full && shortens(p.name)) short.set(p.id, 1);
  }
  // Two castmates must not end up with one name, or a list would hold one of them.
  const clashes = new Set();
  const nameOf = (id) => characterNameKey(short.has(id) ? shortName(people.get(id).name.full) : people.get(id).name.full);
  for (const cast of casts.values()) {
    const seen = new Map();
    for (const id of cast) {
      const key = nameOf(id);
      if (!seen.has(key)) seen.set(key, []);
      seen.get(key).push(id);
    }
    for (const ids of seen.values()) if (ids.length > 1) ids.filter((id) => short.has(id)).forEach((id) => clashes.add(id));
  }
  for (const id of clashes) {
    console.log(`  kept long, a castmate has the short name: ${people.get(id).name.full} (${people.get(id).show})`);
    short.delete(id);
  }
  fs.writeFileSync(SHORT_OUT, `// Generated by generateNames.js (npm run generate:names). Do not edit or read.
import { addShortNames } from './longVowels.js';

addShortNames('${packFamilyFirst(short)}');
`);
  console.log(`${short.size} are spelled shorter in English; ${(fs.statSync(SHORT_OUT).size / 1024).toFixed(0)} KB`);

  // A listed spelling that is neither AniList's nor the short one, but sounds the
  // same: "Tohru", "Gotoh", "Suoh".
  const sound = (s) => characterNameKey(shortName(s)).replace(/oh(?![aiueo])/g, 'o').split(' ').sort().join(' ');
  const doubt = (p) => (p.name.alternative ?? []).filter((a) => a && sound(a) === sound(p.name.full)
    && ![p.name.full, shortName(p.name.full)].some((n) => characterNameKey(n).split(' ').sort().join(' ') === characterNameKey(a).split(' ').sort().join(' ')));

  if (REVIEW) {
    const rows = [...people.values()].sort((a, b) => b.favourites - a.favourites)
      .map((p) => [p.id, p.favourites, flips.get(p.id) ?? 0, short.has(p.id) ? shortName(p.name.full) : '', doubt(p).map((a) => `?${a}`).join(' '), p.name.full, p.name.first, p.name.middle ?? '', p.name.last ?? '', p.name.native ?? '', p.show, (p.name.alternative ?? []).join('; ')].join('\t'));
    fs.writeFileSync(REVIEW, `${rows.join('\n')}\n`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
