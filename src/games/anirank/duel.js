// "This or that": the guided way to rank your favourites. No React, no storage,
// no network, like tiers.js, whose 'duel' format it works on.
//
// It is Caden's answer to "I can't tell my own top 5 apart" (2026-12-26), and
// it asks two kinds of question on purpose:
//
//   piles   Love it / Like it / It's okay / Not for me, one tap a card. Picks
//           between two cards only ever say which is BETTER, never how good
//           either is: from picks alone first place is always a 10 and last
//           always a 1, even for someone who loves everything. The pile is
//           where a score gets its meaning, and it saves most of the picks too.
//   picks   A or B, inside one pile. A binary insertion: the new card meets the
//           middle of what is already in order, then the middle of the half it
//           lands in, so finding a place among ten takes four picks, not nine.
//
// People mis-tap and change their minds, and one wrong early pick misplaces a
// card for good. So the top of the Love pile is asked about once more (the
// checks below), which is the part anyone reads closely.
//
// WHAT TO ASK NEXT IS WORKED OUT FROM THE LIST (nextStep), never held by a
// screen, so closing the tab mid-pick and coming back a week later carries on
// from the same question. A show added to the profile since simply turns up as
// a card with no pile yet.
//
// A pile is `cards` whose first `ordered` are in order; the rest have not been
// asked about. Every function takes a list and returns a list, the SAME one
// when there is nothing to do (a stale tap), so a caller can skip the save.

import { PILES, isPileOrdered, normalizeList, placedIds, rowOf } from './tiers';

/** How far down the Love pile neighbours get asked about a second time. */
export const CHECK_TOP = 6;

/** Past this many in Love, the screens offer to narrow it down first. */
export const MANY_LOVED = 20;

/** A character list starts by choosing whose names come up, and needs a pair. */
export const MIN_CHOSEN = 2;

const LOVE = 0;
const LIKE = 1;

// Each pile's range of scores, top down. They meet without overlapping, so a
// card in a better pile never scores below one in a worse pile.
export const SCORE_RANGE = [[10, 8.5], [8.4, 7], [6.9, 5], [4.9, 1]];

// The one question a guided list asks for each pool. Fixed rather than picked:
// "Love it" is an answer about favourites and not about who wins a fight.
export const duelAxisId = (items) => (items === 'characters' ? 'favchar' : 'best');

const pairKey = (a, b) => [a, b].sort().join('\n');

// --- What to ask next -------------------------------------------------------

/** The cards not in a pile yet: chosen ones only, once there has been a choice. */
export function pileQueue(list, cards) {
  const done = new Set([...placedIds(list), ...list.skipped]);
  const chosen = list.chosen && new Set(list.chosen);
  return (cards ?? []).filter((c) => !done.has(c.id) && (!chosen || chosen.has(c.id)));
}

// The pile being put in order: the one the player asked for, else Love.
function pileToOrder(list) {
  return [list.working, LOVE].find((i) => !isPileOrdered(list.rows[i])) ?? null;
}

function currentPick(list) {
  const at = pileToOrder(list);
  if (at == null) return null;
  const row = list.rows[at];
  const { lo, hi } = list.seek?.row === at ? list.seek : { lo: 0, hi: row.ordered };
  const mid = (lo + hi) >> 1;
  return { row: at, card: row.cards[row.ordered], other: row.cards[mid], lo, hi, mid };
}

function currentCheck(list) {
  const { cards } = list.rows[LOVE];
  if (!isPileOrdered(list.rows[LOVE])) return null;
  for (let i = 0; i + 1 < Math.min(CHECK_TOP, cards.length); i++) {
    const key = pairKey(cards[i], cards[i + 1]);
    if (!list.checked.includes(key)) {
      return { at: i, key, upper: cards[i], lower: cards[i + 1], again: list.recheck === key };
    }
  }
  return null;
}

// Which of the pair goes on the left. Mixed, or the new card would always be on
// the same side and a tired thumb would keep picking it; but worked out from
// the pair, so a re-render never swaps the two under a finger.
function sides(a, b) {
  const [first, second] = [a, b].sort();
  let hash = 0;
  for (const ch of first + second) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return hash & 1 ? [first, second] : [second, first];
}

/**
 * The next question, or the result:
 *
 *   { step: 'choose' }                     whose names come up (characters)
 *   { step: 'pile', card, left }           which pile is this card?
 *   { step: 'pick', row, pair, left }      which of these two is better?
 *   { step: 'check', pair, again, ahead }  the same, about two neighbours at the top;
 *                                         `ahead` is the one ranked higher now
 *   { step: 'result' }
 */
export function nextStep(list, cards) {
  if (list.items === 'characters' && !list.chosen) return { step: 'choose' };
  const queue = pileQueue(list, cards);
  if (queue.length) return { step: 'pile', card: queue[0].id, left: queue.length };
  const pick = currentPick(list);
  if (pick) {
    return { step: 'pick', row: pick.row, pair: sides(pick.card, pick.other), left: picksLeft(list, pick.row) };
  }
  const check = currentCheck(list);
  if (check) return { step: 'check', pair: sides(check.upper, check.lower), again: check.again, ahead: check.upper };
  return { step: 'result' };
}

/** The most picks a pile can still take: ceil(log2(n + 1)) to place a card among n. */
export function picksLeft(list, rowIndex) {
  const row = list.rows[rowIndex];
  let total = 0;
  for (let n = row.ordered; n < row.cards.length; n++) {
    const among = n === row.ordered && list.seek?.row === rowIndex ? list.seek.hi - list.seek.lo : n;
    total += Math.ceil(Math.log2(among + 1));
  }
  return total;
}

// --- Moving cards -----------------------------------------------------------

// Every change goes back through normalizeList, which clamps `ordered`, counts
// a pile's first card as in order and drops a half-finished search that no
// longer describes the pile.
const lift = (list, cardId) => list.rows.map((row) => {
  const at = row.cards.indexOf(cardId);
  if (at < 0) return row;
  return {
    ...row,
    cards: row.cards.filter((id) => id !== cardId),
    ordered: at < row.ordered ? row.ordered - 1 : row.ordered,
  };
});

// Taking a card out of a pile shifts everything under it, so a search half way
// through that list is pointing at the wrong cards and starts over.
const seekAfter = (list, cardId) => (rowOf(list, cardId) ? null : list.seek);

/** Puts a card in a pile, at its end: in the pile, but not in order yet. */
export function moveToPile(list, cardId, rowIndex) {
  if (!cardId || !PILES[rowIndex]) return list;
  const rows = lift(list, cardId).map((row, i) => (
    i === rowIndex ? { ...row, cards: [...row.cards, cardId] } : row
  ));
  return normalizeList({
    ...list,
    rows,
    seek: seekAfter(list, cardId),
    skipped: list.skipped.filter((id) => id !== cardId),
    checked: list.checked.filter((key) => !key.split('\n').includes(cardId)),
  });
}

/** Forgets where a card came in its pile, and asks about it again now. */
export function askAgain(list, cardId) {
  const at = list.rows.indexOf(rowOf(list, cardId));
  return at < 0 ? list : { ...moveToPile(list, cardId, at), working: at };
}

/** Out of the ranking, and never asked about again unless brought back. */
export function leaveOut(list, cardId) {
  if (!cardId || list.skipped.includes(cardId)) return list;
  return normalizeList({
    ...list, rows: lift(list, cardId), seek: seekAfter(list, cardId), skipped: [...list.skipped, cardId],
  });
}

export function bringBack(list, cardId) {
  if (!list.skipped.includes(cardId)) return list;
  return { ...list, skipped: list.skipped.filter((id) => id !== cardId) };
}

/** Starts putting a pile in order (the result's button for the lower ones). */
export function orderPile(list, rowIndex) {
  return PILES[rowIndex] ? { ...list, working: rowIndex } : list;
}

/** Whose names come up. Anyone taken off the choice leaves the ranking too. */
export function chooseCards(list, ids) {
  const keep = new Set(ids);
  if (keep.size < MIN_CHOSEN) return list;
  const gone = placedIds(list).filter((id) => !keep.has(id));
  return normalizeList({
    ...list,
    rows: gone.reduce((rows, id) => lift({ rows }, id), list.rows),
    seek: gone.length ? null : list.seek,
    skipped: list.skipped.filter((id) => !keep.has(id)),
    chosen: [...keep],
  });
}

/** Narrows the Love pile to `ids`; the rest go to Like, and picks made stay made. */
export function trimLove(list, ids) {
  const keep = new Set(ids);
  return list.rows[LOVE].cards
    .filter((id) => !keep.has(id))
    .reduce((acc, id) => moveToPile(acc, id, LIKE), list);
}

// --- Answering --------------------------------------------------------------

/**
 * Answers a pick. `winnerId` is the better card, or null for "too close to
 * call", which puts the new card directly under the one it met.
 *
 * By id and not by side, so a tap that arrives after the question has moved on
 * names a card that is not in it and changes nothing.
 */
export function answerPick(list, winnerId) {
  const pick = currentPick(list);
  if (!pick || (winnerId != null && winnerId !== pick.card && winnerId !== pick.other)) return list;
  const { row: at, card, other, mid } = pick;

  let { lo, hi } = pick;
  let { checked } = list;
  if (winnerId === card) hi = mid;
  else if (winnerId === other) lo = mid + 1;
  else {
    lo = mid + 1;
    hi = lo;
    // They have already said they can't split these two, so don't ask again.
    checked = [...checked, pairKey(card, other)];
  }
  if (lo < hi) return { ...list, seek: { row: at, card, lo, hi } };

  const rows = list.rows.map((row, i) => {
    if (i !== at) return row;
    const cards = row.cards.filter((id) => id !== card);
    cards.splice(lo, 0, card);
    return { ...row, cards, ordered: row.ordered + 1 };
  });
  return normalizeList({ ...list, rows, checked, seek: null });
}

/**
 * Answers a double-check. Agreeing with the order settles the pair. Disagreeing
 * is one answer against one, so the pair is asked a third time, and only a
 * second disagreement swaps them. A swap makes new neighbours, which get their
 * own check; no pair is ever checked twice, so this always runs out.
 */
export function answerCheck(list, winnerId) {
  const check = currentCheck(list);
  if (!check || (winnerId != null && winnerId !== check.upper && winnerId !== check.lower)) return list;
  if (winnerId === check.lower && !check.again) return { ...list, recheck: check.key };

  const rows = winnerId !== check.lower ? list.rows : list.rows.map((row, i) => {
    if (i !== LOVE) return row;
    const cards = [...row.cards];
    [cards[check.at], cards[check.at + 1]] = [check.lower, check.upper];
    return { ...row, cards };
  });
  return { ...list, rows, checked: [...list.checked, check.key], recheck: null };
}

// --- The result -------------------------------------------------------------

/**
 * Each card's score out of 10, for the piles that are fully in order.
 *
 * Spread evenly over the pile's range, best first; the top of Love is always a
 * 10. One decimal, so two neighbours in a big pile can share a score. Their
 * places still differ, which is why the result shows both.
 */
export function scoresFor(list) {
  const out = {};
  list.rows.forEach((row, r) => {
    if (!isPileOrdered(row)) return;
    const [top, bottom] = SCORE_RANGE[r];
    row.cards.forEach((id, i) => {
      const down = row.cards.length > 1 ? i / (row.cards.length - 1) : 0;
      out[id] = Math.round((top - (top - bottom) * down) * 10) / 10;
    });
  });
  return out;
}

/**
 * The finished ranking in the blocks the result draws, top first:
 *
 *   { heading: '9', entries: [{ id, place, score }] }   cards in order
 *   { pile: 1, ids }                                    a pile not in order yet
 */
export function resultBlocks(list) {
  const scores = scoresFor(list);
  const blocks = [];
  let above = 0;
  list.rows.forEach((row, r) => {
    if (!row.cards.length) return;
    if (!isPileOrdered(row)) blocks.push({ pile: r, ids: row.cards });
    else {
      row.cards.forEach((id, i) => {
        const heading = String(Math.floor(scores[id]));
        const last = blocks[blocks.length - 1];
        const entry = { id, place: above + i + 1, score: scores[id] };
        if (last?.heading === heading) last.entries.push(entry);
        else blocks.push({ heading, entries: [entry] });
      });
    }
    above += row.cards.length;
  });
  return blocks;
}
