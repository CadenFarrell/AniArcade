// What a GitHub run still owes: which layers to play, on which games, measured from
// the last commit each layer was green on. playtest/ci.js feeds it the runs and jobs.
//
// Until 2026-12-23 a push was judged by its own diff and the nightly by a 24-hour
// clock. Both forget: a red game was not played again until something touched it, four
// nights in a row re-ran a commit nothing had changed since, and no run could be
// dropped from a busy evening's queue without losing the diff only it would have
// played. Measured from the last green commit, a dropped or red run is simply still
// owed, and the next one plays it.
import { partGames } from './shard.js';

// The machines each layer is dealt to. Online is 20 minutes on one, whole games split
// by how long each takes (costs.json); the browser layer is most of a sweep's time
// (~74 min on the laptop at one worker) and Playwright deals out its tests. With the smoke
// suite's two and CI's four, a push starts about 15 jobs; GitHub runs 20 at once for free,
// so more slices here would only make two pushes wait on each other.
const slices = (n) => Array.from({ length: n }, (_, i) => `${i + 1}/${n}`);
export const PARTS = { local: [''], online: slices(3), browser: slices(5) };

// Which layer a job of playtest.yml vouches for, by its name: "smoke 1/2", or
// "sweep / browser 2/3" (the calling job, then playtest-sweep.yml's own). Rename a job
// there and it must change here, or every push plays everything. The "playtest browser
// 2/3" of older runs is left out on purpose: those only ever vouched for their own diff.
export function jobLayer(name) {
  return /^(smoke)\b/.exec(name)?.[1] ?? /^sweep \/ (local|online|browser)\b/.exec(name)?.[1] ?? null;
}

// The newest commit `layer` was green on in full: every one of its jobs, so two green
// slices of three are not a pass. A run with no job for the layer had nothing to play
// there and is looked past; the older commit found instead reaches the same games.
//
// runs: newest first. events: the triggers that count. A manual run never does, since it
// can be narrowed to one game. usable(sha): is it behind HEAD (a force push leaves some
// that are not)? null: no such commit, so play everything.
export async function lastGreen({ runs, jobsOf, layer, events, usable }) {
  for (const run of runs) {
    if (!events.includes(run.event) || !usable(run.head_sha)) continue;
    const jobs = (await jobsOf(run)).filter((j) => jobLayer(j.name) === layer);
    if (jobs.length && jobs.every((j) => j.conclusion === 'success')) return run.head_sha;
  }
  return null;
}

// The workflow's matrix: one entry per machine with something to play. `picked` is
// { layer: { games, why } }, where games is null for every game and [] for none.
export function matrixOf(picked, allIds) {
  const out = [];
  for (const [layer, { games, why }] of Object.entries(picked)) {
    if (games && !games.length) continue;
    for (const part of PARTS[layer]) {
      // Playwright splits its own tests, so each browser machine is told every game.
      const mine = part && layer !== 'browser' ? partGames(games ?? allIds, layer, part) : games;
      if (mine && !mine.length) continue;
      out.push({ layer, part, games: mine ? mine.join(',') : '', why });
    }
  }
  return out;
}
