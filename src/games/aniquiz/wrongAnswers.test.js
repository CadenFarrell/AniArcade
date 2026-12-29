// Where a multiple-choice clue's wrong answers come from, on the real pack: shows
// the table knows, or the answer is the one show anybody has seen. Also the looks
// corrected by hand in facts/overrides.json, since a full regeneration could only
// lose those silently.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { indexPack } from '../../shared/utils/facts';
import { FOLDS, buildContext, candidatesFor, dealBoard, enabledTopics, withChoices } from './clues';
import { DEFAULT_PREFS } from './prefs';

const { current } = JSON.parse(readFileSync('public/facts/index.json', 'utf8'));
const real = indexPack(JSON.parse(readFileSync(`public/facts/${current}`, 'utf8')));

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ranked = [...real.shows].sort(([, a], [, b]) => (a.popularityRank ?? 1e9) - (b.popularityRank ?? 1e9)).map(([k]) => k);
// Every 6th of the best-known shows: a believable shared list of 25.
const LIST = ranked.filter((_, i) => i % 6 === 0).slice(0, 25);
const topics = enabledTopics(DEFAULT_PREFS.topicsOff);

// By title, since the pack keys a few shows on another season's name.
const keyOfTitle = new Map([...real.shows].map(([k, v]) => [v.title, k]));
const showsOfOption = (clue, text) => {
  if (clue.kind === 'show') return [keyOfTitle.get(text)];
  const c = real.characters.get(FOLDS.character(text));
  return [...(c?.appearsIn ?? []), ...(c?.supportingIn ?? [])];
};
const named = (board) => [...board.categories.flatMap((c) => c.clues), board.final]
  .filter((c) => c && ['show', 'character'].includes(c.kind) && c.field !== 'lineSpeaker');

describe('wrong answers', () => {
  it('come from the table’s own shows all the way through a full board', () => {
    const list = new Set(LIST);
    let clues = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const board = dealBoard(real, LIST, { categories: 6, topics, rng: seeded(seed), lists: [LIST, LIST] });
      for (const clue of named(board)) {
        // "Which came first?" needs shows the answer clearly beats, and "who has pink
        // hair?" characters on record as looking otherwise: a list can run short.
        if (clue.compare || clue.look) continue;
        clues++;
        for (const o of clue.options) {
          expect(showsOfOption(clue, o).some((k) => list.has(k)), `${o} (${clue.id}, seed ${seed})`).toBe(true);
        }
      }
    }
    expect(clues).toBeGreaterThan(50);
  });

  it('spread their repeats evenly', () => {
    const ctx = buildContext(real, LIST, { lists: [LIST] });
    const cast = candidatesFor(ctx, topics.find((t) => t.id === 'squad'));
    const rng = seeded(3);
    for (const clue of cast) withChoices(ctx, clue, rng);
    const counts = [...ctx.shownOptions.get('show').values()];
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(2);
  });

  it('are shows the answer’s own watcher has seen, when the lists differ', () => {
    const mine = ranked.slice(0, 12);
    const theirs = ranked.slice(12, 40);
    const ctx = buildContext(real, [...mine, ...theirs], { lists: [mine, theirs] });
    const rng = seeded(5);
    const squad = candidatesFor(ctx, topics.find((t) => t.id === 'squad')).filter((c) => mine.includes(c.subject));
    expect(squad.length).toBeGreaterThan(3);
    for (const clue of squad) {
      for (const o of withChoices(ctx, clue, rng).options) expect(mine).toContain(keyOfTitle.get(o));
    }
  });

  it('try the rest of the lists, then well-known shows, when the pool is tiny', () => {
    const shared = ranked.slice(0, 2);
    const mine = [...shared, ranked[300]];
    const ctx = buildContext(real, shared, { lists: [mine, shared] });
    const clue = candidatesFor(ctx, topics.find((t) => t.id === 'squad'))[0];
    const options = withChoices(ctx, clue, seeded(1)).options.map((o) => keyOfTitle.get(o));
    expect(options).toContain(shared[0]);
    expect(options).toContain(shared[1]);
    expect(options).toContain(ranked[300]);
    const stranger = options.find((o) => !mine.includes(o));
    expect(ranked.indexOf(stranger)).toBeLessThan(200);
  });
});

describe('looks corrected by hand', () => {
  it.each([
    ['kanade tachibana', 'hair', ['white']],
    ['miyuki shirogane', 'hair', ['blonde']],
    ['wakana gojou', 'hair', ['black']],
    ['mukuro ikusaba', 'hair', ['black']],
    ['miyuki shirogane', 'eyes', ['blue']],
  ])('%s: %s', (key, trait, colours) => {
    expect(real.characters.get(key).looks[trait]).toEqual(colours);
  });
});
