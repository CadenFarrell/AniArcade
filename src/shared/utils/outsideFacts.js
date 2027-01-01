// The pure half of the outside fact sources (pack-v5, plus DeepGHS's looks in
// v7): what an AnimeThemes, Wikidata or DeepGHS response means, as a pack value.
// The fetching and caching live in factSources/; this is the part that
// can be wrong in a way a test can catch, and a root-level script has no tests.
//
// Both sources only ADD — themes, and the source work's magazine and publisher —
// and run after AniList's adapter, so where they overlap with AniList (a
// Wikidata author against AniList's "Original Creator" credit, a Wikidata start
// year against the source work's AniList entry) the generator's first-write-wins
// keeps AniList's. Neither source decides what a
// show IS: each is looked up by the AniList ids collect() already grouped into a
// franchise, so a theme or a magazine lands on exactly the pack key a profile
// folds to.
//
// Explicit .js extensions throughout, for facts.js's reason: generateFacts.js
// imports this under plain Node.
import { THEME_TYPES } from './facts.js';
import { colourKey, EYE_COLOURS, HAIR_COLOURS, LOOK_TRAITS, MAX_COLOURS, nearColours } from './looks.js';

// Per franchise, across its seasons. One Piece alone has 26 openings, and a pack
// carrying every one of them would spend a few hundred KB on songs nobody at the
// table could tell apart. The first few of each kind, canonical season first, are
// the ones people actually know — the franchise-defining opening is almost
// always among them.
export const MAX_OPENINGS = 4;
export const MAX_ENDINGS = 2;
const CAP = { OP: MAX_OPENINGS, ED: MAX_ENDINGS };

const filled = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

// Loose enough that "Gurenge" and "gurenge " are one song, and that Wikidata's
// "Weekly Shōnen Jump" and "Weekly Shonen Jump" — two labels the same query can
// return for one magazine — count as one value rather than a disagreement.
const fold = (s) => String(s ?? '')
  .normalize('NFD')
  .replace(/\p{Diacritic}/gu, '')
  .toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim();

// The song a title names, with a trailing version label taken off — "Fukashigi
// no Karte movie ver.", "Refrain Boy -English ver.-", "Fluorite Eye's Song
// -Piano Version-". Used only to tell whether two themes are the same song, so
// a franchise keeps the first version it lists and never offers a song beside
// its own remix. The label is matched on the word "ver"/"version", which no
// real title word starts with ("Never" and "Silver" do not match \bver).
// Two shapes: set off by a dash, slash, tilde or bracket ("-English ver.-",
// "~… Super MAX ver.~", "-TEKINA remix-", "-4 Beat Version (Off-Vocal)-"), cut
// at the FIRST such mark that a version word follows — a label can carry its
// own hyphens and brackets, so the cut cannot be found from the end — or one
// bare word before "ver." ("movie ver."). Remix, instrumental and off-vocal
// count only in the set-off shape, where they only ever label a variant.
const LABEL_MARKS = new Set(['-', '~', '/', '(', '（', '[', '～']);
const VERSION_WORD = /\b(?:ver(?:sion|\.)?|remix|instrumental|off[- ]?vocal)(?![a-z])/i;
const BARE_VERSION = /\s+\S+\s+ver(?:sion|\.)?\s*$/i;
// Failing a version word, a SUBTITLE — a space, then a dash, tilde or bracket —
// still marks the same song: Evangelion's "Fly Me to the Moon -B22 (A-Type)-" is
// one of the per-episode arrangements, with no "ver." anywhere. The leading
// space keeps "1/2" and "Re:Re:" whole. Two genuinely different songs sharing a
// main title within one franchise's openings (or endings) would merge, which
// costs one theme; offering a song beside its own arrangement costs a question.
const SUBTITLE = /\s[-~～(（[]/;
function stripVersion(title) {
  for (let i = 1; i < title.length; i++) {
    if (LABEL_MARKS.has(title[i]) && VERSION_WORD.test(title.slice(i))) return title.slice(0, i);
  }
  const bare = title.replace(BARE_VERSION, '');
  if (bare !== title) return bare;
  const sub = title.search(SUBTITLE);
  return sub > 0 ? title.slice(0, sub) : title;
}
export const songKey = (title) => fold(stripVersion(String(title ?? ''))) || fold(title);
const isVariant = (title) => songKey(title) !== fold(title);

// AnimeThemes numbers themes with `sequence` and leaves it null on the first —
// always when a show has only one of that kind (Demon Slayer's lone "OP1"), and
// sometimes even when it has more: K-ON!'s "Cagayake! GIRLS" is unnumbered
// beside an OP2. So null reads as 1. (Sorting it last instead was tried, and
// handed K-ON!'s opening slot to its own "Go Nin Ver." variant.)
const seqOf = (t) => (Number.isInteger(t?.sequence) ? t.sequence : 1);

// AnimeThemes files alternate versions of a show's themes as a theme `group`,
// numbered from 1 again, and the groups are two different things (measured over
// every group in the catalog):
//
//  - a DUB — "English Version", "English Version - 4Kids", "Korean Version".
//    Not the show's themes in any sense a table means: read as ordinary ones,
//    they put the 4Kids "One Piece Theme" among One Piece's openings and
//    "Gotta Catch 'em All" among Pokémon's. Dropped.
//  - a Japanese broadcast variant — "BD Version", "TV Version", "Repeat Show",
//    "NoitaminA Broadcast", "Yorinuki Gintama-san". Real songs of that show
//    (Soul Eater's rerun opening, Gintama's compilation-broadcast ones), so they
//    are kept — but ranked after the group-less themes, so they only fill the
//    cap when the main sequence runs short.
const DUB_GROUP = /\b(english|korean|chinese|mandarin|cantonese|spanish|french|german|italian|portuguese|dub)\b/i;
const groupRank = (t) => (t?.group ? 1 : 0);
const isDub = (t) => DUB_GROUP.test(t?.group ?? '');

/**
 * A franchise's theme songs, from the AnimeThemes anime records of its seasons.
 *
 * `perMember` is one array of AnimeThemes `anime` records per franchise member,
 * in collect()'s order (canonical season first, then by air date) — each record
 * as returned with `include=animethemes.group,animethemes.song.artists`, with a
 * theme's `group` reduced to its name (null for the show's own). Returns the pack's
 * `themes` value, or null when nothing usable was found.
 *
 * Within a season, openings and endings each run in sequence order; across
 * seasons the canonical one fills first. A song used twice (a franchise that
 * reuses its opening in a sequel) is kept once. Insert songs (`IN`) are not
 * themes in the sense a table means.
 */
export function themesFromAnimeThemes(perMember) {
  const out = [];
  const count = { OP: 0, ED: 0 };
  const seen = new Map(); // song id → its index in out
  for (const records of perMember ?? []) {
    for (const anime of records ?? []) {
      const themes = (anime?.animethemes ?? [])
        .filter((t) => THEME_TYPES.includes(t?.type) && !isDub(t))
        .sort((a, b) => THEME_TYPES.indexOf(a.type) - THEME_TYPES.indexOf(b.type)
          || groupRank(a) - groupRank(b)
          || seqOf(a) - seqOf(b));
      for (const t of themes) {
        const song = filled(t.song?.title);
        if (!song) continue;
        const id = `${t.type}|${songKey(song)}`;
        const artists = [];
        for (const a of t.song?.artists ?? []) {
          const name = filled(a?.name);
          if (name && !artists.some((x) => fold(x) === fold(name))) artists.push(name);
        }
        const entry = artists.length ? { type: t.type, song, artists } : { type: t.type, song };
        if (seen.has(id)) {
          // A song already kept under a variant title ("Marutsuke -Piano
          // ver.-" listed as ED1, plain "Marutsuke" as ED2) takes the plain one,
          // in the variant's slot — the song people know is the original.
          const at = seen.get(id);
          if (isVariant(out[at].song) && !isVariant(song)) out[at] = entry;
          continue;
        }
        if (count[t.type] >= CAP[t.type]) continue;
        seen.set(id, out.length);
        out.push(entry);
        count[t.type]++;
      }
    }
  }
  return out.length ? out : null;
}

// Which Wikidata work types count as which AniList source. Matched on the
// English label of the work's `instance of` (P31), because the same thing is
// typed half a dozen ways on Wikidata ("manga series", "manga", "light novel
// series"…) and a label match covers them all without a list of item ids to
// keep current.
const KIND_FOR_SOURCE = {
  MANGA: /\bmanga\b/i,
  LIGHT_NOVEL: /\blight novel\b/i,
};

const YEAR_MIN = 1900;
const YEAR_MAX = 2100;

// The single value a list agrees on, or null. "Agrees" is by fold, so two
// spellings of one magazine are one value; two genuinely different values
// (Fullmetal Alchemist's magazine publisher is listed as both Enix and Square Enix)
// are a disagreement, and a clue whose answer the source cannot settle is not a
// clue worth asking.
function agreed(values) {
  const distinct = new Map();
  for (const v of values ?? []) {
    const name = filled(v);
    if (name && !distinct.has(fold(name))) distinct.set(fold(name), name);
  }
  return distinct.size === 1 ? [...distinct.values()][0] : null;
}

/**
 * The source work's facts for ONE anime, from the Wikidata rows found for it.
 *
 * `rows` are the works the anime (or the series it belongs to) is based on, one
 * per work: `{ types, magazines, magazinePublishers, publishers, authors, start }`
 * where every list is the English labels Wikidata returned and `publishers` has
 * already been limited to Japanese ones (the work's other publishers are its
 * licensees — Viz, Yen Press — and are not "who published it"). `source` is
 * AniList's source for the show.
 *
 * Returns `{ serializedIn?, originalPublisher?, originalYear?, author? }`, empty
 * when nothing matches. Only works of the KIND AniList names count: an anime
 * AniList calls a manga adaptation never gets a novel's publisher, so a clue
 * that says "the manga" is about a manga.
 */
export function originFromWikidata(rows, source) {
  const kind = KIND_FOR_SOURCE[source];
  if (!kind) return {};
  const works = (rows ?? []).filter((r) => (r?.types ?? []).some((t) => kind.test(t)));
  if (!works.length) return {};

  // Several matching works (a manga and its sequel manga, say) keep only what
  // they all agree on, by agreed()'s rule.
  const out = {};
  if (source === 'MANGA') {
    const magazine = agreed(works.flatMap((w) => w.magazines ?? []));
    if (magazine) {
      out.serializedIn = magazine;
      // A manga's publisher is its magazine's — the work's own publisher list
      // is every country's licensee plus the tankōbon imprint ("Jump Comics").
      const publisher = agreed(works.flatMap((w) => w.magazinePublishers ?? []));
      if (publisher) out.originalPublisher = publisher;
    }
  } else {
    const publisher = agreed(works.flatMap((w) => w.publishers ?? []));
    if (publisher) out.originalPublisher = publisher;
  }

  const years = works
    .map((w) => Number(String(w.start ?? '').slice(0, 4)))
    .filter((y) => Number.isInteger(y) && y >= YEAR_MIN && y <= YEAR_MAX);
  if (years.length) out.originalYear = Math.min(...years);

  const author = agreed(works.flatMap((w) => w.authors ?? []));
  if (author) out.author = author;
  return out;
}

// ── Character looks (pack-v7, DeepGHS) ─────────────────────────────────────
//
// DeepGHS's character_index (Hugging Face, MIT) lists ~7,400 characters by
// their Danbooru tag ("hagakure_yasuhiro") with the tags most often drawn on
// them ("core_tags": brown_hair, brown_eyes, dreadlocks…), their series as
// Danbooru names it ("danganronpa_(series)") and a gender split.
//
// It has no AniList ids, so this is the one outside source matched by NAME —
// the thing the AnimeThemes header warns about — and the match is guarded three
// ways, each of which caught real mistakes in the 2026-12-02 coverage check:
//   1. the name, word order ignored (Danbooru writes family name first, AniList
//      given name first), long vowels shortened on both sides (Gojou / gojo);
//   2. the series: one of the record's copyrights must match one of the titles
//      of a show the character is in (romaji or English). Without it "Asta"
//      was Honkai: Star Rail's Asta and "Hina" Blue Archive's;
//   3. the gender, where both sides are sure of it.
// Anything ambiguous after that is left out: a character with no looks is
// simply not asked about, one with someone else's looks is a wrong answer.
//
// The source site is adult-heavy, so only a whitelist is ever read out of a
// record: hair and eye colour tags and glasses. Nothing else reaches the pack.

// Danbooru colour tags → the pack's colour ids. Light and dark shades fold to
// their colour; "multicolored_hair" and friends say nothing a colour pair
// does not.
const HAIR_TAG = Object.fromEntries([
  ...HAIR_COLOURS.map((c) => [`${c}_hair`, c]),
  ['light_brown_hair', 'brown'], ['light_purple_hair', 'purple'], ['light_blue_hair', 'blue'],
  ['dark_blue_hair', 'blue'], ['light_green_hair', 'green'], ['dark_green_hair', 'green'],
]);
const EYE_TAG = Object.fromEntries([
  ...EYE_COLOURS.map((c) => [`${c}_eyes`, c]),
  ['light_brown_eyes', 'brown'], ['light_blue_eyes', 'blue'], ['light_purple_eyes', 'purple'],
  ['light_green_eyes', 'green'], ['dark_blue_eyes', 'blue'],
]);
// "glasses" and the frame styles; never sunglasses, goggles or eyewear pushed
// up on the head, none of which is a character who wears glasses.
const isGlassesTag = (t) => t === 'glasses' || t === 'opaque_glasses'
  || (/_eyewear$/.test(t) && !/sunglasses|goggles|on_head|removed|eyewear_on/.test(t));

// One or two colours, in the record's order; three or more is a character
// drawn every which way (or a colour-changing transformation), not a fact.
function colours(tags, table) {
  const out = [];
  for (const t of tags) {
    const c = table[t];
    if (c && !out.includes(c)) out.push(c);
  }
  return out.length && out.length <= MAX_COLOURS ? out : null;
}

/** A record's `core_tags` as a pack `looks` value, or null when it names no colour. */
export function looksFromTags(tags) {
  const list = Array.isArray(tags) ? tags.filter((t) => typeof t === 'string') : [];
  const hair = colours(list, HAIR_TAG);
  const eyes = colours(list, EYE_TAG);
  if (!hair && !eyes) return null;
  return { ...(hair && { hair }), ...(eyes && { eyes }), glasses: list.some(isGlassesTag) };
}

// Folded for matching only, never stored: diacritics, case, punctuation and
// word order go, and long vowels are shortened (AniList writes "Gojou" and
// "Yuuji", Danbooru "gojou" or "gojo" depending on who made the tag).
const shorten = (w) => w.replace(/ou/g, 'o').replace(/uu/g, 'u').replace(/oo/g, 'o').replace(/ii/g, 'i');
export const looksNameKey = (name) => String(name ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '')
  .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean).map(shorten).sort().join(' ');

// A Danbooru tag minus its disambiguator: "rem_(re:zero)" is Rem.
const tagName = (tag) => String(tag ?? '').replace(/_\([^)]*\)$/, '').replace(/_/g, ' ');

// Letters and digits only, any "(series)" qualifier dropped, so
// "jojo_no_kimyou_na_bouken" and "JoJo no Kimyou na Bouken" are one string.
const compactTitle = (s) => String(s ?? '').replace(/_/g, ' ').replace(/\([^)]*\)/g, '')
  .normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const MIN_TITLE = 4;
// "kuroko_no_basuke" against AniList's "Kuroko no Basket", "roshia-go" against
// "Rossiya-go": a long shared start is the same title romanised differently.
const SHARED_START = 8;
const sharedStart = (a, b) => {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
};

/** True when one of Danbooru's `copyrights` is one of `titles` (AniList romaji or English). */
export function seriesMatches(copyrights, titles) {
  const ts = (titles ?? []).map(compactTitle).filter((t) => t.length >= MIN_TITLE);
  return (copyrights ?? []).map(compactTitle).filter((c) => c.length >= MIN_TITLE)
    .some((c) => ts.some((t) => t.includes(c) || c.includes(t) || sharedStart(c, t) >= SHARED_START));
}

// Below this many tagged pictures the core tags are a handful of fan works,
// and a handful of fan works is how a character gets the wrong eye colour.
export const MIN_POSTS = 30;
// Where DeepGHS is this sure of a gender and AniList says the other, the
// record is somebody else of the same name.
const SURE = 0.8;
function genderClash(record, gender) {
  const g = String(gender ?? '').toLowerCase();
  if (g === 'male') return (record.gender?.girl ?? 0) >= SURE;
  if (g === 'female') return (record.gender?.boy ?? 0) >= SURE;
  return false;
}

/** DeepGHS records, indexed by looksNameKey of their tag. */
export function deepghsIndex(records) {
  const index = new Map();
  for (const r of Array.isArray(records) ? records : []) {
    const key = looksNameKey(tagName(r?.tag));
    if (!key || !Array.isArray(r.core_tags)) continue;
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(r);
  }
  return index;
}

/**
 * The looks of one pack character, or null. `character` is
 * `{ name, gender, titles }`, `titles` every romaji and English title of every
 * show they are in. Two matching records that disagree are null, never a pick.
 */
export function looksFor(index, { name, gender, titles }) {
  const found = (index.get(looksNameKey(name)) ?? [])
    .filter((r) => (r.post_count ?? 0) >= MIN_POSTS && seriesMatches(r.copyrights ?? [r.copyright], titles)
      && !genderClash(r, gender))
    .map((r) => looksFromTags(r.core_tags))
    .filter(Boolean);
  if (!found.length) return null;
  const first = JSON.stringify(found[0]);
  return found.every((l) => JSON.stringify(l) === first) ? found[0] : null;
}

// ── Looks, checked against each show's Fandom wiki ─────────────────────────
//
// DeepGHS's colours are counted from fan art, and fan art lends a character the
// colours of whoever they are drawn beside (Miyuki Shirogane had Kaguya's black
// hair). A show's own wiki states them in the character's infobox. The wiki
// never SUPPLIES a colour here: where the two clearly disagree the trait is
// dropped, since a colour nobody asks about is better than a wrong one (Caden's
// call, 2026-12-31).

// Shades a wiki names that looks.js has no reason to accept typed.
const WIKI_SHADES = {
  raven: ['black'], navy: ['blue'], indigo: ['blue', 'purple'], azure: ['blue'], magenta: ['pink', 'purple'],
  maroon: ['red', 'brown'], burgundy: ['red'], beige: ['blonde', 'brown'], tan: ['brown'], platinum: ['white', 'blonde'],
  olive: ['green'], emerald: ['green'], ruby: ['red'], sapphire: ['blue'], mint: ['green', 'aqua'], silver: ['grey', 'white'],
  copper: ['orange', 'brown'], peach: ['orange', 'pink'], salmon: ['pink', 'orange'],
};
const INFOBOX_TRAIT = { hair: /^hair[ _-]*(?:colou?rs?)?[ _-]*(?:\(?anime\)?|\d)?$/i, eyes: /^eyes?[ _-]*(?:colou?rs?)?[ _-]*(?:\(?anime\)?|\d)?$/i };

/** The colours a wiki's own words name for one trait: "Dark Brown (dyed blonde)" is brown, black and blonde. */
export function coloursFromText(trait, text) {
  const words = String(text ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().split(/[^a-z]+/).filter(Boolean);
  const out = new Set();
  for (const w of words) {
    for (const c of WIKI_SHADES[w] ?? [colourKey(trait, w)]) if (LOOK_TRAITS[trait].includes(c)) out.add(c);
  }
  // A dark shade is drawn as near black as anything called black.
  if (out.size && words.includes('dark')) out.add('black');
  return [...out];
}

/** The hair and eye colours a character page's infobox states, as `{ hair, eyes }`, [] where it states none. */
export function looksFromInfobox(wikitext) {
  const out = { hair: [], eyes: [] };
  const clean = String(wikitext ?? '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<ref[^>]*\/>/gi, ' ').replace(/<ref[\s\S]*?<\/ref>/gi, ' ')
    .replace(/\{\{\s*(?:q?ref|cite|r)\b[^{}]*\}\}/gi, ' ')
    .replace(/\[\[(?:File|Image):[^\]]*\]\]/gi, ' ')
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1');
  for (const m of clean.matchAll(/^[ \t]*\|[ \t]*([A-Za-z][A-Za-z0-9 _()-]*?)[ \t]*=([\s\S]*?)(?=\n[ \t]*\||\n[ \t]*\}\}|\n\n|$(?![\s\S]))/gm)) {
    for (const trait of Object.keys(out)) {
      if (INFOBOX_TRAIT[trait].test(m[1])) out[trait] = [...new Set([...out[trait], ...coloursFromText(trait, m[2])])];
    }
  }
  return out;
}

/**
 * The same from a page that has no colours in its infobox: the words within six of
 * "hair" or "eyes" in its Appearance section. Loose on purpose, since every colour
 * found can only stop a trait being dropped, never add one.
 */
export function looksFromProse(wikitext) {
  const section = /^(={2,4})[^=\n]*(?:appearance|physical|description)[^=\n]*\1[^\n]*\n([\s\S]*?)(?=^={2,3}[^=]|$(?![\s\S]))/im.exec(String(wikitext ?? ''))?.[2] ?? '';
  const text = section.replace(/<ref[^>]*\/>/gi, ' ').replace(/<ref[\s\S]*?<\/ref>/gi, ' ').replace(/\{\{[^{}]*\}\}/g, ' ')
    .replace(/\[\[(?:File|Image):[^\n]*/gi, ' ').replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1');
  const out = { hair: new Set(), eyes: new Set() };
  for (const sentence of text.split(/[.;\n]/)) {
    const words = sentence.toLowerCase().split(/[^\p{L}]+/u).filter(Boolean);
    words.forEach((w, i) => {
      const trait = /^(hair|haired)$/.test(w) ? 'hair' : /^(eyes?|eyed|irises)$/.test(w) ? 'eyes' : null;
      if (trait) for (const c of coloursFromText(trait, words.slice(Math.max(0, i - 6), i + 7).join(' '))) out[trait].add(c);
    });
  }
  return { hair: [...out.hair], eyes: [...out.eyes] };
}

/** What a page states, infobox first, its Appearance section for a trait the infobox lacks. */
export function looksFromPage(wikitext) {
  const box = looksFromInfobox(wikitext);
  const prose = looksFromProse(wikitext);
  return { hair: box.hair.length ? box.hair : prose.hair, eyes: box.eyes.length ? box.eyes : prose.eyes };
}

/**
 * What a wiki said about a character the last time it disagreed, from the report of dropped
 * colours: `{ page, hair, eyes }`, or null. For a wiki that cannot be read today, or a colour
 * it ruled out would come back by itself.
 */
export function wikiFromDrops(drops, character) {
  const own = (Array.isArray(drops) ? drops : []).filter((d) => d?.character === character);
  return own.length ? { page: own[0].page, ...Object.fromEntries(own.map((d) => [d.trait, d.wiki])) } : null;
}

/**
 * A pack `looks` value against what the wiki states. Returns `{ looks, dropped }`:
 * a trait goes when the wiki names colours and none is the pack's or near it.
 * A wiki that states nothing changes nothing. `looks` is null once no colour is left.
 */
export function checkLooks(looks, wiki) {
  const kept = { ...looks };
  const dropped = [];
  for (const trait of Object.keys(LOOK_TRAITS)) {
    const stated = wiki?.[trait] ?? [];
    if (!looks?.[trait] || !stated.length) continue;
    const near = nearColours(looks[trait]);
    if (stated.some((c) => near.has(c))) continue;
    delete kept[trait];
    dropped.push({ trait, pack: looks[trait], wiki: stated });
  }
  return { looks: kept.hair || kept.eyes ? kept : null, dropped };
}
