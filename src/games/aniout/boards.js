// Custom boards: rounds a player builds by hand, for either game.
//
//   odd one out:    { id, mode: 'odd', author, cards, odd, sentence, answers }
//   groups of four: { id, mode: 'groups', author, cards, groups: [{ keys, sentence, answers }] }
//
// where a card is `{ key, name, series, imageUrl }` (the dealt card's shape,
// less its `note`), `author` is the maker's profile name folded with
// connections.fold — the arcade identifies a player by folded name, never by id
// (root CLAUDE.md) — and `answers` are the key words a typed reason must
// contain, written by the maker. Empty answers are allowed: every typed reason
// on that board then waits on the table's Accept.
//
// **A custom board is its author's word.** validRound and validBoard are not
// run on it: the deal's whole difficulty is proving there is one answer, and
// for a board somebody built the answer is simply what they say it is. What
// the deal still owes the table is fairness to the author's friends — the
// author sits that round out (set.authorId, read by rules.js), because they
// know it.
//
// Pure: storage is hooks/useCustomBoards.js, the deal's half is `customSets`.
import { shuffle } from '../../shared/utils/random';
import { fold, reasonMatches, words } from './connections';
import { decoySentences } from './deal';
import { GROUP_SIZE } from './groups';

export const ODD_SIZE = { min: 5, max: 7 };
export const BOARD_GROUP_COUNT = 4;
export const MAX_SENTENCE_LEN = 60;
// The most boards a custom-only match deals: the round and board ranges' tops
// (prefs.js), written out here because prefs.js imports deal.js, which imports
// this file.
export const MAX_CUSTOM = { odd: 15, groups: 6 };
export const MAX_ANSWERS = 6;
const MAX_ANSWER_LEN = 30;
// A choose-style round offers its truth among this many decoys; a custom board
// whose cards cannot supply them is played with a typed reason instead.
const ODD_DECOYS = 3;
const BOARD_DECOYS = 2;

const clean = (s, max) => (typeof s === 'string' ? s.trim().replace(/\s+/g, ' ').slice(0, max) : '');

/** "MAPPA, studio mappa" → ['mappa', 'studio mappa']: the editor's one box. */
export function parseAnswers(text) {
  const parts = String(text ?? '').split(/[,\n]/).map((a) => words(a).slice(0, MAX_ANSWER_LEN)).filter(Boolean);
  return [...new Set(parts)].slice(0, MAX_ANSWERS);
}

const listOf = (raw) => {
  if (Array.isArray(raw)) return raw.filter((v) => v != null);
  if (raw && typeof raw === 'object') return Object.keys(raw).sort((a, b) => a - b).map((k) => raw[k]).filter((v) => v != null);
  return [];
};

function normalizeCard(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.key !== 'string' || !raw.key) return null;
  return {
    key: raw.key,
    name: clean(raw.name, 80) || '?',
    series: clean(raw.series, 120),
    imageUrl: typeof raw.imageUrl === 'string' ? raw.imageUrl : '',
  };
}

const answersOf = (raw) => listOf(raw).filter((a) => typeof a === 'string').map((a) => words(a)).filter(Boolean).slice(0, MAX_ANSWERS);

/**
 * A stored or published board repaired, or null when it is not a playable
 * board: an odd one out needs ODD_SIZE cards, all different, an odd one among
 * them and a sentence; a groups board needs BOARD_GROUP_COUNT groups of
 * GROUP_SIZE that use every card exactly once, each with a sentence. Runs on
 * every read (storage and the room both), so a half-written or tampered board
 * never reaches the deal.
 */
export function normalizeBoard(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const cards = listOf(raw.cards).map(normalizeCard).filter(Boolean);
  const keys = cards.map((c) => c.key);
  if (new Set(keys).size !== keys.length) return null;
  const base = {
    id: typeof raw.id === 'string' && raw.id ? raw.id : `board_${Date.now().toString(36)}`,
    author: fold(raw.author),
    cards,
  };
  if (raw.mode === 'groups') {
    const groups = listOf(raw.groups).map((g) => ({
      keys: listOf(g?.keys).map(String),
      sentence: clean(g?.sentence, MAX_SENTENCE_LEN),
      answers: answersOf(g?.answers),
    }));
    if (groups.length !== BOARD_GROUP_COUNT || cards.length !== BOARD_GROUP_COUNT * GROUP_SIZE) return null;
    const used = groups.flatMap((g) => g.keys);
    if (groups.some((g) => g.keys.length !== GROUP_SIZE || !g.sentence)) return null;
    if (new Set(used).size !== used.length || !used.every((k) => keys.includes(k))) return null;
    return { ...base, mode: 'groups', groups };
  }
  const sentence = clean(raw.sentence, MAX_SENTENCE_LEN);
  if (cards.length < ODD_SIZE.min || cards.length > ODD_SIZE.max) return null;
  if (!keys.includes(raw.odd) || !sentence) return null;
  return { ...base, mode: 'odd', odd: raw.odd, sentence, answers: answersOf(raw.answers) };
}

/**
 * Each board with the seat that made it: `authorId` is the seated player whose
 * folded name is the board's author, or null when the author is not playing
 * (then nobody sits out). Online the room hook sets authorId to the publishing
 * seat directly instead.
 */
export function seatBoards(boards = [], players = []) {
  return boards.map((b) => {
    const author = players.find((p) => fold(p.name) === b.author);
    return { ...b, authorId: author?.id ?? null };
  });
}

/**
 * The boards a match can deal: this game's mode only, and only one somebody
 * other than its author can play — a table of the author alone would be
 * waiting on nobody.
 */
export function playableBoards(boards = [], mode = 'odd', playerIds = []) {
  return boards.filter((b) => b.mode === mode
    && (!b.authorId || playerIds.some((id) => id !== b.authorId)));
}

// A card as the deal stores it. The reveal prints the series; a custom board's
// link is the author's sentence, so there is no per-card value to print.
const dealtCard = (c) => ({ key: c.key, name: c.name, series: c.series, imageUrl: c.imageUrl, note: '' });

// Facts for a custom board's cards, read off the pool (utils/pool.js) by key,
// so a choose-style round can offer decoys the way a dealt one does. A card the
// pool does not hold (it is on no seated list) has every fact unknown, and an
// unknown never makes a decoy — see deal.decoySentences.
const withVals = (cards, poolByKey) => cards.map((c) => ({ ...c, vals: poolByKey.get(c.key)?.vals ?? {} }));

/**
 * A board as one of the deal's sets, the same shape dealFrom and boardSet
 * write plus `custom: true`, `authorId` and `style` — the set's own reason
 * style, because a choose-style match can hold a custom board whose cards
 * cannot supply decoys, and that one round is typed instead (the screen says so).
 *
 * A decoy that would pass as the author's own answer is never offered: the
 * facts may say one of the five is not MAPPA while the author meant "MAPPA".
 */
export function customSet(board, { reasonsOn, style, poolByKey = new Map(), rng = Math.random }) {
  const cards = board.cards.map(dealtCard);
  const facts = withVals(board.cards, poolByKey);
  const base = { custom: true, authorId: board.authorId ?? null, boardId: board.id };
  if (board.mode === 'groups') {
    const members = board.groups.map((g) => g.keys.map((k) => facts.find((c) => c.key === k)));
    let setStyle = style;
    let reasons = [];
    if (reasonsOn && style === 'choose') {
      const truths = board.groups.map((g) => g.sentence);
      const decoys = decoySentences(members, facts, truths, rng, { count: BOARD_DECOYS + 2 })
        .filter((d) => !board.groups.some((g) => reasonMatches(d, g.answers)))
        .slice(0, BOARD_DECOYS);
      if (decoys.length < BOARD_DECOYS) setStyle = 'type';
      else reasons = shuffle([...truths, ...decoys], rng);
    }
    return {
      ...base,
      style: setStyle,
      groups: board.groups.map((g) => ({
        kind: 'custom',
        sentence: g.sentence,
        keys: [...g.keys],
        answers: [...g.answers],
        reason: reasons.length ? reasons.indexOf(g.sentence) : -1,
      })),
      cards: shuffle(cards, rng),
      reasons,
    };
  }
  let setStyle = style;
  let reasons = [];
  if (reasonsOn && style === 'choose') {
    const five = facts.filter((c) => c.key !== board.odd);
    const decoys = decoySentences([five], facts, [board.sentence], rng, { count: ODD_DECOYS + 2 })
      .filter((d) => !reasonMatches(d, board.answers))
      .slice(0, ODD_DECOYS);
    if (decoys.length < ODD_DECOYS) setStyle = 'type';
    else reasons = shuffle([board.sentence, ...decoys], rng);
  }
  return {
    ...base,
    style: setStyle,
    kind: 'custom',
    sentence: board.sentence,
    odd: board.odd,
    answers: [...board.answers],
    cards: shuffle(cards, rng),
    reasons,
    reason: reasons.length ? reasons.indexOf(board.sentence) : -1,
  };
}

/**
 * Which boards a match uses, least recently played first (`recent`, a Set of
 * board ids from shared/utils/recentDeals.js — a preference, never a filter),
 * then shuffled among equals so one table's boards do not always lead.
 */
export function chooseBoards(boards, count, rng = Math.random, recent = null) {
  const mixed = shuffle(boards, rng);
  const ordered = recent?.size
    ? [...mixed.filter((b) => !recent.has(b.id)), ...mixed.filter((b) => recent.has(b.id))]
    : mixed;
  return ordered.slice(0, Math.max(0, count));
}

/** Every custom board a deal used, for recentDeals. */
export const dealtBoardIds = (deal) => (deal?.sets ?? []).filter((s) => s?.custom && s.boardId).map((s) => s.boardId);

/**
 * Online, the boards a room's deal draws from: this device's own (the host's)
 * and every board another seat published to `state/boards/{playerId}`, each
 * with `authorId` set to the seat it came from — online the author is whoever
 * published it, whatever profile name the board was saved under. Only seats
 * still here count: a board whose author has left has nobody to sit out, but
 * it also has nobody vouching for it, and a closed tab's copy is stale.
 */
export function roomBoards(own = [], myId = null, published = {}, activeIds = []) {
  const out = own.map((b) => ({ ...b, authorId: myId }));
  for (const [pid, list] of Object.entries(published ?? {})) {
    if (pid === myId || !activeIds.includes(pid)) continue;
    for (const b of list ?? []) out.push({ ...b, authorId: pid });
  }
  return out;
}
