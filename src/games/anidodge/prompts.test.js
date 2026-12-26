import { describe, expect, it } from 'vitest';
import { answersFor, buildIndex, promptText } from './answers';
import { MAX_DEPTH, PICKS, canDeal, dealRung, narrowings, needFor, offerRungs, rungId } from './prompts';
import { PLAYERS } from './testTable';

const index = buildIndex(PLAYERS);

// A seeded rng, so a failure replays.
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

describe('the ladder', () => {
  it('opens on a root and narrows a part a round, always leaving room to dodge', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const rng = seeded(seed);
      let rung = dealRung(index, null, { alive: 3, rng });
      expect(rung.parts).toEqual([]);
      let size = answersFor(index, rung).size;
      for (let round = 0; round < 8; round += 1) {
        const next = dealRung(index, rung, { alive: 3, rng });
        expect(next).not.toBeNull();
        const n = answersFor(index, next).size;
        expect(n).toBeGreaterThanOrEqual(needFor(3));
        expect(promptText(next)).not.toMatch(/undefined|null/);
        if (next.ladder === rung.ladder) {
          // Same ladder: strictly narrower, one rung down.
          expect(next.depth).toBe(rung.depth + 1);
          expect(n).toBeLessThan(size);
        } else {
          // A fresh ladder starts below its root, so the game never slackens to "any".
          expect(next.depth).toBe(1);
        }
        rung = next;
        size = n;
      }
    }
  });

  it('never narrows past MAX_DEPTH', () => {
    let rung = { of: 'shows', parts: [], text: null, ladder: 0, depth: MAX_DEPTH };
    expect(narrowings(index, rung, 1)).toEqual([]);
    rung = { ...rung, depth: 0 };
    expect(narrowings(index, rung, 1).length).toBeGreaterThan(0);
  });

  it('asks for more answers as more dodgers stand', () => {
    expect(needFor(2)).toBeLessThan(needFor(8));
    const root = { of: 'shows', parts: [], text: null, ladder: 0, depth: 0 };
    const roomy = narrowings(index, root, needFor(8));
    expect(roomy.every((n) => n.count >= needFor(8))).toBe(true);
  });

  it('offers the judge up to three different rungs, of different kinds where it can', () => {
    const first = offerRungs(index, null, { alive: 3, rng: seeded(3) });
    expect(first.map((r) => r.of).sort()).toEqual(['characters', 'shows']);
    const later = offerRungs(index, first[0], { alive: 3, rng: seeded(3) });
    expect(later.length).toBe(PICKS);
    expect(new Set(later.map(rungId)).size).toBe(PICKS);
    expect(new Set(later.map((r) => r.parts.at(-1).t)).size).toBe(PICKS);
  });

  it('goes from a genre to one show of it, which takes the genre’s place', () => {
    const genre = { of: 'characters', parts: [{ t: 'genre', k: 'action', l: 'Action' }], text: null, ladder: 0, depth: 1 };
    const casts = narrowings(index, genre, 4).filter((n) => n.rung.parts.at(-1).t === 'cast');
    expect(casts.length).toBeGreaterThan(0);
    for (const n of casts) {
      expect(n.rung.parts.map((p) => p.t)).toEqual(['cast']);
      expect(index.shows.get(n.rung.parts[0].k).genres.has('action')).toBe(true);
      expect(answersFor(index, n.rung).size).toBe(n.count);
    }
  });

  it('asks for the studio or the source in one ladder, never both', () => {
    const studio = { of: 'shows', parts: [{ t: 'studio', k: 'studio alpha', l: 'Studio Alpha' }], text: null, ladder: 0, depth: 1 };
    const next = narrowings(index, studio, 1).map((n) => n.rung.parts.at(-1).t);
    expect(next.length).toBeGreaterThan(0);
    expect(next).not.toContain('source');
  });

  it('can deal from a table with lists, and not from an empty one', () => {
    expect(canDeal(index, 3)).toBe(true);
    expect(canDeal(buildIndex([{ id: 'x', name: 'X', animeList: [] }]), 3)).toBe(false);
  });
});
