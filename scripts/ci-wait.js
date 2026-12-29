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
// once a minute at most (CI, which a deploy waits on, every 30 seconds), and when GitHub says the hour is used up it waits that out.
// A failure prints each failing job's annotations, which carry the replay command.
//
// A Playtest sweep still waiting when a newer push arrives is dropped for it
// (.github/workflows/playtest.yml), and the newer one plays both pushes' changes. So a
// cancelled sweep is not an answer: this goes on to the run that took its place.
//
// The waiting itself, and the wrong answers it once gave, are in
// playtest/core/ciWait.js, where its tests are.
import { execSync } from 'node:child_process';
import { watchRun } from '../playtest/core/ciWait.js';

const args = process.argv.slice(2);
const flag = (n) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : null);

process.exitCode = await watchRun({
  workflow: args[0] && !args[0].startsWith('--') ? args[0] : 'CI',
  jobName: flag('job'),
  sha: flag('sha') ?? execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim(),
  api: 'https://api.github.com/repos/CadenFarrell/AniArcade',
  // A request caught by the laptop falling asleep must not hang for good.
  fetch: (url) => fetch(url, { signal: AbortSignal.timeout(30_000) }),
  sleep: (ms) => new Promise((r) => { setTimeout(r, ms); }),
  log: console.log,
});
