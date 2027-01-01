// Which names Japanese says family-first, and how that list is packed (and
// shortNames.js's, the same way). Shared by generateNames.js, which writes the
// lists, and the code that reads them, so the two cannot disagree. Pure, and Node-safe with explicit extensions.

/**
 * How many words of an AniList name are its family name, when Japanese puts
 * that first: 1 for "Light Yagami" (夜神月), or 0 for a name that stays as it is.
 * A dot or a space in the native spelling is how Japanese (and Korean) writes a
 * foreign name, given name first.
 */
export function familyWords(name) {
  const first = (name?.first ?? '').trim();
  const last = (name?.last ?? '').trim();
  // A space between two halves in kanji or hiragana is only spacing (龍宮寺 堅).
  const native = (name?.native ?? '').trim().replace(/^([\p{Script=Han}\p{Script=Hiragana}々ヶ]+)\s+(?=[\p{Script=Han}\p{Script=Hiragana}々]+$)/u, '$1');
  if (!first || !last || !native) return 0;
  if (/[\s・･·•=＝.]/u.test(native) || !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(native)) return 0;
  // All katakana is nearly always a foreign name, and often only half of it
  // (フェイタン for Feitan Portor). The few Japanese ones are in dubNameTable.js.
  if (/^[\p{Script=Katakana}ー]+$/u.test(native)) return 0;
  // A middle name, or a full name built some other way, has no one place to turn.
  if (`${first} ${last}`.replace(/\s+/g, ' ') !== (name.full ?? '').trim().replace(/\s+/g, ' ')) return 0;
  return last.split(/\s+/).length;
}

/** Map<id, words> as text: each id's distance from the one before, in base 36. */
export function packFamilyFirst(flips) {
  let before = 0;
  return [...flips].sort(([a], [b]) => a - b).map(([id, n]) => {
    const step = (id - before).toString(36);
    before = id;
    return n > 1 ? `${step}:${n}` : step;
  }).join(' ');
}

export function unpackFamilyFirst(text) {
  const flips = new Map();
  let id = 0;
  for (const part of text.split(' ').filter(Boolean)) {
    const [step, n] = part.split(':');
    id += parseInt(step, 36);
    flips.set(id, Number(n ?? 1));
  }
  return flips;
}

/** "Light Yagami" → "Yagami Light", `n` being the words in the family name. */
export function familyToFront(name, n) {
  const w = name.split(' ');
  return w.length > n ? [...w.slice(-n), ...w.slice(0, -n)].join(' ') : name;
}

/** And back again. */
export function familyToBack(name, n) {
  const w = name.split(' ');
  return w.length > n ? [...w.slice(n), ...w.slice(0, n)].join(' ') : name;
}
