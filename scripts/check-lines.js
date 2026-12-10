// Checks every Famous Line (src/games/aniquiz/famousLines.js) against outside
// sources, so "is this really what they say, and who says it?" has an answer
// a person can open and read instead of Claude's memory. It writes its cache
// and report under .lines-cache/ (gitignored), and touches the repo only with
// --write.
//
//   node scripts/check-lines.js                 run every stage, fetching what the cache lacks
//   node scripts/check-lines.js --offline       the same from the cache alone (a miss is "not checked")
//   node scripts/check-lines.js --stage subs    one stage: subs | wikiquote | fandom | opensubs | scripts
//   node scripts/check-lines.js --show Naruto   only one show's lines (pack fold)
//   node scripts/check-lines.js --list close    print every line with that verdict in full
//                                               (also: decoy, similar, absent, speaker, none)
//   node scripts/check-lines.js --write         also set `src` in famousLines.js on every
//                                               unconfirmed line a source now confirms
//   node scripts/check-lines.js --harvest       collect what the sources quote for each show
//                                               with no confirmed line (see "Harvest" below)
//   node scripts/check-lines.js --resource      the transcript stretches nearest each unconfirmed
//                                               line, to take the source's words from
//   node scripts/check-lines.js --mine [N]      candidate new lines from the transcripts
//                                               (see "Resource and mine" below)
//
// A reworded line is a new line to the cache (its searches are by its text),
// so after rewording run it once online before trusting --offline.
//
// The sources, in the order a line is tried, and why each one is trusted:
//
//   subs       SubArchivist (subs.yakuaru.com): whole-series subtitle text,
//              mostly Crunchyroll's, with a speaker on most cues. Each series
//              downloads ONCE as plain text (`/books/<slug>/export/plaintext`,
//              about a second for a 24-episode show) and every check after
//              that is local. Its own phrase search was tried first and
//              dropped: 7–11 seconds a query, and an exact phrase misses a
//              line that wraps or spells an apostrophe the other way.
//              robots.txt allows everything; it answers 429 with Retry-After
//              when hit fast, and a client with no browser User-Agent gets 520.
//   wikiquote  en.wikiquote.org through the MediaWiki API: episode-cited
//              quotes, often with the speaker in bold. A phrase search finds
//              the page; the page must be about the line's show.
//   fandom     the show's own Fandom wiki (FANDOM_WIKIS), for lines the first
//              two did not confirm: episode pages' quote sections and a few
//              transcripts. Its hit names the page, usually the episode.
//   opensubs  OpenSubtitles' REST API, for films and episodes the other two
//              lack. Needs the user's own free account, from environment
//              variables only (OPENSUBTITLES_API_KEY, _USERNAME, _PASSWORD) —
//              never .env.local, which is production Firebase. Downloads are
//              capped per day (a free account: 20 when this was written), so
//              the stage spends at most OPENSUBS_DAILY of them a run and keeps
//              the count in the cache; search is not counted. It only looks
//              where OPENSUBS_TARGETS (films) and OPENSUBS_LINES (one line's
//              episode, or a film's dub) point, and downloads only a file whose
//              show and episode numbers are the target's.
//   scripts    Springfield! Springfield!'s episode and film scripts (taken
//              from subtitle files; whole series, no limit), for lines no
//              other source confirmed. Wording only: it names no speaker.
//
// A verdict per source per line:
//
//   exact      the whole line, or the line with one of its `alt` endings, is there.
//   close      the words around the blank are there and the ending differs:
//              `found` is what the source says. Reword the line to it, or
//              keep the line's wording as an `alt` if a source has that too.
//   decoy      what the source says in the blank IS one of the line's decoys:
//              a second right answer marked wrong. Replace that decoy.
//   similar    no anchor matched, but one stretch of dialogue holds most of
//              the line's words: a different translation of it, to read.
//   absent     the source has the show and not the line.
//   no-show    the source does not have the show at all.
//
// `speaker` is reported beside a hit when the source names one, and
// `speakerMismatch` when it is not the line's `by` / `pack` / `aka` (one shared
// name word counts as the same person: "Light" is "Light Yagami").
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { FAMOUS_LINES } from '../src/games/aniquiz/famousLines.js';
import { franchiseTitleKey } from '../src/shared/utils/franchise.js';

const CACHE_DIR = '.lines-cache';
const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? null : (args[i + 1] ?? '');
};
const OFFLINE = args.includes('--offline');
const STAGE = flag('--stage');
const ONLY_SHOW = flag('--show');
const LIST = flag('--list');
const runs = (stage) => STAGE === null || STAGE === stage;

// SubArchivist turns a client away without a browser-like User-Agent. Wikimedia
// asks for a descriptive one instead; both are generic on purpose.
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const SCRIPT_UA = 'AniArcadeLineCheck/1.0 (quote verification script for a hobby quiz)';

// ── Fetching, cached and paced ──────────────────────────────────────────────

mkdirSync(path.join(CACHE_DIR, 'http'), { recursive: true });
const cachePath = (key) => path.join(CACHE_DIR, 'http', `${createHash('sha1').update(key).digest('hex')}.json`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// One clock per host, so a slow site is never hammered and a fast one is not
// held up by it.
const lastHit = new Map();
const GAP_MS = { 'subs.yakuaru.com': 1500, 'en.wikiquote.org': 1500, 'api.opensubtitles.com': 1100 };

/**
 * GETs a URL through the cache. A cached answer is returned whatever its age:
 * the sources change slowly and a re-run must not re-spend anything. Offline,
 * a miss is null. Only a 200 is cached, so a 429 or an outage is retried next
 * run rather than remembered as "absent".
 */
async function fetchText(url, { headers = {} } = {}) {
  const file = cachePath(url);
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')).body;
  if (OFFLINE) return null;
  const host = new URL(url).host;
  for (let attempt = 0; attempt < 6; attempt++) {
    const wait = (lastHit.get(host) ?? 0) + (GAP_MS[host] ?? 1000) - Date.now();
    if (wait > 0) await sleep(wait);
    lastHit.set(host, Date.now());
    let res;
    try {
      res = await fetch(url, { headers, signal: AbortSignal.timeout(600_000) });
    } catch (err) {
      console.error(`  network error on ${url}: ${err.message}; retrying`);
      await sleep(5000 * (attempt + 1));
      continue;
    }
    if ([429, 502, 503, 504, 520, 522, 524].includes(res.status)) {
      const after = Number(res.headers.get('retry-after'));
      const ms = Number.isFinite(after) && after > 0 ? after * 1000 : 10000 * (attempt + 1);
      console.error(`  ${res.status} from ${host}; waiting ${Math.round(ms / 1000)}s`);
      await sleep(ms);
      continue;
    }
    const text = await res.text();
    if (!res.ok) {
      console.error(`  ${res.status} on ${url}`);
      return null;
    }
    writeFileSync(file, JSON.stringify({ url, body: text }));
    return text;
  }
  console.error(`  gave up on ${url}`);
  return null;
}

// ── Text ────────────────────────────────────────────────────────────────────

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”' };
const decode = (s) => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);

/**
 * The comparison fold: case, accents, and every punctuation mark gone, and an
 * apostrophe dropped rather than spaced ("That’s" → "thats"), because subtitle
 * files mix ’ and ' freely. Long vowels are left alone ("Ōtani" folds to
 * "otani", "Ootani" stays "ootani"): a name rarely sits in the blank, and
 * folding "oo" would merge real words.
 */
const fold = (s) => decode(s)
  // "ǃ" (U+01C3) is a LETTER that looks like "!": Wikiquote's Demon Slayer
  // page types it, and as a letter it glued itself to the word before.
  .replace(/ǃ/g, '!')
  .normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .toLowerCase()
  .replace(/[’‘'`]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim();
const wordsOf = (s) => fold(s).split(' ').filter(Boolean);

// Words too common to say a stretch of dialogue is THIS line. Folded, so
// "don't" is "dont".
const STOP = new Set(('a an the i im ive ill id you youre youll your me my mine we were our us he hes him his she shes her '
  + 'it its they theyre them their is am are was be been being to of in on at for with and or but if so that thats this '
  + 'what whats who not no do does did dont doesnt didnt will wont can cant just all have has had as by from up out there '
  + 'here then than now get got gonna wanna one some any how why when where').split(' '));
const contentWords = (s) => [...new Set(wordsOf(s).filter((w) => w.length > 2 && !STOP.has(w)))];

/** A line split at its one [blank]: the words before, the blank, the words after. */
function parts(entry) {
  const m = /^(.*)\[([^\]]+)\](.*)$/s.exec(entry.line);
  return { lead: m[1], ending: m[2], tail: m[3], plain: entry.line.replace(/[[\]]/g, '') };
}

/** Every way the line can be written out in full: its own ending, then each `alt`. */
const fullForms = (entry) => {
  const { lead, ending, tail } = parts(entry);
  return [ending, ...(entry.alt ?? [])].map((e) => fold(`${lead} ${e} ${tail}`));
};

// ── Matching ────────────────────────────────────────────────────────────────

/**
 * A source's dialogue as one searchable string. Cues are `{ text, speaker?,
 * where? }` — a subtitle cue, or one quote. They are joined because a subtitle
 * splits a sentence across cues as often as not; `starts` maps a position in
 * `joined` back to its cue, which is where the speaker and episode come from.
 */
function corpus(cues) {
  let joined = ' ';
  const starts = [];
  const kept = [];
  for (const cue of cues) {
    const f = fold(cue.text);
    if (!f) continue;
    // A cue that repeats the one before it is an echo (a chant, a shout
    // typeset once a voice): kept, it splits a line the show says once
    // ("One hundred push-ups!" ×3 before "One hundred sit-ups!").
    if (f === kept.at(-1)?.f) continue;
    starts.push(joined.length);
    kept.push({ ...cue, words: null, f });
    joined += `${f} `;
  }
  return { joined, starts, cues: kept };
}

const cueIndex = (c, pos) => {
  let lo = 0;
  let hi = c.starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (c.starts[mid] <= pos) lo = mid;
    else hi = mid - 1;
  }
  return lo;
};
const hitAt = (c, from, to) => {
  const a = cueIndex(c, from);
  const b = Math.min(cueIndex(c, to), a + 3);
  const cue = c.cues[a];
  return {
    speaker: cue.speaker ?? null,
    where: cue.where ?? null,
    context: c.cues.slice(a, b + 1).map((x) => x.text).join(' / '),
  };
};

/**
 * Looks for one line in a corpus. Returns a verdict object, or null when
 * nothing of the line is there. Order: the whole line; then the words beside
 * the blank, reading what fills it; then any short stretch holding most of
 * the line's words.
 */
function matchLine(entry, c) {
  for (const full of fullForms(entry)) {
    const at = c.joined.indexOf(` ${full} `);
    if (at !== -1) return { verdict: 'exact', ...hitAt(c, at + 1, at + full.length) };
  }

  const { lead, ending, tail, plain } = parts(entry);
  const leadWs = wordsOf(lead);
  const tailWs = wordsOf(tail);
  const endWs = wordsOf(ending);
  const decoys = entry.decoys.map(wordsOf);
  // An anchor is a sighting of the line by itself when it is five words or
  // more, or the line's whole lead-in of three or more ("The springtime of").
  // A shorter one ("I will make it", "Art is") is everywhere, so it only
  // counts when what follows shares a word with the real ending.
  const tries = [];
  if (leadWs.length >= 2) tries.push({ anchor: leadWs.slice(-6), after: true, whole: leadWs.length <= 6 });
  if (tailWs.length >= 2) tries.push({ anchor: tailWs.slice(0, 6), after: false, whole: tailWs.length <= 6 });
  if (leadWs.length >= 4) tries.push({ anchor: leadWs.slice(-4), after: true, whole: false });
  for (const { anchor: aw, after, whole } of tries) {
    const anchor = ` ${aw.join(' ')} `;
    const free = aw.length >= 5 || (whole && aw.length >= 3);
    let best = null;
    for (let at = c.joined.indexOf(anchor); at !== -1; at = c.joined.indexOf(anchor, at + 1)) {
      const foundWs = after
        ? c.joined.slice(at + anchor.length).split(' ').slice(0, endWs.length + 2)
        : c.joined.slice(0, at).trim().split(' ').slice(-(endWs.length + 2));
      // Shared stop words ("a", "no") say nothing about the ending.
      const overlap = endWs.filter((w) => !STOP.has(w) && foundWs.includes(w)).length;
      if (!free && overlap === 0) continue;
      if (!best || overlap > best.overlap) best = { at, foundWs, overlap };
    }
    if (!best) continue;
    const fw = best.foundWs;
    const isDecoy = decoys.some((dw) => (after
      ? dw.every((w, i) => fw[i] === w)
      : dw.every((w, i) => fw[fw.length - dw.length + i] === w)));
    return {
      verdict: isDecoy ? 'decoy' : 'close',
      found: fw.join(' '),
      ...hitAt(c, best.at + 1, best.at + anchor.length),
    };
  }

  // A different translation: a window of up to three cues holding at least
  // three quarters of the line's content words (and at least three of them).
  const want = contentWords(plain);
  if (want.length < 3) return null;
  let best = null;
  for (let i = 0; i < c.cues.length; i++) {
    const cue = c.cues[i];
    cue.words ??= new Set(cue.f.split(' '));
    if (!want.some((w) => cue.words.has(w))) continue;
    const seen = new Set();
    for (let j = i; j < Math.min(i + 3, c.cues.length); j++) {
      c.cues[j].words ??= new Set(c.cues[j].f.split(' '));
      for (const w of want) if (c.cues[j].words.has(w)) seen.add(w);
    }
    const score = seen.size / want.length;
    if (seen.size >= 3 && score >= 0.75 && (!best || score > best.score)) best = { i, score };
  }
  if (!best) return null;
  return { verdict: 'similar', score: Math.round(best.score * 100) / 100, ...hitAt(c, c.starts[best.i], c.starts[Math.min(best.i + 2, c.cues.length - 1)]) };
}

/**
 * True when a source's speaker name is the line's speaker: one shared name
 * word, or a label that is the start of one of the speaker's names. Subtitle
 * files label speakers however their typesetter did — "Ar" for Armin, "Kage",
 * "aya", "(Flashback) K" — so a shortened label is the same person, not a
 * disagreement.
 */
function sameSpeaker(entry, name) {
  if (!name || !entry.by) return true;
  const theirs = wordsOf(name).filter((w) => w !== 'flashback' && w !== 'voice' && w !== 'vo');
  const ours = [entry.by, entry.pack, ...(entry.aka ?? [])].filter(Boolean).flatMap(wordsOf);
  return theirs.some((t) => ours.some((w) => w === t || (t.length >= 1 && w.startsWith(t) && t.length < w.length && t.length <= 4)));
}

// ── Stage: SubArchivist ─────────────────────────────────────────────────────

const SA = 'https://subs.yakuaru.com';
// Book slugs whose title does not fold to the pack's spelling of the same
// show, mapped to the pack title. Filled from a run's "no-show" list by
// reading the archive's book list by hand.
const BOOK_ALIASES = {
  drstone: 'Dr. STONE',
  'frieren-beyond-journeys-end': 'Frieren: Beyond Journey’s End',
  'konosuba-gods-blessing-on-this-wonderful-world': "KONOSUBA -God's blessing on this wonderful world!",
  'hells-paradise': 'Hell’s Paradise',
  'the-saga-of-tanya-the-evil': 'Saga of Tanya the Evil',
  'case-closed-detective-conan': 'Detective Conan',
  'fruits-basket-2019': 'Fruits Basket (2019)',
  // The 2024 remake: it follows the 2008 series' script closely, and a line
  // it words differently comes back "close", to be read.
  'spice-and-wolf-merchant-meets-the-wise-wolf': 'Spice and Wolf',
};

async function saBooks() {
  const books = [];
  for (let page = 1; page < 200; page++) {
    const html = await fetchText(`${SA}/books?page=${page}`, { headers: { 'User-Agent': BROWSER_UA } });
    if (!html) break;
    const found = [...html.matchAll(/<a href="https:\/\/subs\.yakuaru\.com\/books\/([^"/]+)"[\s\S]*?entity-list-item-name[^>]*>([^<]+)</g)]
      .map((m) => ({ slug: m[1], title: decode(m[2]).trim() }));
    const fresh = found.filter((b) => !books.some((x) => x.slug === b.slug));
    if (!fresh.length) break;
    books.push(...fresh);
  }
  return books;
}

/** The archive's books for a line's show and its `also` shows. */
function booksFor(entry, books) {
  const keys = [entry.show, ...(entry.also ?? [])].map(franchiseTitleKey);
  return books.filter((b) => {
    const k = franchiseTitleKey(BOOK_ALIASES[b.slug] ?? b.title);
    return keys.some((key) => k === key || k.startsWith(`${key} `));
  }).map((b) => b.slug);
}

/**
 * A book's plain-text export as cues. Its shape, per episode:
 *
 *   E1 - The Journey's End        the episode's heading
 *   Source: Crunchyroll           …credits…
 *   SIGN    Beyond Journey's End  on-screen text, never dialogue
 *   [01:59] Himmel                a cue: time and speaker ("---" when unknown)
 *       Frieren.                  its text, indented, one row per subtitle line
 */
function bookCues(text) {
  const cues = [];
  let heading = null;
  let where = null;
  let cur = null;
  const flush = () => {
    if (cur?.text) cues.push(cur);
    cur = null;
  };
  for (const raw of text.split(/\r?\n/)) {
    const cue = /^\[(\d+:\d+(?::\d+)?)\]\s*(.*)$/.exec(raw);
    if (cue) {
      flush();
      const speaker = cue[2].trim();
      cur = { speaker: speaker && speaker !== '---' && !speaker.startsWith('[') ? speaker : null, text: '', where };
    } else if (/^\s{2,}\S/.test(raw)) {
      // Some files kept their ASS line breaks as a literal "\n" or "\N".
      if (cur) cur.text = `${cur.text} ${raw.trim().replace(/\\[nN]/g, ' ')}`.trim();
    } else {
      flush();
      if (raw.startsWith('Source:')) where = heading;
      else if (raw.trim() && !raw.startsWith('SIGN')) heading = raw.trim();
    }
  }
  flush();
  return cues;
}

const bookCorpora = new Map();
async function bookCorpus(slug) {
  if (bookCorpora.has(slug)) return bookCorpora.get(slug);
  const headers = { 'User-Agent': BROWSER_UA };
  let text = await fetchText(`${SA}/books/${slug}/export/plaintext`, { headers });
  if (!text) {
    // A long-runner's whole-book export fails server-side (One Piece answers
    // 500), but each chapter — a season or arc — exports on its own.
    const page = await fetchText(`${SA}/books/${slug}`, { headers });
    const chapters = [...new Set([...(page ?? '').matchAll(/href="(https:\/\/subs\.yakuaru\.com\/books\/[^"/]+\/chapter\/[^"/]+)"/g)].map((m) => m[1]))];
    const parts = [];
    for (const ch of chapters) parts.push(await fetchText(`${ch}/export/plaintext`, { headers }));
    text = parts.filter(Boolean).join('\n') || null;
  }
  const c = text ? corpus(bookCues(text)) : null;
  // Lines come grouped by show, so the last few books are all that is reused.
  if (bookCorpora.size >= 4) bookCorpora.delete(bookCorpora.keys().next().value);
  bookCorpora.set(slug, c);
  return c;
}

const RANK = { exact: 0, decoy: 1, close: 2, similar: 3 };
async function checkSubs(entry, books) {
  const slugs = booksFor(entry, books);
  if (!slugs.length) return { verdict: 'no-show' };
  let best = null;
  let read = 0;
  for (const slug of slugs) {
    const c = await bookCorpus(slug);
    if (!c) continue;
    read += 1;
    const m = matchLine(entry, c);
    if (m && (!best || RANK[m.verdict] < RANK[best.verdict])) best = { ...m, url: `${SA}/books/${slug}` };
  }
  if (!read) return { verdict: 'unread', books: slugs };
  return best ?? { verdict: 'absent', books: slugs };
}

// ── Stage: Wikiquote ────────────────────────────────────────────────────────

const WQ = 'https://en.wikiquote.org/w/api.php';
const wqHeaders = { 'User-Agent': SCRIPT_UA };

/** Wikitext as cues: one per bullet row, the speaker from a bold name before a colon. */
function wqCues(wikitext) {
  const cues = [];
  for (const raw of wikitext.split('\n')) {
    if (!/^[*:#]/.test(raw)) continue;
    let s = raw.replace(/^[*:#]+\s*/, '');
    // "'''Light''': text" or "'''Light:''' text". A quote whose speaker is on
    // a sub-bullet of its own gets no speaker: too loose to compare.
    const sp = /^'''([^']+?):?'''\s*:?\s*/.exec(s);
    let speaker = null;
    if (sp) {
      speaker = sp[1].trim();
      s = s.slice(sp[0].length);
    }
    const text = s
      .replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, ' ')
      .replace(/\{\{[^{}]*\}\}/g, ' ')
      .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1')
      .replace(/\[https?:\S+\s*([^\]]*)\]/g, '$1')
      .replace(/'{2,}/g, '')
      .replace(/<[^>]+>/g, ' ');
    cues.push({ speaker, text });
  }
  return cues;
}

/** Phrases to search Wikiquote with: the words around the blank, then the line's start and end. */
function wqPhrases(entry) {
  const { lead, ending, tail, plain } = parts(entry);
  const strip = (s) => s.replace(/[“”"[\]]/g, ' ').trim().split(/\s+/).filter(Boolean);
  const around = [...strip(lead).slice(-3), ...strip(ending), ...strip(tail).slice(0, 2)].slice(0, 7);
  const all = strip(plain);
  const out = [around.join(' '), all.slice(0, 7).join(' '), all.slice(-7).join(' ')];
  return [...new Set(out.filter((p) => p.split(' ').length >= 2))];
}

async function wqSearch(phrase) {
  const url = `${WQ}?action=query&list=search&format=json&formatversion=2&srlimit=10&srsearch=${encodeURIComponent(`"${phrase}"`)}`;
  const text = await fetchText(url, { headers: wqHeaders });
  if (!text) return [];
  try {
    return JSON.parse(text).query.search.map((r) => r.title);
  } catch {
    return [];
  }
}

/** The show's own Wikiquote pages (at most two), by a title search. */
async function wqShowTitles(entry) {
  const url = `${WQ}?action=query&list=search&format=json&formatversion=2&srlimit=10&srnamespace=0&srsearch=${encodeURIComponent(entry.show)}`;
  const text = await fetchText(url, { headers: wqHeaders });
  try {
    return JSON.parse(text).query.search.map((r) => r.title).filter((t) => aboutShow(entry, t)).slice(0, 2);
  } catch {
    return [];
  }
}

/** A Wikiquote page is about the line's show when its title folds to it (or begins with it). */
function aboutShow(entry, title) {
  const t = franchiseTitleKey(title.replace(/\s*\((?:anime|manga|film|TV series|\d{4} film)\)$/i, ''));
  return [entry.show, ...(entry.also ?? [])].map(franchiseTitleKey)
    .some((k) => t === k || t.startsWith(`${k} `) || k.startsWith(`${t} `));
}

async function checkWikiquote(entry) {
  const titles = new Set();
  for (const p of wqPhrases(entry)) {
    for (const t of await wqSearch(p)) if (aboutShow(entry, t)) titles.add(t);
    if (titles.size) break;
  }
  // The show's own page too, found by its title: a phrase search misses a
  // line its index splits differently (the harvest, 2026-12-09, found Darker
  // than Black's "Contractors are liars. I'm no different." on the show's page
  // word for word, which the phrase search had not).
  for (const t of await wqShowTitles(entry)) titles.add(t);
  if (!titles.size) return { verdict: 'absent' };
  let best = null;
  for (const title of titles) {
    const url = `${WQ}?action=parse&format=json&formatversion=2&prop=wikitext&page=${encodeURIComponent(title)}`;
    const text = await fetchText(url, { headers: wqHeaders });
    let wikitext;
    try {
      wikitext = JSON.parse(text).parse.wikitext;
    } catch {
      continue;
    }
    const m = matchLine(entry, corpus(wqCues(wikitext)));
    if (m && (!best || RANK[m.verdict] < RANK[best.verdict])) {
      best = { ...m, url: `https://en.wikiquote.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}` };
    }
  }
  return best ?? { verdict: 'absent' };
}

// ── Stage: Fandom ───────────────────────────────────────────────────────────
//
// Each show's own Fandom wiki, through the MediaWiki API every Fandom wiki
// serves at /api.php. Episode pages carry a "Quotes" section, character pages
// a quote box, and a few wikis whole transcripts (Code Geass), so a phrase
// search there finds the line AND the episode it is from, which is what an
// OpenSubtitles episode check needs. Fan-written like Wikiquote, and trusted
// the same way: a line counts only word for word.
//
// The wiki per show is hand-kept, because Fandom's cross-wiki search sits
// behind a Cloudflare challenge and Wikidata's "Fandom wiki ID" (P4073) is on
// almost no anime. Every entry was confirmed to exist by its siteinfo
// (2026-12-09); a guess by the show's first word is how "Demon Wiki" and "Blue
// Wiki" turned up, so no entry is a guess. A show missing here has no wiki
// that could be found (Toradora!, Assassination Classroom, Saiki K., The
// Quintessential Quintuplets, March comes in like a lion, Nozaki-kun,
// Shikimori, the Shinkai films but Your Name and Weathering).

const FANDOM_WIKIS = Object.fromEntries(Object.entries({
  'Naruto': 'naruto',
  'ONE PIECE': 'onepiece',
  'Attack on Titan': 'attackontitan',
  'Demon Slayer: Kimetsu no Yaiba': 'kimetsu-no-yaiba',
  'JUJUTSU KAISEN': 'jujutsu-kaisen',
  'Death Note': 'deathnote',
  'My Hero Academia': 'myheroacademia',
  'Hunter x Hunter (2011)': 'hunterxhunter',
  'One-Punch Man': 'onepunchman',
  'Tokyo Ghoul': 'tokyoghoul',
  'Fullmetal Alchemist: Brotherhood': 'fma',
  'Your Name.': 'kiminonawa',
  'HAIKYU!!': 'haikyuu',
  'Violet Evergarden': 'violet-evergarden',
  'Vinland Saga': 'vinlandsaga',
  'No Game, No Life': 'no-game-no-life',
  'Code Geass: Lelouch of the Rebellion': 'codegeass',
  "JoJo's Bizarre Adventure (TV)": 'jojo',
  'Cowboy Bebop': 'cowboybebop',
  'Gurren Lagann': 'gurrenlagann',
  'Kill la Kill': 'kill-la-kill',
  'Bleach': 'bleach',
  "KONOSUBA -God's blessing on this wonderful world!": 'konosuba',
  'Black Butler': 'kuroshitsuji',
  'The Eminence in Shadow': 'the-eminence-in-shadow',
  'Gintama': 'gintama',
  'Komi Can’t Communicate': 'komisan',
  'My Teen Romantic Comedy SNAFU': 'oregairu',
  'The Melancholy of Haruhi Suzumiya': 'haruhi',
  'Bakemonogatari': 'bakemonogatari',
  'Puella Magi Madoka Magica': 'madoka',
  'Fate/stay night': 'typemoon',
  'Steins;Gate': 'steins-gate',
  "Kuroko's Basketball": 'kurokonobasuke',
  'Hajime no Ippo: The Fighting!': 'ippo',
  'Pokémon': 'pokemon',
  'Sailor Moon': 'sailormoon',
  'Trigun': 'trigun',
  'Spice and Wolf': 'spiceandwolf',
  'Serial Experiments Lain': 'lain',
  'Spirited Away': 'ghibli',
  'Princess Mononoke': 'ghibli',
  'Howl‘s Moving Castle': 'ghibli',
  'Grave of the Fireflies': 'ghibli',
  'Soul Eater': 'souleater',
  'Hellsing': 'hellsing',
  'Yu Yu Hakusho: Ghostfiles': 'yuyuhakusho',
  'DARLING in the FRANXX': 'darling-in-the-franxx',
  'SPY x FAMILY': 'spy-x-family',
  'Made in Abyss': 'madeinabyss',
  'Darker than Black': 'darkerthanblack',
  'OSHI NO KO': 'oshinoko',
  'The Seven Deadly Sins': 'nanatsu-no-taizai',
  'Akame ga Kill!': 'akamegakill',
  'Weathering With You': 'weatheringwithyou',
  'I Want to Eat Your Pancreas': 'i-want-to-eat-your-pancreas',
  'Monster': 'monster',
  'A Silent Voice': 'koenokatachi',
  'The Rising of the Shield Hero': 'shield-hero',
  'Blue Exorcist': 'aonoexorcist',
  'Kakegurui': 'kakegurui',
  'Your lie in April': 'shigatsu-wa-kimi-no-uso',
  'Noragami': 'noragami',
  'Parasyte -the maxim-': 'parasyte',
  'Death Parade': 'death-parade',
  'Mushoku Tensei: Jobless Reincarnation': 'mushokutensei',
  'PSYCHO-PASS': 'psychopass',
  'BLUE LOCK': 'bluelock',
  'Solo Leveling': 'solo-leveling',
  'Angel Beats!': 'angelbeats',
  'The Future Diary': 'futurediary',
  'Cyberpunk: Edgerunners': 'cyberpunk',
  'DAN DA DAN': 'dandadan',
  'Wotakoi: Love is Hard for Otaku': 'wotakoi',
  'Overlord': 'overlord',
  'The Irregular at Magic High School': 'mahouka-koukou-no-rettousei',
  'Durarara!!': 'durarara',
  'GOBLIN SLAYER': 'goblin-slayer',
  'Clannad': 'clannad',
  'Kaiju No. 8': 'kaiju-no-8',
  "DON'T TOY WITH ME, MISS NAGATORO": 'nagatoro',
  'BEASTARS': 'beastars',
  'Ouran High School Host Club': 'ouran',
  'Nisekoi': 'nisekoi',
  'TONIKAWA: Over The Moon For You': 'tonikaku-kawaii',
  'Terror in Resonance': 'zankyounoterror',
  'Plastic Memories': 'plastic-memories',
  'Fruits Basket (2019)': 'fruitsbasket',
  'Call of the Night': 'call-of-the-night',
  'K-ON!': 'k-on',
  'Welcome to the N-H-K': 'welcometothenhk',
  'Danganronpa: The Animation': 'danganronpa',
  'Yuri!!! on ICE': 'yurionice',
  'Delicious in Dungeon': 'delicious-in-dungeon',
  'SAKAMOTO DAYS': 'sakamoto-days',
  'Perfect Blue': 'satoshikon',
  'Paprika': 'satoshikon',
  'Cells at Work!': 'cellsatwork',
  'Beyond the Boundary': 'beyond-the-boundary',
  'Angels of Death': 'satsuriku-no-tenshi',
  'Toilet-bound Hanako-kun': 'hanako-kun',
  'Maid-Sama!': 'kaichouwamaidsama',
  'High School DxD': 'highschooldxd',
  'Magi: The Labyrinth of Magic': 'magi',
  'Guilty Crown': 'guiltycrown',
  'Log Horizon': 'log-horizon',
  'SK8 the Infinity': 'sk8theinfinity',
  'Blue Spring Ride': 'ao-haru-ride',
  'Kiznaiver': 'kiznaiver',
  'The Pet Girl of Sakurasou': 'sakurasou',
  'Golden Time': 'goldentime',
  'Love, Chunibyo & Other Delusions': 'chunibyo',
  'Devilman Crybaby': 'devilman',
  'BANANA FISH': 'banana-fish',
  'Nichijou - My Ordinary Life': 'nichijou',
  'WONDER EGG PRIORITY': 'wonder-egg-priority',
  'The Misfit of Demon King Academy: History’s Strongest Demon King Reincarnates and Goes to School with His Descendants': 'maou-gakuin',
  'BOCCHI THE ROCK!': 'bocchi-the-rock',
  'Seraph of the End: Vampire Reign': 'owarinoseraph',
  "Vivy -Fluorite Eye's Song-": 'vivy-fluorite-eyes-song',
  'Record of Ragnarok': 'record-of-ragnarok',
  'Hyouka': 'hyouka',
  'Gintama.': 'gintama',
}).map(([show, wiki]) => [franchiseTitleKey(show), wiki]));

const fandomHeaders = { 'User-Agent': SCRIPT_UA };

/**
 * Splits a wikitext's templates out, innermost first. A quote template
 * ({{Quote|text|speaker|…}}, {{Cquote}}, {{Quotation|quote=…|speaker=…}}, the
 * names differ by wiki) becomes a "'''Speaker''': text" row of its own, the
 * shape the cue reader already knows; every other template is dropped.
 */
function unTemplate(wikitext) {
  let s = wikitext.replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1');
  for (let guard = 0; guard < 50 && s.includes('{{'); guard++) {
    const next = s.replace(/\{\{([^{}]*)\}\}/g, (_, body) => {
      const [name, ...params] = body.split('|');
      if (!/quot/i.test(name)) return ' ';
      const named = {};
      const positional = [];
      for (const p of params) {
        const eq = /^\s*([a-z0-9 _-]+?)\s*=([\s\S]*)$/i.exec(p);
        if (eq) named[eq[1].toLowerCase()] = eq[2].trim();
        else positional.push(p.trim());
      }
      const text = named.quote ?? named.text ?? named['1'] ?? positional[0] ?? '';
      const speaker = named.speaker ?? named.character ?? named.char ?? named.by ?? named.author ?? named['2'] ?? positional[1] ?? '';
      const who = speaker.replace(/<[^>]+>|'{2,}/g, '').split(/[,(]/)[0].trim();
      return `\n${who ? `'''${who}''': ` : ''}${text.replace(/\n+/g, ' ')}\n`;
    });
    if (next === s) break;
    s = next;
  }
  return s;
}

/**
 * A Fandom page as cues — only what the page presents as SPOKEN: a quote
 * template, a "'''Name''': text" or transcript "Name: text" row, or a stretch
 * in quotation marks inside prose. A plot summary's paraphrase is not a
 * source for wording, and the first run proved it: Code Geass's episode
 * summary says Diethard tells Kallen "that you can't change the world without
 * getting your hands dirty", in the narrator's words.
 */
function fandomCues(wikitext) {
  const cues = [];
  for (const raw of unTemplate(wikitext).split('\n')) {
    let s = raw.replace(/^[*:#;]+\s*/, '').trim();
    if (!s || /^(==|\{\||\|[-}]?|!|\[\[(File|Category|Image):)/i.test(s)) continue;
    let speaker = null;
    const sp = /^'''([^']+?):?'''\s*:?\s*/.exec(s) ?? /^([A-Z][\w.'’ -]{1,30}):\s+/.exec(s);
    if (sp) {
      speaker = sp[1].trim();
      s = s.slice(sp[0].length);
    }
    const text = s
      .replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, ' ')
      .replace(/\[https?:\S+\s*([^\]]*)\]/g, '$1')
      .replace(/'{2,}/g, '')
      .replace(/<[^>]+>/g, ' ');
    if (sp) {
      cues.push({ speaker, text });
      continue;
    }
    for (const q of text.matchAll(/["“]([^"“”]{6,}?)["”]/g)) cues.push({ speaker: null, text: q[1] });
  }
  return cues;
}

// A line of four words or fewer ("I am... Zero") turns up inside longer
// quotes that are not it ("Yes, I am Zero, the man who leads…"), so on a wiki
// it counts only as the start of what is quoted.
function shortLineHolds(entry, m) {
  const plain = fold(parts(entry).plain);
  if (plain.split(' ').length > 4) return true;
  return fullForms(entry).some((f) => fold(m.context).startsWith(f)) || fold(m.context).startsWith(plain);
}

// Narrow on purpose: an episode can be called "…Game…" or "…Song…", and a
// character's page sits in "Manga characters" while quoting the anime.
const NOT_ANIME_PAGE = /\b(chapter|volume|image gallery|character song|popularity polls?)\b|\((manga|game|video game|novel|light novel)\)|\barc$/i;
const NOT_ANIME_CATEGORY = /\[\[Category:\s*((manga|light[ _]novel)[ _])?(chapters?|volumes?|video[ _]games?|games?|novels?|character[ _]songs?|albums?|story[ _]arcs?)\s*(\||\]\])/i;

const fandomWiki = (entry) => [entry.show, ...(entry.also ?? [])]
  .map((t) => FANDOM_WIKIS[franchiseTitleKey(t)]).find(Boolean) ?? null;

async function checkFandom(entry) {
  const wiki = fandomWiki(entry);
  if (!wiki) return { verdict: 'no-show' };
  const api = `https://${wiki}.fandom.com/api.php`;
  const titles = new Set();
  for (const p of wqPhrases(entry)) {
    const url = `${api}?action=query&list=search&srwhat=text&format=json&formatversion=2&srlimit=6&srsearch=${encodeURIComponent(`"${p}"`)}`;
    const text = await fetchText(url, { headers: fandomHeaders });
    try {
      for (const r of JSON.parse(text).query.search) titles.add(r.title);
    } catch { /* an error page: no titles */ }
    if (titles.size) break;
  }
  // The speaker's own page and its /Quotes subpage too: a character page's
  // quote box is where a wiki keeps the lines it thinks are famous, and the
  // phrase search can miss it (Kuroko's Aomine, found by the harvest).
  const speakerPages = [entry.by, ...(entry.aka ?? [])].filter((n) => n && n.includes(' ')).flatMap((n) => [n, `${n}/Quotes`]);
  const ordered = [...new Set([...[...titles].slice(0, 6), ...speakerPages])];
  if (!ordered.length) return { verdict: 'absent' };
  let best = null;
  for (const title of ordered) {
    const url = `${api}?action=parse&format=json&formatversion=2&prop=wikitext&redirects=1&page=${encodeURIComponent(title)}`;
    const text = await fetchText(url, { headers: fandomHeaders });
    let wikitext;
    try {
      wikitext = JSON.parse(text).parse.wikitext;
    } catch {
      continue;
    }
    // A wiki covers the manga, games and songs too, and only the anime counts
    // (famousLines.js's "only lines spoken in an anime"). The first run's
    // review caught a manga chapter (Death Note's "Answer", Vinland Saga's
    // "Chapter 7"), a character song, a game page and an image caption.
    if (NOT_ANIME_PAGE.test(title) || NOT_ANIME_CATEGORY.test(wikitext)) continue;
    let m = matchLine(entry, corpus(fandomCues(wikitext)));
    if (m?.verdict === 'exact' && !shortLineHolds(entry, m)) m = { ...m, verdict: 'similar', note: 'short line inside a longer quote' };
    if (m && (!best || RANK[m.verdict] < RANK[best.verdict])) {
      best = { ...m, where: title, url: `https://${wiki}.fandom.com/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}` };
    }
    if (best?.verdict === 'exact') break;
  }
  return best ?? { verdict: 'absent' };
}

// ── Stage: OpenSubtitles ────────────────────────────────────────────────────

const OS = 'https://api.opensubtitles.com/api/v1';
const OPENSUBS_DAILY = Number(process.env.OPENSUBS_DAILY ?? 20);
const budgetFile = path.join(CACHE_DIR, 'opensubs-budget.json');
const today = new Date().toISOString().slice(0, 10);
const readBudget = () => {
  const b = existsSync(budgetFile) ? JSON.parse(readFileSync(budgetFile, 'utf8')) : {};
  return b.day === today ? b : { day: today, used: 0 };
};
let osToken = null;

function osHeaders(json = false) {
  return {
    'Api-Key': process.env.OPENSUBTITLES_API_KEY,
    'User-Agent': 'AniArcadeLineCheck v1.0',
    Accept: 'application/json',
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    ...(osToken ? { Authorization: `Bearer ${osToken}` } : {}),
  };
}

async function osLogin() {
  if (osToken) return osToken;
  const res = await fetch(`${OS}/login`, {
    method: 'POST',
    headers: osHeaders(true),
    body: JSON.stringify({ username: process.env.OPENSUBTITLES_USERNAME, password: process.env.OPENSUBTITLES_PASSWORD }),
  });
  if (!res.ok) throw new Error(`OpenSubtitles login failed: ${res.status} ${await res.text()}`);
  osToken = (await res.json()).token;
  return osToken;
}

/** SRT text as cues (no speakers: SRT has none). */
const srtCues = (srt) => srt.replace(/\r/g, '').split(/\n\n+/).map((block) => {
  const rows = block.split('\n').filter((l) => l && !/^\d+$/.test(l) && !/-->/.test(l));
  return { speaker: null, text: rows.join(' ').replace(/<[^>]+>|\{[^}]*\}/g, ' ') };
}).filter((c) => c.text.trim());

/**
 * One subtitle file for a film or an episode, by title search. `target` is
 * `{ query, year?, season?, episode?, ver?, title? }`. Only English results
 * that are not machine- or AI-translated count, and for an episode only a
 * result whose show and episode numbers are the target's: a search for
 * "Naruto" also answers with Shippuden, and a download is too scarce to spend
 * on the wrong file. `ver: 'dub'` prefers a file made from the English dub
 * (a release or comment naming the dub, Funimation or closed captions, or a
 * hearing-impaired file, which is transcribed from the audio), because a
 * dub's line is only in a dub's captions. A dub target downloads nothing
 * that does not look like the dub: the first run (2026-12-09) took a
 * fan-sub file for Attack on Titan's first episode while "EN_Dubtitles" sat
 * two places down. A release name is also read for the episode it claims,
 * because the site's own numbers are sometimes wrong (My Hero Academia's
 * "S1E2" was an OVA). `skip` is file ids already read and found wanting.
 * Nothing that fits is `{ miss: [what the search did find] }`, read from the
 * cache to fix the target.
 */
// "Dubtitles" are subtitles made from the dub's script. A hearing-impaired
// file is transcribed from the audio, which for an English file is mostly the
// dub (the first run's One Piece and Levi files, "[GOLD ROGER] You want my
// treasure?"), so it counts, below an explicit name.
const DUB_FILE = /dub|funimation|english[ ._-]?audio|\bcc\b|closed[ ._-]?captions?|\bsdh\b/i;
const dubScore = (a) => (DUB_FILE.test(`${a.release ?? ''} ${a.comments ?? ''}`) ? 2 : a.hearing_impaired ? 1 : 0);
/** False when a release name names a different episode, or a special. */
function releaseFits(release, target) {
  if (/\b(OVA|ONA|OAD|special|movie)\b/i.test(release ?? '')) return false;
  const m = /\bS(\d{1,2})[ ._-]?E(\d{1,3})\b|\b(\d{1,2})x(\d{2,3})\b/i.exec(release ?? '');
  if (!m) return true;
  const [season, episode] = (m[1] ? [m[1], m[2]] : [m[3], m[4]]).map(Number);
  return episode === target.episode && (!target.season || season === target.season);
}
async function osSubtitle(target) {
  const params = new URLSearchParams({ query: target.query, languages: 'en', type: target.episode ? 'episode' : 'movie' });
  if (target.year) params.set('year', String(target.year));
  if (target.season) params.set('season_number', String(target.season));
  if (target.episode) params.set('episode_number', String(target.episode));
  const search = OFFLINE && !existsSync(cachePath(`${OS}/subtitles?${params}`))
    ? null
    : await fetchText(`${OS}/subtitles?${params}`, { headers: osHeaders() });
  if (!search) return null;
  const data = JSON.parse(search).data ?? [];
  const showOf = (d) => d.attributes.feature_details?.parent_title ?? d.attributes.feature_details?.title ?? '';
  const wantShow = fold(target.title ?? target.query);
  const fits = data.filter((d) => {
    const a = d.attributes;
    if (a.machine_translated || a.ai_translated || !a.files?.[0]?.file_id) return false;
    if (!target.episode) return true;
    const fd = a.feature_details ?? {};
    return fold(showOf(d)).replace(/\b(19|20)\d\d\b/g, '').trim() === wantShow
      && fd.episode_number === target.episode
      && (!target.season || fd.season_number === target.season)
      && releaseFits(a.release, target);
  }).filter((d) => !(target.skip ?? []).includes(d.attributes.files[0].file_id)
    && (target.ver !== 'dub' || dubScore(d.attributes) > 0));
  const dubby = (d) => dubScore(d.attributes) > 0;
  // Stable sort: the API's own order (relevance, then downloads) breaks ties.
  if (target.ver === 'dub') fits.sort((a, b) => dubScore(b.attributes) - dubScore(a.attributes));
  // `file` pins one file already read and known to hold the line.
  const pick = (target.file && data.find((d) => d.attributes.files?.[0]?.file_id === target.file)) || fits[0];
  if (!pick) {
    return { miss: [...new Set(data.slice(0, 8).map((d) => `${showOf(d)} S${d.attributes.feature_details?.season_number ?? '?'}E${d.attributes.feature_details?.episode_number ?? '?'}`))] };
  }
  const fileId = pick.attributes.files[0].file_id;
  const title = [
    pick.attributes.feature_details?.title ?? target.query,
    target.episode ? `S${target.season ?? '?'}E${target.episode}` : null,
    pick.attributes.release ? `"${pick.attributes.release}"` : null,
    target.ver === 'dub' ? (dubby(pick) ? 'dub file' : 'no dub file found') : null,
  ].filter(Boolean).join(' · ');
  const key = cachePath(`opensubs-file:${fileId}`);
  if (existsSync(key)) return { srt: JSON.parse(readFileSync(key, 'utf8')).body, title, fileId };
  if (OFFLINE) return null;
  const budget = readBudget();
  if (budget.used >= OPENSUBS_DAILY) return { exhausted: true };
  await osLogin();
  const res = await fetch(`${OS}/download`, { method: 'POST', headers: osHeaders(true), body: JSON.stringify({ file_id: fileId }) });
  budget.used += 1;
  if (!res.ok) {
    writeFileSync(budgetFile, JSON.stringify(budget));
    console.error(`  OpenSubtitles download ${res.status}: ${await res.text()}`);
    return null;
  }
  const { link, remaining } = await res.json();
  // The server's own count wins: it knows downloads made from other clients.
  if (Number.isFinite(remaining) && remaining <= 0) budget.used = OPENSUBS_DAILY;
  writeFileSync(budgetFile, JSON.stringify(budget));
  const srt = await (await fetch(link)).text();
  writeFileSync(key, JSON.stringify({ url: `opensubs-file:${fileId}`, body: srt }));
  return { srt, title, fileId };
}

// Where stage c looks, keyed by the line's text folded (or, for a film, the
// show's franchiseTitleKey). Only what a person has pinned: a line's episode
// is rarely on file, and a guessed one spends a download on a file that
// cannot hold the line. A film is { query, year }; an episode adds season and
// episode.
const OPENSUBS_TARGETS = {
  // The films whose lines no free source confirmed (2026-12-08): one download each.
  'your name.': { query: 'Your Name', year: 2016 },
  'spirited away': { query: 'Spirited Away', year: 2001 },
  'princess mononoke': { query: 'Princess Mononoke', year: 1997 },
  'howl‘s moving castle': { query: "Howl's Moving Castle", year: 2004 },
  'grave of the fireflies': { query: 'Grave of the Fireflies', year: 1988 },
  '5 centimeters per second': { query: '5 Centimeters per Second', year: 2007 },
  paprika: { query: 'Paprika', year: 2006 },
  'weathering with you': { query: 'Weathering with You', year: 2019 },
  'i want to eat your pancreas': { query: 'I Want to Eat Your Pancreas', year: 2018 },
  'a silent voice': { query: 'A Silent Voice', year: 2016 },
  'the garden of words': { query: 'The Garden of Words', year: 2013 },
  'perfect blue': { query: 'Perfect Blue', year: 1997 },
};

// Lines pinned to one episode, or to a film's dub, by a folded stretch of the
// line. The episode is where the line is first said, as best a person knows
// it; the file decides: a wrong guess comes back "absent" and costs one
// download, and a search that finds no file for that episode costs nothing
// (verdict "search-miss", with what it did find). Added 2026-12-09 for the
// best-known lines no free source confirmed, most of them the dub's wording.
// A file that does not hold its line is remembered (opensubs-tried.json) and
// the next run takes the next file that fits, up to OPENSUBS_TRIES a line: a
// fan-sub filed under the dub, or a file of the wrong season, is common.
// An `other` wording is pinned too, or its check would find no file.
// Most TV pins name a file (2026-12-10): no file of those episodes reads as the
// dub, and the ones that did were mislabelled (a later season's CC filed as
// MHA 1x05, Steel Ball Run as JoJo 1x01, Master Journeys as Pokémon 1x02), so
// each pin is the plainest-labelled file of the right episode: a Netflix or
// Amazon retail file (Pokémon's English is the dub, having no other), or for
// "grim reminder" the 2013 HorribleSubs rip, which carries Crunchyroll's
// first simulcast wording: today's Crunchyroll and the dub both say it
// otherwise.
const OPENSUBS_TRIES = 3;
const OPENSUBS_LINES = [
  ['gonna be hokage someday believe it', { query: 'Naruto', season: 1, episode: 1, file: 8498073 }],
  ['you want my treasure you can have it', { query: 'One Piece', season: 1, episode: 1, ver: 'dub', file: 9565620 }],
  ['give up on your dream and charge', { query: 'Attack on Titan', season: 3, episode: 16, ver: 'dub', file: 13066498 }],
  ['im the armored titan hes the colossal', { query: 'Attack on Titan', season: 2, episode: 6, ver: 'dub', file: 8832979 }],
  ['grim reminder', { query: 'Attack on Titan', season: 1, episode: 1, file: 5082679 }],
  ['young man you can become a hero', { query: 'My Hero Academia', season: 1, episode: 2, file: 9416025 }],
  ['it was a logical ruse', { query: 'My Hero Academia', season: 1, episode: 5, ver: 'dub' }],
  ['one hell of a butler', { query: 'Black Butler', season: 1, episode: 1, file: 11504317 }],
  ['el psy kongroo', { query: 'Steins;Gate', season: 1, episode: 1, file: 7247577 }],
  ['prepare for trouble', { query: 'Pokémon', season: 1, episode: 2, file: 7511002 }],
  ['pikachu i choose you', { query: 'Pokémon', season: 1, episode: 1, file: 5250122 }],
  ['make a contract with me', { query: 'Puella Magi Madoka Magica', season: 1, episode: 1, file: 9240358 }],
  ['form a contract with me', { query: 'Puella Magi Madoka Magica', season: 1, episode: 1, file: 9240358 }],
  ['your first wasnt jojo', { query: "JoJo's Bizarre Adventure", season: 1, episode: 1, file: 9342224 }],
  ['you thought your first kiss would be jojo', { query: "JoJo's Bizarre Adventure", season: 1, episode: 1, file: 9342224 }],
  ['a thousand minus seven', { query: 'Tokyo Ghoul', season: 1, episode: 12, file: 6913667 }],
  ['100 push ups 100 sit ups', { query: 'One Punch Man', season: 1, episode: 2, file: 9444099 }],
  ['once youve met someone you never really forget', { query: 'Spirited Away', year: 2001, ver: 'dub' }],
  ['so you say youre under a curse', { query: 'Princess Mononoke', year: 1997, ver: 'dub' }],
];

const triedFile = path.join(CACHE_DIR, 'opensubs-tried.json');
const tried = existsSync(triedFile) ? JSON.parse(readFileSync(triedFile, 'utf8')) : {};

async function checkOpensubs(entry) {
  const plain = fold(parts(entry).plain);
  const pinned = OPENSUBS_LINES.find(([bit]) => plain.includes(bit));
  const target = pinned?.[1] ?? OPENSUBS_TARGETS[plain] ?? OPENSUBS_TARGETS[franchiseTitleKey(entry.show)];
  if (!target) return null;
  const skip = pinned ? (tried[pinned[0]] ?? []) : [];
  if (skip.length >= OPENSUBS_TRIES) return { verdict: 'absent', note: `${skip.length} files tried` };
  const got = await osSubtitle({ ...target, skip });
  if (!got) return { verdict: 'absent' };
  if (got.miss) return { verdict: 'search-miss', found: got.miss.join('; ') };
  if (got.exhausted) return { verdict: 'budget' };
  const m = matchLine(entry, corpus(srtCues(got.srt)));
  if (m) return { ...m, url: `opensubtitles: ${got.title}` };
  if (pinned && !OFFLINE) {
    tried[pinned[0]] = [...skip, got.fileId];
    writeFileSync(triedFile, JSON.stringify(tried, null, 2));
  }
  return { verdict: 'absent', url: `opensubtitles: ${got.title}` };
}

// ── Stage: Springfield! Springfield! (episode and film scripts) ─────────────

// springfieldspringfield.co.uk: English scripts of whole series and films,
// taken from subtitle files, so like SubArchivist each series downloads once
// and every line is searched locally, with no daily limit and no guessing at
// episodes (found 2026-12-10; robots.txt allows all). Its text is whichever
// English track the uploader had — a fan-sub, Crunchyroll's, Netflix's, or
// the dub's (its Naruto is the dub's "Believe it!") — so its wording counts
// like any subtitle's. It names no speaker, so it confirms wording only.
// Which of its shows is which pack show is read by hand (`SS_SLUGS`): its
// search returns every title sharing a word, a show's 2023 live-action remake
// sits beside the anime, and a long Japanese slug ("code-geass-hangyaku-no-
// lelouch-2006") folds to nothing a pack title does. Runs only for lines no
// earlier stage settled.
const SS = 'https://www.springfieldspringfield.co.uk';
const SS_SLUGS = [
  ['Naruto', ['tv:naruto-2002', 'tv:naruto-shippuden-2007']],
  ['ONE PIECE', ['tv:one-piece']],
  ['Attack on Titan', ['tv:attack-on-titan-2013']],
  ['Demon Slayer: Kimetsu no Yaiba', ['tv:demon-slayer-kimetsu-no-yaiba-2019']],
  ['JUJUTSU KAISEN', ['tv:jujutsu-kaisen-2020']],
  ['My Hero Academia', ['tv:my-hero-academia-2016']],
  ['Hunter x Hunter (2011)', ['tv:hunter-x-hunter-2011']],
  ['One-Punch Man', ['tv:one-punch-man-2015']],
  ['Tokyo Ghoul', ['tv:tokyo-ghoul-2014']],
  ['Fullmetal Alchemist: Brotherhood', ['tv:fullmetal-alchemist-brotherhood-2009']],
  ['Violet Evergarden', ['tv:violet-evergarden-2018']],
  ['Vinland Saga', ['tv:vinland-saga-2019']],
  ['No Game, No Life', ['tv:no-game-no-life-2014']],
  ["JoJo's Bizarre Adventure (TV)", ['tv:jojos-bizarre-adventure-jojo-no-kimyou-na-bouken-2012']],
  ['Gurren Lagann', ['tv:gurren-lagann-2007', 'tv:tengen-toppa-gurren-lagann-2007']],
  ['Kill la Kill', ['tv:kill-la-kill-2013']],
  ['Bleach', ['tv:bleach', 'tv:bleach-thousand-year-blood-war-2022']],
  ['Black Butler', ['tv:black-butler-2008']],
  ['Gintama', ['tv:gintama-2005']],
  ['Code Geass: Lelouch of the Rebellion', ['tv:code-geass-hangyaku-no-lelouch-2006']],
  ['Cowboy Bebop', ['tv:cowboy-bebop-1998']],
  ['Death Note', ['tv:death-note-anime-series-2007']],
  ['My Teen Romantic Comedy SNAFU', ['tv:my-teen-romantic-comedy-snafu-2013']],
  ['The Melancholy of Haruhi Suzumiya', ['tv:the-melancholy-of-haruhi-suzumiya-2006']],
  ['Bakemonogatari', ['tv:bakemonogatari-2009']],
  ['Puella Magi Madoka Magica', ['tv:puella-magi-madoka-magica-2011']],
  ['Steins;Gate', ['tv:steins-gate-2011']],
  ['Trigun', ['tv:trigun-1998']],
  ['Spice and Wolf', ['tv:ookami-to-koushinryou-spice-and-wolf-2008']],
  ['Serial Experiments Lain', ['tv:serial-experiments-lain-1998']],
  ['5 Centimeters per Second', ['movie:5-centimeters-per-second']],
  ['Soul Eater', ['tv:soul-eater-2008']],
  ['Akira', ['movie:akira']],
  ['Toradora!', ['tv:toradora-2008']],
  ['Assassination Classroom', ['tv:assassination-classroom-2015']],
  ['DARLING in the FRANXX', ['tv:darling-in-the-franxx-2018']],
  ['SPY x FAMILY', ['tv:spy-x-family-2022']],
  ['The Disastrous Life of Saiki K.', ['tv:the-disastrous-life-of-saiki-k-2016']],
  ['Made in Abyss', ['tv:made-in-abyss-2017']],
  ['OSHI NO KO', ['tv:oshi-no-ko-2023']],
  ['The Seven Deadly Sins', ['tv:seven-deadly-sins-nanatsu-no-taizai-2014']],
  ['Akame ga Kill!', ['tv:akame-ga-kill-2014']],
  ['I Want to Eat Your Pancreas', ['movie:i-want-to-eat-your-pancreas']],
  ['Classroom of the Elite', ['tv:classroom-of-the-elite-2017']],
  ['Monster', ['tv:monster-anime-series-2004']],
  ['Sword Art Online', ['tv:sword-art-online-2012']],
  ['A Silent Voice', ['movie:a-silent-voice-the-movie']],
  ['Rascal Does Not Dream of Bunny Girl Senpai', ['tv:rascal-does-not-dream-of-bunny-girl-senpai-2018']],
  ['Blue Exorcist', ['tv:ao-no-exorcist-blue-exorcist-2011']],
  ['Kakegurui', ['tv:kakegurui-2017']],
  ['Noragami', ['tv:noragami-2014']],
  ['Parasyte -the maxim-', ['tv:parasyte-the-maxim-2014']],
  ['Death Parade', ['tv:death-parade-2015']],
  ['That Time I Got Reincarnated as a Slime', ['tv:that-time-i-got-reincarnated-as-a-slime-2018']],
  ['Mushoku Tensei: Jobless Reincarnation', ['tv:mushoku-tensei-jobless-reincarnation-2021']],
  ['Tokyo Revengers', ['tv:tokyo-revengers-2021']],
  ['PSYCHO-PASS', ['tv:psycho-pass-2012']],
  ['BLUE LOCK', ['tv:blue-lock-2022']],
  ['Solo Leveling', ['tv:solo-leveling-2024']],
  ['Angel Beats!', ['tv:angel-beats-2010']],
  ['The Future Diary', ['tv:the-future-diary-2011', 'tv:mirai-nikki-future-diary-2011']],
  ['Anohana: The Flower We Saw That Day', ['tv:anohana-the-flower-we-saw-that-day-2011']],
  ['Cyberpunk: Edgerunners', ['tv:cyberpunk-edgerunners-2022']],
  ['DAN DA DAN', ['tv:dan-da-dan-2024']],
  ['Fire Force', ['tv:fire-force-2019']],
  ['The Quintessential Quintuplets', ['tv:the-quintessential-quintuplets-2019']],
  ['Bungo Stray Dogs', ['tv:bungo-stray-dogs-2016']],
  ['Wotakoi: Love is Hard for Otaku', ['tv:wotakoi-love-is-hard-for-otaku-2018']],
  ['Overlord', ['tv:overlord-2015']],
  ['The Irregular at Magic High School', ['tv:the-irregular-at-magic-high-school-mahouka-koukou-no-rettousei-2014']],
  ['Durarara!!', ['tv:durarara-2010']],
  ['GOBLIN SLAYER', ['tv:goblin-slayer-2018']],
  ['Clannad', ['tv:clannad-2007', 'tv:clannad-after-story-2008']],
  ['Kaiju No. 8', ['tv:kaiju-no-8-2024']],
  ['BEASTARS', ['tv:beastars-2019']],
  ['Terror in Resonance', ['tv:terror-in-resonance-2014']],
  ['The Garden of Words', ['movie:the-garden-of-words']],
  ['Call of the Night', ['tv:call-of-the-night-2022']],
  ['Welcome to the N-H-K', ['tv:welcome-to-the-n-h-k-2006']],
  ['Delicious in Dungeon', ['tv:delicious-in-dungeon-2024']],
  ['SAKAMOTO DAYS', ['tv:sakamoto-days-2025']],
  ['Perfect Blue', ['movie:perfect-blue']],
  ['Cells at Work!', ['tv:cells-at-work-hataraku-saibou-2018']],
  ['Maid-Sama!', ['tv:maid-sama-kaichou-wa-maid-sama-2010']],
  ['High School DxD', ['tv:high-school-dxd-2012']],
  ['Guilty Crown', ['tv:guilty-crown-2011']],
  ['Log Horizon', ['tv:log-horizon-2013']],
  ['Love, Chunibyo & Other Delusions', ['tv:love-chunibyo-other-delusions-2012']],
  ['Devilman Crybaby', ['tv:devilman-crybaby-2018']],
  ['BANANA FISH', ['tv:banana-fish-2018']],
  ['The Misfit of Demon King Academy: History’s Strongest Demon King Reincarnates and Goes to School with His Descendants', ['tv:the-misfit-of-demon-king-academy-2020']],
  ['BOCCHI THE ROCK!', ['tv:bocchi-the-rock-2022']],
  ['Seraph of the End: Vampire Reign', ['tv:seraph-of-the-end-owari-no-serafu-2015']],
  ['Record of Ragnarok', ['tv:record-of-ragnarok-2021']],
  ['Spirited Away', ['movie:spirited-away']],
];
const ssSlugsFor = (entry) => {
  const keys = [entry.show, ...(entry.also ?? [])].map(franchiseTitleKey);
  return SS_SLUGS.filter(([show]) => keys.includes(franchiseTitleKey(show))).flatMap(([, slugs]) => slugs);
};

/** A script page's text as cues, one per subtitle line (<br>), tagged with the episode. */
function ssCues(html, where) {
  const m = /class="scrolling-script-container">([\s\S]*?)<\/div>/.exec(html ?? '');
  if (!m) return [];
  return m[1].split(/<br\s*\/?>|\s{2,}/i)
    .map((t) => t.replace(/<[^>]+>/g, '')
      .replace(/&#0*39;|&apos;|&rsquo;|&lsquo;/g, "'").replace(/&quot;|&ldquo;|&rdquo;/g, '"')
      .replace(/&hellip;/g, '...').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim())
    .filter(Boolean)
    .map((text) => ({ text, where }));
}

const ssCorpora = new Map();
async function ssCorpus(slugRef) {
  if (ssCorpora.has(slugRef)) return ssCorpora.get(slugRef);
  const [kind, slug] = slugRef.split(':');
  const headers = { 'User-Agent': BROWSER_UA };
  let cues = [];
  if (kind === 'movie') {
    cues = ssCues(await fetchText(`${SS}/movie_script.php?movie=${slug}`, { headers }), slug);
  } else {
    const list = await fetchText(`${SS}/episode_scripts.php?tv-show=${slug}`, { headers });
    const eps = [...new Set([...(list ?? '').matchAll(/view_episode_scripts\.php\?tv-show=[^"&]+&(?:amp;)?episode=([^"&]+)/g)].map((x) => x[1]))];
    for (const ep of eps) {
      cues.push(...ssCues(await fetchText(`${SS}/view_episode_scripts.php?tv-show=${slug}&episode=${ep}`, { headers }), ep));
    }
  }
  const c = cues.length ? corpus(cues) : null;
  if (ssCorpora.size >= 4) ssCorpora.delete(ssCorpora.keys().next().value);
  ssCorpora.set(slugRef, c);
  return c;
}

async function checkScripts(entry) {
  const refs = ssSlugsFor(entry);
  if (!refs.length) return { verdict: 'no-show' };
  let best = null;
  for (const ref of refs) {
    const c = await ssCorpus(ref);
    if (!c) continue;
    const m = matchLine(entry, c);
    const [kind, slug] = ref.split(':');
    const url = kind === 'movie' ? `${SS}/movie_script.php?movie=${slug}` : `${SS}/episode_scripts.php?tv-show=${slug}`;
    if (m && (!best || RANK[m.verdict] < RANK[best.verdict])) best = { ...m, url };
  }
  return best ?? { verdict: 'absent' };
}

// ── Harvest: lines taken FROM the sources ───────────────────────────────────
//
// The other direction. Checking a line Claude remembered fails whenever the
// memory is a paraphrase, so for a show with no confirmed line at all this
// collects what the sources themselves quote, word for word, for a person to
// pick the iconic ones from. Nothing here judges fame; what it can say is how
// many independent sources quote the same words, which is the best sign of a
// line people remember, so that ranks first. A candidate the show's subtitles
// also hold word for word is marked S, and goes in as `src: 'subs'`.
//
//   node scripts/check-lines.js --harvest            every show with no confirmed line
//   node scripts/check-lines.js --harvest --show X   one show (any show, confirmed or not)
//   node scripts/check-lines.js --harvest --missing [N]  the N most popular pack shows with no line (40)
//
// Writes .lines-cache/harvest.md.

async function wqPagesFor(entry) {
  const out = [];
  for (const title of await wqShowTitles(entry)) {
    const page = await fetchText(`${WQ}?action=parse&format=json&formatversion=2&prop=wikitext&page=${encodeURIComponent(title)}`, { headers: wqHeaders });
    try {
      out.push({ cues: wqCues(JSON.parse(page).parse.wikitext), url: `https://en.wikiquote.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}` });
    } catch { /* a missing page */ }
  }
  return out;
}

async function fandomPagesFor(entry, names) {
  const wiki = fandomWiki(entry);
  if (!wiki) return [];
  const api = `https://${wiki}.fandom.com/api.php`;
  const out = [];
  for (const name of names) {
    for (const title of [name, `${name}/Quotes`]) {
      const page = await fetchText(`${api}?action=parse&format=json&formatversion=2&prop=wikitext&redirects=1&page=${encodeURIComponent(title)}`, { headers: fandomHeaders });
      let wikitext;
      try {
        wikitext = JSON.parse(page).parse.wikitext;
      } catch {
        continue;
      }
      if (NOT_ANIME_PAGE.test(title) || NOT_ANIME_CATEGORY.test(wikitext)) continue;
      out.push({ cues: fandomCues(wikitext), url: `https://${wiki}.fandom.com/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}` });
    }
  }
  return out;
}

async function harvest() {
  const { CONFIRMED_SOURCES } = await import('../src/games/aniquiz/famousLines.js');
  const confirmed = (e) => CONFIRMED_SOURCES.includes(e.src) || CONFIRMED_SOURCES.includes(e.other?.src);
  const byShow = new Map();
  for (const e of FAMOUS_LINES) byShow.set(e.show, [...(byShow.get(e.show) ?? []), e]);
  let shows = [...byShow].filter(([show, es]) => (ONLY_SHOW
    ? franchiseTitleKey(show) === franchiseTitleKey(ONLY_SHOW)
    : !es.some(confirmed)));
  // `--missing [N]`: the N most popular pack shows with no line at all
  // (2026-12-10). Wikiquote is a confirmed source in its own right, so for the
  // 364 shows no transcript covers it is the one way in; the Fandom pages are
  // looked up under the pack's main cast, since the list has no `by` for them.
  const castNames = new Map();
  if (args.includes('--missing')) {
    const { current } = JSON.parse(readFileSync('public/facts/index.json', 'utf8'));
    const pack = JSON.parse(readFileSync(`public/facts/${current}`, 'utf8'));
    const have = new Set(FAMOUS_LINES.map((e) => franchiseTitleKey(e.show)));
    shows = Object.entries(pack.shows)
      .filter(([key]) => !have.has(key))
      .sort(([, a], [, b]) => (b.popularity ?? 0) - (a.popularity ?? 0))
      .slice(0, Number(flag('--missing')) || 40)
      .map(([key, s]) => {
        castNames.set(s.title, Object.values(pack.characters)
          .filter((c) => c.appearsIn?.includes(key))
          .sort((a, b) => (b.favourites ?? 0) - (a.favourites ?? 0))
          .slice(0, 4)
          .map((c) => c.name));
        return [s.title, []];
      });
  }
  const books = await saBooks();
  const md = [];
  let n = 0;
  for (const [show, es] of shows) {
    n += 1;
    console.error(`${n}/${shows.length} ${show}`);
    const entry = { show, also: [...new Set(es.flatMap((e) => e.also ?? []))] };
    const names = [...new Set([...es.flatMap((e) => [e.by, ...(e.aka ?? [])]), ...(castNames.get(show) ?? [])].filter((x) => x && x.includes(' ')))];
    const sources = [
      ...(await wqPagesFor(entry)).map((p) => ({ ...p, tag: 'W' })),
      ...(await fandomPagesFor(entry, names)).map((p) => ({ ...p, tag: 'F' })),
    ];
    const subs = [];
    for (const slug of booksFor(entry, books)) {
      const c = await bookCorpus(slug);
      if (c) subs.push(c);
    }
    const cands = new Map();
    for (const { cues, url, tag } of sources) {
      for (const cue of cues) {
        const text = cue.text.replace(/\s+/g, ' ').trim();
        const words = wordsOf(text).length;
        // A wiki's prose quotes terms and titles as often as dialogue ("Kotenbu
        // no Kuttaku"), so an unattributed stretch needs to be a sentence.
        if (words < (cue.speaker ? 3 : 5) || words > 30) continue;
        const key = fold(text);
        const c = cands.get(key) ?? { text, speaker: cue.speaker, tags: new Set(), url };
        c.tags.add(tag);
        c.speaker ??= cue.speaker;
        cands.set(key, c);
      }
    }
    for (const [key, c] of cands) {
      const hit = subs.find((s) => s.joined.includes(` ${key} `));
      if (hit) {
        c.tags.add('S');
        c.where = hitAt(hit, hit.joined.indexOf(` ${key} `) + 1, hit.joined.indexOf(` ${key} `) + key.length).where;
      }
    }
    const ours = names.flatMap(wordsOf);
    const score = (c) => c.tags.size * 10 + (c.speaker ? 4 : 0)
      + (c.speaker && wordsOf(c.speaker).some((w) => ours.includes(w)) ? 3 : 0) - wordsOf(c.text).length / 10;
    const top = [...cands.values()].sort((a, b) => score(b) - score(a)).slice(0, 12);
    md.push(`## ${show}  (${sources.length} pages, ${subs.length ? 'subtitles' : 'no subtitles'})`);
    md.push(`now: ${es.map((e) => `${e.src}: ${e.line}`).join(' | ')}`);
    for (const c of top) md.push(`- [${[...c.tags].sort().join('')}] ${c.speaker ? `${c.speaker}: ` : ''}${c.text}${c.where ? ` · ${c.where}` : ''}  <${c.url}>`);
    if (!top.length) md.push('- (nothing quoted)');
    md.push('');
  }
  writeFileSync(path.join(CACHE_DIR, 'harvest.md'), md.join('\n'));
  console.log(`harvest: ${shows.length} shows → ${path.join(CACHE_DIR, 'harvest.md')}`);
}

// ── Resource and mine: the transcript supplies the words ────────────────────
//
// The third pass's lesson (2026-12-10): what five sources left unconfirmed is
// mostly a remembered paraphrase, and a paraphrase never matches exactly
// however many sources are added. So both modes turn the question round. The
// whole-series transcripts (SubArchivist, Springfield! Springfield!) supply
// the wording; a reader only judges which moment is the famous one, and the
// ordinary check then proves the entry `exact`.
//
//   node scripts/check-lines.js --resource [--show X]
//       for every unconfirmed line (unchecked / quotesites), the transcript
//       stretches nearest to it → .lines-cache/resource.md. Take the source's
//       words when a stretch is the same moment; drop the line when its show
//       has a transcript and nothing is near.
//   node scripts/check-lines.js --mine [N] [--show X]
//       candidate NEW lines from the transcripts, for the shows with no
//       confirmed line and the N most popular pack shows with none at all
//       (default 40) → .lines-cache/mine.md. See mine() for the signals.
//   node scripts/check-lines.js --mine wiki
//       every pack show with a transcript, and only its Wikiquote quotes that
//       the transcript holds word for word: the signal that carries fame.

/** A line's or show's transcripts, as `{ c, tag, url }`: the subtitles first, then the scripts. */
async function transcriptsFor(entry, books) {
  const out = [];
  for (const slug of booksFor(entry, books)) {
    const c = await bookCorpus(slug);
    if (c) out.push({ c, tag: 'subs', url: `${SA}/books/${slug}` });
  }
  for (const ref of ssSlugsFor(entry)) {
    const c = await ssCorpus(ref);
    const [kind, slug] = ref.split(':');
    if (c) out.push({ c, tag: 'scripts', url: kind === 'movie' ? `${SS}/movie_script.php?movie=${slug}` : `${SS}/episode_scripts.php?tv-show=${slug}` });
  }
  return out;
}

const cueText = (x) => `${x.speaker ? `${x.speaker}: ` : ''}${x.text}`;
function clip(text, want, room = 240) {
  if (text.length <= room) return text;
  const lower = text.toLowerCase();
  const at = Math.min(...want.map((w) => lower.indexOf(w)).filter((i) => i !== -1), text.length);
  const from = Math.max(0, Math.min(at - room / 3, text.length - room));
  return `${from > 0 ? '…' : ''}${text.slice(from, from + room)}…`;
}

/**
 * The k best three-cue windows for a line, by the share of its content words
 * they hold — matchLine's "similar" test without its 0.75 floor, because a
 * looser translation is exactly what this is for. A window the line's own
 * speaker opens ranks a little higher; windows never overlap.
 */
function nearest(entry, c, k = 3) {
  const want = contentWords(parts(entry).plain);
  if (!want.length) return [];
  const scored = [];
  for (let i = 0; i < c.cues.length; i++) {
    c.cues[i].words ??= new Set(c.cues[i].f.split(' '));
    if (!want.some((w) => c.cues[i].words.has(w))) continue;
    const seen = new Set();
    for (let j = i; j < Math.min(i + 3, c.cues.length); j++) {
      c.cues[j].words ??= new Set(c.cues[j].f.split(' '));
      for (const w of want) if (c.cues[j].words.has(w)) seen.add(w);
    }
    if (seen.size < Math.min(2, want.length)) continue;
    const own = c.cues[i].speaker && entry.by && sameSpeaker(entry, c.cues[i].speaker) ? 0.05 : 0;
    scored.push({ i, share: seen.size / want.length, rank: seen.size / want.length + own });
  }
  scored.sort((a, b) => b.rank - a.rank);
  const out = [];
  for (const s of scored) {
    if (out.some((o) => Math.abs(o.i - s.i) < 3)) continue;
    out.push(s);
    if (out.length === k) break;
  }
  return out.map(({ i, share }) => ({
    share: Math.round(share * 100) / 100,
    where: c.cues[i].where ?? null,
    // One cue of lead-in, the window, and one after: enough to see the moment.
    // Some scripts are a whole scene to a "cue", so a long one is cut to
    // the stretch around the first of the line's words it holds.
    text: c.cues.slice(Math.max(0, i - 1), i + 4).map((x) => clip(cueText(x), want)).join(' / '),
  }));
}

async function resource() {
  const open = FAMOUS_LINES.filter((e) => (e.src === 'unchecked' || e.src === 'quotesites')
    && (!ONLY_SHOW || franchiseTitleKey(e.show) === franchiseTitleKey(ONLY_SHOW)));
  const books = await saBooks();
  const md = [];
  let bare = 0;
  for (const [n, e] of open.entries()) {
    console.error(`${n + 1}/${open.length} ${e.show}`);
    const ts = await transcriptsFor(e, books);
    md.push(`## ${e.show} · ${e.by ?? '(no speaker)'} · ${e.src}${e.other ? ` (other: ${e.other.src})` : ''}`);
    md.push(`line: ${e.line}`);
    if (!ts.length) {
      bare += 1;
      md.push('- no transcript', '');
      continue;
    }
    for (const { c, tag, url } of ts) {
      md.push(`${tag} <${url}>`);
      const m = matchLine(e, c);
      if (m && m.verdict !== 'similar') {
        md.push(`- ${m.verdict}${m.found ? ` → "${m.found}"` : ''} · ${m.where ?? '?'}: ${m.speaker ? `${m.speaker}: ` : ''}${m.context}`);
      }
      for (const h of nearest(e, c)) md.push(`- ${h.share} · ${h.where ?? '?'}: ${h.text}`);
    }
    md.push('');
  }
  writeFileSync(path.join(CACHE_DIR, 'resource.md'), md.join('\n'));
  console.log(`resource: ${open.length} lines, ${bare} with no transcript → ${path.join(CACHE_DIR, 'resource.md')}`);
}

/**
 * Candidate new lines from a show's transcripts. Nothing here knows fame; it
 * collects the three signs of a line people remember that a transcript can
 * show, strongest first:
 *
 *   W  a wiki quotes it (the show's Wikiquote page) and the transcript holds
 *      it word for word: two independent records of the same words.
 *   C  a catchphrase: the same sentence said in three or more episodes (with
 *      SubArchivist's labels, mostly by one speaker). A sentence found this
 *      way in three or more of the shows read is ordinary speech ("Thank you
 *      very much"), not a catchphrase, and is dropped.
 *   T  an episode named after a line that is spoken in that episode.
 *
 * A candidate keeps the transcript's own words and its speaker label; a
 * scripts-only one has no speaker, and only a wiki can supply one.
 */
const sentencesOf = (text) => text.split(/(?<=[.!?…])\s+/).map((s) => s.trim()).filter(Boolean);

// A subtitle file labels its on-screen text and songs as a "speaker".
const NOT_SPOKEN = /^(\(flashback\) )?(sign|song|opening|ending|op|ed|insert|lyrics|title|preview|next episode|caption|text)\b/i;

function catchphrases(c) {
  const seen = new Map();
  c.cues.forEach((cue, i) => {
    if (cue.speaker && NOT_SPOKEN.test(cue.speaker)) return;
    for (const s of sentencesOf(cue.text)) {
      const f = fold(s);
      const n = f.split(' ').length;
      if (n < 3 || n > 14 || contentWords(s).length < 2) continue;
      const row = seen.get(f) ?? { text: s, eps: new Set(), speakers: new Map(), at: [] };
      row.eps.add(cue.where ?? '?');
      row.at.push(i);
      if (cue.speaker) row.speakers.set(cue.speaker, (row.speakers.get(cue.speaker) ?? 0) + 1);
      seen.set(f, row);
    }
  });
  const repeated = new Set([...seen].filter(([, r]) => r.eps.size >= 3).map(([f]) => f));
  const isRepeated = (i) => i >= 0 && i < c.cues.length
    && sentencesOf(c.cues[i].text).some((s) => repeated.has(fold(s)));
  // The first run's lesson: what repeats across episodes is mostly the
  // opening and ending songs, the "next time" preview and the disclaimer,
  // all of which repeat as a BLOCK. A catchphrase is said on its own, so a
  // sentence counts only where it mostly stands between unrepeated cues.
  const alone = (r) => r.at.filter((i) => !isRepeated(i - 1) && !isRepeated(i + 1)).length;
  return [...seen].filter(([f, r]) => repeated.has(f) && alone(r) >= Math.max(2, r.at.length / 2)).map(([f, r]) => {
    const [speaker, said] = [...r.speakers].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
    return { f, text: r.text, speaker, eps: r.eps.size, own: said };
  });
}

function titleLines(c) {
  const out = [];
  const byEp = new Map();
  for (const cue of c.cues) {
    if (!cue.where) continue;
    if (!byEp.has(cue.where)) byEp.set(cue.where, []);
    byEp.get(cue.where).push(cue);
  }
  for (const [where, cues] of byEp) {
    const title = /^E[\d.]+\s*-\s*(.+)$/.exec(where)?.[1];
    if (!title || contentWords(title).length < 2) continue;
    const f = fold(title);
    // Spoken, not the title card: a labelled speaker who is not a sign, or
    // an unlabelled cue that says more than the title.
    const hit = cues.find((cue) => ` ${cue.f} `.includes(` ${f} `)
      && (cue.speaker ? !NOT_SPOKEN.test(cue.speaker) : cue.f !== f && !/\bepisode\b/.test(cue.f)));
    if (hit) out.push({ f, text: hit.text, speaker: hit.speaker ?? null, where });
  }
  return out;
}

async function mine() {
  const { CONFIRMED_SOURCES } = await import('../src/games/aniquiz/famousLines.js');
  const confirmed = (e) => CONFIRMED_SOURCES.includes(e.src) || CONFIRMED_SOURCES.includes(e.other?.src);
  const byShow = new Map();
  for (const e of FAMOUS_LINES) byShow.set(franchiseTitleKey(e.show), [...(byShow.get(franchiseTitleKey(e.show)) ?? []), e]);
  const { current } = JSON.parse(readFileSync('public/facts/index.json', 'utf8'));
  const pack = JSON.parse(readFileSync(`public/facts/${current}`, 'utf8'));
  const flagged = flag('--mine');
  const missingN = Number(flagged) || 40;
  // `--mine wiki`: every pack show, and only the W signal. The first run
  // (2026-12-10) found the catchphrase and title signals turn up ordinary
  // dialogue ("Don't worry about it.") once songs and title cards are out:
  // a transcript cannot say which line is famous, and a wiki's quote list
  // can. So the strong signal is run wide instead of the weak ones narrow.
  const wikiOnly = flagged === 'wiki';
  const ours = new Set(FAMOUS_LINES.flatMap((e) => [e, e.other].filter(Boolean)).map((e) => fold(e.line.replace(/[[\]]/g, ''))));
  let shows;
  if (wikiOnly) {
    shows = Object.values(pack.shows).map((s) => ({ show: s.title, es: byShow.get(franchiseTitleKey(s.title)) ?? [] }));
  } else if (ONLY_SHOW) {
    shows = [{ show: pack.shows[franchiseTitleKey(ONLY_SHOW)]?.title ?? ONLY_SHOW, es: byShow.get(franchiseTitleKey(ONLY_SHOW)) ?? [] }];
  } else {
    const unconfirmed = [...byShow.values()].filter((es) => !es.some(confirmed)).map((es) => ({ show: es[0].show, es }));
    const unlined = Object.entries(pack.shows)
      .filter(([key]) => !byShow.has(key))
      .sort(([, a], [, b]) => (b.popularity ?? 0) - (a.popularity ?? 0))
      .slice(0, missingN)
      .map(([, s]) => ({ show: s.title, es: [] }));
    shows = [...unconfirmed, ...unlined];
  }
  const books = await saBooks();
  const found = [];
  for (const [n, { show, es }] of shows.entries()) {
    console.error(`${n + 1}/${shows.length} ${show}`);
    const entry = { show, also: [...new Set(es.flatMap((e) => e.also ?? []))] };
    const ts = await transcriptsFor(entry, books);
    if (!ts.length) continue;
    const cands = new Map();
    const add = (f, c) => {
      const had = cands.get(f);
      if (!had) cands.set(f, { ...c, signs: new Set(c.signs) });
      else {
        for (const s of c.signs) had.signs.add(s);
        had.speaker ??= c.speaker;
        had.eps = Math.max(had.eps ?? 0, c.eps ?? 0);
      }
    };
    for (const { c, tag } of wikiOnly ? [] : ts) {
      for (const k of catchphrases(c)) add(k.f, { text: k.text, speaker: k.speaker, eps: k.eps, tag, signs: ['C'] });
      for (const t of titleLines(c)) add(t.f, { text: t.text, speaker: t.speaker, where: t.where, tag, signs: ['T'] });
    }
    for (const { cues, url } of await wqPagesFor(entry)) {
      for (const cue of cues) {
        const text = cue.text.replace(/\s+/g, ' ').trim();
        const f = fold(text);
        if ([...ours].some((o) => o.includes(f) || f.includes(o))) continue;
        const words = f.split(' ').length;
        // A short wiki quote ("What is it?") is in every transcript.
        if (words < (cue.speaker ? 4 : 6) || words > 30) continue;
        const t = ts.find(({ c }) => c.joined.includes(` ${f} `));
        if (!t) continue;
        const at = t.c.joined.indexOf(` ${f} `) + 1;
        const hit = hitAt(t.c, at, at + f.length);
        add(f, { text, speaker: cue.speaker ?? hit.speaker, where: hit.where, tag: t.tag, url, signs: ['W'] });
      }
    }
    found.push({ show, have: es, cands });
  }
  // Ordinary speech: a "catchphrase" several shows share.
  const shows3 = new Map();
  for (const { cands } of found) for (const f of cands.keys()) shows3.set(f, (shows3.get(f) ?? 0) + 1);
  const md = [];
  for (const { show, have, cands } of found) {
    const score = (c) => (c.signs.has('W') ? 100 : 0) + (c.signs.has('T') ? 20 : 0)
      + (c.signs.has('C') ? Math.min(c.eps, 30) : 0) + (c.speaker ? 5 : 0);
    const top = [...cands].filter(([f, c]) => c.signs.has('W') || (shows3.get(f) ?? 0) < 3)
      .map(([, c]) => c).sort((a, b) => score(b) - score(a)).slice(0, 10);
    if (!top.length) continue;
    md.push(`## ${show}${have.length ? ` (has ${have.length}, none confirmed)` : ''}`);
    for (const c of top) {
      md.push(`- [${[...c.signs].sort().join('')}${c.eps ? ` ${c.eps}ep` : ''} ${c.tag}] ${c.speaker ? `${c.speaker}: ` : ''}${c.text}${c.where ? ` · ${c.where}` : ''}`);
    }
    md.push('');
  }
  writeFileSync(path.join(CACHE_DIR, 'mine.md'), md.join('\n'));
  console.log(`mine: ${shows.length} shows, ${found.length} with a transcript → ${path.join(CACHE_DIR, 'mine.md')}`);
}

if (args.includes('--resource')) {
  await resource();
  process.exit(0);
}
// --grep <regex> --show X: every cue of the show's transcripts whose folded text
// matches, with its episode — for the other spelling a phrase search misses
// ("El Psy Congroo"), read before a line is dropped.
if (flag('--grep') !== null) {
  const re = new RegExp(flag('--grep'), 'i');
  for (const { c, tag } of await transcriptsFor({ show: ONLY_SHOW }, await saBooks())) {
    c.cues.forEach((cue, i) => {
      const m = re.exec(cue.f);
      if (m) console.log(`${tag} · ${cue.where ?? '?'}: ${c.cues.slice(Math.max(0, i - 1), i + 3).map((x) => clip(cueText(x), [m[0].split(' ')[0]])).join(' / ')}`);
    });
  }
  process.exit(0);
}
if (args.includes('--mine')) {
  await mine();
  process.exit(0);
}

if (args.includes('--harvest')) {
  await harvest();
  process.exit(0);
}

// ── Run ─────────────────────────────────────────────────────────────────────

const lines = ONLY_SHOW
  ? FAMOUS_LINES.filter((e) => franchiseTitleKey(e.show) === franchiseTitleKey(ONLY_SHOW))
  : FAMOUS_LINES;
const reportFile = path.join(CACHE_DIR, 'report.json');
const previous = existsSync(reportFile) ? JSON.parse(readFileSync(reportFile, 'utf8')) : {};
const report = { ...previous };
const idOf = (e) => fold(parts(e).plain);
// `scripts` comes last so a line OpenSubtitles confirmed keeps saying so.
const SOURCES = ['subs', 'wikiquote', 'fandom', 'opensubs', 'scripts'];
// Online it needs the account. Offline it does not: searches and files are
// cached under URLs and file ids that carry no key, so a re-check after
// rewording a line reads the files the user's own run already downloaded.
const useOpensubs = runs('opensubs')
  && (OFFLINE || Boolean(process.env.OPENSUBTITLES_API_KEY && process.env.OPENSUBTITLES_USERNAME));
if (STAGE === 'opensubs' && !useOpensubs) console.error('OpenSubtitles: set OPENSUBTITLES_API_KEY, _USERNAME and _PASSWORD first.');

const books = runs('subs') ? await saBooks() : [];
if (runs('subs')) console.error(`SubArchivist: ${books.length} series`);

// A line's `other` wording (the other translation) is checked as a line of its
// own, with the same speaker and show, so its `src` is a verdict too. Its row
// says `other: true`; the summary and --write count only the lines themselves.
const otherOf = (e) => ({ ...e, line: e.other.line, alt: [], other: undefined });
const checks = [
  ...lines.map((entry) => ({ entry, other: false })),
  ...lines.filter((e) => e.other).map((e) => ({ entry: otherOf(e), other: true })),
];

let n = 0;
for (const { entry, other } of checks) {
  n += 1;
  const id = idOf(entry);
  // A re-run keeps the stages it does not run from the last report, but the
  // line's own fields always come from the file as it is now.
  const row = { ...(previous[id] ?? {}), show: entry.show, by: entry.by ?? null, line: entry.line, other };
  if (n % 25 === 0) console.error(`${n}/${checks.length} ${entry.show}`);
  if (runs('subs')) row.subs = await checkSubs(entry, books);
  const settled = () => SOURCES.some((s) => row[s]?.verdict === 'exact');
  if (runs('wikiquote') && (STAGE === 'wikiquote' || !settled())) row.wikiquote = await checkWikiquote(entry);
  // Only for what is still unconfirmed, even run alone: a hundred wikis'
  // searches for lines a subtitle already settled would buy nothing.
  // Its own last verdict is dropped first, or it would count as settling itself.
  if (runs('fandom')) {
    delete row.fandom;
    if (!settled()) row.fandom = await checkFandom(entry);
  }
  // A line another source settled spends no download; one this stage already
  // confirmed is re-read from its cached file, so its verdict stays.
  if (useOpensubs && (!settled() || row.opensubs?.verdict === 'exact')) {
    const os = await checkOpensubs(entry);
    if (os) row.opensubs = os;
    else delete row.opensubs;
  }
  // Free and whole-series, but a page per episode: only for what is still open.
  if (runs('scripts')) {
    delete row.scripts;
    if (!settled()) row.scripts = await checkScripts(entry);
  }
  for (const s of SOURCES) {
    const r = row[s];
    if (!r) continue;
    if (r.speaker && !sameSpeaker(entry, r.speaker)) r.speakerMismatch = true;
    else delete r.speakerMismatch;
  }
  row.confirmedBy = SOURCES.find((s) => row[s]?.verdict === 'exact') ?? null;
  report[id] = row;
}
writeFileSync(reportFile, JSON.stringify(report, null, 2));

// --write: record what this run confirmed in famousLines.js's `src`. Only an
// unconfirmed line moves (unchecked / quotesites → the source that has it); a
// confirmed one never changes back, because a source missing a line now (an
// outage, a cache cleared) is not evidence against it.
if (args.includes('--write') && !ONLY_SHOW) {
  const file = 'src/games/aniquiz/famousLines.js';
  let i = 0;
  let moved = 0;
  const text = readFileSync(file, 'utf8').replace(/^( {4}src: ')([a-z]+)(',)$/gm, (m, pre, src, post) => {
    const entry = FAMOUS_LINES[i++];
    const confirmedBy = report[idOf(entry)]?.confirmedBy;
    if (!confirmedBy || (src !== 'unchecked' && src !== 'quotesites')) return m;
    moved += 1;
    // SubArchivist is Crunchyroll's subtitles, so a `subs` line is the sub
    // (famousLines.test.js holds every one to it).
    return `${pre}${confirmedBy}${post}${confirmedBy === 'subs' && !entry.ver ? "\n    ver: 'sub'," : ''}`;
  });
  if (i !== FAMOUS_LINES.length) throw new Error(`found ${i} src fields for ${FAMOUS_LINES.length} lines; nothing written`);
  writeFileSync(file, text);
  console.log(`  --write: ${moved} line(s) now confirmed`);
}

// ── Summary ─────────────────────────────────────────────────────────────────

const rows = lines.map((e) => report[idOf(e)]);
const tally = (s) => {
  const t = {};
  for (const r of rows) if (r[s]) t[r[s].verdict] = (t[r[s].verdict] ?? 0) + 1;
  return Object.entries(t).map(([k, v]) => `${k} ${v}`).join(', ') || 'not run';
};
console.log(`${rows.length} lines`);
for (const s of SOURCES) console.log(`  ${s.padEnd(9)} ${tally(s)}`);
const confirmed = {};
for (const r of rows) confirmed[r.confirmedBy ?? 'none'] = (confirmed[r.confirmedBy ?? 'none'] ?? 0) + 1;
console.log(`  confirmed ${Object.entries(confirmed).map(([k, v]) => `${k} ${v}`).join(', ')}`);
console.log(`  speaker differs on ${rows.filter((r) => SOURCES.some((s) => r[s]?.speakerMismatch)).length}`);
// An `other` wording is in the file only once a source has it, so every one
// that is not confirmed here is a mistake to fix, and is named.
const others = lines.filter((e) => e.other).map((e) => ({ e, r: report[idOf(otherOf(e))] }));
if (others.length) {
  const bad = others.filter(({ e, r }) => r?.confirmedBy !== e.other.src);
  console.log(`  other wordings ${others.length}, ${others.length - bad.length} confirmed by the source they name`);
  for (const { e, r } of bad) console.log(`    ! ${e.show}: ${e.other.line} (says ${e.other.src}, found ${r?.confirmedBy ?? 'none'})`);
}

const describe = (r, s) => {
  const v = r[s];
  return [
    `- ${r.show}${r.by ? ` (${r.by})` : ''}: ${r.line}`,
    `    ${s}: ${v.verdict}${v.found ? ` → "${v.found}"` : ''}${v.speaker ? ` [${v.speaker}]` : ''}${v.where ? ` · ${v.where}` : ''}`,
    v.context ? `    ${v.context}` : null,
    v.url ? `    ${v.url}` : null,
  ].filter(Boolean).join('\n');
};
if (LIST === 'none') {
  for (const r of rows.filter((x) => !x.confirmedBy)) {
    console.log(`- ${r.show}: ${r.line}  (${SOURCES.map((s) => `${s} ${r[s]?.verdict ?? '-'}`).join(', ')})`);
  }
} else if (LIST) {
  for (const r of rows) {
    for (const s of SOURCES) {
      const v = r[s];
      if (v && (LIST === 'speaker' ? v.speakerMismatch : v.verdict === LIST)) console.log(describe(r, s));
    }
  }
}
