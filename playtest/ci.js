// The playtest bots on GitHub Actions (.github/workflows/playtest.yml): what one
// job plays, then the run's failures as annotations Claude can read without a token.
//
//   node playtest/ci.js --layer online                     (push / schedule / dispatch)
//   node playtest/ci.js --layer browser --part 2/3         one slice of a layer
//
// Why it exists (2026-12-17): a full sweep was ~2 hours on the laptop — memory-capped
// shards, Modern Standby stalls, background shells reaped when RAM ran short — and
// Caden sat waiting on it. The repo is public, so Actions' standard runners (4 cores,
// 16 GB) are free and unmetered: every push plays what it reaches, every night plays
// everything if anything landed that day, and the laptop keeps only the quick local
// layer for the game being worked on.
//
// Which games, by trigger (GITHUB_EVENT_NAME):
//   push               core/changed.js's planChanged over the push's own diff
//                      (`before`..HEAD), for this job's layer. Nothing reached: skip.
//                      An unknown `before` (a new branch, a force push): every game.
//   schedule           every game, unless no commit landed in the last 24 hours.
//   workflow_dispatch  the inputs: a layer other than this job's skips it; a game
//                      (or a comma list) narrows it, empty is every game.
// Unlike --changed on the laptop, there is no baseline: each push is judged on its
// own diff, and the nightly full sweep is what catches anything a diff missed.
//
// --part i/N is one of N machines sharing a layer. The browser layer hands Playwright
// `--shard=i/N`; its config is fullyParallel, so tests, not files, are dealt out.
// The jsdom layers deal out whole games, balanced by how long each takes
// (core/shard.js, core/costs.json). Online was one 20-minute machine until 2026-12-22.
//
// After the run: summary.md goes to the job's page (GITHUB_STEP_SUMMARY), and each
// failing game/layer becomes ONE error annotation (GitHub keeps at most 10 per step,
// and a game failing every seed would otherwise use them all), with its first
// failure and replay command. Annotations are readable unauthenticated through the
// REST API on a public repo, which is how /ship and /playtest read a run's result:
// downloading the logs or the report artifact needs a token we do not have.
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { changedSince, gameFolders, planChanged } from './core/changed.js';
import { parseShard, partGames } from './core/shard.js';
import { DATA_USE } from './report.js';

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? null : args[i + 1];
};
const layer = flag('layer');
const part = flag('part');
if (!['local', 'online', 'browser'].includes(layer)) {
  console.error('usage: node playtest/ci.js --layer local|online|browser [--part i/N]');
  process.exit(2);
}
// Refused rather than ignored: a slice that quietly played everything, or nothing,
// would look like a pass.
if (part && !parseShard(part)) {
  console.error(`--part ${part}: expected i/N with 1 <= i <= N`);
  process.exit(2);
}

const git = (...a) => spawnSync('git', a, { encoding: 'utf8' });
const event = process.env.GITHUB_EVENT_NAME || 'workflow_dispatch';
const allIds = Object.values(gameFolders()).sort();

// null: every game. []: nothing to play. Otherwise the ids.
function pick() {
  if (event === 'schedule') {
    const recent = git('log', '--since=24 hours ago', '--format=%H').stdout.trim();
    if (!recent) return { games: [], why: 'no commit in the last 24 hours' };
    return { games: null, why: 'nightly sweep' };
  }
  if (event === 'push') {
    const before = process.env.PUSH_BEFORE || '';
    const known = /^[0-9a-f]{40}$/.test(before) && !/^0+$/.test(before)
      && git('cat-file', '-e', `${before}^{commit}`).status === 0;
    if (!known) return { games: null, why: 'push with no usable base commit' };
    const reached = [...planChanged(changedSince(before), gameFolders())[layer]].sort();
    const why = `push ${before.slice(0, 7)}..HEAD`;
    return { games: reached.length === allIds.length ? null : reached, why };
  }
  const wanted = process.env.INPUT_LAYER || 'all';
  if (wanted !== 'all' && wanted !== layer) return { games: [], why: `dispatch asked for ${wanted} only` };
  const only = (process.env.INPUT_GAME || '').split(',').map((s) => s.trim()).filter(Boolean);
  return { games: only.length ? only : null, why: 'manual run' };
}

const picked = pick();
const { why } = picked;
const games = part && layer !== 'browser' && picked.games?.length !== 0
  ? partGames(picked.games ?? allIds, layer, part)
  : picked.games;
const summary = (text) => {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
};
const label = `${layer}${part ? ` part ${part}` : ''}`;

if (games && !games.length) {
  const reason = picked.games?.length === 0 ? why : `${why}; the other part plays all it reaches`;
  console.log(`playtest ${label}: skipped (${reason}).`);
  summary(`### Playtest ${label}: skipped\n\n${reason}.`);
  process.exit(0);
}
console.log(`playtest ${label} (${why}): ${games ? games.join(', ') : `all ${allIds.length} games`}`);

const runArgs = ['playtest/run.js', '--layer', layer];
if (games) runArgs.push('--game', games.join(','));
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
