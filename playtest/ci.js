// The playtest bots on GitHub Actions (.github/workflows/playtest.yml): what one
// job plays, then the run's failures as annotations Claude can read without a token.
//
//   node playtest/ci.js --layer online                     (push / schedule / dispatch)
//   node playtest/ci.js --layer browser --part 2/3         one slice of the browser layer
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
// --part i/N (the browser layer only) hands Playwright `--shard=i/N`; its config is
// fullyParallel, so tests, not files, are dealt across the N machines.
//
// After the run: summary.md goes to the job's page (GITHUB_STEP_SUMMARY), and each
// failing game/layer becomes ONE error annotation (GitHub keeps at most 10 per step,
// and a game failing every seed would otherwise use them all), with its first
// failure and replay command. Annotations are readable unauthenticated through the
// REST API on a public repo, which is how /ship and /playtest read a run's result:
// downloading the logs or the report artifact needs a token we do not have.
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { changedSince, gameFolders, planChanged } from './core/changed.js';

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

const { games, why } = pick();
const summary = (text) => {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
};
const label = `${layer}${part ? ` part ${part}` : ''}`;

if (games && !games.length) {
  console.log(`playtest ${label}: skipped (${why}).`);
  summary(`### Playtest ${label}: skipped\n\n${why}.`);
  process.exit(0);
}
console.log(`playtest ${label} (${why}): ${games ? games.join(', ') : `all ${allIds.length} games`}`);

const runArgs = ['playtest/run.js', '--layer', layer];
if (games) runArgs.push('--game', games.join(','));
const env = { ...process.env };
if (part && layer === 'browser') env.PLAYTEST_PW_ARGS = `--shard=${part}`;
const { status } = spawnSync('node', runArgs, { stdio: 'inherit', env });

// The report, and one annotation per failing game/layer.
const md = existsSync('playtest-report/summary.md') ? readFileSync('playtest-report/summary.md', 'utf8') : '';
summary(md ? `## Playtest ${label}\n\n${md}` : `### Playtest ${label}: no report written (exit ${status})`);
const esc = (s) => s.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
let annotated = 0;
for (const section of md.split(/^## /m).slice(1)) {
  const [head, ...rest] = section.split('\n');
  const body = rest.join('\n');
  if (!body.includes('**Failures**')) continue;
  const fails = body.split('**Failures**')[1].split(/\n\*\*|\n## /)[0]
    .split('\n- ').slice(1).map((l) => l.trim());
  const first = fails[0]?.replace(/\*\*/g, '').replace(/\s+\n\s*/g, ' — ') ?? '';
  console.log(`::error title=Playtest ${esc(head.trim())}::${esc(`${fails.length} failing run(s). First: ${first}`)}`);
  annotated += 1;
}
if (status && !annotated) {
  console.log(`::error title=Playtest ${label}::${esc(`run.js exited ${status} with no failure in the report — read the job log`)}`);
}
process.exit(status ?? 1);
