// The fact pack in the names a table reads. Apart from dubNames.js because only a
// game reads the pack, and that file is in the hub's startup bundle.
import { characterNameKey } from './character.js';
import { characterInStyle, cleanNameStyle } from './dubNames.js';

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
  const taken = new Set();
  for (const [key, row] of pack.characters) {
    const { name } = characterInStyle({ id: `anilist_${row.anilistId}`, name: row.name }, want);
    const to = characterNameKey(name);
    // Somebody else already has that name ("James"): two people cannot share a
    // key, and the one who had it first keeps it.
    if (name && name !== row.name && !taken.has(to) && (to === key || !pack.characters.has(to))) {
      renamed.set(key, name);
      taken.add(to);
    }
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
