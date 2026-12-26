// The short names fans type for a show: "aot", "jjk", "mtamc" for "More Than a
// Married Couple, But Not Lovers" (Caden's playtest, 2026-12-26). The guess
// boxes list the show for one, and a typed one counts as the show's name where
// a show is the answer.
//
// Most are the title's initials, so they are worked out rather than listed; only
// the ones no rule reaches ("jjk", "bnha") are written down.
//
// Pure.
import { franchiseTitleKey } from './franchise.js';
import { words } from './nameMatch.js';

// Abbreviation -> how the title starts, in its folded words. English and romaji
// both, since a list holds whichever its owner's site calls the show by.
const KNOWN = {
  aot: ['attack on titan', 'shingeki no kyojin'],
  snk: ['attack on titan', 'shingeki no kyojin'],
  jjk: ['jujutsu kaisen'],
  mha: ['my hero academia', 'boku no hero academia'],
  bnha: ['my hero academia', 'boku no hero academia'],
  hxh: ['hunter x hunter', 'hunter hunter'],
  fma: ['fullmetal alchemist', 'hagane no renkinjutsushi'],
  fmab: ['fullmetal alchemist brotherhood', 'hagane no renkinjutsushi fullmetal alchemist'],
  opm: ['one punch man'],
  op: ['one piece'],
  csm: ['chainsaw man'],
  dbz: ['dragon ball z'],
  dbs: ['dragon ball super'],
  kny: ['demon slayer', 'kimetsu no yaiba'],
  ds: ['demon slayer', 'kimetsu no yaiba'],
  dxd: ['high school dxd'],
  sao: ['sword art online'],
  sxf: ['spy x family', 'spy family'],
  nge: ['neon genesis evangelion', 'shin seiki evangelion'],
  eva: ['neon genesis evangelion', 'shin seiki evangelion'],
  ygo: ['yu gi oh'],
  yyh: ['yu yu hakusho', 'yuu yuu hakusho'],
  jjba: ['jojo s bizarre adventure', 'jojo no kimyou na bouken'],
  ttgl: ['gurren lagann', 'tengen toppa gurren lagann'],
  cote: ['classroom of the elite', 'youkoso jitsuryoku'],
  slime: ['that time i got reincarnated as a slime', 'tensei shitara slime'],
  tensura: ['that time i got reincarnated as a slime', 'tensei shitara slime'],
  danmachi: ['is it wrong to try to pick up girls in a dungeon', 'dungeon ni deai'],
  oregairu: ['my teen romantic comedy', 'yahari ore no seishun'],
  konosuba: ['konosuba', 'kono subarashii sekai'],
  kaguya: ['kaguya sama', 'kaguya sama wa'],
  bunny: ['rascal does not dream', 'seishun buta yarou'],
  ylia: ['your lie in april', 'shigatsu wa kimi no uso'],
  kimiuso: ['your lie in april', 'shigatsu wa kimi no uso'],
  anohana: ['anohana', 'ano hi mita hana'],
  bsd: ['bungo stray dogs', 'bungou stray dogs'],
  mp100: ['mob psycho 100'],
};

// Left out of the second spelling of the initials ("tlk" and "lk" alike).
const SMALL = new Set(['a', 'an', 'the', 'of', 'to', 'in', 'on', 'and', 'no', 'wa', 'ga', 'ni', 'wo', 'de']);

// Fewest letters of a title's initials that suggest it, and that ANSWER for it.
// An answer asks for one more when the initials are cut short, so three letters
// cannot fish.
const MIN_SUGGEST = 3;
const MIN_CUT_ANSWER = 4;

/** What was typed, as an abbreviation: letters and digits, no spaces or dots. */
const squash = (text) => words(text).join('');

// A number is said whole, so "Mob Psycho 100" is "mp100".
const initialsOf = (list) => list.map((w) => (/^\d+$/.test(w) ? w : w[0])).join('');

// Every guess box asks about every show on a list on every key, so the splitting
// is done once a title.
const CACHE = new Map();
function partsOf(title) {
  let hit = CACHE.get(title);
  if (!hit) {
    const show = franchiseTitleKey(title);
    // "Journey's" is one word to whoever is making initials of it.
    const list = words(show.replace(/['’]/g, ''));
    const small = list.filter((w) => !SMALL.has(w));
    hit = {
      start: words(show).join(' '),
      initials: list.length > 1 ? [...new Set([initialsOf(list), initialsOf(small)])].filter((s) => s.length >= MIN_SUGGEST) : [],
    };
    CACHE.set(title, hit);
  }
  return hit;
}

const knownRank = (abbr, start) => {
  if (!Object.hasOwn(KNOWN, abbr)) return 0;
  if (KNOWN[abbr].includes(start)) return 3;
  return KNOWN[abbr].some((t) => start.startsWith(`${t} `)) ? 2 : 0;
};

/**
 * How well `typed` abbreviates `title`: 3 for one people use for exactly this
 * show, or its whole initials; 2 for one people use, on a longer title ("aot"
 * for Junior High); 1 for the start of its initials; 0 for none.
 */
export function abbreviationRank(title, typed) {
  const abbr = squash(typed);
  if (abbr.length < 2) return 0;
  const { start, initials } = partsOf(title ?? '');
  if (initials.includes(abbr)) return 3;
  const known = knownRank(abbr, start);
  if (known) return known;
  return abbr.length >= MIN_SUGGEST && initials.some((s) => s.startsWith(abbr)) ? 1 : 0;
}

/** Every abbreviation that counts as naming `title`, squashed. */
export function answerAbbreviations(title) {
  const { start, initials } = partsOf(title ?? '');
  const out = new Set(Object.keys(KNOWN).filter((abbr) => knownRank(abbr, start)));
  for (const s of initials) {
    out.add(s);
    for (let n = MIN_CUT_ANSWER; n < s.length; n += 1) out.add(s.slice(0, n));
  }
  return [...out];
}

/** Whether `typed` is an abbreviation that counts as naming `title`. */
export function isAbbreviationOf(title, typed) {
  const rank = abbreviationRank(title, typed);
  return rank >= 2 || (rank === 1 && squash(typed).length >= MIN_CUT_ANSWER);
}

/**
 * The one show in `entries` (key -> title) that `typed` abbreviates best, or null
 * when none do or two do equally well. A title's own seasons are one show.
 */
export function uniqueByAbbreviation(typed, entries) {
  let hit = null;
  let best = 0;
  let tied = false;
  for (const [key, label] of entries) {
    if (!isAbbreviationOf(label, typed)) continue;
    const rank = abbreviationRank(label, typed);
    if (rank > best) {
      hit = { key, label };
      best = rank;
      tied = false;
    } else if (rank === best && franchiseTitleKey(hit.label) !== franchiseTitleKey(label)) tied = true;
  }
  return tied ? null : hit;
}
