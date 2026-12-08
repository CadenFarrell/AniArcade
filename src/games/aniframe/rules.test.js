import { describe, expect, it } from 'vitest';
import { cropFor, frameAwards, windowFraction, zoomStep, ZOOM_STEPS, RACE, SIMULTANEOUS, LIVES } from './rules';

describe('the zoom', () => {
  it('steps through the window and lands on the whole frame', () => {
    expect(zoomStep(null)).toBe(0);
    expect(zoomStep(0)).toBe(0);
    expect(zoomStep(0.29)).toBe(0);
    expect(zoomStep(0.3)).toBe(1);
    expect(zoomStep(0.6)).toBe(2);
    expect(zoomStep(0.95)).toBe(ZOOM_STEPS.length - 1);
    expect(ZOOM_STEPS.at(-1).scale).toBe(1);
  });

  it('reads the window off the same fields the rules time answers by', () => {
    const open = { phase: 'listening', windowStartAt: 1000, windowMs: 10000, deadlineAt: 11000 };
    expect(windowFraction({ phase: 'listening' }, 5000)).toBeNull();
    expect(windowFraction(open, 1000)).toBe(0);
    expect(windowFraction(open, 6000)).toBe(0.5);
    expect(windowFraction(open, 99999)).toBe(1);
    expect(windowFraction({ ...open, phase: 'revealed' }, 1000)).toBe(1);
  });

  it('holds still for everyone while a buzzer types', () => {
    const buzzed = { phase: 'buzzed', windowStartAt: 1000, windowMs: 10000, deadlineAt: 50000, pausedRemainingMs: 7000 };
    expect(windowFraction(buzzed, 2000)).toBeCloseTo(0.3);
    expect(windowFraction(buzzed, 40000)).toBeCloseTo(0.3);
  });

  it('crops about the focal point, falling back to the centre', () => {
    expect(cropFor(0, { x: 0.25, y: 0.7 })).toEqual({ scale: ZOOM_STEPS[0].scale, origin: '25% 70%' });
    expect(cropFor(99, null)).toEqual({ scale: 1, origin: '50% 50%' });
  });
});

describe('frameAwards', () => {
  const players = [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Ben' }, { id: 'c', name: 'Cy' }];
  const titles = ['Frieren', 'Mushishi', 'Trigun', 'Monster'];
  const opts = (extra = {}) => ({
    mode: SIMULTANEOUS, windowMs: 10000, titleOf: (i) => titles[i] ?? '', ownersOf: () => ['b'], ...extra,
  });
  const titlesOf = (awards) => awards.map((a) => a.title);

  it('names the tight-crop answers, a lone witness, a streak and the last frame', () => {
    const log = [
      { i: 0, got: { a: 1200 }, miss: { b: 'Naruto' } },
      { i: 1, got: { a: 2000, c: 9000 } },
      { i: 2, got: { a: 2500 }, miss: { b: 'Bleach' } },
      { i: 3, got: { c: 9500 }, blank: ['b'] },
    ];
    const awards = frameAwards(log, players, opts());
    const by = Object.fromEntries(awards.map((a) => [a.title, a]));
    expect(by['Pixel peeper'].player.id).toBe('a');
    expect(by['Pixel peeper'].detail).toMatch(/tightest crop/);
    expect(by['Freeze frame'].player.id).toBe('a');
    expect(by['Binge watcher'].detail).toBe('3 frames in a row');
    expect(by['Final cut'].player.id).toBe('c');
    expect(by['Needed the full picture'].player.id).toBe('c');
    expect(by['Wrong channel'].detail).toMatch(/Bleach/);
    expect(by['Watched it, apparently'].player.id).toBe('b');
    expect(titlesOf(awards)).toContain('Lone witness');
  });

  it('gives no lone witness in a race, and cuts the first one out in Lives', () => {
    const log = [{ i: 0, got: { a: 1000 } }, { i: 1, got: { a: 1000 } }];
    expect(titlesOf(frameAwards(log, players, opts({ mode: RACE })))).not.toContain('Lone witness');
    const lives = frameAwards(log, players, opts({ mode: LIVES, eliminatedAt: { b: 0, c: 1 } }));
    expect(lives.find((a) => a.title === 'Cut from the show')?.player.id).toBe('b');
  });

  it('drops an award on a tie, and reads an empty log as nothing', () => {
    const tied = [{ i: 0, got: { a: 1000, b: 1000 } }];
    expect(titlesOf(frameAwards(tied, players, opts()))).not.toContain('Pixel peeper');
    expect(frameAwards([], players, opts())).toEqual([]);
  });
});
