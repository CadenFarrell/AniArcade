// `npm run gate`: what CI checks (lint, the unit suite, the build, the startup
// budget), side by side when there is memory for it. /ship's gate.
//
//   npm run gate             the unit tests this change can break
//   npm run gate -- --all    every unit test
//
// The unit suite is minutes here and CI runs all of it again before anything is
// deployed, so when only one game changed the other games' own tests are left to CI
// (playtest/core/affected.js; Caden's choice, 2026-12-29). Any doubt runs the lot.
//
// One check failing does not stop the others, so one run shows everything that is wrong. Only a line per check is
// printed, plus the end of a failing one's output; full logs are in
// node_modules/.cache/gate/<this checkout>/. A worktree's node_modules is a link to the
// main checkout's, so without that last folder two gates would write the same files.
//
// How many at once is picked from free RAM (run.js does the same for the bots): the
// unit suite's four workers take about 2 GB, and this 16 GB machine also holds a dev
// server and other Claude sessions. Starved, a run is slower than one at a time and
// its timing-sensitive tests fail for no reason.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, openSync, closeSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import './linkModules.js';
import { affectedTests } from '../playtest/core/affected.js';
import { changedSince } from '../playtest/core/changed.js';

const GB = 1024 ** 3;
const here = process.cwd();
const LOGS = `node_modules/.cache/gate/${path.basename(here)}-${createHash('sha256').update(here.toLowerCase()).digest('hex').slice(0, 8)}`;
mkdirSync(LOGS, { recursive: true });

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

// The test files to leave out, as vitest arguments. Named to be excluded rather than
// included, so a file nobody thought of still runs.
function testsToSkip() {
  const pick = () => {
    if (process.argv.includes('--all')) return { all: true, why: 'asked for with --all' };
    try {
      const changed = changedSince(git('merge-base', 'HEAD', 'origin/main'));
      const files = git('ls-files', '--cached', '--others', '--exclude-standard').split('\n').filter((f) => existsSync(f));
      return affectedTests({ changed, files, read: (f) => readFileSync(f, 'utf8') });
    } catch (e) {
      return { all: true, why: `could not tell what changed: ${e.message.split('\n')[0]}` };
    }
  };
  const { all, why, skip } = pick();
  console.log(all ? `tests: every file (${why})` : `tests: leaving ${skip.length} files of other games to CI (${why})`);
  return all ? [] : skip.map((f) => `--exclude=${f}`);
}

const run = (name, node = null) => new Promise((resolve) => {
  const started = Date.now();
  const log = `${LOGS}/${name}.log`;
  const fd = openSync(log, 'w');
  // Through a shell: npm is npm.cmd on Windows. Except with arguments (`node`), whose
  // list of files is longer than cmd.exe's 8,191 characters allow.
  const child = node
    ? spawn(process.execPath, node, { stdio: ['ignore', fd, fd] })
    : spawn(`npm run ${name}`, { shell: true, stdio: ['ignore', fd, fd] });
  const done = (code) => {
    closeSync(fd);
    console.log(`${code ? 'FAIL' : 'ok  '} ${name} ${Math.round((Date.now() - started) / 1000)}s`);
    resolve({ name, code, log });
  };
  child.on('error', () => done(1));
  child.on('close', (code) => done(code ?? 1));
});

const lint = async () => [await run('lint')];
const skip = testsToSkip();
const test = async () => [await run('test', ['node_modules/vitest/vitest.mjs', 'run', ...skip])];
// The budget is measured over dist/, so it follows the build, and a failed build
// leaves an old dist/ that would only mislead.
const build = async () => {
  const b = await run('build');
  if (!b.code) return [b, await run('size')];
  console.log('skip size (no build to measure)');
  return [b];
};

const free = os.freemem() / GB;
const steps = free >= 5 ? [[test, lint, build]] : free >= 3 ? [[lint, build], [test]] : [[lint], [build], [test]];
console.log(`${free.toFixed(1)} GB free: ${['', 'all at once', 'lint beside the build, then tests', 'one at a time'][steps.length]}`);

const started = Date.now();
let low = os.freemem();
const sampler = setInterval(() => { low = Math.min(low, os.freemem()); }, 1000);
const results = [];
for (const step of steps) results.push(...(await Promise.all(step.map((f) => f()))).flat());
clearInterval(sampler);

const failed = results.filter((r) => r.code);
// eslint-disable-next-line no-control-regex -- strip colour codes
const plain = (s) => s.replace(/\x1b\[[0-9;]*m/g, '');
for (const { name, log } of failed) {
  console.log(`\n--- ${name} (whole log: ${log})\n${plain(readFileSync(log, 'utf8')).trimEnd().split('\n').slice(-60).join('\n')}`);
}
console.log(`\n${failed.length ? `RED: ${failed.map((r) => r.name).join(', ')}` : 'GREEN'} in ${Math.round((Date.now() - started) / 1000)}s, lowest free RAM ${(low / GB).toFixed(1)} GB`);
process.exit(failed.length ? 1 : 0);
