import { describe, expect, it } from 'vitest';
import {
  cropFor, frameAwards, windowFraction, zoomStep, ZOOM_STEPS, RACE, SIMULTANEOUS, LIVES,
  awardSpoken, gradeGuess, resolveBuzz, scoreAnswer, scoreParts, SEASON_POINTS, selfReport, startRound, submitOnlineAnswer,
} from './rules';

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

describe('the season setting', () => {
  const players = [{ id: 'a' }, { id: 'b' }];
  const ids = ['a', 'b'];
  const q = { animeTitle: 'Attack on Titan', displayTitle: 'Shingeki no Kyojin', season: 3 };
  const buzzed = (seasonMode, mode = RACE) => ({ ...startRound(players, mode, { seasonMode }), phase: 'buzzed', buzzedBy: 'a' });

  it('off: grades the show and keeps no season', () => {
    expect(gradeGuess(startRound(players, RACE), q, 'aot', 1)).toEqual({ text: 'aot', correct: true });
  });

  it('bonus: the right season adds its points, a wrong one or none costs nothing', () => {
    const score = (season) => resolveBuzz(buzzed('bonus'), q, 'aot', players, 0, season).patch.scores.a;
    expect(score(3)).toBe(1 + SEASON_POINTS);
    expect(score(1)).toBe(1);
    expect(score(null)).toBe(1);
    expect(resolveBuzz(buzzed('bonus'), q, 'Naruto', players, 0, 3).patch.answers.a).not.toHaveProperty('bonus');
  });

  it('bonus: doubles with the last frame, and the parts add up to the score', () => {
    const last = { ...buzzed('bonus'), index: 4, finalIndex: 4 };
    expect(resolveBuzz(last, q, 'aot', players, 0, 3).patch.scores.a).toBe(2 * (1 + SEASON_POINTS));
    const answer = { correct: true, bonus: true, ms: 5000 };
    const { base, speed, season } = scoreParts(answer, 20000);
    expect(base + speed + season).toBe(scoreAnswer(answer, 20000));
  });

  it('required: a wrong season is a miss that locks the buzzer out, and is quoted with its season', () => {
    const { patch } = resolveBuzz(buzzed('required'), q, 'aot', players, 0, 1);
    expect(patch).toMatchObject({ phase: 'listening', lockedOut: ['a'] });
    const done = resolveBuzz({ ...buzzed('required'), lockedOut: ['b'] }, q, 'aot', players, 0, 1).patch;
    expect(done.log[0].miss).toEqual({ a: 'aot, season 1' });
    expect(resolveBuzz(buzzed('required'), q, 'aot', players, 0, 3).patch.scores.a).toBe(1);
  });

  it('required: costs a life in Last one standing', () => {
    let s = startRound(players, LIVES, { seasonMode: 'required', startingLives: 2 });
    s = { ...s, ...submitOnlineAnswer(s, q, 'a', 'aot', ids, 0, 3).patch };
    s = { ...s, ...submitOnlineAnswer(s, q, 'b', 'aot', ids, 0, 2).patch };
    expect(s.lives).toEqual({ a: 2, b: 1 });
  });

  it('grades a frame with no known season on the show alone', () => {
    const { patch } = resolveBuzz(buzzed('required'), { ...q, season: null }, 'aot', players, 0, 1);
    expect(patch.scores.a).toBe(1);
  });

  it('counts every season from six up as one button', () => {
    expect(gradeGuess({ seasonMode: 'required' }, { ...q, season: 8 }, 'aot', 6).correct).toBe(true);
  });

  it('pays the season out loud too', () => {
    expect(awardSpoken(buzzed('bonus'), true, { bonus: true }).patch.scores.a).toBe(1 + SEASON_POINTS);
    const aloud = selfReport(startRound(players, SIMULTANEOUS, { seasonMode: 'bonus' }), ids, ids, ['b', 'zed']);
    expect(aloud.patch.scores).toEqual({ a: 1, b: 1 + SEASON_POINTS });
  });
});
