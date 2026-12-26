// What a prompt's answers are, whether a typed answer fits, and whether two
// typed answers are the same one. Pure.
//
// **A prompt is a list of parts that all have to hold** ("Action" + "from the
// 2010s" + "animated by MAPPA"), which is what lets the ladder narrow one rung
// at a time: a narrower prompt is the last one plus a part (prompts.js). Every
// device builds the same index from the room's copies of the profiles plus its
// own fact pack, so a round carries only its parts, never its answers.
//
// The index is AniName's shape (aniname/answers.js) rebuilt here rather than
// imported, because no game imports another game's code, and because this one
// needs three facts that one drops: a show's format and source, and a
// character's gender. The folds are the arcade's own (`resolveShowKey`,
// `franchiseTitleKey`, `characterNameKey`), so an answer means the same show
// or character here as everywhere else.
//
// **Three verdicts, as in AniName.** Our data is a slice: a list holds what its
// player imported, a pack cast is the best-known few, and the pack covers ~1000
// popular shows. So each part says yes, no, or "not on record" about a known
// show or character, and an answer is
//   - 'right'   when every part says yes;
//   - 'wrong'   when one says no about something we KNOW (a full character
//               name on record, a show we know), and that no is a sure one
//               (SOFT_PARTS, below);
//   - 'pending' otherwise — the table rules on it (rules.js's review).
// A judge-written prompt has no parts, so every answer to it is pending.
import { characterNameKey } from '../../shared/utils/character';
import { franchiseTitleKey } from '../../shared/utils/franchise';
import { resolveShowKey } from '../../shared/utils/facts';
import { fold, uniqueByWords, words } from '../../shared/utils/nameMatch';
import { uniqueByAbbreviation } from '../../shared/utils/showAbbreviations';
import { COLOUR_LABELS, clearlyNot } from '../../shared/utils/looks';
import { TAG_WORDS } from './tagWords';

const filled = (s) => typeof s === 'string' && s.trim() !== '';
const titleCase = (key) => key.replace(/\b\w/g, (c) => c.toUpperCase());

/** AniList's formats a prompt may name, and how a sentence says each. */
export const FORMATS = {
  TV: { noun: 'series' },
  MOVIE: { noun: 'films' },
};

/** AniList's sources a prompt may name. */
export const SOURCES = {
  MANGA: 'adapted from a manga',
  LIGHT_NOVEL: 'adapted from a light novel',
  VISUAL_NOVEL: 'adapted from a visual novel',
  VIDEO_GAME: 'adapted from a video game',
  WEB_NOVEL: 'adapted from a web novel',
  NOVEL: 'adapted from a novel',
  ORIGINAL: 'not adapted from anything',
};
const SOURCE_WHY = { ...SOURCES, ORIGINAL: 'an original story' };

/** The genders a prompt may name (AniList's words). */
export const GENDERS = { Female: 'female', Male: 'male' };

/**
 * The index: every show and character the table's lists and the pack know.
 *
 *   shows:      key → { key, title, studio, studioKey, year, format, source,
 *                       genres: Map, tags: Map | null, owners: Set }
 *   characters: key → { key, name, gender, cast: Set<showKey>,
 *                       mains: Set<showKey>, looks }
 */
export function buildIndex(players, pack = null) {
  const shows = new Map();
  const characters = new Map();
  const showOf = (key, title) => {
    if (!shows.has(key)) {
      shows.set(key, {
        key, title: title || titleCase(key), studio: null, studioKey: null, year: null,
        format: null, source: null, genres: new Map(), tags: null, owners: new Set(),
      });
    }
    return shows.get(key);
  };
  const charOf = (key, name) => {
    if (!characters.has(key)) {
      characters.set(key, { key, name: name || titleCase(key), gender: null, cast: new Set(), mains: new Set(), looks: null });
    }
    return characters.get(key);
  };
  const setOnce = (obj, field, value) => {
    if (obj[field] == null && filled(value)) obj[field] = value.trim();
  };
  const setStudio = (s, studio) => {
    if (s.studioKey == null && filled(studio)) { s.studio = studio.trim(); s.studioKey = fold(studio); }
  };
  const setYear = (s, year) => {
    if (s.year == null && Number.isInteger(Number(year)) && Number(year) > 0) s.year = Number(year);
  };
  const addGenres = (s, list) => {
    for (const g of list ?? []) if (filled(g) && !s.genres.has(fold(g))) s.genres.set(fold(g), g.trim());
  };

  for (const p of players ?? []) {
    for (const a of p.animeList ?? []) {
      const key = resolveShowKey(pack, franchiseTitleKey(a.title));
      if (!key) continue;
      const s = showOf(key, a.title);
      s.owners.add(p.id);
      setStudio(s, a.studio);
      setYear(s, a.seasonYear ?? a.startDate?.year);
      setOnce(s, 'format', a.format);
      setOnce(s, 'source', a.source);
      for (const c of a.characters ?? []) {
        const ck = characterNameKey(c?.name);
        if (!ck) continue;
        const ch = charOf(ck, c.name);
        ch.cast.add(key);
        if (/main/i.test(c.role ?? '')) ch.mains.add(key);
        setOnce(ch, 'gender', c.gender);
        addGenres(s, c.genres ?? (c.genre ? [c.genre] : []));
      }
    }
  }

  for (const [key, row] of pack?.shows ?? []) {
    const s = showOf(key, row.title);
    setStudio(s, row.studio);
    setYear(s, row.startYear ?? row.seasonYear);
    setOnce(s, 'format', row.format);
    setOnce(s, 'source', row.source);
    addGenres(s, row.genres);
    if (row.tags?.length) {
      s.tags = new Map(row.tags.filter((t) => filled(t) && TAG_WORDS[fold(t)]).map((t) => [fold(t), t.trim()]));
    }
  }
  for (const [key, row] of pack?.characters ?? []) {
    const ch = charOf(key, row.name);
    for (const sk of row.appearsIn ?? []) { ch.cast.add(sk); ch.mains.add(sk); }
    for (const sk of row.supportingIn ?? []) ch.cast.add(sk);
    setOnce(ch, 'gender', row.gender);
    if (row.looks) ch.looks = row.looks;
  }
  return { shows, characters, pack };
}

// ── Parts ──────────────────────────────────────────────────────────────────
//
// A part is `{ t, k, l }`: its type, the key it tests and the label a sentence
// prints. Each type says, for one known show or character, true (it holds),
// false (it is on record and does not) or null (not on record).

export const decadeOf = (year) => Math.floor(year / 10) * 10;

/**
 * Parts whose "no" is not sure enough to cost a life, so the table rules on it.
 * A franchise is ONE entry here, holding its flagship season's studio and
 * format, so "animated by MAPPA" is a no for Attack on Titan and "films" is
 * one for a series' own film. And a genre AniList left off is an opinion.
 */
export const SOFT_PARTS = new Set(['studio', 'format', 'genre', 'tag']);
const sureNo = (checks) => checks.find((c) => c.ok === false && !SOFT_PARTS.has(c.part.t));

const SHOW_TESTS = {
  genre: (s, k) => (s.genres.has(k) ? true : s.genres.size ? false : null),
  decade: (s, k) => (s.year ? decadeOf(s.year) === Number(k) : null),
  studio: (s, k) => (s.studioKey ? s.studioKey === k : null),
  format: (s, k) => (s.format ? s.format === k : null),
  source: (s, k) => (s.source ? s.source === k : null),
  // The pack keeps a show's top few tags, so a missing tag never says no.
  tag: (s, k) => (s.tags?.has(k) ? true : null),
};

const CHARACTER_TESTS = {
  cast: (ch, k) => (ch.cast.has(k) ? true : ch.cast.size ? false : null),
  mains: (ch, k) => (ch.mains.has(k) ? true : ch.cast.size ? false : null),
  gender: (ch, k) => (ch.gender ? ch.gender === k : null),
  hair: (ch, k) => looksTest(ch, 'hair', k),
  eyes: (ch, k) => looksTest(ch, 'eyes', k),
  // "from action anime": any show they are in, when the shows' genres are on record.
  genre: (ch, k, index) => {
    let known = ch.cast.size > 0;
    for (const sk of ch.cast) {
      const s = index.shows.get(sk);
      if (s?.genres.has(k)) return true;
      if (!s?.genres.size) known = false;
    }
    return known ? false : null;
  },
};

// Either of two colours counts; a NEAR colour (red under pink) or no looks on
// record is not a no (shared/utils/looks.js), since the tags come from fan art.
function looksTest(ch, trait, colour) {
  const colours = ch.looks?.[trait];
  if (colours?.includes(colour)) return true;
  return clearlyNot(colours, colour) ? false : null;
}

const testsFor = (of) => (of === 'characters' ? CHARACTER_TESTS : SHOW_TESTS);

/** Each part's verdict on one known show or character: true / false / null. */
function checkParts(index, rung, entity) {
  const tests = testsFor(rung.of);
  return (rung.parts ?? []).map((p) => ({ part: p, ok: tests[p.t] ? tests[p.t](entity, p.k, index) : null }));
}

/** Every show or character on record that fits a rung, as key → label. */
export function answersFor(index, rung) {
  const out = new Map();
  if (!index || !rung || rung.of === 'any') return out;
  const pool = rung.of === 'characters' ? index.characters : index.shows;
  for (const e of pool.values()) {
    if (checkParts(index, rung, e).every((c) => c.ok === true)) out.set(e.key, e.name ?? e.title);
  }
  return out;
}

/** Whether the table holds this show, or a show this character is in. `off` is the table's switched-off shows. */
export function isOwned(index, of, entity, off = null) {
  if (of === 'characters') {
    for (const sk of entity.cast) {
      if (off?.has(sk)) continue;
      if (index.shows.get(sk)?.owners.size) return true;
    }
    return false;
  }
  return entity.owners.size > 0 && !off?.has(entity.key);
}

// ── The sentence ───────────────────────────────────────────────────────────

const ROOT_TEXT = { shows: 'Any anime', characters: 'Any anime character' };
const colourLabel = (c) => (COLOUR_LABELS[c] ?? c).toLowerCase();

/**
 * A rung as the sentence everyone reads: "Action anime that began in the
 * 2010s, animated by MAPPA", "Female main characters from Naruto with blue hair".
 * Built from the parts alone, so every device prints the same words.
 */
export function promptText(rung) {
  if (!rung) return '';
  if (rung.text) return rung.text;
  const parts = rung.parts ?? [];
  if (!parts.length) return ROOT_TEXT[rung.of] ?? '';
  const of = (t) => parts.filter((p) => p.t === t);
  const one = (t) => of(t)[0] ?? null;
  const tail = [];
  let head;
  if (rung.of === 'characters') {
    const adj = [one('gender')?.l, one('mains') ? 'main' : null].filter(Boolean);
    head = [...adj, 'characters'].join(' ');
    const show = one('mains') ?? one('cast');
    if (show) tail.push(`from ${show.l}`);
    else if (one('genre')) tail.push(`from ${one('genre').l.toLowerCase()} anime`);
    const looks = [one('hair') && `${colourLabel(one('hair').k)} hair`, one('eyes') && `${colourLabel(one('eyes').k)} eyes`].filter(Boolean);
    if (looks.length) tail.push(`with ${looks.join(' and ')}`);
  } else {
    const format = one('format');
    const genres = of('genre').map((p) => p.l.toLowerCase()).join(' and ');
    head = [genres, 'anime', format ? FORMATS[format.k]?.noun ?? format.l : null].filter(Boolean).join(' ');
    if (one('tag')) tail.push(TAG_WORDS[one('tag').k] ?? `with “${one('tag').l}”`);
    // "Began": the year on record is the first season's, whatever came later.
    if (one('decade')) tail.push(`that began in the ${one('decade').k}s`);
    if (one('studio')) tail.push(`animated by ${one('studio').l}`);
    if (one('source')) tail.push(SOURCES[one('source').k] ?? one('source').l);
  }
  // A comma from the second phrase on, or three in a row run together. A
  // character's looks belong to the show before them and take none.
  const text = `${head}${tail.map((t, i) => `${i && rung.of === 'shows' ? ',' : ''} ${t}`).join('')}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// ── Grading one typed answer ───────────────────────────────────────────────

/** Why a part said no, for the reveal's small print. */
function whyNot(entity, part) {
  switch (part.t) {
    case 'cast': return 'not in this show';
    case 'mains': return entity.cast.has(part.k) ? 'not a main character' : 'not in this show';
    case 'gender': return `listed as ${String(entity.gender).toLowerCase()}`;
    case 'hair': case 'eyes': return `has ${(entity.looks?.[part.t] ?? []).map(colourLabel).join(' and ')} ${part.t}`;
    case 'decade': return `first aired in ${entity.year}`;
    case 'source': return SOURCE_WHY[entity.source] ?? `adapted from ${String(entity.source).toLowerCase().replace(/_/g, ' ')}`;
    default: return ''; // SOFT_PARTS never get here
  }
}

// The character a typed name means, if our data can say: the exact name, else
// the one answer every typed word belongs to, else (for a word of four letters
// or more) the one character anywhere it belongs to. `full` is whether it was
// the whole name — only a whole name we know can be ruled wrong, as in AniName:
// "Sakura" outside this show is probably someone the table knows was meant.
function findCharacter(index, typed, answers) {
  const key = characterNameKey(typed);
  const exact = index.characters.get(key);
  if (exact) return { entity: exact, full: true };
  const hit = answers.size ? uniqueByWords(words(typed), answers) : null;
  if (hit) return { entity: index.characters.get(hit.key), full: false };
  if (fold(typed).replace(/\s/g, '').length >= 4) {
    const any = uniqueByWords(words(typed), [...index.characters.values()].map((c) => [c.key, c.name]));
    if (any) return { entity: index.characters.get(any.key), full: false };
  }
  return null;
}

// The show a typed title means: the franchise key, else a short title that
// names exactly one answer, else exactly one show we know. A show is a show
// however it was typed, so a partial title is judged on its facts (AniName's
// "Frieren" rule).
function findShow(index, typed, answers) {
  const key = resolveShowKey(index.pack, franchiseTitleKey(typed));
  if (index.shows.has(key)) return index.shows.get(key);
  const hit = answers.size ? uniqueByWords(words(typed), answers) : null;
  if (hit) return index.shows.get(hit.key);
  if (fold(typed).replace(/\s/g, '').length >= 4) {
    const any = uniqueByWords(words(typed), [...index.shows.values()].map((s) => [s.key, s.title]));
    if (any) return index.shows.get(any.key);
  }
  const abbr = uniqueByAbbreviation(typed, [...index.shows.values()].map((s) => [s.key, s.title]));
  return abbr ? index.shows.get(abbr.key) : null;
}

/**
 * Grades one typed answer against a rung. Returns
 * `{ text, verdict: 'right' | 'wrong' | 'pending', key, label, why? }`: `key`
 * is the show or character our data took it for (`?<folded text>` when none),
 * `label` how the reveal shows it. A blank is wrong with why 'blank'.
 */
export function judgeAnswer(index, rung, rawText) {
  // Runs of spaces collapse first: the title fold keeps them, so "Show  A"
  // would otherwise be a show we have never heard of.
  const text = String(rawText ?? '').trim().replace(/\s+/g, ' ');
  const pending = { text, verdict: 'pending', key: `?${fold(text)}`, label: text };
  if (!fold(text)) return { text: '', verdict: 'wrong', key: '', label: '', why: 'blank' };
  if (!index || !rung) return pending;

  // A written prompt: no parts to check. Still name what our data took it for,
  // so "Kakashi" and "Kakashi Hatake" are seen to be one answer.
  if (rung.of === 'any') {
    const ch = findCharacter(index, text, new Map());
    if (ch) return { ...pending, key: ch.entity.key, label: ch.entity.name };
    const s = findShow(index, text, new Map());
    return s ? { ...pending, key: s.key, label: s.title } : pending;
  }

  const answers = answersFor(index, rung);
  if (rung.of === 'characters') {
    const found = findCharacter(index, text, answers);
    if (!found) return pending;
    const { entity, full } = found;
    const base = { text, key: entity.key, label: entity.name };
    const checks = checkParts(index, rung, entity);
    if (checks.every((c) => c.ok === true)) return { ...base, verdict: 'right' };
    const no = sureNo(checks);
    if (no && full) return { ...base, verdict: 'wrong', why: whyNot(entity, no.part) };
    return { ...base, verdict: 'pending' };
  }

  const show = findShow(index, text, answers);
  if (!show) return pending;
  const base = { text, key: show.key, label: show.title };
  const checks = checkParts(index, rung, show);
  if (checks.every((c) => c.ok === true)) return { ...base, verdict: 'right' };
  const no = sureNo(checks);
  if (no) return { ...base, verdict: 'wrong', why: whyNot(show, no.part) };
  return { ...base, verdict: 'pending' };
}

// ── Same answer? ───────────────────────────────────────────────────────────

// The words that make a name: folded, one-letter words dropped ("Monkey D.
// Luffy" is "monkey luffy"), so an initial never decides a match.
const nameWords = (s) => words(s).filter((w) => w.length > 1);
const subset = (a, b) => a.length > 0 && a.every((w) => b.includes(w));

/**
 * Whether two graded answers are the same answer: the same show or character
 * on record, or — when either is not on record — every word of one in the
 * other, so "Kakashi" catches "Kakashi Hatake" and "Naruto" catches "Naruto
 * Shippuden". A blank matches nothing.
 */
export function sameAnswer(a, b) {
  if (!a?.text || !b?.text) return false;
  const known = (x) => x.key && !x.key.startsWith('?');
  if (known(a) && known(b)) return a.key === b.key;
  const as = [nameWords(a.text), nameWords(a.label ?? '')];
  const bs = [nameWords(b.text), nameWords(b.label ?? '')];
  return as.some((x) => bs.some((y) => subset(x, y) || subset(y, x)));
}
