// Waits for GitHub's checks on a commit, prints the result and exits: 0 green, 1 red,
// 2 could not tell. Run it in the background and carry on: the exit is the signal.
//
//   node scripts/ci-wait.js                       CI on HEAD
//   node scripts/ci-wait.js Playtest              the bots and the smoke suite
//   node scripts/ci-wait.js Playtest --job smoke  one job, done before the rest
//   node scripts/ci-wait.js CI --sha <full sha>
//
// No token (`gh` is not installed): a public repo's runs, jobs and annotations are
// readable without one, at 60 requests an hour for the whole address. So it asks
// once a minute at most, and when GitHub says the hour is used up it waits that out.
// A failure prints each failing job's annotations, which carry the replay command.
//
// A Playtest sweep still waiting when a newer push arrives is dropped for it
// (.github/workflows/playtest.yml), and the newer one plays both pushes' changes. So a
// cancelled sweep is not an answer: this goes on to the run that took its place.
import { execSync } from 'node:child_process';

const API = 'https://api.github.com/repos/CadenFarrell/AniArcade';
const args = process.argv.slice(2);
const flag = (n) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : null);
const workflow = args[0] && !args[0].startsWith('--') ? args[0] : 'CI';
const jobName = flag('job');
const sha = flag('sha') ?? execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
const LIMIT = 90 * 60_000;
const started = Date.now();
const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });

async function get(path) {
  for (;;) {
    if (Date.now() - started > LIMIT) { console.log('gave up after 90 minutes'); process.exit(2); }
    let wait = 60_000;
    try {
      const res = await fetch(path.startsWith('http') ? path : API + path);
      if (res.ok) return await res.json();
      if (res.status === 404 || res.status === 422) { console.log(`${res.status} for ${path}`); process.exit(2); }
      const reset = Number(res.headers.get('x-ratelimit-reset')) * 1000;
      if (res.headers.get('x-ratelimit-remaining') === '0' && reset) wait = Math.max(5_000, reset - Date.now() + 2_000);
    } catch { /* offline for a moment: ask again */ }
    await sleep(wait);
  }
}

const ok = (c) => c === 'success' || c === 'skipped' || c === 'neutral';
async function report(jobs) {
  for (const j of jobs) {
    const s = Math.round((new Date(j.completed_at) - new Date(j.started_at)) / 1000);
    console.log(`${ok(j.conclusion) ? 'ok  ' : 'FAIL'} ${j.name} ${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s`);
    if (ok(j.conclusion)) continue;
    for (const a of await get(`${j.check_run_url}/annotations`)) console.log(`     ${a.title || a.annotation_level}: ${a.message}`);
  }
  return jobs.every((j) => ok(j.conclusion));
}
const jobsOf = async (run) => (await get(`/actions/runs/${run.id}/jobs?per_page=100`)).jobs;

let run;
let jobs;
let green = true;
for (;;) {
  run = run
    ? await get(`/actions/runs/${run.id}`)
    : (await get(`/actions/runs?head_sha=${sha}`)).workflow_runs.find((r) => r.name === workflow);
  // A push takes a few seconds to start its runs; one that is only .md starts none.
  if (!run && Date.now() - started > 3 * 60_000) { console.log(`no ${workflow} run for ${sha.slice(0, 7)} (a docs-only push starts none)`); process.exit(2); }
  if (run && jobName) {
    jobs = (await jobsOf(run)).filter((j) => j.name === jobName);
    if (!jobs.length && run.status === 'completed') { console.log(`no job "${jobName}" in ${run.html_url}`); process.exit(2); }
    if (jobs.length && jobs.every((j) => j.status === 'completed')) break;
  } else if (run?.status === 'completed') {
    jobs = await jobsOf(run);
    const next = run.conclusion === 'cancelled' && run.event === 'push'
      && (await get(`/actions/workflows/${run.workflow_id}/runs?branch=${run.head_branch}&event=push&per_page=50`)).workflow_runs
        .filter((r) => r.run_number > run.run_number).at(-1);
    if (!next) break;
    // What did finish here (the smoke job is never queued) still counts.
    green = (await report(jobs.filter((j) => j.conclusion !== 'cancelled'))) && green;
    console.log(`${run.head_sha.slice(0, 7)}'s sweep gave way to the newer push ${next.head_sha.slice(0, 7)}, which plays both: following that`);
    run = next;
    continue;
  }
  await sleep(60_000);
}
green = (await report(jobs)) && green && Boolean(jobName || ok(run.conclusion));
console.log(`${green ? 'GREEN' : 'RED'} ${workflow}${jobName ? ` ${jobName}` : ''} ${run.head_sha.slice(0, 7)} ${run.html_url}`);
process.exitCode = green ? 0 : 1;
