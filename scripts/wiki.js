// What the scripts that check hand-written data against outside sources share:
// a cached, paced fetch, the text fold, and a reader for Fandom wikis. Used by
// check-lines.js (AniQuiz's Famous Lines), check-moves.js (AniAct's moves) and
// factSources/fandomLooks.js (hair and eye colours). Node only.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { franchiseTitleKey } from '../src/shared/utils/franchise.js';

// LINES_CACHE_DIR lets a worktree read the main checkout's cache, which is
// gitignored and so is not copied into one.
export const CACHE_DIR = process.env.LINES_CACHE_DIR || '.lines-cache';
export const OFFLINE = process.argv.includes('--offline');

// SubArchivist turns a client away without a browser-like User-Agent. Wikimedia
// asks for a descriptive one instead; both are generic on purpose.
export const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
export const SCRIPT_UA = 'AniArcadeLineCheck/1.0 (quote verification script for a hobby quiz)';

// ── Fetching, cached and paced ──────────────────────────────────────────────

mkdirSync(path.join(CACHE_DIR, 'http'), { recursive: true });
export const cachePath = (key) => path.join(CACHE_DIR, 'http', `${createHash('sha1').update(key).digest('hex')}.json`);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
export async function fetchText(url, { headers = {} } = {}) {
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
export const decode = (s) => s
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
export const fold = (s) => decode(s)
  // "ǃ" (U+01C3) is a LETTER that looks like "!": Wikiquote's Demon Slayer
  // page types it, and as a letter it glued itself to the word before.
  .replace(/ǃ/g, '!')
  .normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .toLowerCase()
  .replace(/[’‘'`]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim();

// ── Fandom ──────────────────────────────────────────────────────────────────

// The wiki per show is hand-kept, because Fandom's cross-wiki search sits
// behind a Cloudflare challenge and Wikidata's "Fandom wiki ID" (P4073) is on
// almost no anime. Every entry was confirmed to exist by its siteinfo
// (2026-12-09); a guess by the show's first word is how "Demon Wiki" and "Blue
// Wiki" turned up, so no entry is a guess. A show missing here has no wiki
// that could be found (Toradora!, Assassination Classroom, Saiki K., The
// Quintessential Quintuplets, March comes in like a lion, Nozaki-kun,
// Shikimori, the Shinkai films but Your Name and Weathering).

export const FANDOM_WIKIS = Object.fromEntries(Object.entries({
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
  // Added for the hair and eye colour check (factSources/fandomLooks.js), each
  // confirmed by its siteinfo on 2026-12-31. These are the pack's folded keys.
  "love live! school idol project": 'love-live',
  "chainsaw man": 'chainsaw-man',
  "re:zero -starting life in another world-": 'rezero',
  "persona5 the animation": 'megamitensei',
  "a certain magical index": 'toarumajutsunoindex',
  "kaguya-sama: love is war": 'kaguyasama-wa-kokurasetai',
  "amagami ss": 'amagami',
  "neon genesis evangelion": 'evangelion',
  "dragon ball": 'dragonball',
  "when they cry": 'higurashi',
  "laid-back camp": 'yurucamp',
  "wagnaria!!": 'working',
  "infinite stratos": 'infinite-stratos',
  "miss kobayashi's dragon maid": 'maid-dragon',
  "fairy tail": 'fairytail',
  "free! -iwatobi swim club-": 'free-anime',
  "girls und panzer": 'gup',
  "the quintessential quintuplets": '5hanayome',
  "yuruyuri": 'yuruyuri',
  "sword art online": 'swordartonline',
  "yu-gi-oh!": 'yugioh',
  "golden kamuy": 'goldenkamuy',
  "sound! euphonium": 'hibike-euphonium',
  "azumanga daioh": 'azumanga',
  "frieren: beyond journey’s end": 'frieren',
  "lucky☆star": 'luckystar',
  "school-live!": 'gakkou-gurashi',
  "umamusume: pretty derby": 'umamusume',
  "detective conan": 'detectiveconan',
  "ssss.gridman": 'ultra',
  "makeine: too many losing heroines!": 'makeine',
  "mob psycho 100": 'mob-psycho-100',
  "aldnoah.zero": 'aldnoahzero',
  "little witch academia (tv)": 'little-witch-academia',
  "berserk": 'berserk',
  "a lull in the sea": 'nagiasu',
  "gabriel dropout": 'gabrieldropout',
  "inuyasha": 'inuyasha',
  "princess connect! re:dive": 'princess-connect',
  "date a live": 'date-a-live',
  "my dress-up darling": 'sono-bisque-doll-wa-koi-wo-suru',
  "food wars!": 'shokugekinosoma',
  "d.gray-man": 'dgrayman',
  "revolutionary girl utena": 'utena',
  "black clover": 'blackclover',
  "lycoris recoil": 'lycoris-recoil',
  "promare": 'promare',
  "flcl": 'flcl',
  "the familiar of zero": 'zeronotsukaima',
  "is it wrong to try to pick up girls in a dungeon?": 'danmachi',
  "heaven's lost property": 'soranootoshimono',
  "amagi brilliant park": 'amaburi',
  "the apothecary diaries": 'kusuriya-no-hitorigoto',
  "blend-s": 'blend-s',
  "full metal panic!": 'fullmetalpanic',
  "oreimo": 'oreimo',
  "saekano: how to raise a boring girlfriend": 'saekano',
  "citrus": 'citrus',
  "anohana: the flower we saw that day": 'anohana',
  "that time i got reincarnated as a slime": 'tensura',
  "rosario + vampire": 'rosariovampire',
  "dorohedoro": 'dorohedoro',
  "cardcaptor sakura": 'ccsakura',
  "haganai": 'haganai',
  "the promised neverland": 'yakusokunoneverland',
  "chobits": 'chobits',
  "reborn!": 'reborn',
  "rurouni kenshin": 'kenshin',
  "shadows house": 'shadowshouse',
  "eureka seven": 'eurekaseven',
  "fate/apocrypha": 'typemoon',
  "fate/grand order absolute demonic front: babylonia": 'typemoon',
  "the garden of sinners chapter 1: thanatos. (overlooking view)": 'typemoon',
  "the dangers in my heart": 'bokuyaba',
  "kiki's delivery service": 'ghibli',
}).map(([show, wiki]) => [franchiseTitleKey(show), wiki]));

export const fandomHeaders = { 'User-Agent': SCRIPT_UA };

/**
 * Splits a wikitext's templates out, innermost first. A quote template
 * ({{Quote|text|speaker|…}}, {{Cquote}}, {{Quotation|quote=…|speaker=…}}, the
 * names differ by wiki) becomes a "'''Speaker''': text" row of its own, the
 * shape the cue reader already knows; every other template is dropped.
 */
export function unTemplate(wikitext) {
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
export function fandomCues(wikitext) {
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
