// What counts as a right answer: the table's lists and the fact pack folded into
// one index, the categories it can answer for, and the judge that grades one
// typed name.
//
// Pure. Every device in a room builds the same index from the same room copies
// of the profiles plus its own pack, so the deal only has to carry a category
// (`{ kind, key, label }`), never its answers — a genre's answer set can run to
// hundreds of shows, which is not something to copy into every room.
//
// **Three verdicts, not two.** Our data is a slice of anime: a list holds the
// shows its player imported, a cast is the ~60 best-known characters, and the
// pack covers ~1000 popular shows. So a name is:
//   - 'right'   — the index says it belongs;
//   - 'wrong'   — the index KNOWS it and knows it does not belong (Kakashi is
//                 in our data and not in One Piece's cast; a show we know was
//                 animated by Bones is not a MAPPA show);
//   - 'pending' — the index has never heard of it, or cannot say. The table
//                 decides those after the clock (rules.js's review phase), so a
//                 real answer is never lost to a gap in the data.
// Tags are the one fact that never says 'wrong': the pack keeps a show's top
// few tags only, so a show without "Isekai" on file may still be an isekai.
import { characterNameKey } from '../../shared/utils/character';
import { franchiseTitleKey } from '../../shared/utils/franchise';
import { resolveShowKey } from '../../shared/utils/facts';
import { fold, uniqueByWords, words } from '../../shared/utils/nameMatch';
import { uniqueByAbbreviation } from '../../shared/utils/showAbbreviations';
import { COLOUR_LABELS, clearlyNot } from '../../shared/utils/looks';

const filled = (s) => typeof s === 'string' && s.trim() !== '';
const titleCase = (key) => key.replace(/\b\w/g, (c) => c.toUpperCase());

// AniList tags that describe a show's cast make-up or rating rather than what
// it is about ("Name 5 anime tagged “Heterosexual”"). Folded names.
const TAG_SKIP = new Set([
  'heterosexual', 'primarily teen cast', 'primarily adult cast', 'primarily child cast',
  'primarily female cast', 'primarily male cast', 'episodic', 'nudity', 'cgi', 'full cgi',
]);

/**
 * The index: every show and character the table's lists and the pack know.
 *
 *   shows:      key → { key, title, studio, studioKey, year, genres: Map, tags: Map | null, owners: Set }
 *   characters: key → { key, name, cast: Set<showKey>, mains: Set<showKey>, looks }
 *
 * List entries are keyed through resolveShowKey, so a player's "Re:Zero Season
 * 2" joins the pack's canonical franchise. `owners` is who at the table holds
 * the show, which the deal leans on. `looks` is the pack's (pack-v7,
 * shared/utils/looks.js) or null: a list carries no hair or eye colours.
 */
export function buildIndex(players, pack = null) {
  const shows = new Map();
  const characters = new Map();
  const showOf = (key, title) => {
    if (!shows.has(key)) {
      shows.set(key, { key, title: title || titleCase(key), studio: null, studioKey: null, year: null, genres: new Map(), tags: null, owners: new Set() });
    }
    return shows.get(key);
  };
  const charOf = (key, name) => {
    if (!characters.has(key)) characters.set(key, { key, name: name || titleCase(key), cast: new Set(), mains: new Set(), looks: null });
    return characters.get(key);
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

  // The lists first: they are the shows the table actually holds, and their
  // titles are the ones the table knows them by.
  for (const p of players ?? []) {
    for (const a of p.animeList ?? []) {
      const key = resolveShowKey(pack, franchiseTitleKey(a.title));
      if (!key) continue;
      const s = showOf(key, a.title);
      s.owners.add(p.id);
      setStudio(s, a.studio);
      // The debut year, the import's fold (earliest season).
      setYear(s, a.seasonYear ?? a.startDate?.year);
      for (const c of a.characters ?? []) {
        const ck = characterNameKey(c?.name);
        if (!ck) continue;
        const ch = charOf(ck, c.name);
        ch.cast.add(key);
        if (/main/i.test(c.role ?? '')) ch.mains.add(key);
        // Genres are the show's, copied onto each character at import.
        addGenres(s, c.genres ?? (c.genre ? [c.genre] : []));
      }
    }
  }

  // Then the pack, filling what the lists lack and adding the shows nobody
  // imported — those can still be named.
  for (const [key, row] of pack?.shows ?? []) {
    const s = showOf(key, row.title);
    setStudio(s, row.studio);
    setYear(s, row.startYear ?? row.seasonYear);
    addGenres(s, row.genres);
    if (row.tags?.length) {
      s.tags = new Map(row.tags.filter((t) => filled(t) && !TAG_SKIP.has(fold(t))).map((t) => [fold(t), t.trim()]));
    }
  }
  for (const [key, row] of pack?.characters ?? []) {
    const ch = charOf(key, row.name);
    for (const sk of row.appearsIn ?? []) { ch.cast.add(sk); ch.mains.add(sk); }
    for (const sk of row.supportingIn ?? []) ch.cast.add(sk);
    if (row.looks) ch.looks = row.looks;
  }
  return { shows, characters, pack };
}

// ── Categories ────────────────────────────────────────────────────────────

/**
 * The kinds. `of` says whether answers are characters or shows; `sentence` is
 * the category as "Name 6 ___" ends; `min` is the fewest known answers a
 * category needs before it is dealt, so a bid has room above it. `byShow`
 * marks a kind whose key IS a show (the deal never asks one cast twice);
 * `trait` marks a looks kind, whose key is a colour id (looks.js).
 *
 * The looks kinds (hair and eyes, Caden's call on 2026-12-06, every colour
 * including black and brown) answer from the pack's ~700 characters with
 * looks, whatever their show: a pink-haired character is an answer wherever
 * they come from. `min` counts those; ROOTED_MIN (below) is the table's share.
 */
export const KINDS = {
  cast: { of: 'characters', byShow: true, min: 6, weight: 3, sentence: (l) => `characters from ${l}` },
  mains: { of: 'characters', byShow: true, min: 4, weight: 1, sentence: (l) => `main characters from ${l}` },
  hair: { of: 'characters', trait: 'hair', min: 8, weight: 1, sentence: (l) => `characters with ${l}` },
  eyes: { of: 'characters', trait: 'eyes', min: 8, weight: 1, sentence: (l) => `characters with ${l}` },
  studio: { of: 'shows', min: 5, weight: 2, sentence: (l) => `anime animated by ${l}` },
  year: { of: 'shows', min: 6, weight: 2, sentence: (l) => `anime that first aired in ${l}` },
  genre: { of: 'shows', min: 8, weight: 1, sentence: (l) => `${l} anime` },
  tag: { of: 'shows', min: 5, weight: 1, sentence: (l) => `anime tagged “${l}”` },
};

/** The answers a category has on record, as key → label. */
export function answersFor(index, cat) {
  const out = new Map();
  if (!index || !cat) return out;
  const trait = KINDS[cat.kind]?.trait;
  if (trait) {
    // Either of two colours counts (looks.js), so Eren is a brown AND a black.
    for (const ch of index.characters.values()) if (ch.looks?.[trait]?.includes(cat.key)) out.set(ch.key, ch.name);
    return out;
  }
  if (cat.kind === 'cast' || cat.kind === 'mains') {
    const field = cat.kind === 'cast' ? 'cast' : 'mains';
    for (const ch of index.characters.values()) if (ch[field].has(cat.key)) out.set(ch.key, ch.name);
    return out;
  }
  for (const s of index.shows.values()) {
    if (cat.kind === 'studio' ? s.studioKey === cat.key
      : cat.kind === 'year' ? String(s.year) === cat.key
        : cat.kind === 'genre' ? s.genres.has(cat.key)
          : cat.kind === 'tag' ? Boolean(s.tags?.has(cat.key)) : false) {
      out.set(s.key, s.title);
    }
  }
  return out;
}

/**
 * Every category the table's own lists suggest, with how many answers each has
 * on record and how many players hold a show behind it. Only categories rooted
 * in shows somebody here imported: "anime animated by Shaft" is a fair ask of a
 * table that watched one, and a stranger's studio is not.
 *
 * `off` is the set of pack keys the table switched off (dealGame resolves the
 * pick): such a show roots no category of its own and lends no owners to a
 * studio, year or genre. Its characters still ANSWER every category they fit —
 * the index is untouched — because a player who names one still knows them.
 */
export function categoriesFor(index, off = new Set()) {
  const out = new Map(); // `${kind}:${key}` → cat
  const add = (kind, key, label, owners) => {
    const id = `${kind}:${key}`;
    const cat = out.get(id) ?? { kind, key, label, owners: new Set() };
    for (const o of owners) cat.owners.add(o);
    out.set(id, cat);
  };
  for (const s of index.shows.values()) {
    if (!s.owners.size || off.has(s.key)) continue;
    add('cast', s.key, s.title, s.owners);
    add('mains', s.key, s.title, s.owners);
    if (s.studioKey) add('studio', s.studioKey, s.studio, s.owners);
    if (s.year) add('year', String(s.year), String(s.year), s.owners);
    for (const [g, label] of s.genres) add('genre', g, label, s.owners);
    for (const [t, label] of s.tags ?? []) add('tag', t, label, s.owners);
  }
  // A looks category is rooted in the table's shows through their characters:
  // "characters with pink hair" is fair once the lists hold a few of them, and
  // its owners are whoever holds those shows. `rooted` counts the characters.
  const rooted = new Map(); // `${kind}:${colour}` → Set<characterKey>
  for (const ch of index.characters.values()) {
    if (!ch.looks) continue;
    const owners = new Set();
    for (const sk of ch.cast) {
      if (off.has(sk)) continue;
      for (const o of index.shows.get(sk)?.owners ?? []) owners.add(o);
    }
    if (!owners.size) continue;
    for (const kind of LOOK_KINDS) {
      for (const colour of ch.looks[KINDS[kind].trait] ?? []) {
        add(kind, colour, lookLabel(kind, colour), owners);
        const id = `${kind}:${colour}`;
        if (!rooted.has(id)) rooted.set(id, new Set());
        rooted.get(id).add(ch.key);
      }
    }
  }
  return [...out.values()]
    .filter((cat) => !KINDS[cat.kind].trait || rooted.get(`${cat.kind}:${cat.key}`).size >= ROOTED_MIN)
    .map((cat) => ({ ...cat, owners: cat.owners.size, known: answersFor(index, cat).size }))
    .filter((cat) => cat.known >= KINDS[cat.kind].min);
}

const LOOK_KINDS = Object.keys(KINDS).filter((k) => KINDS[k].trait);
// How many characters from the table's own shows a looks category needs: one
// pink-haired lead is a category only their fans can bid on.
export const ROOTED_MIN = 3;
// "pink hair", lower case: it ends "characters with ___" and the awards' "on ___".
const lookLabel = (kind, colour) => `${(COLOUR_LABELS[colour] ?? colour).toLowerCase()} ${kind}`;
const colourList = (colours) => colours.map((c) => (COLOUR_LABELS[c] ?? c).toLowerCase()).join(' and ');

/** "characters from Naruto" — what follows "Name 6". */
export const categoryText = (cat) => (cat && KINDS[cat.kind] ? KINDS[cat.kind].sentence(cat.label) : '');

// ── The judge ─────────────────────────────────────────────────────────────

// uniqueByWords (shared/utils/nameMatch.js) is the partial-name rule: every
// typed word in exactly one answer's name.

/**
 * Grades one typed answer against a category. Returns
 * `{ verdict: 'right' | 'wrong' | 'pending', key, label, why? }`, where `key`
 * is what two answers are the same answer by (the duplicate check in rules.js)
 * and `label` is how the answer list shows it — the name on record when the
 * judge recognised it, the typed text when it did not.
 */
export function judgeName(index, cat, text) {
  const typed = String(text ?? '').trim();
  const answers = answersFor(index, cat);
  const pending = { verdict: 'pending', key: `?${fold(typed)}`, label: typed };
  if (!fold(typed)) return { ...pending, verdict: 'wrong', why: 'blank' };

  if (KINDS[cat.kind]?.of === 'characters') {
    const key = characterNameKey(typed);
    if (answers.has(key)) return { verdict: 'right', key, label: answers.get(key) };
    const hit = uniqueByWords(words(typed), answers);
    if (hit) return { verdict: 'right', ...hit };
    // Wrong only on a FULL name we know: a character on record elsewhere.
    // A first name alone that matches someone outside the show stays pending —
    // casts are partial, and the table knows who was meant.
    const known = index.characters.get(key);
    const trait = KINDS[cat.kind]?.trait;
    if (known && trait) {
      // Wrong only when the colour on record is clearly another one: red hair
      // under "pink" is a near colour and goes to the table, and so does a
      // character the pack has no looks for (Caden's call, 2026-12-06).
      const colours = known.looks?.[trait];
      if (clearlyNot(colours, cat.key)) return { verdict: 'wrong', key, label: known.name, why: `has ${colourList(colours)} ${trait}` };
      return { ...pending, key, label: known.name };
    }
    if (known) {
      const why = cat.kind === 'mains' && known.cast.has(cat.key) ? 'not a main character' : 'not in this show';
      return { verdict: 'wrong', key, label: known.name, why };
    }
    return pending;
  }

  const key = resolveShowKey(index.pack, franchiseTitleKey(typed));
  if (answers.has(key)) return { verdict: 'right', key, label: answers.get(key) };
  // A title is often typed short ("Frieren" for "Frieren: Beyond Journey's
  // End"); every typed word in exactly one answer's title is that answer.
  const hit = uniqueByWords(words(typed), answers);
  if (hit) return { verdict: 'right', ...hit };
  // Not an answer by any spelling: which show was meant? The exact key, else a
  // short title that names exactly one show we know ("Frieren" is "Frieren:
  // Beyond Journey's End") — judged on that show's facts below.
  let show = index.shows.get(key);
  if (!show && fold(typed).replace(/\s/g, '').length >= 4) {
    const guess = uniqueByWords(words(typed), [...index.shows.values()].map((s) => [s.key, s.title]));
    show = guess ? index.shows.get(guess.key) : null;
  }
  // "jjk": the one show anywhere it abbreviates, right or wrong like any other.
  if (!show) {
    const abbr = uniqueByAbbreviation(typed, [...index.shows.values()].map((s) => [s.key, s.title]));
    if (abbr && answers.has(abbr.key)) return { verdict: 'right', key: abbr.key, label: answers.get(abbr.key) };
    show = abbr ? index.shows.get(abbr.key) : null;
  }
  if (!show) return pending;
  // A show we know, judged on the one fact the category is about — and only
  // when that fact is on record. Tags never say no (see the header).
  const wrong = { verdict: 'wrong', key: show.key, label: show.title };
  if (cat.kind === 'studio' && show.studioKey) return { ...wrong, why: `animated by ${show.studio}` };
  if (cat.kind === 'year' && show.year) return { ...wrong, why: `first aired in ${show.year}` };
  if (cat.kind === 'genre' && show.genres.size) return { ...wrong, why: 'not listed in that genre' };
  return { ...pending, key: show.key, label: show.title };
}
