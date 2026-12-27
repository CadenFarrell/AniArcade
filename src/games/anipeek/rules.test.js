import { describe, expect, it } from 'vitest';
import * as rules from './rules';

const { BUYABLE, FREE_TILES, HINT_COST, MAX_BID, MISS_COST, STEAL_POINTS, TILES } = rules;

const card = (key, name, extra = {}) => ({ key, name, series: 'Show', imageUrl: `https://img/${key}.jpg`, choices: [], hints: {}, ...extra });

// Three rounds' cards plus one spare.
const deal = {
  answerStyle: 'choice',
  hintsOn: true,
  rounds: 3,
  cards: [
    card('levi ackerman', 'Levi Ackerman', { open: [0, 17, 34], hints: { studio: 'WIT Studio', year: '2013' } }),
    card('spike spiegel', 'Spike Spiegel'),
    card('rem', 'Rem'),
    card('frieren', 'Frieren'),
  ],
};

const ids = ['a', 'b', 'c'];
const apply = (g, { patch }) => ({ ...g, ...patch });
const start = () => rules.startGame(ids, deal);

// Bid `a` n, everyone else passes: the shortest road to a peek.
function peekFor(n, game = start()) {
  let g = apply(game, rules.placeBid(game, game.turnId, n, ids));
  while (g.phase === 'bidding') g = apply(g, rules.pass(g, g.turnId, ids));
  return g;
}

describe('bidding', () => {
  it('opens with the first seat, who cannot pass', () => {
    const g = start();
    expect(g.turnId).toBe('a');
    expect(rules.pass(g, 'a', ids).patch).toEqual({});
  });

  it('only takes a bid from the player whose turn it is, inside the range', () => {
    const g = start();
    expect(rules.placeBid(g, 'b', 5, ids).patch).toEqual({});
    expect(rules.placeBid(g, 'a', 0, ids).patch).toEqual({});
    expect(rules.placeBid(g, 'a', MAX_BID + 1, ids).patch).toEqual({});
    expect(rules.placeBid(g, 'a', 2.5, ids).patch).toEqual({});
    expect(apply(g, rules.placeBid(g, 'a', MAX_BID, ids)).bid).toEqual({ by: 'a', n: MAX_BID });
  });

  it('makes every later bid go lower, and hands the turn round the table', () => {
    let g = apply(start(), rules.placeBid(start(), 'a', 8, ids));
    expect(g.turnId).toBe('b');
    expect(rules.placeBid(g, 'b', 8, ids).patch).toEqual({});
    g = apply(g, rules.placeBid(g, 'b', 6, ids));
    expect(g.turnId).toBe('c');
    g = apply(g, rules.pass(g, 'c', ids));
    // Back to the opener, who was outbid and may go lower still.
    expect(g.turnId).toBe('a');
    g = apply(g, rules.placeBid(g, 'a', 5, ids));
    // c passed and sits out; b is next.
    expect(g.turnId).toBe('b');
    g = apply(g, rules.pass(g, 'b', ids));
    expect(g.phase).toBe('peeking');
    expect(g.bid).toEqual({ by: 'a', n: 5 });
  });

  it('closes at once on a bid of one — nobody can go lower', () => {
    const g = apply(start(), rules.placeBid(start(), 'a', 1, ids));
    expect(g.phase).toBe('peeking');
  });
});

describe('peeking', () => {
  it('spends the bid on tiles, then moves to the answer', () => {
    let g = peekFor(2);
    expect(rules.budgetLeft(g)).toBe(2);
    expect(rules.uncoverTile(g, deal, 'b', 1).patch).toEqual({}); // not the bidder
    g = apply(g, rules.uncoverTile(g, deal, 'a', 5));
    expect(rules.uncoverTile(g, deal, 'a', 5).patch).toEqual({}); // already open
    expect(rules.uncoverTile(g, deal, 'a', TILES).patch).toEqual({});
    expect(rules.uncoverTile(g, deal, 'a', 17).patch).toEqual({}); // started open, so never sold
    g = apply(g, rules.uncoverTile(g, deal, 'a', 6));
    expect(g.uncovered).toEqual([5, 6]);
    expect(g.phase).toBe('answering');
  });

  it('sells a hint for HINT_COST tiles, once, only when the card has one', () => {
    let g = peekFor(HINT_COST + 1);
    expect(rules.takeHint(g, deal, 'a', 'format').patch).toEqual({}); // not on this card
    g = apply(g, rules.takeHint(g, deal, 'a', 'studio'));
    expect(g.hintsTaken).toEqual(['studio']);
    expect(rules.budgetLeft(g)).toBe(1);
    expect(rules.takeHint(g, deal, 'a', 'studio').patch).toEqual({});
    // One tile left is not enough for the year.
    expect(rules.takeHint(g, deal, 'a', 'year').patch).toEqual({});
  });

  it('scales the hint cost and the steal with the board, and sells only covered tiles', () => {
    // Tuned at 2 and 3 on the 16-tile board; 4 and 7 on 5×7.
    expect(TILES).toBe(rules.COLS * rules.ROWS);
    expect(HINT_COST).toBe(Math.round((2 * TILES) / 16));
    expect(STEAL_POINTS).toBe(Math.round((3 * TILES) / 16));
    expect(BUYABLE).toBe(TILES - FREE_TILES);
    expect(MAX_BID).toBe(BUYABLE - 1);
    expect(rules.pointsFor(MAX_BID)).toBe(1);
  });

  it('refuses hints when the deal has them switched off', () => {
    const off = { ...deal, hintsOn: false };
    expect(rules.takeHint(peekFor(5), off, 'a', 'studio').patch).toEqual({});
  });

  it('lets the bidder stop early', () => {
    const g = apply(peekFor(6), rules.nameNow(peekFor(6), 'a'));
    expect(g.phase).toBe('answering');
  });
});

describe('answering and scoring', () => {
  it('pays BUYABLE minus the bid for a right name, however many tiles were left', () => {
    const g = peekFor(4);
    const done = apply(g, rules.submitAnswer(g, deal, 'a', 'Levi Ackerman', ids));
    expect(done.phase).toBe('revealed');
    expect(done.scores).toEqual({ a: BUYABLE - 4, b: 0, c: 0 });
    expect(done.result).toMatchObject({ by: 'a', correct: true, points: BUYABLE - 4, steal: null });
  });

  it('accepts the name with its words in either order, and without diacritics', () => {
    const g = peekFor(4);
    expect(rules.names(rules.currentCard(g, deal), 'ackerman levi')).toBe(true);
    expect(rules.names({ key: 'frieren', name: 'Frīeren' }, 'Frieren')).toBe(true);
    expect(rules.names(rules.currentCard(g, deal), 'Levi')).toBe(false);
  });

  it('charges the bidder for a multiple-choice miss or pass, and pays nobody else for it', () => {
    const g = peekFor(4);
    const miss = apply(g, rules.submitAnswer(g, deal, 'a', 'Eren', ids));
    expect(miss.phase).toBe('stealing');
    expect(miss.scores).toEqual({ a: -MISS_COST, b: 0, c: 0 });
    expect(miss.result.points).toBe(-MISS_COST);
    const blank = apply(g, rules.submitAnswer(g, deal, 'a', '', ids));
    expect(blank.result.correct).toBe(false);
    expect(blank.scores).toEqual({ a: -MISS_COST, b: 0, c: 0 });
  });

  it('charges a typed miss nothing — a blind typed guess is almost never right', () => {
    const typed = { ...deal, answerStyle: 'typed' };
    const g = peekFor(4);
    const miss = apply(g, rules.submitAnswer(g, typed, 'a', 'Eren', ids));
    expect(miss.scores).toEqual({ a: 0, b: 0, c: 0 });
    expect(miss.result.points).toBe(0);
  });

  it('makes a blind 1-tile bid in multiple choice lose ground on average', () => {
    // Below zero on its own: no opponent is paid for the miss any more, so
    // there is nothing else to make the blind bid a bad one.
    const p = 1 / rules.CHOICES;
    expect(p * rules.pointsFor(1) - (1 - p) * MISS_COST).toBeLessThan(0);
  });

  it('only takes the answer from the bidder', () => {
    expect(rules.submitAnswer(peekFor(4), deal, 'b', 'Levi Ackerman', ids).patch).toEqual({});
  });
});

describe('the steal', () => {
  // Plays [player, n] bids and [player] passes, then a miss by whoever holds the bid.
  function missAfter(moves, activeIds = ids) {
    let g = start();
    for (const [id, n] of moves) g = apply(g, n ? rules.placeBid(g, id, n, ids) : rules.pass(g, id, ids));
    expect(g.phase).toBe('peeking');
    return apply(g, rules.submitAnswer(g, deal, g.bid.by, 'Eren', activeIds));
  }

  it('goes to the last other player to bid or pass', () => {
    expect(missAfter([['a', 9], ['b'], ['c']]).stealerId).toBe('c');
    // b was outbid by a, then dropped out last.
    expect(missAfter([['a', 9], ['b', 7], ['c'], ['a', 5], ['b']]).stealerId).toBe('b');
    // A bid of 1 closes the bidding with nobody passing after it.
    expect(missAfter([['a', 9], ['b', 1]]).stealerId).toBe('a');
    expect(missAfter([['a', 9], ['b'], ['c', 1]]).stealerId).toBe('b');
  });

  it('goes to the next seat here when nobody else acted, or the rival has left', () => {
    expect(missAfter([['a', 1]]).stealerId).toBe('b');
    expect(missAfter([['a', 1]], ['a', 'c']).stealerId).toBe('c');
    expect(missAfter([['a', 9], ['b'], ['c']], ['a', 'b']).stealerId).toBe('b');
  });

  it('reveals at once when there is nobody left to steal', () => {
    expect(missAfter([['a', 1]], ['a'])).toMatchObject({ phase: 'revealed', stealerId: null });
  });

  it('pays a right steal, and charges nothing for a wrong or blank one', () => {
    const g = missAfter([['a', 9], ['b'], ['c']]);
    expect(rules.submitSteal(g, deal, 'b', 'Levi Ackerman').patch).toEqual({}); // not theirs
    const right = apply(g, rules.submitSteal(g, deal, 'c', 'Ackerman Levi'));
    expect(right).toMatchObject({ phase: 'revealed', scores: { a: -MISS_COST, b: 0, c: STEAL_POINTS } });
    expect(right.result).toMatchObject({ by: 'a', correct: false, steal: { by: 'c', correct: true, points: STEAL_POINTS } });
    for (const text of ['Mikasa', '']) {
      const wrong = apply(g, rules.submitSteal(g, deal, 'c', text));
      expect(wrong.phase).toBe('revealed');
      expect(wrong.scores).toEqual({ a: -MISS_COST, b: 0, c: 0 });
    }
  });

  it('never opens after a right answer, and is cleared for the next round', () => {
    const g = peekFor(4);
    expect(apply(g, rules.submitAnswer(g, deal, 'a', 'Levi Ackerman', ids)).stealerId).toBeNull();
    let m = missAfter([['a', 9], ['b'], ['c']]);
    m = apply(m, rules.submitSteal(m, deal, 'c', 'Levi Ackerman'));
    const next = apply(m, rules.nextRound(m, ids));
    expect(next).toMatchObject({ rival: null, lastActor: null, stealerId: null });
    expect(next.log[0].steal).toEqual({ by: 'c', correct: true });
  });

  it('ends with no steal when the stealer leaves, and goes on when the bidder does', () => {
    const g = missAfter([['a', 9], ['b'], ['c']]);
    expect(rules.settleIfComplete(g, ['b', 'c']).patch).toEqual({});
    const settled = apply(g, rules.settleIfComplete(g, ['a', 'b']));
    expect(settled.phase).toBe('revealed');
    expect(settled.result).toMatchObject({ steal: null, void: null });
  });

  it('survives the room: the phase, the rival and the steal all come back', () => {
    const g = missAfter([['a', 9], ['b'], ['c']]);
    expect(rules.normalizeGame(g)).toEqual(g);
    const done = apply(g, rules.submitSteal(g, deal, 'c', 'Levi Ackerman'));
    expect(rules.normalizeGame(done)).toEqual(done);
    const next = apply(done, rules.nextRound(done, ids));
    expect(rules.normalizeGame(next).log).toEqual(next.log);
  });
});

describe('rounds', () => {
  it('rotates the opener and moves to the next card', () => {
    let g = peekFor(4);
    g = apply(g, rules.submitAnswer(g, deal, 'a', 'Levi Ackerman', ids));
    g = apply(g, rules.nextRound(g, ids));
    expect(g).toMatchObject({ round: 1, cardIndex: 1, phase: 'bidding', turnId: 'b', bid: null, uncovered: [] });
  });

  it('skips the opener who is not here', () => {
    let g = apply(peekFor(4), rules.submitAnswer(peekFor(4), deal, 'a', 'Levi Ackerman', ids));
    g = apply(g, rules.nextRound(g, ['a', 'c']));
    expect(g.turnId).toBe('c');
  });

  it('finishes after the last round', () => {
    let g = start();
    for (let r = 0; r < deal.rounds; r++) {
      g = peekFor(4, g);
      g = apply(g, rules.submitAnswer(g, deal, g.bid.by, '', ids));
      g = apply(g, rules.submitSteal(g, deal, g.stealerId, ''));
      g = apply(g, rules.nextRound(g, ids));
    }
    expect(g.phase).toBe('finished');
  });
});

describe('a portrait that will not load', () => {
  it('swaps in the spare and starts the bidding over', () => {
    const bidding = apply(start(), rules.placeBid(start(), 'a', 6, ids));
    const g = apply(bidding, rules.skipCard(bidding, deal, ids));
    expect(g).toMatchObject({ cardIndex: 3, nextSpare: 4, bid: null, turnId: 'a', phase: 'bidding' });
  });

  it('is refused once a tile is open', () => {
    const g = apply(peekFor(4), rules.uncoverTile(peekFor(4), deal, 'a', 1));
    expect(rules.skipCard(g, deal, ids).patch).toEqual({});
  });

  it('voids the round when no spare is left', () => {
    let g = start();
    g = apply(g, rules.skipCard(g, deal, ids));
    g = apply(g, rules.skipCard(g, deal, ids));
    expect(g.phase).toBe('revealed');
    expect(g.result.void).toBe('broken');
    expect(g.scores).toEqual({ a: 0, b: 0, c: 0 });
  });
});

describe('departures', () => {
  it('passes for a bidder whose turn it is and who has gone', () => {
    const g = apply(start(), rules.placeBid(start(), 'a', 8, ids));
    const settled = apply(g, rules.settleIfComplete(g, ['a', 'c']));
    expect(settled.passed.b).toBe(true);
    expect(settled.turnId).toBe('c');
  });

  it('moves the opening turn on when the opener has gone before bidding', () => {
    const settled = apply(start(), rules.settleIfComplete(start(), ['b', 'c']));
    expect(settled.turnId).toBe('b');
    expect(settled.bid).toBeNull();
  });

  it('voids the round when the bidder leaves mid-peek', () => {
    const g = peekFor(4);
    const settled = apply(g, rules.settleIfComplete(g, ['b', 'c']));
    expect(settled.phase).toBe('revealed');
    expect(settled.result).toMatchObject({ by: 'a', void: 'left', points: 0 });
  });

  it('does nothing while everyone it is waiting on is here', () => {
    expect(rules.settleIfComplete(peekFor(4), ids).patch).toEqual({});
  });
});

describe('repair', () => {
  it('rebuilds what Realtime Database drops', () => {
    const raw = {
      order: { 0: 'a', 1: 'b' },
      scores: { a: '4' },
      phase: 'peeking',
      bid: { by: 'a', n: 5 },
      uncovered: [3, , 7], // eslint-disable-line no-sparse-arrays
      round: 1,
    };
    const g = rules.normalizeGame(raw);
    expect(g.order).toEqual(['a', 'b']);
    expect(g.scores).toEqual({ a: 4 });
    expect(g.uncovered).toEqual([3, 7]);
    expect(g.hintsTaken).toEqual([]);
    expect(g.passed).toEqual({});
    expect(g.result).toBeNull();
  });

  it('keeps every card at its own index', () => {
    const d = rules.normalizeDeal({ rounds: 2, cards: { 0: card('x', 'X'), 1: { name: 'broken' }, 2: card('y', 'Y') } });
    expect(d.cards).toHaveLength(3);
    expect(d.cards[1]).toBeNull();
    expect(d.cards[2].key).toBe('y');
    expect(d.cards[2].open).toEqual([]);
    expect(rules.normalizeDeal(deal).cards[0].open).toEqual([0, 17, 34]);
  });
});

describe('the game log and its awards', () => {
  const players = [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Ben' }, { id: 'c', name: 'Cat' }];

  it('logs each revealed round on the way to the next, the last one included', () => {
    let g = peekFor(4);
    g = apply(g, rules.uncoverTile(g, deal, 'a', 3));
    g = apply(g, rules.submitAnswer(g, deal, 'a', 'Levi Ackerman', ids));
    g = apply(g, rules.nextRound(g, ids));
    expect(g.log).toEqual([{ card: 0, by: 'a', bid: 4, tiles: 1, hints: 0, correct: true, points: BUYABLE - 4, void: null, passed: ['b', 'c'] }]);
    expect(rules.normalizeGame({ ...g, log: { 0: g.log[0] } }).log).toEqual(g.log);
  });

  const titles = (log) => Object.fromEntries(rules.peekAwards(log, players, { nameOf: (i) => ['Levi', 'Rem'][i] ?? '' })
    .map((x) => [x.title, [x.player.id, x.detail]]));

  it('names the eagle eye, the big payday, the leftovers and the clue collector, and drops a tie', () => {
    const log = [
      { card: 0, by: 'a', bid: 6, tiles: 2, hints: 1, correct: true, points: 29 },
      { card: 1, by: 'b', bid: 3, tiles: 3, hints: 0, correct: true, points: 32 },
      { card: 0, by: 'c', bid: 20, tiles: 1, hints: 2, correct: true, points: 15 },
    ];
    const t = titles(log);
    expect(t['Eagle eye']).toEqual(['b', 'Named Rem from 3 tiles']);
    expect(t['Big payday']).toBeUndefined(); // the eagle eye's own round
    expect(t.Leftovers).toEqual(['c', `Named Levi with ${20 - 1 - 2 * rules.HINT_COST} of their bid to spare`]);
    expect(t['Clue collector']).toEqual(['c', 'Bought 2 hints, then named Levi']);
    expect(titles([log[0], { ...log[1], points: 20 }])['Big payday']).toEqual(['a', '29 points for Levi']);
    expect(rules.peekAwards([log[1], { ...log[1], by: 'a' }], players).map((x) => x.title)).not.toContain('Eagle eye');
  });

  it('roasts the overconfident, seeing things, the staring contest, the window shopper and cold feet', () => {
    const log = [
      { card: 0, by: 'a', bid: 9, tiles: 12, hints: 0, correct: false, passed: ['c'], steal: { by: 'c', correct: true } },
      { card: 1, by: 'b', bid: 3, tiles: 3, hints: 0, correct: false, text: 'Eren', passed: ['c'], steal: { by: 'c', correct: true } },
      { card: 0, by: 'b', bid: 14, tiles: 4, hints: 2, correct: false, passed: ['c'], steal: { by: 'a', correct: false } },
    ];
    const t = titles(log);
    expect(t.Overconfident).toEqual(['b', 'Bid 3 on Rem and missed']);
    expect(t['Seeing things']).toEqual(['b', 'Said “Eren”, but it was Rem']);
    expect(t['Staring contest']).toEqual(['a', 'Uncovered 12 tiles and still missed Levi']);
    expect(t['Window shopper']).toEqual(['b', 'Bought 2 hints and still missed Levi']);
    expect(t['Cold feet']).toEqual(['c', 'Passed 3 times in the bidding']);
    expect(t.Vulture).toEqual(['c', `Stole ${2 * STEAL_POINTS} points from other people’s misses`]);
  });
});
