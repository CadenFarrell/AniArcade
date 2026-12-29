// What a character is called, and which half of the name comes first, in each of
// the two styles a player can pick.
//
// It began with the three series whose English dub renamed its characters, and
// both names for each one. AniList's own name is the Japanese one ("Satoshi"), with the dub's
// among a dozen languages' alternatives in no order, so this is a checked list
// rather than a rule (Caden's playtest, 2026-12-26: somebody who had only seen
// Pokémon met Kasumi and Nyarth).
//
// Keyed by AniList character id, never by name: Kasumi and Takeshi are also
// people in a hundred other shows. A character missing here has one name.
//
// Two more things ride on the same ids (Caden, 2026-12-29):
//   - AniList writes every name given-name-first, which is wrong for the ones
//     English fans say the other way: "Luffy Monkey". Those are rows here too,
//     the same in both styles.
//   - the Japanese way puts the family name first: "Yagami Light". Which names
//     turn round is a generated list (familyFirst.js, by generateNames.js).
//     It goes by id and not by a field on the saved character, because an older
//     list would lack the field, and one table would hold Yagami Light and Light
//     Yagami as two people.
//
// **What is stored may be in either.** `inNameStyle` goes by id, so it turns a
// saved profile either way as ProfileProvider hands it out, and switching never
// needs a re-import. A name that has been turned says so (`familyFirst`, the
// words in its family name), so it can be turned back without the list. Two lists being joined (mergeAnimeIntoProfile) are matched
// by name, so those go into English first.
//
// Explicit .js extensions: nameMatch.js is imported by Node scripts.
import { characterNameKey } from './character.js';
import { familyToBack, familyToFront, unpackFamilyFirst } from './nameOrder.js';

/** The two styles, as the setting and a room's `state/names` store them. */
export const NAME_STYLES = ['english', 'japanese'];
export const cleanNameStyle = (v) => (v === 'japanese' ? 'japanese' : 'english');

// Filled by dubNameTable.js, which is 3 KB the hub's startup bundle has no room
// for (.size-limit.js): ProfileProvider downloads it once the hub is up. Code
// that must have it already (a room, a typed answer, an import) imports the
// table itself, and is on demand anyway. Until then nothing is renamed.
const BY_ID = new Map();
export function addDubNames(rows) {
  for (const row of rows.join(';').split(';')) {
    const [, id, english, japanese] = /^(\d+) (.+)\|(.+)$/.exec(row);
    BY_ID.set(`anilist_${id}`, { english, japanese });
  }
}

/**
 * Names AniList has in an order (or a spelling) nobody uses: `<id> <name>`, or
 * `<id> <english>|<japanese>` where the two differ. Already the right way round
 * in each style, so the family-first list never turns them.
 */
export function addFixedNames(rows) {
  for (const row of rows.join(';').split(';')) {
    const [, id, english, japanese] = /^(\d+) ([^|]+)(?:\|(.+))?$/.exec(row);
    BY_ID.set(`anilist_${id}`, { english, japanese: japanese ?? english, fixed: true });
  }
}

// Filled by familyFirst.js, which only a device or a room reading names the
// Japanese way downloads (services/nameStyle.js's loadNames).
let FAMILY_FIRST = new Map();
export function addFamilyFirst(packed) {
  FAMILY_FIRST = unpackFamilyFirst(packed);
}

/** One character in one style: the same object when nothing changes. */
function characterInStyle(c, style) {
  if (!c?.name) return c;
  const row = BY_ID.get(c.id);
  const given = c.familyFirst ? familyToBack(c.name, c.familyFirst) : c.name;
  let name = row ? row[style] : given;
  let turned;
  if (style === 'japanese' && !row?.fixed) {
    // Already turned stays turned, even on a device whose list is missing them.
    const n = FAMILY_FIRST.get(Number(String(c.id ?? '').replace('anilist_', ''))) ?? c.familyFirst;
    const front = n ? familyToFront(name, n) : name;
    if (front !== name) [name, turned] = [front, n];
  }
  if (name === c.name && turned === c.familyFirst) return c;
  // eslint-disable-next-line no-unused-vars
  const { familyFirst, ...rest } = c;
  return { ...rest, name, ...(turned ? { familyFirst: turned } : {}) };
}

/**
 * A profile with its renamed characters in one style: the same object when
 * nothing on it changes. The chosen face is kept, which is stored by name.
 */
export function inNameStyle(profile, style) {
  const want = cleanNameStyle(style);
  const moved = new Map();
  let changed = false;
  const animeList = (profile?.animeList ?? []).map((anime) => {
    let touched = false;
    const characters = (anime?.characters ?? []).map((c) => {
      const next = characterInStyle(c, want);
      if (next === c) return c;
      touched = true;
      moved.set(characterNameKey(c.name), characterNameKey(next.name));
      return next;
    });
    if (!touched) return anime;
    changed = true;
    return { ...anime, characters };
  });
  if (!changed) return profile;
  const face = moved.get(profile.portraitKey);
  return { ...profile, animeList, ...(face ? { portraitKey: face } : {}) };
}

// The styled copies of a pack, per pack and style, so AniQuiz's own memos (keyed
// on the pack object) still hold.
const PACKS = new WeakMap();

/**
 * The fact pack (services/factPack.js) with its characters in one style. The
 * pack keys them by AniList's own name, and every game looks a list's character
 * up by the name on the list, so a pack left alone knows nothing about Ash or
 * Yagami Light. `renamed` maps an old key to the new name, for the hand-written
 * lists that name people AniList's way (aniquiz/famousLines.js).
 *
 * Only call it once the style's names are loaded (loadNames): the answer is kept.
 */
export function packInNameStyle(pack, style) {
  if (!pack?.characters) return pack;
  const want = cleanNameStyle(style);
  if (!PACKS.has(pack)) PACKS.set(pack, new Map());
  const made = PACKS.get(pack);
  if (made.has(want)) return made.get(want);
  const renamed = new Map();
  for (const [key, row] of pack.characters) {
    const { name } = characterInStyle({ id: `anilist_${row.anilistId}`, name: row.name }, want);
    const to = characterNameKey(name);
    // Somebody else already has that name ("James"): two people cannot share a
    // key, and the one who had it first keeps it.
    if (name && name !== row.name && (to === key || !pack.characters.has(to))) renamed.set(key, name);
  }
  // In the pack's own order: the generator's ranking is in it.
  const characters = new Map([...pack.characters].map(([key, row]) => {
    const name = renamed.get(key);
    return name ? [characterNameKey(name), { ...row, name }] : [key, row];
  }));
  const out = renamed.size ? { ...pack, characters, renamed } : pack;
  made.set(want, out);
  return out;
}

const words = (s) => characterNameKey(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * What else a typed name is called: "Satoshi" → "Ash Ketchum" and "Ash" →
 * "Satoshi", or null. The whole name first, then the one character every typed
 * word belongs to. For a guess that matched nobody as typed (nameMatch.js), so
 * either name is always accepted.
 */
export function otherName(typed) {
  const want = words(typed);
  if (!want.length) return null;
  const said = want.join(' ');
  let hit = null;
  let several = false;
  for (const { english, japanese, fixed } of BY_ID.values()) {
    // The same words in both, and word order never matters to a guess.
    if (fixed) continue;
    for (const [from, to] of [[english, japanese], [japanese, english]]) {
      const have = words(from);
      if (have.join(' ') === said) return to;
      if (want.every((w) => w.length > 1 && have.includes(w))) {
        several ||= hit !== null && hit !== to;
        hit ??= to;
      }
    }
  }
  return several ? null : hit;
}
