import { describe, expect, it } from 'vitest';
import {
  CHECK_TOP, SCORE_RANGE, answerCheck, answerPick, askAgain, bringBack, chooseCards, leaveOut, moveToPile,
  nextStep, orderPile, picksLeft, resultBlocks, scoresFor, trimLove,
} from './duel';
import { newList, normalizeList, placedIds } from './tiers';

// A small seeded generator, so a failure is the same failure next time.
const rngOf = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const shuffled = (list, rng) => list.map((v) => [rng(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);

const cardsOf = (ids) => ids.map((id) => ({ id, title: id, subtitle: '' }));
const names = (n) => Array.from({ length: n }, (_, i) => `c${String(i).padStart(3, '0')}`);
const fresh = (items = 'shows') => newList({ format: 'duel', axis: { id: 'best', items } });
// All in one pile, none asked about.
const loved = (ids) => ids.reduce((l, id) => moveToPile(l, id, 0), fresh());

const answer = (list, step, id) => (step.step === 'pick' ? answerPick : answerCheck)(list, id);

// Someone whose true order is c000, c001, ... answering until there is nothing
// left to ask; `wrong` is how often they tap the other one.
function play(list, cards, { rng = () => 1, wrong = 0, checks = true } = {}) {
  let taps = 0;
  for (;;) {
    const step = nextStep(list, cards);
    if (step.step === 'result' || (step.step === 'check' && !checks)) return { list, taps };
    if (++taps > 5000) throw new Error('never ends');
    const [best, worst] = [...step.pair].sort();
    list = answer(list, step, rng() < wrong ? worst : best);
  }
}

describe('putting a pile in order', () => {
  it('finds the exact order for someone who never mis-taps', () => {
    for (let n = 1; n <= 40; n++) {
      const start = shuffled(names(n), rngOf(n));
      const { list } = play(loved(start), cardsOf(start));
      expect(list.rows[0].cards).toEqual(names(n));
    }
  });

  it('never takes more picks than it says are left', () => {
    const start = shuffled(names(30), rngOf(7));
    let list = loved(start);
    for (let step = nextStep(list, cardsOf(start)); step.step === 'pick'; step = nextStep(list, cardsOf(start))) {
      list = answerPick(list, [...step.pair].sort()[0]);
      expect(picksLeft(list, 0)).toBeLessThan(step.left);
    }
    expect(picksLeft(list, 0)).toBe(0);
  });

  it('carries on from the same question after being saved and read back', () => {
    const start = shuffled(names(12), rngOf(3));
    let list = loved(start);
    for (let i = 0; i < 60; i++) {
      const back = normalizeList(JSON.parse(JSON.stringify(list)));
      const step = nextStep(list, cardsOf(start));
      expect(nextStep(back, cardsOf(start))).toEqual(step);
      if (step.step === 'result') return;
      list = answer(back, step, [...step.pair].sort()[0]);
    }
    throw new Error('never ends');
  });

  it('puts a card that is too close to call right under the other, and leaves the pair alone', () => {
    let list = loved(['a', 'b']);
    list = answerPick(list, null);
    expect(list.rows[0].cards).toEqual(['a', 'b']);
    expect(nextStep(list, cardsOf(['a', 'b'])).step).toBe('result');
  });

  it('ignores a tap on a card that is not in the question', () => {
    const list = loved(['a', 'b', 'c']);
    expect(answerPick(list, 'zz')).toBe(list);
    expect(answerCheck(list, 'a')).toBe(list);
  });
});

describe('double-checking the top', () => {
  const settled = (ids) => ({ ...loved(ids), rows: loved(ids).rows.map((r) => ({ ...r, ordered: r.cards.length })) });

  it('swaps two only when they disagree with the order twice', () => {
    const cards = cardsOf(['b', 'a']);
    const once = answerCheck(settled(['b', 'a']), 'a');
    expect(once.rows[0].cards).toEqual(['b', 'a']);
    expect(nextStep(once, cards)).toMatchObject({ step: 'check', again: true });
    expect(answerCheck(once, 'a').rows[0].cards).toEqual(['a', 'b']);
    expect(answerCheck(once, 'b').rows[0].cards).toEqual(['b', 'a']);
  });

  it('only asks about the top few, once each when they agree', () => {
    const { taps } = play(settled(names(20)), cardsOf(names(20)));
    expect(taps).toBe(CHECK_TOP - 1);
  });

  it('ends even for someone who taps at random', () => {
    for (let seed = 0; seed < 200; seed++) {
      play(loved(names(12)), cardsOf(names(12)), { rng: rngOf(seed), wrong: 0.5 });
    }
  });

  // The reason the checks exist. Off by = how far the true top five sit from
  // their places, over many people who mis-tap one time in twenty.
  it('brings the top five closer to the truth when some taps are wrong', () => {
    const off = (checks) => {
      let total = 0;
      for (let seed = 0; seed < 400; seed++) {
        const start = shuffled(names(15), rngOf(seed));
        const { list } = play(loved(start), cardsOf(start), { rng: rngOf(seed + 9000), wrong: 0.05, checks });
        names(5).forEach((id, i) => { total += Math.abs(list.rows[0].cards.indexOf(id) - i); });
      }
      return total / 400;
    };
    expect(off(true)).toBeLessThan(off(false) * 0.9);
  });
});

describe('piles', () => {
  const cards = cardsOf(['a', 'b', 'c', 'd']);

  it('asks about every card once, then Love, and leaves the other piles alone', () => {
    let list = fresh();
    for (const row of [0, 1, 1, 0]) {
      const step = nextStep(list, cards);
      expect(step.step).toBe('pile');
      list = moveToPile(list, step.card, row);
    }
    expect(nextStep(list, cards)).toMatchObject({ step: 'pick', row: 0 });
    list = play(list, cards).list;
    expect(resultBlocks(list).at(-1)).toMatchObject({ pile: 1, ids: ['b', 'c'] });
    expect(nextStep(orderPile(list, 1), cards)).toMatchObject({ step: 'pick', row: 1 });
  });

  it('asks about a show added since, and keeps the order already given', () => {
    const { list } = play(loved(['a', 'b']), cardsOf(['a', 'b']));
    const more = cardsOf(['a', 'b', 'c']);
    expect(nextStep(list, more)).toMatchObject({ step: 'pile', card: 'c' });
    expect(play(moveToPile(list, 'c', 0), more).list.rows[0].cards).toEqual(['a', 'b', 'c']);
  });

  it('starts a half-finished search over when a card above it leaves', () => {
    const ids = names(9);
    let list = play(loved(ids.slice(0, 8)), cardsOf(ids.slice(0, 8))).list;
    list = moveToPile(list, ids[8], 0);
    list = answerPick(list, nextStep(list, cardsOf(ids)).pair.find((id) => id !== ids[8]));
    expect(list.seek).not.toBe(null);
    list = leaveOut(list, ids[0]);
    expect(list.seek).toBe(null);
    expect(play(list, cardsOf(ids)).list.rows[0].cards).toEqual(ids.slice(1));
  });

  it('asks again, leaves out and brings back', () => {
    let { list } = play(loved(['c', 'a', 'b']), cardsOf(['a', 'b', 'c']));
    list = askAgain(list, 'a');
    expect(nextStep(list, cardsOf(['a', 'b', 'c']))).toMatchObject({ step: 'pick', row: 0 });
    expect(play(list, cardsOf(['a', 'b', 'c'])).list.rows[0].cards).toEqual(['a', 'b', 'c']);
    list = leaveOut(list, 'b');
    expect(placedIds(list)).not.toContain('b');
    expect(nextStep(bringBack(list, 'b'), cardsOf(['a', 'b', 'c']))).toMatchObject({ step: 'pile', card: 'b' });
  });

  it('narrows Love down, keeping picks already made', () => {
    const { list } = play(loved(['a', 'b', 'c', 'd']), cards);
    const next = trimLove(list, ['d', 'b']);
    expect(next.rows[0]).toMatchObject({ cards: ['b', 'd'], ordered: 2 });
    expect(next.rows[1].cards).toEqual(['a', 'c']);
  });

  it('starts characters by choosing them, and asks only about those', () => {
    let list = fresh('characters');
    expect(nextStep(list, cards).step).toBe('choose');
    expect(chooseCards(list, ['a'])).toBe(list);
    list = chooseCards(list, ['b', 'd']);
    expect(nextStep(list, cards)).toMatchObject({ step: 'pile', card: 'b', left: 2 });
    list = moveToPile(moveToPile(list, 'b', 0), 'd', 0);
    expect(placedIds(chooseCards(list, ['a', 'd']))).toEqual(['d']);
  });
});

describe('scores', () => {
  const inOrder = (sizes) => {
    let n = 0;
    return normalizeList({
      format: 'duel',
      rows: sizes.map((size) => ({ cards: Array.from({ length: size }, () => `x${n++}`), ordered: size })),
    });
  };

  it('start at 10, only go down, and stay inside each pile’s range', () => {
    for (const sizes of [[1, 1, 1, 1], [10, 20, 20, 10], [60, 3, 0, 2]]) {
      const list = inOrder(sizes);
      const scores = scoresFor(list);
      const all = placedIds(list).map((id) => scores[id]);
      expect(all[0]).toBe(10);
      expect([...all].sort((a, b) => b - a)).toEqual(all);
      list.rows.forEach((row, r) => row.cards.forEach((id) => {
        expect(scores[id]).toBeLessThanOrEqual(SCORE_RANGE[r][0]);
        expect(scores[id]).toBeGreaterThanOrEqual(SCORE_RANGE[r][1]);
      }));
    }
  });

  it('number every card in turn under whole-number headings', () => {
    const blocks = resultBlocks(inOrder([10, 5, 0, 1]));
    expect(blocks.map((b) => b.heading)).toEqual(['10', '9', '8', '7', '4']);
    expect(blocks.flatMap((b) => b.entries.map((e) => e.place))).toEqual(Array.from({ length: 16 }, (_, i) => i + 1));
  });
});
