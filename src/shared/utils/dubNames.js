// The three series whose English dub renamed its characters, and both names for
// each one. AniList's own name is the Japanese one ("Satoshi"), with the dub's
// among a dozen languages' alternatives in no order, so this is a checked list
// rather than a rule (Caden's playtest, 2026-12-26: somebody who had only seen
// Pokémon met Kasumi and Nyarth).
//
// Keyed by AniList character id, never by name: Kasumi and Takeshi are also
// people in a hundred other shows. A character missing here has one name.
//
// **What is stored may be in either.** `inNameStyle` goes by id, so it turns a
// saved profile either way as ProfileProvider hands it out, and switching never
// needs a re-import. Two lists being joined (mergeAnimeIntoProfile) are matched
// by name, so those go into English first.
//
// Explicit .js extensions: nameMatch.js is imported by Node scripts.
import { characterNameKey } from './character.js';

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
      const name = BY_ID.get(c?.id)?.[want];
      if (!name || name === c.name) return c;
      touched = true;
      moved.set(characterNameKey(c.name), characterNameKey(name));
      return { ...c, name };
    });
    if (!touched) return anime;
    changed = true;
    return { ...anime, characters };
  });
  if (!changed) return profile;
  const face = moved.get(profile.portraitKey);
  return { ...profile, animeList, ...(face ? { portraitKey: face } : {}) };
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
  for (const { english, japanese } of BY_ID.values()) {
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
