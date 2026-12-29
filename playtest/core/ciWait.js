// The waiting behind scripts/ci-wait.js, apart from it so a test can play GitHub.
// Returns the exit code: 0 green, 1 red, 2 could not tell.
//
// Two wrong answers it used to give, both 2026-12-28:
//   - "FAIL smoke -29975150m" for a job that had passed. GitHub can call a run
//     completed a moment before its jobs say so, and a job with no conclusion yet was
//     read as a failed one. Nothing is reported until every job has its own.
//   - "gave up after 90 minutes", three seconds after the laptop woke from two hours'
//     sleep, about a run long since green. Patience is counted in time spent waiting
//     (`waited`), never by the clock, which runs on while the machine sleeps.
const MINUTE = 60_000;
export const PATIENCE = 90 * MINUTE;
const NO_RUN_YET = 3 * MINUTE;

// CI is done in a minute or two and /ship is waiting on it to deploy, so it is asked
// about twice as often. Everything else keeps to a minute: 60 requests an hour is the
// whole address's allowance, for every session here.
const pace = (workflow) => (workflow === 'CI' ? MINUTE / 2 : MINUTE);

class GaveUp extends Error {}

const ok = (c) => c === 'success' || c === 'skipped' || c === 'neutral';
// A job dealt to several machines is every one of its slices: "smoke" is "smoke 1/2" and
// "smoke 2/2". Asked for by the bare name, it is done when they all are.
const sliceOf = (jobName) => (j) => j.name === jobName || j.name.startsWith(`${jobName} `);
const settled = (x) => x.status === 'completed' && x.conclusion != null;

export async function watchRun({ workflow, jobName = null, sha, api, fetch, sleep, log }) {
  let waited = 0;
  const wait = async (ms) => {
    if (waited >= PATIENCE) throw new GaveUp(`gave up after ${PATIENCE / MINUTE} minutes`);
    waited += ms;
    await sleep(ms);
  };

  async function get(path) {
    for (;;) {
      let pause = MINUTE;
      try {
        const res = await fetch(path.startsWith('http') ? path : api + path);
        if (res.ok) return await res.json();
        if (res.status === 404 || res.status === 422) throw new GaveUp(`${res.status} for ${path}`);
        const reset = Number(res.headers.get('x-ratelimit-reset')) * 1000;
        if (res.headers.get('x-ratelimit-remaining') === '0' && reset) pause = Math.max(5_000, reset - Date.now() + 2_000);
      } catch (e) {
        if (e instanceof GaveUp) throw e;
        /* offline for a moment: ask again */
      }
      await wait(pause);
    }
  }

  async function report(jobs) {
    for (const j of jobs) {
      const s = Math.round((new Date(j.completed_at) - new Date(j.started_at)) / 1000);
      log(`${ok(j.conclusion) ? 'ok  ' : 'FAIL'} ${j.name} ${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s`);
      if (ok(j.conclusion)) continue;
      for (const a of await get(`${j.check_run_url}/annotations`)) log(`     ${a.title || a.annotation_level}: ${a.message}`);
    }
    return jobs.every((j) => ok(j.conclusion));
  }

  const findRun = async () => (await get(`/actions/runs?head_sha=${sha}`)).workflow_runs.find((r) => r.name === workflow);
  const jobsOf = async (run) => (await get(`/actions/runs/${run.id}/jobs?per_page=100`)).jobs;

  async function watch() {
    let run = await findRun();
    // A push takes a few seconds to start its runs; one that is only .md starts none.
    while (!run) {
      if (waited >= NO_RUN_YET) throw new GaveUp(`no ${workflow} run for ${sha.slice(0, 7)} (a docs-only push starts none)`);
      await wait(pace(workflow));
      run = await findRun();
    }

    let green = true;
    let jobs;
    for (;; await wait(pace(workflow))) {
      if (jobName) {
        // The jobs alone, once they are listed: requests are 60 an hour for the
        // whole address, and /ship runs three of these at a time.
        jobs = (await jobsOf(run)).filter(sliceOf(jobName));
        if (jobs.length && jobs.every(settled)) break;
        if (!jobs.length) {
          // Listed after the run finished, or not at all.
          const finished = settled(run);
          run = await get(`/actions/runs/${run.id}`);
          if (finished) throw new GaveUp(`no job "${jobName}" in ${run.html_url}`);
        }
        continue;
      }
      if (!settled(run)) run = await get(`/actions/runs/${run.id}`);
      if (!settled(run)) continue;
      jobs = await jobsOf(run);
      if (!jobs.every(settled)) continue;
      const next = run.conclusion === 'cancelled' && run.event === 'push'
        && (await get(`/actions/workflows/${run.workflow_id}/runs?branch=${run.head_branch}&event=push&per_page=50`)).workflow_runs
          .filter((r) => r.run_number > run.run_number).at(-1);
      if (!next) break;
      // What did finish here (the smoke job is never queued) still counts.
      green = (await report(jobs.filter((j) => j.conclusion !== 'cancelled'))) && green;
      log(`${run.head_sha.slice(0, 7)}'s sweep gave way to the newer push ${next.head_sha.slice(0, 7)}, which plays both: following that`);
      run = next;
    }
    green = (await report(jobs)) && green && Boolean(jobName || ok(run.conclusion));
    log(`${green ? 'GREEN' : 'RED'} ${workflow}${jobName ? ` ${jobName}` : ''} ${run.head_sha.slice(0, 7)} ${run.html_url}`);
    return green ? 0 : 1;
  }

  try {
    return await watch();
  } catch (e) {
    if (!(e instanceof GaveUp)) throw e;
    log(e.message);
    return 2;
  }
}
