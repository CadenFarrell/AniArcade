#!/usr/bin/env node
// Checks DeepGHS's hair and eye colours against each show's own Fandom wiki, and
// drops the ones the two disagree on. What a page says, and what counts as
// disagreeing, is outsideFacts.js (looksFromPage, checkLooks), with tests;
// this file is the lookup, the cache and the report.
//
// Only shows with a wiki in scripts/wiki.js's hand-confirmed map are checked, and
// only characters that already have looks. Twenty pages come in one request, so a
// cold run is a few minutes. A page that cannot be read is not cached, so the
// next run asks again, and its character keeps the last report's verdict meanwhile.
import fs from 'node:fs';
import path from 'node:path';
import { FANDOM_WIKIS, fandomHeaders } from '../scripts/wiki.js';
import { checkLooks, looksFromPage, looksNameKey, wikiFromDrops } from '../src/shared/utils/outsideFacts.js';
import { otherName } from '../src/shared/utils/dubNames.js';
import '../src/shared/utils/dubNameTable.js';

const BATCH = 20;
const CACHE = (wiki) => `fandom-looks-v2-${wiki}.json`;

/** Pages by title: Map<asked title, { title, wikitext }>, or null when the wiki did not answer. */
async function fetchPages(wiki, titles) {
  const url = `https://${wiki}.fandom.com/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&redirects=1&format=json&formatversion=2&titles=${encodeURIComponent(titles.join('|'))}`;
  try {
    const res = await fetch(url, { headers: fandomHeaders, signal: AbortSignal.timeout(60_000) });
    if (!res.ok) return null;
    const q = (await res.json())?.query;
    if (!q) return null;
    const step = new Map([...(q.normalized ?? []), ...(q.redirects ?? [])].map((r) => [r.from, r.to]));
    const byTitle = new Map((q.pages ?? []).filter((p) => !p.missing).map((p) => [p.title, p.revisions?.[0]?.slots?.main?.content ?? '']));
    const out = new Map();
    for (const asked of titles) {
      let t = asked;
      for (let i = 0; i < 4 && step.has(t); i++) t = step.get(t);
      if (byTitle.has(t)) out.set(asked, { title: t, wikitext: byTitle.get(t) });
    }
    return out;
  } catch { return null; }
}

// The titles a character's page may go by: AniList's name and the dub's, either
// way round, long vowels both ways ("Yuuji", "Yuji"), and the given name alone,
// which many single-show wikis use. Redirects cover most of the rest.
const short = (n) => n.replace(/ou\b|ou(?=[^aeiou])/g, 'o').replace(/uu/g, 'u').replace(/oo/g, 'o');
function characterDisplayNames(name) {
  const full = [name, otherName(name)].filter((n) => typeof n === 'string' && n);
  const turned = full.flatMap((n) => { const w = n.split(' '); return w.length > 1 ? [n, [w.at(-1), ...w.slice(0, -1)].join(' ')] : [n]; });
  return [...new Set([...turned, ...turned.map(short), full[0].split(' ')[0], short(full[0].split(' ')[0])])];
}

// The page must be the character's own: every word of its title is in their
// name, or every word of their name is in its title ("Monkey D. Luffy").
function isTheirs(pageTitle, names) {
  const page = looksNameKey(pageTitle.replace(/\s*\([^)]*\)\s*$/, '')).split(' ');
  return names.some((n) => {
    const own = looksNameKey(n).split(' ');
    return page.every((w) => own.includes(w)) || own.every((w) => page.includes(w));
  });
}

async function checkWiki(wiki, characters, { cache, log }) {
  const known = cache.read(CACHE(wiki)) ?? {};
  const todo = characters.filter((c) => !known[c.key]);
  const names = new Map(todo.map((c) => [c.key, characterDisplayNames(c.name)]));
  const asks = [...new Set([...names.values()].flat())];
  const pages = new Map();
  let failed = false;
  for (let i = 0; i < asks.length; i += BATCH) {
    const got = await fetchPages(wiki, asks.slice(i, i + BATCH));
    if (!got) { failed = true; continue; }
    for (const [k, v] of got) pages.set(k, v);
  }
  for (const c of todo) {
    let found = null;
    for (const n of names.get(c.key)) {
      const p = pages.get(n);
      if (!p || !isTheirs(p.title, names.get(c.key))) continue;
      const looks = looksFromPage(p.wikitext);
      if (looks.hair.length || looks.eyes.length) { found = { page: p.title, ...looks }; break; }
    }
    if (found || !failed) known[c.key] = found ?? {};
  }
  cache.write(CACHE(wiki), known);
  if (failed) log(`  ⚠️  ${wiki}: some pages could not be read; those characters keep the last verdict`);
  return known;
}

/**
 * The looks rows with disagreements taken out. `cast` is collect()'s `meta.cast`
 * ({ key, name, shows }). Writes every dropped trait to `report`, to be read.
 */
export async function dropWrongLooks(rows, cast, { cache, log, report }) {
  const castOf = new Map(cast.map((c) => [c.key, c]));
  const byWiki = new Map();
  for (const row of rows) {
    const c = castOf.get(row.key);
    const wiki = c?.shows.map((k) => FANDOM_WIKIS[k]).find(Boolean);
    if (!wiki) continue;
    if (!byWiki.has(wiki)) byWiki.set(wiki, []);
    byWiki.get(wiki).push(c);
  }
  let last = [];
  try { last = JSON.parse(fs.readFileSync(report, 'utf8')); } catch { /* the first run has none */ }
  const stated = new Map();
  let unread = 0;
  const queue = [...byWiki];
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (queue.length) {
      const [wiki, characters] = queue.shift();
      const known = await checkWiki(wiki, characters, { cache, log });
      for (const c of characters) {
        if (known[c.key]?.page) stated.set(c.key, { ...known[c.key], page: `${wiki}: ${known[c.key].page}` });
        else if (!known[c.key]) {
          unread++;
          const before = wikiFromDrops(last, c.name);
          if (before) stated.set(c.key, before);
        }
      }
    }
  }));
  const out = [];
  const gone = [];
  for (const row of rows) {
    const wiki = stated.get(row.key);
    const { looks, dropped } = checkLooks(row.value, wiki);
    for (const d of dropped) gone.push({ character: castOf.get(row.key).name, page: wiki.page, ...d });
    if (looks) out.push({ ...row, value: looks });
  }
  if (report) {
    fs.mkdirSync(path.dirname(report), { recursive: true });
    fs.writeFileSync(report, `${JSON.stringify(gone, null, 1)}\n`);
  }
  log(`  looks checked on a wiki: ${stated.size}/${rows.length}; ${gone.length} colours dropped${unread ? `; ${unread} could not be read` : ''}`);
  return out;
}
