import { describe, it, expect } from 'vitest';
import { jobLayer, lastGreen, matrixOf } from './baseline.js';

const job = (name, conclusion = 'success') => ({ name, conclusion });
const browser = (...c) => c.map((x, i) => job(`sweep / browser ${i + 1}/3`, x));
const find = (runs, over = {}) => lastGreen({
  runs,
  jobsOf: async (r) => r.jobs,
  layer: 'browser',
  events: ['push', 'schedule'],
  usable: () => true,
  ...over,
});

describe('jobLayer', () => {
  it('reads the layer from the job names playtest.yml produces, and no others', () => {
    expect(['smoke', 'smoke 1/2', 'smoke (2)', 'sweep / local', 'sweep / online 2/2', 'sweep / plan', 'sweep', 'playtest browser 1/3'].map(jobLayer))
      .toEqual(['smoke', 'smoke', 'smoke', 'local', 'online', null, null, null]);
  });
});

describe('lastGreen', () => {
  it('needs every slice of the layer green, and finished', async () => {
    expect(await find([
      { event: 'push', head_sha: 'running', jobs: browser('success', null, 'success') },
      { event: 'push', head_sha: 'red', jobs: browser('success', 'failure', 'success') },
      { event: 'push', head_sha: 'green', jobs: browser('success', 'success', 'success') },
    ])).toBe('green');
  });

  it('needs both of the smoke suite’s machines', async () => {
    const smoke = (...c) => c.map((x, i) => job(`smoke ${i + 1}/2`, x));
    expect(await find([
      { event: 'push', head_sha: 'half', jobs: smoke('success', 'failure') },
      { event: 'push', head_sha: 'green', jobs: smoke('success', 'success') },
    ], { layer: 'smoke' })).toBe('green');
  });

  it('looks past a run that was replaced, or had nothing to play there', async () => {
    expect(await find([
      { event: 'push', head_sha: 'replaced', jobs: [job('smoke'), job('sweep', 'cancelled')] },
      { event: 'push', head_sha: 'local-only', jobs: [job('sweep / plan'), job('sweep / local')] },
      { event: 'schedule', head_sha: 'green', jobs: browser('success', 'success', 'success') },
    ])).toBe('green');
  });

  it('counts only the triggers asked for, and only commits behind HEAD', async () => {
    const jobs = browser('success', 'success', 'success');
    const runs = [
      { event: 'workflow_dispatch', head_sha: 'manual', jobs },
      { event: 'push', head_sha: 'push', jobs },
      { event: 'schedule', head_sha: 'night', jobs },
    ];
    expect(await find(runs)).toBe('push');
    expect(await find(runs, { events: ['schedule'] })).toBe('night');
    expect(await find(runs, { usable: (sha) => sha === 'night' })).toBe('night');
    expect(await find(runs, { usable: () => false })).toBe(null);
  });
});

describe('matrixOf', () => {
  const ids = ['aniguess', 'aniwave', 'anitag'];
  it('leaves out a layer with nothing to play', () => {
    const m = matrixOf({ local: { games: ['anitag'], why: 'w' }, browser: { games: [], why: 'w' } }, ids);
    expect(m).toEqual([{ layer: 'local', part: '', games: 'anitag', why: 'w' }]);
  });

  it('deals whole games to the online machines, each to exactly one', () => {
    const m = matrixOf({ online: { games: null, why: 'w' } }, ids);
    expect(m.map((x) => x.part)).toEqual(['1/3', '2/3', '3/3']);
    expect(m.flatMap((x) => x.games.split(',')).sort()).toEqual([...ids].sort());
  });

  it('starts no online machine for a slice with no games', () => {
    expect(matrixOf({ online: { games: ['anitag'], why: 'w' } }, ids)).toHaveLength(1);
  });

  it('tells every browser machine every game', () => {
    const m = matrixOf({ browser: { games: ['anitag', 'aniwave'], why: 'w' } }, ids);
    expect(m.map((x) => x.games)).toEqual(Array(5).fill('anitag,aniwave'));
    expect(matrixOf({ browser: { games: null, why: 'w' } }, ids).map((x) => x.games)).toEqual(Array(5).fill(''));
  });
});
