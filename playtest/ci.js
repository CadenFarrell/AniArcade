// The playtest bots on GitHub Actions (.github/workflows/playtest.yml and
// playtest-sweep.yml): what a run plays, playing one machine's share of it, then the
// failures as annotations Claude can read without a token.
//
//   node playtest/ci.js --plan                             what to play, as the job matrix
//   node playtest/ci.js --smoke-due                        does the smoke suite need to run?
//   node playtest/ci.js --layer online                     play a layer
//   node playtest/ci.js --layer browser --part 2/3         one slice of it
//
// Why it exists (2026-12-17): a full sweep was ~2 hours on the laptop — memory-capped
// shards, Modern Standby stalls, background shells reaped when RAM ran short — and
// Caden sat waiting on it. The repo is public, so Actions' standard runners (4 cores,
// 16 GB) are free and unmetered: every push plays what it reaches, every night plays
// everything if anything changed, and the laptop keeps only the quick local layer for
// the game being worked on.
//
// Which games, by trigger (GITHUB_EVENT_NAME), layer by layer:
//   push               core/changed.js's planChanged over the diff since the last commit
//                      the layer was green on, by a push or a nightly.
//   schedule           every game, unless nothing that reaches the layer has changed
//                      since its last green NIGHTLY. Only a nightly plays everything,
//                      which is what catches a game the diff mapping missed, so a green
//                      push does not excuse one. A layer that was red plays again.
//   workflow_dispatch  the inputs: one layer or all; a game (or a comma list) or all.
// No green commit to measure from, or GitHub not answering: every game. core/baseline.js
// does the looking back and says why it is measured that way.
//
// One `plan` job decides for every machine. Each working it out for itself could see a
// different last green commit, and slices of two different lists leave games unplayed.
//
// --part i/N is one of N machines sharing a layer. The browser layer hands Playwright
// `--shard=i/N`; its config is fullyParallel, so tests, not files, are dealt out.
// The online layer's games are already dealt out when the plan is made.
//
// After the run: summary.md goes to the job's page (GITHUB_STEP_SUMMARY), and each
// failing game/layer becomes ONE error annotation (GitHub keeps at most 10 per step,
// and a game failing every seed would otherwise use them all), with its first
// failure and replay command. Annotations are readable unauthenticated through the
// REST API on a public repo, which is how /ship and /playtest read a run's result:
// downloading the logs or the report artifact needs a token we do not have.
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { lastGreen, matrixOf } from './core/baseline.js';
import { changedSince, gameFolders, LAYERS, planChanged } from './core/changed.js';
import { parseShard } from './core/shard.js';
import { DATA_USE } from './report.js';

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? null : args[i + 1];
};
const summary = (text) => {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
};
const output = (name, value) => {
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
};

const event = process.env.GITHUB_EVENT_NAME || 'workflow_dispatch';
const REPO = process.env.GITHUB_REPOSITORY || 'CadenFarrell/AniArcade';
const short = (sha) => sha.slice(0, 7);

async function api(path) {
  const token = process.env.GITHUB_TOKEN;
  const res = await fetch(`https://api.github.com/repos/${REPO}${path}`, token ? { headers: { Authorization: `Bearer ${token}` } } : {});
  if (!res.ok) throw new Error(`GitHub answered ${res.status} for ${path}`);
  return res.json();
}
const once = (fn) => { let p; return () => (p ??= fn()); };
const pastRuns = once(async () => (await api('/actions/workflows/playtest.yml/runs?branch=main&per_page=50')).workflow_runs);
const jobs = new Map();
const jobsOf = (run) => {
  if (!jobs.has(run.id)) jobs.set(run.id, api(`/actions/runs/${run.id}/jobs?per_page=100`).then((r) => r.jobs));
  return jobs.get(run.id);
};
const usable = (sha) => spawnSync('git', ['merge-base', '--is-ancestor', sha, 'HEAD']).status === 0;

// { sha } of the last commit `layer` was green on, or { why } there is none to use.
async function since(layer, events) {
  try {
    const sha = await lastGreen({ runs: await pastRuns(), jobsOf, layer, events, usable });
    return sha ? { sha } : { why: 'no green run to measure from' };
  } catch (e) {
    return { why: `could not look up past runs (${e.message})` };
  }
}

// games: null for every game, [] for nothing to play, otherwise the ids.
async function pick(layer, folders) {
  const total = Object.keys(folders).length;
  if (event !== 'push' && event !== 'schedule') {
    const wanted = process.env.INPUT_LAYER || 'all';
    if (wanted !== 'all' && wanted !== layer) return { games: [], why: `dispatch asked for ${wanted} only` };
    const only = (process.env.INPUT_GAME || '').split(',').map((s) => s.trim()).filter(Boolean);
    return { games: only.length ? only : null, why: 'manual run' };
  }
  const nightly = event === 'schedule';
  const { sha, why } = await since(layer, nightly ? ['schedule'] : ['push', 'schedule']);
  if (!sha) return { games: null, why };
  const reached = [...planChanged(changedSince(sha), folders)[layer]].sort();
  if (!reached.length) return { games: [], why: `nothing since ${short(sha)}, green, reaches it` };
  if (nightly) return { games: null, why: `nightly sweep, changed since ${short(sha)}` };
  return { games: reached.length === total ? null : reached, why: `changes since ${short(sha)}` };
}

if (args.includes('--plan')) {
  const folders = gameFolders();
  const picked = {};
  for (const l of LAYERS) picked[l] = await pick(l, folders);
  const lines = LAYERS.map((l) => `- ${l}: ${picked[l].games ? picked[l].games.join(', ') || 'skipped' : 'every game'} (${picked[l].why})`);
  console.log(lines.join('\n'));
  summary(`### Playtest plan (${event})\n\n${lines.join('\n')}`);
  output('matrix', JSON.stringify(matrixOf(picked, Object.values(folders).sort())));
  process.exit(0);
}

// The online hooks' suite is one job with no games to choose: skipped only when it was
// green on a commit nothing but Markdown has changed since.
if (args.includes('--smoke-due')) {
  const { sha, why } = await since('smoke', ['push', 'schedule']);
  const due = !sha || changedSince(sha).some((f) => !f.endsWith('.md'));
  const line = `smoke: ${due ? 'due' : 'skipped'} (${sha ? `${due ? 'changed since' : 'already green on'} ${short(sha)}` : why})`;
  console.log(line);
  summary(line);
  output('run', due);
  process.exit(0);
}

const layer = flag('layer');
const part = flag('part');
if (!LAYERS.includes(layer)) {
  console.error('usage: node playtest/ci.js --plan | --smoke-due | --layer local|online|browser [--part i/N]');
  process.exit(2);
}
// Refused rather than ignored: a slice that quietly played everything, or nothing,
// would look like a pass.
if (part && !parseShard(part)) {
  console.error(`--part ${part}: expected i/N with 1 <= i <= N`);
  process.exit(2);
}
// The plan's answer for this machine; empty is every game.
const games = process.env.PLAN_GAMES || '';
const label = `${layer}${part ? ` part ${part}` : ''}`;
console.log(`playtest ${label} (${process.env.PLAN_WHY || 'no plan'}): ${games ? games.replace(/,/g, ', ') : 'every game'}`);

const runArgs = ['playtest/run.js', '--layer', layer];
if (games) runArgs.push('--game', games);
const env = { ...process.env };
if (part && layer === 'browser') env.PLAYTEST_PW_ARGS = `--shard=${part}`;
// Streamed through, and the tail kept: a failure outside the per-game report (the
// browser layer's drag and offline specs write none) is otherwise only in the job
// log, which needs a token to read. The first cloud run's browser 3/3 was one.
const tail = [];
const status = await new Promise((resolve) => {
  const child = spawn('node', runArgs, { stdio: ['ignore', 'pipe', 'pipe'], env });
  const keep = (to) => (chunk) => {
    to.write(chunk);
    // eslint-disable-next-line no-control-regex -- strip the colour codes from the kept copy
    for (const line of String(chunk).replace(/\x1b\[[0-9;]*m/g, '').split('\n')) if (line.trim()) tail.push(line);
    if (tail.length > 400) tail.splice(0, tail.length - 400);
  };
  child.stdout.on('data', keep(process.stdout));
  child.stderr.on('data', keep(process.stderr));
  child.on('close', (code) => resolve(code ?? 1));
});

// The report, and one annotation per failing game/layer.
const md = existsSync('playtest-report/summary.md') ? readFileSync('playtest-report/summary.md', 'utf8') : '';
summary(md ? `## Playtest ${label}\n\n${md}` : `### Playtest ${label}: no report written (exit ${status})`);
const esc = (s) => s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
let annotated = 0;
for (const section of md.split(/^## /m).slice(1)) {
  const [head, ...rest] = section.split('\n');
  const body = rest.join('\n');
  // The online layer's download figures, as a notice for the same reason the
  // failures are annotations: it is the only part of a run read without a token.
  if (head.trim() === DATA_USE) {
    console.log(`::notice title=Playtest ${esc(DATA_USE)}::${esc(body.trim())}`);
    continue;
  }
  if (!body.includes('**Failures**')) continue;
  const fails = body.split('**Failures**')[1].split(/\n\*\*|\n## /)[0]
    .split('\n- ').slice(1).map((l) => l.trim());
  const first = fails[0]?.replace(/\*\*/g, '').replace(/\s+\n\s*/g, ' — ') ?? '';
  console.log(`::error title=Playtest ${esc(head.trim())}::${esc(`${fails.length} failing run(s). First: ${first}`)}`);
  annotated += 1;
}
if (status && !annotated) {
  // Playwright's failure lines (✘, "Error:", the spec and its numbered failure),
  // else the last lines of output.
  const lines = tail.filter((l) => /✘|^\s*\d+\) |Error:|failed|Timeout|expect\(/i.test(l));
  const shown = (lines.length ? lines : tail).slice(-30).join('\n');
  console.log(`::error title=Playtest ${label}::${esc(`run.js exited ${status} with no failure in the report. Output:\n${shown}`)}`);
}
process.exit(status ?? 1);
