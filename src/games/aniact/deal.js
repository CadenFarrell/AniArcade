// The actor's offer and the guess judge. Both run on the actor's device only —
// locally the one device, online the actor's phone (useActRoom) — so nobody
// else's phone ever holds the card before the reveal.
//
// A card is `{ key, kind, name, detail, imageUrl }`: `kind` is one of prefs.js's
// KINDS, `detail` the line under the name (a character's show, a move's
// performer and show). Only plain strings, so it survives RTDB.
//
// Pure, with an injectable rng, so a seed is a replay.
import { dealableOwners, characterOwners } from '../../shared/utils/characterPool';
import { showKey, withoutShows } from '../../shared/utils/showFilter';
import { characterNameKey } from '../../shared/utils/character';
import { fold, isTypo, uniqueByWords, words } from '../../shared/utils/nameMatch';
import { isCorrectTitleGuess } from '../../shared/showGuess/titleMatch';
import { shuffle } from '../../shared/utils/random';
import { MOVES, answerKey, answersOf, isShow, moveOf } from './moves';
import { KINDS } from './prefs';

// One row per show across the table: its shortest title (the series name rather
// than "Season 3"), the first cover found, and whose lists have it.
function showRows(players) {
  const rows = new Map();
  for (const p of players ?? []) {
    for (const a of p?.animeList ?? []) {
      if (!a?.title) continue;
      const key = showKey(a.title);
      if (!rows.has(key)) rows.set(key, { key, title: a.title, imageUrl: '', owners: new Set(), titles: new Set() });
      const row = rows.get(key);
      row.owners.add(p.id);
      row.titles.add(a.title);
      if (a.title.length < row.title.length) row.title = a.title;
      if (!row.imageUrl && a.coverImageUrl) row.imageUrl = a.coverImageUrl;
    }
  }
  return [...rows.values()];
}

/**
 * Every card the table could be offered, as `[{ card, owners, main }]`.
 * `owners` is whose list knows it, `main` a character who leads their show: a
 * background character is nobody's idea of charades, so they go last.
 */
export function actPool(players, { kinds = KINDS, showsOff = [] } = {}) {
  const table = withoutShows(players, showsOff) ?? [];
  const out = [];
  if (kinds.includes('characters')) {
    for (const { entry, owners } of dealableOwners(table)) {
      out.push({
        card: { key: `c:${entry.id}`, kind: 'characters', name: entry.name, detail: entry.series ?? '', imageUrl: entry.imageUrl ?? '' },
        owners,
        main: /main/i.test(entry.role ?? ''),
      });
    }
  }
  const rows = kinds.includes('shows') || kinds.includes('moves') ? showRows(table) : [];
  if (kinds.includes('shows')) {
    for (const r of rows) {
      out.push({ card: { key: `s:${r.key}`, kind: 'shows', name: r.title, detail: '', imageUrl: r.imageUrl }, owners: r.owners, main: true });
    }
  }
  if (kinds.includes('moves')) {
    for (const move of MOVES) {
      const from = rows.filter((r) => [...r.titles].some((t) => isShow(move.shows, t)));
      if (!from.length) continue;
      out.push({
        card: {
          key: `m:${move.id}`,
          kind: 'moves',
          name: move.name,
          detail: `${move.by} · ${from[0].title}`,
          imageUrl: from.find((r) => r.imageUrl)?.imageUrl ?? '',
        },
        owners: new Set(from.flatMap((r) => [...r.owners])),
        main: true,
      });
    }
  }
  return out;
}

/**
 * The actor's `count` cards, or fewer when the lists are spent (`used` is every
 * card already played this game).
 *
 * The kinds take turns, in a random order, so three cards are one of each
 * wherever the lists allow; a kind with nothing left is skipped and the others
 * fill in. Within a kind it is a lean, never a filter:
 *   1. on the actor's list AND a teammate's: one can act it, one can name it;
 *   2. on the actor's list;
 *   3. anybody's (an actor with no list still gets a turn).
 * Main characters come before the rest in each, and cards this device dealt
 * lately (`recent`) go last.
 */
export function offerCards(players, actorId, teammates = [], {
  count = 3, used = [], kinds = KINDS, showsOff = [], recent = null,
} = {}, rng = Math.random) {
  const spent = new Set(used);
  const tier = (c) => {
    if (!c.owners.has(actorId)) return 2;
    return teammates.some((id) => c.owners.has(id)) ? 0 : 1;
  };
  const rank = (c) => tier(c) * 4 + (c.main ? 0 : 2) + (recent?.has(c.card.key) ? 1 : 0);
  const left = actPool(players, { kinds, showsOff }).filter((c) => !spent.has(c.card.key));
  const piles = shuffle(KINDS.filter((k) => kinds.includes(k)), rng)
    .map((k) => shuffle(left.filter((c) => c.card.kind === k), rng).sort((a, b) => rank(a) - rank(b)));
  const out = [];
  while (out.length < count && piles.some((p) => p.length)) {
    for (const pile of piles) {
      if (out.length < count && pile.length) out.push(pile.shift().card);
    }
  }
  return out;
}

/**
 * What the table's lists know, for the judge: every character's name (key →
 * name) and every show's titles. A guess that fits two people or two shows
 * names neither.
 */
export function guessIndex(players) {
  return {
    names: new Map(characterOwners(players).map(({ entry }) => [entry.id, entry.name])),
    shows: showRows(players).map((r) => ({ key: r.key, titles: [...r.titles] })),
  };
}

/** Whether a typed guess names `card`, graded by the arcade's own matcher for its kind. */
export function isRightGuess(index, card, text) {
  if (!card?.name || !fold(text)) return false;
  if (card.kind === 'moves') return isMoveGuess(card, text);
  if (card.kind === 'shows') {
    const key = card.key.slice(2);
    const own = (index?.shows ?? []).find((s) => s.key === key);
    const lookalikes = (index?.shows ?? []).filter((s) => s.key !== key).flatMap((s) => s.titles);
    return [card.name, ...(own?.titles ?? [])].some((t) => isCorrectTitleGuess({ animeTitle: t, displayTitle: card.name, lookalikes }, text));
  }
  return isNameGuess(index?.names, card, text);
}

// The full name in any order, or words of it that fit one person the table
// knows: "Kakashi" yes, "Uchiha" at a table of Uchihas no.
function isNameGuess(names, card, text) {
  const target = characterNameKey(card.name);
  if (characterNameKey(text) === target) return true;
  const typed = words(text);
  if (typed.length > 1 && [...typed].sort().join(' ') === [...words(card.name)].sort().join(' ')) return true;
  const entries = new Map(names ?? []);
  if (!entries.has(target)) entries.set(target, card.name);
  return uniqueByWords(typed, entries)?.key === target;
}

function isMoveGuess(card, text) {
  const said = answerKey(text);
  // A card from a newer build than this phone's still answers to its name.
  const move = moveOf(card.key.slice(2)) ?? { name: card.name, accept: [] };
  return Boolean(said) && answersOf(move).some((a) => a === said || isTypo(said, a));
}
