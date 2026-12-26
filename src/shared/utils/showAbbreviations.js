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
//
// From AniList's own `synonyms` over its 800 most popular shows (read
// 2026-12-26), keeping what fans type and dropping translations. Not there, and
// kept as common usage: "bc" (Fanlore lists it), "dxd", "ygo", "mtamc", and the
// title words "slime", "bunny", "kaguya", "shimoneta". "ds" is left out: no source
// has it for Demon Slayer, and it is Dr. Stone's initials too.
const KNOWN = {
  aot: ['attack on titan', 'shingeki no kyojin'],
  snk: ['attack on titan', 'shingeki no kyojin'],
  jjk: ['jujutsu kaisen'],
  mha: ['my hero academia', 'boku no hero academia'],
  bnha: ['my hero academia', 'boku no hero academia'],
  hxh: ['hunter x hunter', 'hunter hunter'],
  fma: ['fullmetal alchemist', 'hagane no renkinjutsushi'],
  fmab: ['fullmetal alchemist brotherhood', 'hagane no renkinjutsushi fullmetal alchemist'],
  hagaren: ['fullmetal alchemist', 'hagane no renkinjutsushi'],
  opm: ['one punch man'],
  op: ['one piece'],
  csm: ['chainsaw man'],
  bc: ['black clover'],
  db: ['dragon ball'],
  dbz: ['dragon ball z'],
  dbs: ['dragon ball super'],
  dbgt: ['dragon ball gt'],
  kny: ['demon slayer', 'kimetsu no yaiba'],
  dxd: ['high school dxd'],
  sao: ['sword art online'],
  ggo: ['sword art online alternative gun gale online'],
  sxf: ['spy x family', 'spy family'],
  nge: ['neon genesis evangelion', 'shin seiki evangelion'],
  eva: ['neon genesis evangelion', 'shin seiki evangelion'],
  ygo: ['yu gi oh', 'yuu gi ou'],
  yyh: ['yu yu hakusho', 'yuu yuu hakusho'],
  jjba: ['jojo s bizarre adventure', 'jojo no kimyou na bouken'],
  ttgl: ['gurren lagann', 'tengen toppa gurren lagann'],
  ccs: ['cardcaptor sakura'],
  drrr: ['durarara'],
  fmp: ['full metal panic'],
  gits: ['ghost in the shell'],
  tog: ['tower of god', 'kami no tou'],
  goh: ['the god of high school'],
  klk: ['kill la kill'],
  lwa: ['little witch academia'],
  pmmm: ['puella magi madoka magica', 'mahou shoujo madoka magica'],
  '7ds': ['the seven deadly sins', 'nanatsu no taizai'],
  hotd: ['high school of the dead', 'gakuen mokushiroku'],
  hsotd: ['high school of the dead', 'gakuen mokushiroku'],
  tpn: ['the promised neverland', 'yakusoku no neverland'],
  yakuneba: ['the promised neverland', 'yakusoku no neverland'],
  owasera: ['seraph of the end', 'owari no seraph'],
  bsd: ['bungo stray dogs', 'bungou stray dogs'],
  lycoreco: ['lycoris recoil'],
  wbk: ['wind breaker'],
  psg: ['panty stocking with garterbelt'],
  pansto: ['panty stocking with garterbelt'],
  cote: ['classroom of the elite', 'youkoso jitsuryoku'],
  youjitsu: ['classroom of the elite', 'youkoso jitsuryoku'],
  ngnl: ['no game no life'],
  tensura: ['that time i got reincarnated as a slime', 'tensei shitara slime'],
  slime: ['that time i got reincarnated as a slime', 'tensei shitara slime'],
  danmachi: ['is it wrong to try to pick up girls in a dungeon', 'dungeon ni deai'],
  konosuba: ['konosuba', 'kono subarashii sekai'],
  teis: ['the eminence in shadow', 'kage no jitsuryokusha'],
  hamefura: ['my next life as a villainess', 'otome game no hametsu flag'],
  bakarina: ['my next life as a villainess', 'otome game no hametsu flag'],
  isesuma: ['in another world with my smartphone', 'isekai wa smartphone'],
  mobseka: ['trapped in a dating sim', 'otomege sekai wa mob'],
  tenken: ['reincarnated as a sword', 'tensei shitara ken'],
  genkoku: ['how a realist hero rebuilt the kingdom', 'genjitsu shugi yuusha'],
  rokuaka: ['akashic records of bastard magic', 'rokudenashi majutsu'],
  kimisen: ['our last crusade', 'kimi to boku no saigo no senjo'],
  tbate: ['the beginning after the end'],
  shanfro: ['shangri la frontier'],
  lotm: ['lord of mysteries', 'guimi zhi zhu'],
  tbhx: ['to be hero x', 'tu bian yingxiong x'],
  dunmeshi: ['delicious in dungeon', 'dungeon meshi'],
  ylia: ['your lie in april', 'shigatsu wa kimi no uso'],
  kimiuso: ['your lie in april', 'shigatsu wa kimi no uso'],
  anohana: ['anohana', 'ano hi mita hana'],
  aobuta: ['rascal does not dream', 'seishun buta yarou'],
  bunny: ['rascal does not dream', 'seishun buta yarou'],
  kaguya: ['kaguya sama', 'kaguya sama wa'],
  oregairu: ['my teen romantic comedy', 'yahari ore no seishun'],
  ditf: ['darling in the franxx'],
  darlifra: ['darling in the franxx'],
  kisekoi: ['my dress up darling', 'sono bisque doll'],
  kanokari: ['rent a girlfriend', 'kanojo okarishimasu'],
  kanokano: ['girlfriend girlfriend', 'kanojo mo kanojo'],
  wotakoi: ['wotakoi', 'wotaku ni koi'],
  furuba: ['fruits basket'],
  fruba: ['fruits basket'],
  kimisui: ['i want to eat your pancreas', 'kimi no suizou'],
  bokuyaba: ['the dangers in my heart', 'boku no kokoro no yabai'],
  bokuben: ['we never learn', 'bokutachi wa benkyou'],
  roshidere: ['alya sometimes hides her feelings', 'tokidoki bosotto'],
  fuukoi: ['more than a married couple', 'fuufu ijou koibito miman'],
  mtamc: ['more than a married couple', 'fuufu ijou koibito miman'],
  domekano: ['domestic girlfriend', 'domestic na kanojo'],
  mahoyome: ['the ancient magus bride', 'mahoutsukai no yome'],
  akayona: ['yona of the dawn', 'akatsuki no yona'],
  yagakimi: ['bloom into you', 'yagate kimi ni naru'],
  watakon: ['my happy marriage', 'watashi no shiawase'],
  rikekoi: ['science fell in love', 'rikei ga koi ni ochita'],
  hyakkano: ['the 100 girlfriends who really', 'kimi no koto ga dai dai'],
  '100kano': ['the 100 girlfriends who really', 'kimi no koto ga dai dai'],
  higehiro: ['higehiro', 'hige wo soru'],
  makeine: ['makeine', 'make heroine'],
  saekano: ['saekano', 'saenai heroine'],
  monmusu: ['monster musume'],
  watamote: ['watamote', 'watashi ga motenai'],
  btr: ['bocchi the rock'],
  bokumachi: ['erased', 'boku dake ga inai machi'],
  yorimoi: ['a place further than the universe', 'sora yori mo tooi basho'],
  yurucamp: ['laid back camp', 'yuru camp'],
  bofuri: ['bofuri', 'itai no wa iya'],
  nichibros: ['daily lives of high school boys', 'danshi koukousei no nichijou'],
  shimoneta: ['shimoneta'],
  majotabi: ['wandering witch', 'majo no tabitabi'],
  tokikake: ['the girl who leapt through time', 'toki wo kakeru shoujo'],
  sukasuka: ['worldend', 'shuumatsu nani shitemasu ka'],
  glt: ['girls last tour', 'shoujo shuumatsu ryokou'],
  kaminomi: ['the world god only knows', 'kami nomi zo shiru sekai'],
  priconne: ['princess connect'],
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
      // "tg", "vs": worth suggesting, too common a pair of letters to answer.
      pair: list.length === 2 ? initialsOf(list) : '',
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
 * for Junior High); 1 for the start of its initials, or both of a two-word
 * title's; 0 for none.
 */
export function abbreviationRank(title, typed) {
  const abbr = squash(typed);
  if (abbr.length < 2) return 0;
  const { start, initials, pair } = partsOf(title ?? '');
  if (initials.includes(abbr)) return 3;
  const known = knownRank(abbr, start);
  if (known) return known;
  if (abbr === pair) return 1;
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
