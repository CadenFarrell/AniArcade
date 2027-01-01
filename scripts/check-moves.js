// Checks every AniAct move (src/games/aniact/moves.js) against its show's
// Fandom wiki, so the deck rests on a page a person can open and read rather
// than on anyone's memory. Shares check-lines.js's cache and pacing (wiki.js).
//
//   node scripts/check-moves.js                 check every move, fetching what the cache lacks
//   node scripts/check-moves.js --offline       from the cache alone (a miss is "not checked")
//   node scripts/check-moves.js --only rasengan,kon   just these ids
//   node scripts/check-moves.js --wikis         print each wiki's own name, to confirm the map below
//   node scripts/check-moves.js --find naruto "forehead poke"   what a wiki says about a phrase
//
// Verdicts:
//   confirmed    the page moveSources.js names (or, for a move with none yet, a page
//                found by search) has one of its names AND its character, or the
//                words given there for a scene that has no name
//   differs      a page has the name and not the character: read it
//   absent       no page has any of its names: read, reword or drop
//   not checked  the wiki could not be read. Never a reason to drop a move.
//
// It says a name and a character are on one page. Whether the page describes the
// same thing is for the reader, which is why the evidence is printed with it.
import { MOVES } from '../src/games/aniact/moves.js';
import { MOVE_SOURCES } from '../src/games/aniact/moveSources.js';
import { fandomHeaders, fetchText, fold } from './wiki.js';

const args = process.argv.slice(2);
const after = (name, n = 1) => { const i = args.indexOf(name); return i < 0 ? null : args[i + n]; };

// By the first of a move's `shows`. Each confirmed by its siteinfo (--wikis).
export const MOVE_WIKIS = {
  Naruto: 'naruto', 'One Piece': 'onepiece', 'Dragon Ball': 'dragonball', Bleach: 'bleach',
  'Jujutsu Kaisen': 'jujutsu-kaisen', 'Demon Slayer': 'kimetsu-no-yaiba', 'My Hero Academia': 'myheroacademia',
  'Hunter x Hunter': 'hunterxhunter', 'Attack on Titan': 'attackontitan', 'One-Punch Man': 'onepunchman',
  JoJo: 'jojo', 'Fullmetal Alchemist': 'fma', 'Chainsaw Man': 'chainsaw-man', 'Fairy Tail': 'fairytail',
  'Sword Art Online': 'swordartonline', HAIKYU: 'haikyuu', Kuroko: 'kurokonobasuke', 'Hajime no Ippo': 'ippo',
  'Blue Lock': 'bluelock', 'Initial D': 'initiald', 'Yu Yu Hakusho': 'yuyuhakusho', 'Sailor Moon': 'sailormoon',
  Pokemon: 'pokemon', Digimon: 'digimon', 'Yu-Gi-Oh': 'yugioh', 'Code Geass': 'codegeass', 'Death Note': 'deathnote',
  'Neon Genesis Evangelion': 'evangelion', 'Gurren Lagann': 'gurrenlagann', 'Mob Psycho 100': 'mob-psycho-100',
  'Steins;Gate': 'steins-gate', 'Cyberpunk: Edgerunners': 'cyberpunk', KonoSuba: 'konosuba', 'Re:Zero': 'rezero',
  'That Time I Got Reincarnated as a Slime': 'tensura', 'Solo Leveling': 'solo-leveling',
  'The Eminence in Shadow': 'the-eminence-in-shadow', Frieren: 'frieren', 'The Seven Deadly Sins': 'nanatsu-no-taizai',
  Fate: 'typemoon', InuYasha: 'inuyasha', 'Soul Eater': 'souleater', 'Kaguya-sama': 'kaguyasama-wa-kokurasetai',
  'The Melancholy of Haruhi Suzumiya': 'haruhi', 'Love Live': 'love-live', 'SPY x FAMILY': 'spy-x-family',
  'Cowboy Bebop': 'cowboybebop', Trigun: 'trigun', 'Black Butler': 'kuroshitsuji', 'Food Wars': 'shokugekinosoma',
  'Fist of the North Star': 'hokuto', Akira: 'akira', Bakemonogatari: 'bakemonogatari',
  'Toilet-bound Hanako-kun': 'hanako-kun', 'Tokyo Ghoul': 'tokyoghoul', 'Spirited Away': 'ghibli',
  'My Neighbor Totoro': 'ghibli', 'Your Name': 'kiminonawa',
};

const apiOf = (wiki) => `https://${wiki}.fandom.com/api.php?format=json&formatversion=2`;
async function ask(url) {
  const text = await fetchText(url, { headers: fandomHeaders });
  try { return JSON.parse(text); } catch { return null; }
}
/** Titles whose text holds the phrase, or null when the wiki did not answer. */
async function search(wiki, phrase, limit = 5) {
  const r = await ask(`${apiOf(wiki)}&action=query&list=search&srwhat=text&srlimit=${limit}&srsearch=${encodeURIComponent(`"${phrase}"`)}`);
  return r?.query?.search?.map((x) => x.title) ?? null;
}
/** A page's title (after redirects) and wikitext, or null. */
async function page(wiki, title) {
  const r = await ask(`${apiOf(wiki)}&action=parse&prop=wikitext&redirects=1&page=${encodeURIComponent(title)}`);
  return r?.parse ? { title: r.parse.title, text: r.parse.wikitext } : null;
}

const plain = (s) => fold(s.replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, ' ').replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1').replace(/'{2,}/g, ''));
const around = (text, needle) => {
  const at = ` ${text} `.indexOf(` ${needle} `);
  return at < 0 ? null : text.slice(Math.max(0, at - 90), at + needle.length + 110);
};
// "Gojo and Sukuna": either is enough. The group labels ("Everyone") name nobody.
const NOBODY = /^(everyone|every|the|all|saying|goodbye|to|his|around|and|high|player|guild)$/;
const people = (by) => fold(by).split(' ').filter((w) => w.length > 0 && !NOBODY.test(w));

/** What one page says of a move: which of its names it holds, and whether its character. */
function read(move, p) {
  const text = plain(`${p.title} ${p.text}`);
  const names = [move.name, ...move.accept].map(fold).filter((n) => ` ${text} `.includes(` ${n} `));
  const who = people(move.by);
  return { title: p.title, names, main: names.includes(fold(move.name)), by: !who.length || who.some((w) => ` ${text} `.includes(` ${w} `)), said: names.length ? around(text, names[0]) : null };
}

async function check(move, wiki) {
  if (!wiki) return { verdict: 'not checked', why: 'no wiki' };
  const titles = [];
  let answered = false;
  const [known, words] = MOVE_SOURCES[move.id] ?? [];
  if (known && words) {
    const p = await page(wiki, known);
    if (!p) return { verdict: 'not checked', why: `no page "${known}"` };
    const said = around(plain(p.text), words) ?? around(plain(p.text).replace(/ /g, ''), words.replace(/ /g, ''));
    return said ? { verdict: 'confirmed', title: p.title, main: true, said } : { verdict: 'absent', why: `"${known}" no longer says "${words}"` };
  }
  if (known) titles.push(known);
  else {
    titles.push(move.name);
    for (const n of [move.name, ...move.accept.slice(0, 4)]) {
      const found = await search(wiki, n);
      if (found) answered = true;
      titles.push(...(found ?? []));
      if (titles.length > 4) break;
    }
  }
  let best = null;
  for (const t of [...new Set(titles)].slice(0, 7)) {
    const p = await page(wiki, t);
    if (!p) continue;
    answered = true;
    const r = read(move, p);
    // A page called the move's own name beats one that mentions it.
    const score = (r.names.length ? 1 : 0) + (r.main ? 2 : 0) + (r.by ? 2 : 0) + (fold(r.title) === fold(move.name) ? 1 : 0);
    if (r.names.length && (!best || score > best.score)) best = { ...r, score };
    if (score === 6) break;
  }
  if (!answered) return { verdict: 'not checked', why: 'no answer' };
  if (!best) return { verdict: 'absent' };
  return { verdict: best.by ? 'confirmed' : 'differs', ...best };
}

async function main() {
  const wikis = [...new Set(Object.values(MOVE_WIKIS))];
  if (args.includes('--wikis')) {
    await pool(wikis, 8, async (w) => {
      const r = await ask(`${apiOf(w)}&action=query&meta=siteinfo`);
      console.log(`${w}: ${r?.query?.general?.sitename ?? 'NO ANSWER'}`);
    });
    return;
  }
  if (args.includes('--find')) {
    const [wiki, phrase] = [after('--find'), after('--find', 2)];
    for (const t of (await search(wiki, phrase, 6)) ?? []) {
      const p = await page(wiki, t);
      console.log(`${t}: …${p ? around(plain(p.text), fold(phrase)) : 'unread'}…`);
    }
    return;
  }
  const only = after('--only')?.split(',');
  const byWiki = new Map();
  for (const m of MOVES) {
    if (only && !only.includes(m.id)) continue;
    const wiki = MOVE_WIKIS[m.shows[0]];
    if (!byWiki.has(wiki)) byWiki.set(wiki, []);
    byWiki.get(wiki).push(m);
  }
  const results = new Map();
  await pool([...byWiki], 8, async ([wiki, moves]) => {
    for (const m of moves) results.set(m.id, await check(m, wiki));
  });
  const count = {};
  for (const m of MOVES) {
    const r = results.get(m.id);
    if (!r) continue;
    count[r.verdict] = (count[r.verdict] ?? 0) + 1;
    console.log(`${r.verdict.toUpperCase().padEnd(11)} ${m.id} | ${m.name} | ${m.by}${r.title ? ` | page "${r.title}"${r.main ? '' : ` (only as ${r.names.join(', ')})`} | …${r.said}…` : ` | ${r.why ?? ''}`}`);
  }
  console.log(JSON.stringify(count));
}

/** Runs `fn` over `items`, `size` at a time. One wiki is one item, so no host is asked in parallel. */
async function pool(items, size, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: size }, async () => { while (queue.length) await fn(queue.shift()); }));
}

await main();
