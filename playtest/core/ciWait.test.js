import { describe, expect, it } from 'vitest';
import { PATIENCE, watchRun } from './ciWait.js';

const SHA = 'abcdef1234567';
const RUNNING = { status: 'in_progress', conclusion: null };
const done = (conclusion = 'success') => ({ status: 'completed', conclusion });
const run = (state, over = {}) => ({
  id: 1, name: 'Playtest', event: 'push', head_sha: SHA, head_branch: 'main', run_number: 5, workflow_id: 9, html_url: 'url', ...state, ...over,
});
const job = (name, state) => ({
  name, check_run_url: `https://x/${name}`, started_at: '2026-12-29T01:49:12Z',
  completed_at: state.conclusion ? '2026-12-29T01:53:39Z' : null, ...state,
});

// GitHub as a list of moments, one per wait: { runs, jobs } by run id. The last stays.
async function watch(moments, { jobName, workflow = 'Playtest', refuse = () => null } = {}) {
  const lines = [];
  let turn = 0;
  let asked = 0;
  const now = () => moments[Math.min(turn, moments.length - 1)];
  const answer = (path) => {
    if (path.includes('/annotations')) return [{ title: 'why', message: 'replay me' }];
    if (path.includes('head_sha=')) return { workflow_runs: (now().runs ?? []).filter((r) => r.head_sha === SHA) };
    if (path.includes('/workflows/')) return { workflow_runs: [...now().runs].reverse() };
    const id = Number(/runs\/(\d+)/.exec(path)[1]);
    if (path.includes('/jobs')) return { jobs: now().jobs[id] ?? [] };
    return now().runs.find((r) => r.id === id);
  };
  const code = await watchRun({
    workflow, jobName, sha: SHA, api: '', log: (l) => lines.push(l),
    sleep: async () => { turn += 1; },
    fetch: async (path) => {
      asked += 1;
      return refuse(asked) ?? { ok: true, json: async () => answer(path) };
    },
  });
  return { code, out: lines.join('\n'), turns: turn, asked };
}

describe('watchRun', () => {
  it('waits for a run, then says green', async () => {
    const jobs = { 1: [job('smoke', done())] };
    const { code, out } = await watch([{ runs: [] }, { runs: [run(RUNNING)], jobs: {} }, { runs: [run(done())], jobs }]);
    expect(code).toBe(0);
    expect(out).toContain('ok   smoke 4m27s');
    expect(out).toContain('GREEN Playtest abcdef1');
  });

  it('never calls a job failed while GitHub is still catching up on it', async () => {
    const { code, out } = await watch([
      { runs: [run(done())], jobs: { 1: [job('smoke', RUNNING)] } },
      { runs: [run(done())], jobs: { 1: [job('smoke', { status: 'completed', conclusion: null })] } },
      { runs: [run(done())], jobs: { 1: [job('smoke', done())] } },
    ]);
    expect(code).toBe(0);
    expect(out).not.toMatch(/FAIL|-\d+m/);
  });

  it('says red for a real failure, with its replay command', async () => {
    const { code, out } = await watch([{ runs: [run(done('failure'))], jobs: { 1: [job('smoke', done('failure'))] } }]);
    expect(code).toBe(1);
    expect(out).toContain('FAIL smoke');
    expect(out).toContain('why: replay me');
  });

  it('answers for one job before the rest are done, on one request a minute', async () => {
    const jobs = (state) => ({ 1: [job('smoke', state), job('sweep', RUNNING)] });
    const { code, asked } = await watch(
      [{ runs: [run(RUNNING)], jobs: jobs(RUNNING) }, { runs: [run(RUNNING)], jobs: jobs(RUNNING) }, { runs: [run(RUNNING)], jobs: jobs(done()) }],
      { jobName: 'smoke' },
    );
    expect(code).toBe(0);
    expect(asked).toBe(4); // finding the run, then the jobs three times
  });

  // The smoke suite is two machines' work (playtest.yml), asked for as one.
  it('waits for every slice of a job, and one red is red', async () => {
    const at = (a, b) => ({ runs: [run(RUNNING)], jobs: { 1: [job('smoke 1/2', a), job('smoke 2/2', b), job('smokeless', RUNNING)] } });
    const green = await watch([at(done(), RUNNING), at(done(), done())], { jobName: 'smoke' });
    expect(green).toMatchObject({ code: 0, turns: 1 });
    expect((await watch([at(done(), done('failure'))], { jobName: 'smoke' })).code).toBe(1);
  });

  it('asks about CI twice a minute and the rest once', async () => {
    const paused = async (workflow) => (await watch([{ runs: [run(RUNNING, { name: workflow })], jobs: {} }], { workflow })).turns;
    expect(await paused('CI')).toBe(2 * await paused('Playtest'));
  });

  it('says so when a finished run never had the job', async () => {
    const { code, out } = await watch([{ runs: [run(done())], jobs: { 1: [job('other', done())] } }], { jobName: 'smoke' });
    expect(code).toBe(2);
    expect(out).toContain('no job "smoke"');
  });

  it('follows a dropped sweep to the push that replaced it', async () => {
    const newer = run(done(), { id: 2, run_number: 6, head_sha: 'fedcba7654321' });
    const { code, out } = await watch([{
      runs: [run(done('cancelled')), newer],
      jobs: { 1: [job('smoke', done()), job('sweep', done('cancelled'))], 2: [job('sweep', done())] },
    }]);
    expect(code).toBe(0);
    expect(out).toContain('gave way to the newer push fedcba7');
  });

  it('keeps asking through a refused request', async () => {
    const refuse = (n) => (n === 1 ? { ok: false, status: 403, headers: new Headers() } : null);
    const { code } = await watch([{ runs: [run(done())], jobs: { 1: [job('smoke', done())] } }], { refuse });
    expect(code).toBe(0);
  });

  it('counts the minutes it waited, and asks once more before giving up', async () => {
    const minutes = PATIENCE / 60_000;
    const waiting = Array.from({ length: minutes }, () => ({ runs: [run(RUNNING)], jobs: {} }));
    const finished = { runs: [run(done())], jobs: { 1: [job('smoke', done())] } };
    expect((await watch([...waiting, finished])).code).toBe(0);
    const never = await watch(waiting);
    expect(never.code).toBe(2);
    expect(never.turns).toBe(minutes);
  });

  it('stops looking for a run a docs-only push never starts', async () => {
    const { code, turns } = await watch([{ runs: [] }]);
    expect(code).toBe(2);
    expect(turns).toBe(3);
  });
});
