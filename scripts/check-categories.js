// How common are the ideas behind AniTag's categories? `node scripts/check-categories.js`
//
// A category that fits nearly everything ("Is a student") or nearly nothing
// ("Has a twin") is dull to play: the answers are all yes or all no. This prints
// how often each idea turns up, to choose from when editing
// src/games/categories/categories.js. Aim for roughly 10-50%.
//
//   shows       AniList's own tags on the most popular anime. Measured: a tag
//               the community ranked at MIN_RANK or more counts as a yes.
//   characters  AniList has no tags for them, so this counts words in the bios of
//               the most-liked characters. A FLOOR, never a measurement: a bio
//               leaves out most of what is true of somebody.
//
// For developers only. The app never runs it, and AniTag still asks nobody for
// an anime list: the data picks the ideas and a person writes the words.
import { anilistRequest } from '../src/shared/services/anilistClient.js';

const SHOW_PAGES = 4;
const CHARACTER_PAGES = 6;
const MIN_RANK = 60;
const MIN_SHARE = 0.04;

const IDEAS = {
  revenge: /\b(revenge|vengeance|aveng)/i,
  'raised by someone else': /\b(adopt|foster|raised by|took (him|her|them) in|orphan)/i,
  'lost family': /\b((parents|mother|father|family|brother|sister)[^.]{0,40}(died|killed|death|murder|dead|passed away)|orphan)/i,
  sibling: /\b(brother|sister|sibling|twin)s?\b/i,
  secret: /\b(secret|hides|hiding|conceal|true identity|disguise)/i,
  'leads a group': /\b(leader|captain|commander|president|head of|boss)\b/i,
  sword: /\b(sword|katana|blade|swordsman|scythe)/i,
  food: /\b(food|eat|eating|appetite|hungry|sweets|cook)/i,
  'short temper': /\b(hot-headed|hotheaded|short temper|quick temper|temper|easily anger|aggressive)/i,
  lazy: /\b(lazy|laziness|sleepy|unmotivated|nap)\b/i,
  calm: /\b(calm|stoic|emotionless|expressionless|composed|aloof)/i,
  shy: /\b(shy|timid|introvert|socially awkward|anxious)/i,
  proud: /\b(arrogant|proud|prideful|cocky|narcissis|overconfiden)/i,
  genius: /\b(genius|prodigy|intelligent|intellect|brilliant|top of (his|her|the) class)/i,
  strongest: /\b(strongest|most powerful)/i,
  weak: /\b(weak|weakling|powerless|coward)/i,
  crush: /\b(crush on|in love with|feelings for|falls in love)/i,
  teacher: /\b(teacher|mentor|sensei|trains|taught)\b/i,
  student: /\b(student|high school|academy)\b/i,
  'not human': /\b(demon|devil|ghost|android|homunculus|vampire|titan|dragon|spirit|god|goddess|alien|ghoul)\b/i,
  betrayal: /\b(betray|traitor|defect)/i,
  scar: /\bscar(s|red)?\b/i,
  'very tall or small': /\b(short stature|petite|tallest|very tall|short for)/i,
  famous: /\b(famous|renowned|legendary|popular|idol|celebrity)\b/i,
  killer: /\b(kill|murder|assassin|slaughter)/i,
};

const share = (n, of) => `${String(Math.round((n / of) * 100)).padStart(3)}%`;
const table = (title, rows, of) => {
  console.log(`\n${title}`);
  for (const [name, n] of rows.sort((a, b) => b[1] - a[1])) console.log(`${share(n, of)}  ${name}`);
};

async function pages(count, query, field) {
  const out = [];
  for (let page = 1; page <= count; page += 1) {
    const data = await anilistRequest(query, { page });
    out.push(...data.Page[field]);
  }
  return out;
}

const shows = await pages(SHOW_PAGES, `query ($page: Int) { Page(page: $page, perPage: 50) {
  media(type: ANIME, sort: POPULARITY_DESC) { tags { name rank isAdult } } } }`, 'media');
const tags = new Map();
for (const { tags: list } of shows) {
  for (const t of list) if (!t.isAdult && t.rank >= MIN_RANK) tags.set(t.name, (tags.get(t.name) ?? 0) + 1);
}
table(`Shows: AniList tags on the ${shows.length} most popular`,
  [...tags].filter(([, n]) => n / shows.length >= MIN_SHARE), shows.length);

const people = await pages(CHARACTER_PAGES, `query ($page: Int) { Page(page: $page, perPage: 50) {
  characters(sort: FAVOURITES_DESC) { name { full } description } } }`, 'characters');
table(`Characters: ideas in the bios of the ${people.length} most liked (a floor)`,
  Object.entries(IDEAS).map(([name, re]) => [name, people.filter((p) => re.test(p.description ?? '')).length]),
  people.length);
console.log(`\nThe forty to test a new character category against:\n${people.slice(0, 40).map((p) => p.name.full).join(', ')}`);
