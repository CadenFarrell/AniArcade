import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import {
  BOARD_SIZE, normalizeBoard, normalizeBoards, placedCount, startRound, currentItem,
  pendingPlacers, placeItem, everyonePlaced, advanceCursor, trueOrder, scoreBoard,
  explainBoard, finalScores, applyRoundScores, rankMap, truthFor, subjectFor,
  isOpen, placeCard, clearSlot, lockIn, unplacedCards, roundFinished, roundUntouched,
  READER_BONUS, bestReaders, isSeatPace, matchAwards, roundLogEntry,
} from './rules';

const show = (id, value) => ({ id, title: id, value, imageUrl: '' });
const DECK = [
  show('a', 1998), show('b', 2006), show('c', 2013), show('d', 1995), show('e', 2020),
  show('f', 2001), show('g', 2016), show('h', 1988), show('i', 2009), show('j', 2022),
];
const players = (...ids) => ids.map((id) => ({ id, name: id }));

// A board holding the deck in perfectly sorted order.
const perfectBoard = () => trueOrder(DECK);

// What a flawless ten-card board is worth: every pair of cards compared, so
// C(10,2) = 45 rather than the nine adjacent pairs the score used to count.
const PERFECT = (DECK.length * (DECK.length - 1)) / 2;

describe('normalizeBoard', () => {
  it('turns nothing into a full row of empty slots', () => {
    expect(normalizeBoard(null)).toEqual(new Array(BOARD_SIZE).fill(null));
    expect(normalizeBoard(undefined)).toHaveLength(BOARD_SIZE);
  });

  it('fills the holes Realtime Database leaves in a sparse array', () => {
    const raw = [];
    raw[2] = show('a', 1998);
    const out = normalizeBoard(raw, 4);
    expect(out).toEqual([null, null, show('a', 1998), null]);
  });

  it('accepts the index-keyed object RTDB returns once a board is mostly empty', () => {
    const out = normalizeBoard({ 5: show('a', 1998) }, 10);
    expect(out[5]).toEqual(show('a', 1998));
    expect(out.filter(Boolean)).toHaveLength(1);
    expect(out).toHaveLength(10);
  });

  it('always returns the full length, however short the stored value was', () => {
    expect(normalizeBoard([show('a', 1998)], 10)).toHaveLength(10);
  });

  it('drops indices outside the board rather than growing it', () => {
    const out = normalizeBoard({ 99: show('x', 2000), '-1': show('y', 2000) }, 5);
    expect(out).toEqual(new Array(5).fill(null));
  });

  it('normalizes every player at once, inventing empty boards for those with none', () => {
    const out = normalizeBoards({ a: { 0: show('a', 1998) } }, ['a', 'b'], 3);
    expect(out.a[0]).toEqual(show('a', 1998));
    expect(out.b).toEqual([null, null, null]);
  });

  it('keeps a board whose player is not in the list, so a departure cannot erase it', () => {
    // Callers pass the ACTIVE roster to the readiness gates. Rebuilding this
    // object from that list would delete a departed player's answers on the
    // next write — they still have to be on the board at the reveal.
    const out = normalizeBoards({ a: [show('a', 1998)], gone: [show('b', 2006)] }, ['a'], 3);
    expect(out.gone[0]).toEqual(show('b', 2006));
    expect(Object.keys(out).sort()).toEqual(['a', 'gone']);
  });
});

describe('placedCount', () => {
  it('counts what has been committed, whatever shape it was stored in', () => {
    expect(placedCount(null)).toBe(0);
    expect(placedCount({ 3: show('a', 1998), 7: show('b', 2006) })).toBe(2);
  });
});

describe('startRound', () => {
  it('gives every player an empty board the length of the deck', () => {
    const state = startRound(players('p1', 'p2'), DECK);
    expect(state.cursor).toBe(0);
    expect(state.boards.p1).toHaveLength(10);
    expect(state.boards.p1.every((s) => s === null)).toBe(true);
    expect(Object.keys(state.boards)).toEqual(['p1', 'p2']);
  });
});

describe('currentItem and pendingPlacers', () => {
  it('puts everyone on the same show, which is what keeps the round blind', () => {
    const state = startRound(players('p1', 'p2'), DECK);
    expect(currentItem(state)).toEqual(DECK[0]);
    expect(pendingPlacers(state, ['p1', 'p2'])).toEqual(['p1', 'p2']);
  });

  it('drops a player from the pending list once they commit', () => {
    let state = startRound(players('p1', 'p2'), DECK);
    state = { ...state, ...placeItem(state, 'p1', 0).patch };
    expect(pendingPlacers(state, ['p1', 'p2'])).toEqual(['p2']);
  });

  it('has no current show once the deck runs out', () => {
    const state = { ...startRound(players('p1'), DECK), cursor: 10 };
    expect(currentItem(state)).toBe(null);
  });
});

describe('placeItem', () => {
  it('commits the current show to the chosen slot', () => {
    const state = startRound(players('p1'), DECK);
    const { patch } = placeItem(state, 'p1', 4);
    expect(patch.boards.p1[4]).toEqual(DECK[0]);
    expect(patch.boards.p1.filter(Boolean)).toHaveLength(1);
  });

  it('places the show the cursor points at, not the first one', () => {
    const state = { ...startRound(players('p1'), DECK), cursor: 3 };
    expect(placeItem(state, 'p1', 0).patch.boards.p1[0]).toEqual(DECK[3]);
  });

  it('refuses a slot that is already taken, so a placed show never moves', () => {
    let state = startRound(players('p1'), DECK);
    state = { ...state, ...placeItem(state, 'p1', 4).patch, cursor: 1 };
    expect(placeItem(state, 'p1', 4).patch).toEqual({});
  });

  it('refuses a second placement of the same show, so a double tap costs nothing', () => {
    let state = startRound(players('p1'), DECK);
    state = { ...state, ...placeItem(state, 'p1', 0).patch };
    // cursor has not moved — everyone else is still placing show 0.
    expect(placeItem(state, 'p1', 1).patch).toEqual({});
  });

  it('refuses once the deck is exhausted', () => {
    const state = { ...startRound(players('p1'), DECK), cursor: 10 };
    expect(placeItem(state, 'p1', 0).patch).toEqual({});
  });

  it('refuses a slot index off the board', () => {
    const state = startRound(players('p1'), DECK);
    expect(placeItem(state, 'p1', -1).patch).toEqual({});
    expect(placeItem(state, 'p1', 10).patch).toEqual({});
    expect(placeItem(state, 'p1', 1.5).patch).toEqual({});
  });

  it('leaves the other players\' boards untouched', () => {
    const state = startRound(players('p1', 'p2'), DECK);
    const { patch } = placeItem(state, 'p1', 0);
    expect(patch.boards.p2.every((s) => s === null)).toBe(true);
  });

  it('works from a board RTDB handed back as an index-keyed object', () => {
    const state = { deck: DECK, cursor: 1, boards: { p1: { 7: DECK[0] } } };
    const { patch } = placeItem(state, 'p1', 2);
    expect(patch.boards.p1[2]).toEqual(DECK[1]);
    expect(patch.boards.p1[7]).toEqual(DECK[0]);
    expect(patch.boards.p1).toHaveLength(10);
  });
});

describe('everyonePlaced', () => {
  it('waits for every active player before the next show is revealed', () => {
    let state = startRound(players('p1', 'p2'), DECK);
    expect(everyonePlaced(state, ['p1', 'p2'])).toBe(false);
    state = { ...state, ...placeItem(state, 'p1', 0).patch };
    expect(everyonePlaced(state, ['p1', 'p2'])).toBe(false);
    state = { ...state, ...placeItem(state, 'p2', 0).patch };
    expect(everyonePlaced(state, ['p1', 'p2'])).toBe(true);
  });

  it('ignores a player who has gone, so a closed tab cannot hold the round open', () => {
    let state = startRound(players('p1', 'p2'), DECK);
    state = { ...state, ...placeItem(state, 'p1', 0).patch };
    expect(everyonePlaced(state, ['p1'])).toBe(true);
  });

  it('is false with nobody left rather than declaring an empty room finished', () => {
    expect(everyonePlaced(startRound(players('p1'), DECK), [])).toBe(false);
  });
});

describe('advanceCursor', () => {
  it('reveals the next show', () => {
    const state = startRound(players('p1'), DECK);
    expect(advanceCursor(state)).toEqual({ patch: { cursor: 1 }, finished: false });
  });

  it('reports finished on the last show rather than running off the deck', () => {
    const state = { ...startRound(players('p1'), DECK), cursor: 9 };
    expect(advanceCursor(state)).toEqual({ patch: { cursor: 10 }, finished: true });
  });
});

describe('trueOrder', () => {
  // Descending, because slot 1 is the top of the board — the most of whatever
  // the axis measures. Flipping this comparator flips the whole game.
  it('sorts the biggest value first, so the top slot is the top of the ranking', () => {
    expect(trueOrder(DECK).map((s) => s.value)).toEqual([2022, 2020, 2016, 2013, 2009, 2006, 2001, 1998, 1995, 1988]);
  });

  it('breaks value ties by title so every device computes the same answer', () => {
    const tied = [show('z', 2000), show('a', 2000)];
    expect(trueOrder(tied).map((s) => s.id)).toEqual(['a', 'z']);
    expect(trueOrder([...tied].reverse()).map((s) => s.id)).toEqual(['a', 'z']);
  });

  it('does not mutate the deck', () => {
    const deck = [show('z', 2000), show('a', 1990)];
    trueOrder(deck);
    expect(deck.map((s) => s.id)).toEqual(['z', 'a']);
  });
});

// Kendall tau: every pair of cards, not only the neighbouring ones. Ten cards
// make 45 comparisons.
describe('scoreBoard', () => {
  it('gives a perfect board every comparison', () => {
    const out = scoreBoard(perfectBoard(), DECK);
    expect(out.concordant).toBe(45);
    expect(out.inversions).toBe(0);
    expect(out.comparisons).toBe(45);
    expect(out.exact).toBe(10);
    expect(out.perfect).toBe(true);
    expect(out.score).toBe(45);
  });

  it('gives an exactly reversed board nothing', () => {
    const out = scoreBoard([...perfectBoard()].reverse(), DECK);
    expect(out.concordant).toBe(0);
    expect(out.inversions).toBe(45);
    expect(out.perfect).toBe(false);
  });

  it('costs an adjacent swap exactly one comparison', () => {
    const board = perfectBoard();
    [board[4], board[5]] = [board[5], board[4]];
    expect(scoreBoard(board, DECK).concordant).toBe(44);
  });

  it('charges a displaced card for the cards it passed, and never twice', () => {
    // The proportionality the old adjacent-pair rule could not express: dragging
    // a card the length of the board puts it the wrong way round against the
    // nine it jumped, and against nothing else. The nine it displaced are not
    // themselves re-charged, so there is no cascade.
    const board = perfectBoard();
    board.unshift(board.pop());          // 1988 moved from last to first
    expect(scoreBoard(board, DECK).inversions).toBe(9);
    expect(scoreBoard(board, DECK).concordant).toBe(36);

    // Same size of mistake in the other direction.
    const other = perfectBoard();
    other.push(other.shift());           // 2022 moved from first to last
    expect(scoreBoard(other, DECK).inversions).toBe(9);

    // A one-slot slip stays cheap.
    const slight = perfectBoard();
    [slight[0], slight[1]] = [slight[1], slight[0]];
    expect(scoreBoard(slight, DECK).inversions).toBe(1);
  });

  it('never penalises two cards with the same value, whichever way round they sit', () => {
    const deck = [show('a', 2000), show('b', 2000)];
    expect(scoreBoard([deck[0], deck[1]], deck).concordant).toBe(1);
    expect(scoreBoard([deck[1], deck[0]], deck).concordant).toBe(1);
    expect(scoreBoard([deck[1], deck[0]], deck).inversions).toBe(0);
  });

  it('scores an unfinished board on the comparisons it does have', () => {
    const board = new Array(10).fill(null);
    board[0] = show('j', 2022);
    board[1] = show('e', 2020);
    const out = scoreBoard(board, DECK);
    expect(out.comparisons).toBe(1);
    expect(out.concordant).toBe(1);
    // Flawless as far as it goes, but two cards are not a finished board.
    expect(out.perfect).toBe(false);
  });

  it('scores an empty board zero rather than throwing', () => {
    expect(scoreBoard(null, DECK)).toMatchObject({
      concordant: 0, inversions: 0, comparisons: 0, exact: 0, perfect: false,
    });
  });

  it('reads a board RTDB stored as an index-keyed object', () => {
    const truth = perfectBoard();
    const asObject = Object.fromEntries(truth.map((s, i) => [i, s]));
    expect(scoreBoard(asObject, DECK).concordant).toBe(45);
  });

  it('rates a shuffled board far below the old adjacent-pair rule', () => {
    // The arrangement a random number generator dealt during the redesign, over
    // this tie-free deck. The old adjacent-pair rule scores it 5/9 — 56% for
    // work nobody did — where every pair scores it 18/45, or 40%. Pinned because
    // flattering a shuffle is the specific failure this rule replaced.
    const order = [7, 10, 3, 5, 4, 9, 1, 8, 2, 6];
    const key = perfectBoard();
    const board = order.map((rank) => key[rank - 1]);
    expect(scoreBoard(board, DECK, key).concordant).toBe(18);
    expect(scoreBoard(board, DECK, key).inversions).toBe(27);
  });
});

// The reveal's per-slot detail. The point of these is that what a player reads
// cannot drift away from the points they were awarded.
describe('explainBoard', () => {
  const KEY = perfectBoard();
  const totalConflicts = (out) => out.slots.reduce((n, s) => n + s.conflicts, 0);

  it('blames every inversion on both of the cards in it', () => {
    const boards = [
      perfectBoard(),
      [...perfectBoard()].reverse(),
      (() => { const b = perfectBoard(); [b[4], b[5]] = [b[5], b[4]]; return b; })(),
      (() => { const b = perfectBoard(); b.unshift(b.pop()); return b; })(),
    ];
    for (const board of boards) {
      const out = explainBoard(board, DECK, KEY);
      // The invariant the reveal rests on: per-card blame IS the score, counted
      // once from each end. A diagram drawn from `conflicts` cannot disagree
      // with the number of points awarded.
      expect(totalConflicts(out)).toBe(2 * out.inversions);
      expect(out.concordant + out.inversions).toBe(out.comparisons);
    }
  });

  it('marks a perfect board blameless and every card in place', () => {
    const out = explainBoard(perfectBoard(), DECK, KEY);
    expect(out.slots.every((s) => s.conflicts === 0)).toBe(true);
    expect(out.slots.every((s) => s.inPlace && s.drift === 0)).toBe(true);
    expect(out.inPlaceCount).toBe(10);
    expect(out.perfect).toBe(true);
  });

  it('blames every card on a reversed board against all nine others', () => {
    const out = explainBoard([...perfectBoard()].reverse(), DECK, KEY);
    expect(out.slots.every((s) => s.conflicts === 9)).toBe(true);
    expect(out.concordant).toBe(0);
  });

  it('blames only the two cards in a swapped pair', () => {
    const board = perfectBoard();
    [board[4], board[5]] = [board[5], board[4]];
    const out = explainBoard(board, DECK, KEY);
    expect(out.slots[4].conflicts).toBe(1);
    expect(out.slots[5].conflicts).toBe(1);
    expect(out.slots.filter((s) => s.conflicts > 0)).toHaveLength(2);
  });

  it('charges a dragged card for everything it jumped, and its victims only once each', () => {
    const board = perfectBoard();
    board.unshift(board.pop());        // the oldest show dragged from slot 10 to slot 1
    const out = explainBoard(board, DECK, KEY);
    // It is the wrong way round against all nine it passed…
    expect(out.slots[0].conflicts).toBe(9);
    expect(out.slots[0].trueSlot).toBe(10);
    // …and each of those nine carries exactly one share of the blame, rather
    // than being re-charged for having been shoved along.
    expect(out.slots.slice(1).every((s) => s.conflicts === 1)).toBe(true);
    expect(out.inversions).toBe(9);
  });

  it('reports which way a card was misplaced, and by how far', () => {
    const board = perfectBoard();
    board.splice(4, 0, board.pop());   // the oldest show dragged from slot 10 to slot 5
    const out = explainBoard(board, DECK, KEY);
    const moved = out.slots[4];
    expect(moved.trueSlot).toBe(10);
    expect(moved.inPlace).toBe(false);
    // Negative: sitting higher up the board than it belongs.
    expect(moved.drift).toBe(-5);
    // Everything below it shuffled down one and is now off by a single slot.
    expect(out.slots[5].drift).toBe(1);
  });

  it('blames neither of a tied pair, whichever way round it sits', () => {
    const deck = [show('x', 2000), show('y', 2000), show('z', 1990)];
    const key = trueOrder(deck);
    for (const board of [[deck[0], deck[1], deck[2]], [deck[1], deck[0], deck[2]]]) {
      const out = explainBoard(board, deck, key);
      expect(out.slots.map((s) => s.inPlace)).toEqual([true, true, true]);
      expect(out.slots.map((s) => s.drift)).toEqual([0, 0, 0]);
      expect(out.slots.map((s) => s.conflicts)).toEqual([0, 0, 0]);
      expect(out.inPlaceCount).toBe(3);
      expect(out.inversions).toBe(0);
    }
  });

  it('ignores empty slots rather than blaming the cards beside them', () => {
    const board = new Array(10).fill(null);
    board[0] = show('j', 2022);
    board[1] = show('e', 2020);
    const out = explainBoard(board, DECK, KEY);
    expect(out.comparisons).toBe(1);
    expect(out.slots[0].conflicts).toBe(0);
    expect(out.slots[2].item).toBe(null);
    expect(out.slots[2].trueSlot).toBe(null);
    expect(out.slots[2].conflicts).toBe(0);
  });

  it('describes an empty board rather than throwing', () => {
    const out = explainBoard(null, DECK, KEY);
    expect(out.slots).toHaveLength(10);
    expect(out.slots.every((s) => s.conflicts === 0)).toBe(true);
    expect(out.comparisons).toBe(0);
    expect(out.inPlaceCount).toBe(0);
  });

  it('reads a board RTDB stored as an index-keyed object', () => {
    const asObject = Object.fromEntries(perfectBoard().map((s, i) => [i, s]));
    const out = explainBoard(asObject, DECK, KEY);
    expect(out.concordant).toBe(45);
    expect(out.inPlaceCount).toBe(10);
  });

  it('scores nothing at all when there is no answer key', () => {
    // The opinion subject's own row, and any unscored round. Delegating the
    // totals here would score them against trueOrder(deck) — a real number
    // printed beside a row of blank verdicts.
    const out = explainBoard(perfectBoard(), DECK, null);
    expect(out).toMatchObject({
      concordant: 0, inversions: 0, comparisons: 0, exact: 0, score: 0,
      perfect: false, inPlaceCount: 0,
    });
    expect(out.slots.every((s) => s.conflicts === 0)).toBe(true);
    expect(out.slots).toHaveLength(10);
    expect(out.slots[0].item.id).toBe('j');
    expect(out.slots[0].trueSlot).toBe(null);
  });
});

describe('finalScores', () => {
  it('scores every player, including one who never placed anything', () => {
    const state = { deck: DECK, cursor: 10, boards: { p1: perfectBoard() } };
    expect(finalScores(state, ['p1', 'p2'])).toEqual({ p1: 45, p2: 0 });
  });
});

// An opinion round has no objective answer — one player is the subject and
// their own finished board is what everyone else is scored against.
describe('opinion rounds', () => {
  // Ten cards with no values, the shape an opinion axis deals.
  const OPINION_DECK = DECK.map((s) => ({ ...s, value: null }));
  const boardOf = (...ids) => ids.map((id) => OPINION_DECK.find((s) => s.id === id));
  const ORDER = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];

  it('walks the roster so the same player is not the subject every round', () => {
    expect(subjectFor(['p1', 'p2', 'p3'], 0)).toBe('p1');
    expect(subjectFor(['p1', 'p2', 'p3'], 1)).toBe('p2');
    expect(subjectFor(['p1', 'p2', 'p3'], 3)).toBe('p1');
    expect(subjectFor([], 0)).toBe(null);
  });

  it('records the subject on the round rather than deriving it later', () => {
    const state = startRound(players('p1', 'p2'), OPINION_DECK, 'p2');
    expect(state.subjectId).toBe('p2');
  });

  it('gives every slot of a subject board its own rank, since there are no ties', () => {
    const ranks = rankMap(boardOf(...ORDER));
    expect(ranks.a).toBe(0);
    expect(ranks.j).toBe(9);
  });

  it('lets cards sharing a value share a rank, so a fact tie is never a trap', () => {
    const ranks = rankMap([show('x', 2000), show('y', 2000), show('z', 2005)]);
    expect(ranks.x).toBe(0);
    expect(ranks.y).toBe(0);
    expect(ranks.z).toBe(2);
  });

  it('uses the subject board as the answer key', () => {
    const state = {
      deck: OPINION_DECK, cursor: 10, subjectId: 'p2',
      boards: { p1: boardOf(...ORDER), p2: boardOf(...ORDER) },
    };
    expect(truthFor(state, { opinion: true }).map((s) => s.id)).toEqual(ORDER);
  });

  it('scores a guesser who matched the subject perfectly', () => {
    const state = {
      deck: OPINION_DECK, cursor: 10, subjectId: 'p2',
      boards: { p1: boardOf(...ORDER), p2: boardOf(...ORDER) },
    };
    // The best (here the only) reader also takes READER_BONUS.
    expect(finalScores(state, ['p1', 'p2'], { opinion: true }).p1).toBe(PERFECT + READER_BONUS);
  });

  it('gives the subject the mean of the guesses, not a zero for being picked', () => {
    const reversed = [...ORDER].reverse();
    const state = {
      deck: OPINION_DECK, cursor: 10, subjectId: 'p3',
      boards: {
        p1: boardOf(...ORDER),      // perfect: every comparison
        p2: boardOf(...reversed),   // inverted: none of them
        p3: boardOf(...ORDER),      // the key
      },
    };
    const scores = finalScores(state, ['p1', 'p2', 'p3'], { opinion: true });
    expect(scores.p1).toBe(PERFECT + READER_BONUS);
    expect(scores.p2).toBe(0);
    // round((45 + 0) / 2) — how predictable they were
    expect(scores.p3).toBe(Math.round(PERFECT / 2));
  });

  // The subject leaving mid-round is this game's second way to lose the answer
  // key; the round still reveals, just without points.
  it('has no answer key when the subject never finished their board', () => {
    const half = [...boardOf(...ORDER.slice(0, 5)), ...new Array(5).fill(null)];
    const state = {
      deck: OPINION_DECK, cursor: 10, subjectId: 'p2',
      boards: { p1: boardOf(...ORDER), p2: half },
    };
    expect(truthFor(state, { opinion: true })).toBe(null);
    expect(finalScores(state, ['p1', 'p2'], { opinion: true })).toEqual({});
  });

  it('scores nothing at all when the round was set to keep no score', () => {
    const state = {
      deck: OPINION_DECK, cursor: 10, subjectId: 'p2',
      boards: { p1: boardOf(...ORDER), p2: boardOf(...ORDER) },
    };
    expect(finalScores(state, ['p1', 'p2'], { opinion: true, scoring: false })).toEqual({});
    // …and a fact round can be unscored too.
    expect(finalScores({ deck: DECK, cursor: 10, boards: {} }, ['p1'], { scoring: false }))
      .toEqual({});
  });
});

describe('applyRoundScores', () => {
  it('adds a round onto the running totals', () => {
    expect(applyRoundScores({ p1: 5 }, { p1: 3, p2: 7 })).toEqual({ p1: 8, p2: 7 });
  });

  it('does not mutate the totals it was given', () => {
    const totals = { p1: 5 };
    applyRoundScores(totals, { p1: 3 });
    expect(totals).toEqual({ p1: 5 });
  });
});

// --- Open rounds ------------------------------------------------------------
//
// The other way a round can be dealt: all ten cards on the table, moved around
// freely, committed in one go. Everything downstream of a finished board —
// trueOrder, scoreBoard, finalScores — is shared with blind rounds and covered
// above, so these cover only the filling.

const openRound = (ids = ['p1', 'p2']) => startRound(players(...ids), DECK, null, { blind: false });

describe('isOpen', () => {
  it('reads a round dealt open', () => {
    expect(isOpen(openRound())).toBe(true);
  });

  // A round stored before open mode existed carries no flag, and every one of
  // those was blind. Defaulting the other way would silently switch the game.
  it('treats a round with no flag at all as blind', () => {
    expect(isOpen({ deck: DECK, cursor: 0 })).toBe(false);
    expect(isOpen(startRound(players('p1'), DECK))).toBe(false);
    expect(isOpen(null)).toBe(false);
  });
});

describe('startRound, dealt open', () => {
  it('marks the round open and starts with nobody locked in', () => {
    const state = openRound();
    expect(state.blind).toBe(false);
    expect(state.locked).toEqual({});
    expect(state.cursor).toBe(0);
  });

  it('still defaults to blind, so every existing caller is unaffected', () => {
    expect(startRound(players('p1'), DECK).blind).toBe(true);
  });
});

describe('currentItem, in an open round', () => {
  // There is no single card being dealt, and every caller already null-guards
  // this because a blind round returns null once the deck runs out.
  it('has no current card', () => {
    expect(currentItem(openRound())).toBe(null);
  });
});

describe('placeCard', () => {
  it('puts a named card in a slot', () => {
    const state = openRound();
    const { patch } = placeCard(state, 'p1', 'c', 3);
    expect(patch.boards.p1[3].id).toBe('c');
    expect(placedCount(patch.boards.p1)).toBe(1);
  });

  // Rearranging is the entire point of an open round. Making the player empty
  // the old slot first would be a clumsier version of the same gesture.
  it('moves a card already on the board rather than duplicating it', () => {
    let state = openRound();
    state = { ...state, ...placeCard(state, 'p1', 'c', 3).patch };
    const moved = placeCard(state, 'p1', 'c', 7).patch.boards.p1;
    expect(moved[3]).toBe(null);
    expect(moved[7].id).toBe('c');
    expect(placedCount(moved)).toBe(1);
  });

  // The rule that replaced "refuse an occupied slot": whatever was there takes
  // the incoming card's old place. These two cover both halves of it.
  it('swaps two placed cards when one is dropped on the other', () => {
    let state = openRound();
    state = { ...state, ...placeCard(state, 'p1', 'c', 3).patch };
    state = { ...state, ...placeCard(state, 'p1', 'd', 7).patch };
    const board = placeCard(state, 'p1', 'c', 7).patch.boards.p1;
    expect(board[7].id).toBe('c');
    expect(board[3].id).toBe('d');
    expect(placedCount(board)).toBe(2);
  });

  it('sends the displaced card to the tray when the incoming one came from there', () => {
    let state = openRound();
    state = { ...state, ...placeCard(state, 'p1', 'c', 3).patch };
    state = { ...state, ...placeCard(state, 'p1', 'd', 3).patch };
    expect(state.boards.p1[3].id).toBe('d');
    expect(placedCount(state.boards.p1)).toBe(1);
    expect(unplacedCards(state, 'p1').map((c) => c.id)).toContain('c');
  });

  it('does nothing when a card is dropped on the slot it already occupies', () => {
    let state = openRound();
    state = { ...state, ...placeCard(state, 'p1', 'c', 3).patch };
    expect(placeCard(state, 'p1', 'c', 3).patch).toEqual({});
  });

  it('refuses a card that is not in this round', () => {
    expect(placeCard(openRound(), 'p1', 'not-a-card', 0).patch).toEqual({});
  });

  it('refuses a slot off either end of the board', () => {
    const state = openRound();
    expect(placeCard(state, 'p1', 'a', -1).patch).toEqual({});
    expect(placeCard(state, 'p1', 'a', BOARD_SIZE).patch).toEqual({});
    expect(placeCard(state, 'p1', 'a', 1.5).patch).toEqual({});
  });

  it('refuses once the player has locked in', () => {
    const state = { ...openRound(), locked: { p1: true } };
    expect(placeCard(state, 'p1', 'a', 0).patch).toEqual({});
  });

  // The two ways of filling a board must not be reachable from one another, or
  // a blind round would quietly gain takebacks.
  it('refuses outright in a blind round', () => {
    expect(placeCard(startRound(players('p1'), DECK), 'p1', 'a', 0).patch).toEqual({});
  });

  it('reads a board RTDB handed back index-keyed', () => {
    const state = { ...openRound(), boards: { p1: { 5: DECK[0] } } };
    const board = placeCard(state, 'p1', 'b', 0).patch.boards.p1;
    expect(board).toHaveLength(BOARD_SIZE);
    expect(board[0].id).toBe('b');
    expect(board[5].id).toBe('a');
  });
});

describe('clearSlot', () => {
  it('sends a card back to the tray', () => {
    let state = openRound();
    state = { ...state, ...placeCard(state, 'p1', 'c', 3).patch };
    const board = clearSlot(state, 'p1', 3).patch.boards.p1;
    expect(board[3]).toBe(null);
    expect(placedCount(board)).toBe(0);
  });

  it('refuses an empty slot, a bad index, and a locked board', () => {
    let state = openRound();
    expect(clearSlot(state, 'p1', 3).patch).toEqual({});
    expect(clearSlot(state, 'p1', 99).patch).toEqual({});
    state = { ...state, ...placeCard(state, 'p1', 'c', 3).patch, locked: { p1: true } };
    expect(clearSlot(state, 'p1', 3).patch).toEqual({});
  });

  it('refuses outright in a blind round, where a placed card never moves', () => {
    let state = startRound(players('p1'), DECK);
    state = { ...state, ...placeItem(state, 'p1', 0).patch };
    expect(clearSlot(state, 'p1', 0).patch).toEqual({});
  });
});

describe('lockIn', () => {
  const filled = (id = 'p1') => {
    let state = openRound();
    DECK.forEach((card, i) => {
      state = { ...state, ...placeCard(state, id, card.id, i).patch };
    });
    return state;
  };

  it('commits a full board', () => {
    expect(lockIn(filled(), 'p1').patch).toEqual({ locked: { p1: true } });
  });

  // A half-ranked board that could lock in would end the round early — and from
  // an opinion subject, leave holes in the key everyone else is scored against.
  it('refuses a board with an empty slot', () => {
    let state = filled();
    state = { ...state, ...clearSlot(state, 'p1', 4).patch };
    expect(lockIn(state, 'p1').patch).toEqual({});
  });

  it('refuses a second time, so a double tap cannot rewrite the map', () => {
    const state = { ...filled(), locked: { p1: true } };
    expect(lockIn(state, 'p1').patch).toEqual({});
  });

  it('keeps the players who locked in earlier', () => {
    const state = { ...filled(), locked: { p2: true } };
    expect(lockIn(state, 'p1').patch.locked).toEqual({ p1: true, p2: true });
  });

  it('refuses outright in a blind round', () => {
    expect(lockIn(startRound(players('p1'), DECK), 'p1').patch).toEqual({});
  });
});

describe('unplacedCards', () => {
  it('starts as the whole deck', () => {
    expect(unplacedCards(openRound(), 'p1')).toHaveLength(DECK.length);
  });

  it('drops each card as it lands, and returns it when the slot is cleared', () => {
    let state = openRound();
    state = { ...state, ...placeCard(state, 'p1', 'c', 3).patch };
    expect(unplacedCards(state, 'p1').map((c) => c.id)).not.toContain('c');
    expect(unplacedCards(state, 'p1')).toHaveLength(DECK.length - 1);
    state = { ...state, ...clearSlot(state, 'p1', 3).patch };
    expect(unplacedCards(state, 'p1').map((c) => c.id)).toContain('c');
  });

  it('is per player, not per round', () => {
    let state = openRound();
    state = { ...state, ...placeCard(state, 'p1', 'c', 3).patch };
    expect(unplacedCards(state, 'p2')).toHaveLength(DECK.length);
  });
});

describe('pendingPlacers, in an open round', () => {
  // The single branch point between the two modes: everyonePlaced delegates to
  // it, local play takes its head as the hot seat, online play renders it as
  // "waiting on…". Getting this right is what gives open rounds the same
  // departed-player escape hatches blind rounds already have.
  it('waits on whoever has not locked in, however full their board is', () => {
    let state = openRound();
    state = { ...state, ...placeCard(state, 'p1', 'c', 3).patch };
    expect(pendingPlacers(state, ['p1', 'p2'])).toEqual(['p1', 'p2']);
    state = { ...state, locked: { p1: true } };
    expect(pendingPlacers(state, ['p1', 'p2'])).toEqual(['p2']);
  });

  it('lets everyonePlaced mean "everyone locked in"', () => {
    const state = { ...openRound(), locked: { p1: true, p2: true } };
    expect(everyonePlaced(state, ['p1', 'p2'])).toBe(true);
    // …and counts only the active ids, so a closed tab cannot hold the reveal.
    expect(everyonePlaced({ ...openRound(), locked: { p1: true } }, ['p1'])).toBe(true);
  });
});

describe('roundFinished', () => {
  it('ends a blind round when the deck runs out', () => {
    const state = startRound(players('p1'), DECK);
    expect(roundFinished(state, ['p1'])).toBe(false);
    expect(roundFinished({ ...state, cursor: DECK.length }, ['p1'])).toBe(true);
  });

  it('ends an open round when everyone active has locked in', () => {
    const state = openRound();
    expect(roundFinished(state, ['p1', 'p2'])).toBe(false);
    expect(roundFinished({ ...state, locked: { p1: true } }, ['p1', 'p2'])).toBe(false);
    expect(roundFinished({ ...state, locked: { p1: true, p2: true } }, ['p1', 'p2'])).toBe(true);
  });

  // The cursor never moves in an open round, so the blind test would call it
  // finished the moment it started.
  it('does not end an open round just because the cursor sits at zero', () => {
    expect(roundFinished({ ...openRound(), deck: [] }, ['p1'])).toBe(false);
  });

  it('never finishes an empty room', () => {
    expect(roundFinished(openRound(), [])).toBe(false);
  });
});

describe('roundUntouched', () => {
  // The window in which a departing opinion subject can still be replaced:
  // boards built while guessing at one person cannot honestly be rescored
  // against another.
  it('is true for a blind round nobody has advanced', () => {
    expect(roundUntouched(startRound(players('p1'), DECK))).toBe(true);
    expect(roundUntouched({ ...startRound(players('p1'), DECK), cursor: 1 })).toBe(false);
  });

  it('is true for a fresh open round', () => {
    expect(roundUntouched(openRound())).toBe(true);
  });

  // The trap this function exists for: an open round's cursor sits at 0 all the
  // way to the reveal, so the blind test would swap the answer key out from
  // under ten finished boards.
  it('goes false as soon as one card lands, though the cursor has not moved', () => {
    const state = openRound();
    const placed = { ...state, ...placeCard(state, 'p1', 'c', 3).patch };
    expect(placed.cursor).toBe(0);
    expect(roundUntouched(placed)).toBe(false);
  });

  it('goes false once anyone has locked in', () => {
    expect(roundUntouched({ ...openRound(), locked: { p1: true } })).toBe(false);
  });
});

describe('a whole open round, from deal to score', () => {
  // The sequence both screens actually drive: pick a card, drop it in a slot,
  // move one, take one back out, fill up, lock in. Worth having end to end
  // because the per-function tests above each start from a hand-built state,
  // and this is the only place the real order of operations is exercised.
  const fill = (state, id, order) => {
    let s = state;
    order.forEach((card, slot) => {
      s = { ...s, ...placeCard(s, id, card.id, slot).patch };
    });
    return s;
  };

  it('plays an opinion round through to a scored reveal', () => {
    const ids = ['p1', 'p2'];
    let state = startRound(players(...ids), DECK, 'p2', { blind: false });

    // p2 is the subject and ranks honestly — their board becomes the key.
    state = fill(state, 'p2', DECK);
    expect(roundFinished(state, ids)).toBe(false);
    state = { ...state, ...lockIn(state, 'p2').patch };

    // p1 guesses at them, changes their mind twice on the way.
    state = fill(state, 'p1', DECK);
    state = { ...state, ...clearSlot(state, 'p1', 9).patch };
    expect(unplacedCards(state, 'p1').map((c) => c.id)).toEqual(['j']);
    expect(lockIn(state, 'p1').patch).toEqual({});          // board has a hole
    state = { ...state, ...placeCard(state, 'p1', 'j', 9).patch };
    state = { ...state, ...lockIn(state, 'p1').patch };

    expect(roundFinished(state, ids)).toBe(true);
    // p1 matched the subject exactly, and the subject takes the mean of the
    // guesses made at them.
    const scores = finalScores(state, ids, { opinion: true, scoring: true });
    expect(scores.p1).toBe(PERFECT + READER_BONUS);
    expect(scores.p2).toBe(PERFECT);
  });

  it('ends a fact round the same way, scored against the deck', () => {
    let state = startRound(players('p1'), DECK, null, { blind: false });
    state = fill(state, 'p1', trueOrder(DECK));
    state = { ...state, ...lockIn(state, 'p1').patch };

    expect(roundFinished(state, ['p1'])).toBe(true);
    expect(scoreBoard(state.boards.p1, DECK, trueOrder(DECK)).perfect).toBe(true);
  });

  // The gate that stops one closed tab holding the reveal open forever, which
  // an open round needs just as much as a blind one.
  it('finishes on the active roster when someone leaves without locking in', () => {
    let state = startRound(players('p1', 'p2'), DECK, null, { blind: false });
    state = fill(state, 'p1', DECK);
    state = { ...state, ...lockIn(state, 'p1').patch };

    expect(roundFinished(state, ['p1', 'p2'])).toBe(false);  // still waiting on p2
    expect(roundFinished(state, ['p1'])).toBe(true);         // p2 dropped out
    // …and p2's board still exists to be shown at the reveal.
    expect(state.boards.p2).toBeDefined();
  });
});

describe('the reader bonus', () => {
  it('goes to the top guessers, tied together, and never to the subject or a zero', () => {
    expect(bestReaders({ s: 40, a: 30, b: 30, c: 10 }, 's').sort()).toEqual(['a', 'b']);
    expect(bestReaders({ s: 40, a: 0 }, 's')).toEqual([]);
  });
});

describe('seat pace', () => {
  it('lets each player place a whole blind board before the next', () => {
    let state = startRound(players('p1', 'p2'), DECK, null, { blind: true, pace: 'seat' });
    expect(isSeatPace(state)).toBe(true);
    for (let i = 0; i < DECK.length; i++) {
      expect(pendingPlacers(state, ['p1', 'p2'])[0]).toBe('p1');
      expect(currentItem(state, 'p1').id).toBe(DECK[i].id);
      state = { ...state, ...placeItem(state, 'p1', i).patch };
    }
    // p1 is done; p2 starts on the first card, and the round is not over yet.
    expect(pendingPlacers(state, ['p1', 'p2'])).toEqual(['p2']);
    expect(currentItem(state, 'p2').id).toBe(DECK[0].id);
    expect(roundFinished(state, ['p1', 'p2'])).toBe(false);
    for (let i = 0; i < DECK.length; i++) state = { ...state, ...placeItem(state, 'p2', i).patch };
    expect(roundFinished(state, ['p1', 'p2'])).toBe(true);
  });

  it('is card pace for an open round, whatever was asked', () => {
    expect(isSeatPace(startRound(players('p1'), DECK, null, { blind: false, pace: 'seat' }))).toBe(false);
  });
});

describe('matchAwards', () => {
  const ps = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }];
  const titles = (log) => Object.fromEntries(matchAwards(log, ps).map((x) => [x.title, [x.player.id, x.detail]]));
  const m = (c, exact = 0) => ({ c, of: 45, exact });

  it('names a perfect board and a telepath, and drops a tie', () => {
    const log = [{ subjectId: 'c', readers: ['a'], perfect: { b: true } }, { subjectId: 'c', readers: ['a', 'b'], perfect: {} }];
    const t = titles(log);
    expect(t['Perfect board']).toEqual(['b', 'Every comparison right']);
    expect(t.Telepath).toEqual(['a', 'Read the subject best 2 times']);
    expect(titles([{ subjectId: 'c', readers: ['a'], perfect: {} }]).Telepath).toEqual(['a', 'Read C better than anyone']);
    expect(matchAwards([{ readers: ['a', 'b'], perfect: {} }], ps)).toEqual([]);
  });

  it('logs each board’s marks, its furthest card and a tie-safe best', () => {
    const sorted = perfectBoard();
    // b swaps the top card to the bottom: one card nine slots from home.
    const flipped = [...sorted.slice(1), sorted[0]];
    const state = { deck: DECK, boards: { a: sorted, b: flipped, c: sorted } };
    const line = roundLogEntry(state, ['a', 'b', 'c']);
    expect(line.marks.a).toEqual({ c: PERFECT, of: PERFECT, exact: 10 });
    expect(line.marks.b.c).toBe(PERFECT - 9);
    expect(line.worst.b).toEqual({ title: sorted[0].title, slot: 10, trueSlot: 1, off: 9 });
    expect(line.perfect).toEqual({ a: true, c: true });
    expect(line.best).toBeNull();
    expect(roundLogEntry({ ...state, boards: { a: sorted, b: flipped } }, ['a', 'b']).best).toBe('a');
  });

  it('names the pinpoint and the glow-up, and roasts upside down, way off and the freefall', () => {
    const log = [
      { marks: { a: m(15, 2), b: m(44, 7) }, worst: { a: { title: 'Naruto', slot: 1, trueSlot: 9, off: 8 } } },
      { marks: { a: m(40, 4), b: m(20, 1) }, worst: {} },
    ];
    const t = titles(log);
    expect(t.Pinpoint).toEqual(['b', '7 of 10 cards in exactly the right slot']);
    expect(t['Glow-up']).toEqual(['a', 'From 15/45 to 40/45 the next round']);
    expect(t['Upside down']).toEqual(['a', '15 of 45 comparisons right']);
    expect(t['Way off']).toEqual(['a', 'Put Naruto at #1, but it belongs at #9']);
    expect(t.Freefall).toEqual(['b', 'From 44/45 to 20/45 the next round']);
  });

  it('names the open book, the enigma and the total stranger across two subjects or more', () => {
    const line = (subjectId, marks) => ({ subjectId, readers: [], perfect: {}, marks });
    const log = [
      line('a', { b: m(40), c: m(36) }),
      line('b', { a: m(20), c: m(25) }),
    ];
    const t = titles(log);
    expect(t['Open book']).toEqual(['a', 'The table read them at 84%']);
    expect(t.Enigma).toEqual(['b', 'Nobody could read them: 50%']);
    expect(t['Total stranger']).toEqual(['a', 'Read B at 20 of 45']);
    expect(titles([log[0]])['Open book']).toBeUndefined();
  });

  it('reads a log from before the board marks without them', () => {
    expect(titles([{ readers: ['a'], perfect: {} }, { readers: ['a'], perfect: {} }])).toEqual({});
  });
});

// Property tests (fast-check): random decks with deliberately crowded values
// (so ties are common, as with shows that aired the same year), dealt onto
// random boards, checked against what scoreBoard's comment promises. A failure
// prints the smallest deck and board that breaks it.
describe('scoring any board (property tests)', () => {
  // 2–10 cards whose values sit in a narrow range, so ties come up often.
  const deckArb = fc.integer({ min: 2, max: BOARD_SIZE }).chain((n) =>
    fc.array(fc.integer({ min: 1990, max: 1996 }), { minLength: n, maxLength: n })
      .map((values) => values.map((v, i) => show(`s${i}`, v))));
  // A deck, plus that deck shuffled onto a board with some slots left empty.
  const dealt = deckArb.chain((deck) => fc.record({
    deck: fc.constant(deck),
    board: fc.shuffledSubarray(deck, { minLength: deck.length, maxLength: deck.length }),
    holes: fc.array(fc.boolean(), { minLength: deck.length, maxLength: deck.length }),
  })).map(({ deck, board, holes }) => ({ deck, board: board.map((c, i) => (holes[i] ? null : c)) }));

  const pairs = (k) => (k < 2 ? 0 : (k * (k - 1)) / 2);

  it('judges every pair of placed cards exactly once', () => {
    fc.assert(fc.property(dealt, ({ deck, board }) => {
      const r = scoreBoard(board, deck);
      expect(r.comparisons).toBe(pairs(board.filter(Boolean).length));
      expect(r.concordant + r.inversions).toBe(r.comparisons);
      expect(r.score).toBe(r.concordant);
    }));
  });

  it('calls the true order perfect, and only a full board can be perfect', () => {
    fc.assert(fc.property(dealt, ({ deck, board }) => {
      const truth = scoreBoard(trueOrder(deck), deck);
      expect(truth).toMatchObject({ perfect: true, inversions: 0, score: pairs(deck.length) });
      if (scoreBoard(board, deck).perfect) expect(board.every(Boolean)).toBe(true);
    }));
  });

  it('never docks a board for swapping two cards of equal value', () => {
    fc.assert(fc.property(dealt, fc.nat(), fc.nat(), ({ deck, board }, x, y) => {
      const i = x % board.length;
      const j = y % board.length;
      if (!board[i] || !board[j] || board[i].value !== board[j].value) return;
      const swapped = [...board];
      [swapped[i], swapped[j]] = [swapped[j], swapped[i]];
      expect(scoreBoard(swapped, deck).score).toBe(scoreBoard(board, deck).score);
    }));
  });

  it('scores the exact reverse of a tie-free deck zero', () => {
    fc.assert(fc.property(deckArb, (deck) => {
      const distinct = deck.map((c, i) => ({ ...c, value: i }));
      expect(scoreBoard([...trueOrder(distinct)].reverse(), distinct).score).toBe(0);
    }));
  });

  it('explains the same score it awards: the conflicts add up to twice the inversions', () => {
    fc.assert(fc.property(dealt, ({ deck, board }) => {
      // The key passed explicitly: with none, explainBoard blanks its totals on
      // purpose (an unscored round), where scoreBoard falls back to trueOrder.
      const truth = trueOrder(deck);
      const scored = scoreBoard(board, deck, truth);
      const explained = explainBoard(board, deck, truth);
      expect(explained).toMatchObject({ score: scored.score, inversions: scored.inversions });
      expect(explained.slots.reduce((sum, s) => sum + s.conflicts, 0)).toBe(2 * scored.inversions);
    }));
  });

  it('reads a board the same whichever shape RTDB hands it back in', () => {
    const card = fc.integer({ min: 0, max: 99 }).map((n) => show(`c${n}`, n));
    fc.assert(fc.property(fc.array(fc.option(card, { nil: null }), { maxLength: BOARD_SIZE + 3 }), (slots) => {
      const expected = Array.from({ length: BOARD_SIZE }, (_, i) => slots[i] ?? null);
      const sparse = new Array(slots.length);
      slots.forEach((c, i) => { if (c) sparse[i] = c; });
      const keyed = Object.fromEntries(slots.flatMap((c, i) => (c ? [[String(i), c]] : [])));
      expect(normalizeBoard(slots)).toEqual(expected);
      expect(normalizeBoard(sparse)).toEqual(expected);
      expect(normalizeBoard(keyed)).toEqual(expected);
    }));
  });
});
