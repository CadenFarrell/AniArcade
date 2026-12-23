// `npm run playtest -- --changed`: play only what the changes since the last
// green full sweep can have broken, per layer.
//
// A full pass of every layer is about two hours on this machine (2026-12-07:
// local 5m, online ~25m, browser ~74m at one worker), and most changes touch one
// game. So each layer remembers the commit it last passed in full
// (playtest-report/baseline.json, written by run.js), and --changed diffs the
// tree against it (the working tree, so uncommitted work counts) and plays only
// the games and layers that diff reaches.
//
// Measured against the last full report rather than the last commit, so work
// spread over several commits between playtests is never skipped: a layer
// that fails keeps its old baseline, and the next --changed plays it all again.
//
// The mapping errs wide. A file it does not recognise reaches every game on
// every layer, so a new kind of file costs time, never coverage.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { REPORT_DIR } from '../report.js';

export const LAYERS = ['local', 'online', 'browser'];

// Paths no playtest layer plays: docs, Claude's config, CI, the other test
// suites, the generators and their caches, the proxy worker, and Hosting's
// headers. (Unit tests are CI's job; `npm run test:smoke` is the online hooks'.)
const IGNORED = [
  /\.md$/, /^\.claude\//, /^\.github\//, /^scripts\//, /^smoke\//, /^workers\//,
  /\.test\.jsx?$/, /^playtest-report\//, /^knip\.jsonc$/, /^\.size-limit\.js$/,
  /^\.ignore$/, /^\.gitignore$/, /^\.worktreeinclude$/, /^seedProfiles\.js$/, /^hosting\//, /^firebase\.json$/,
  /^\.firebaserc$/, /^eslint\.config\.js$/,
  // What the Actions job plays, not how a game plays.
  /^playtest\/ci\.js$/, /^playtest\/core\/baseline\.js$/,
];

// What only a real browser shows: styles, art, sound and type. jsdom loads
// none of them and the online layer is jsdom too.
const BROWSER_ONLY = [/\.css$/, /^public\/(art|music|sounds|fonts)\//];

// files: repo-relative paths with forward slashes. folders: { folder: gameId }
// for src/games/*. Returns { local, online, browser }, each a Set of game ids.
export function planChanged(files, folders) {
  const ids = Object.values(folders);
  const plan = { local: new Set(), online: new Set(), browser: new Set() };
  const add = (layers, games) => { for (const l of layers) for (const g of games) plan[l].add(g); };

  for (const f of files) {
    // Before IGNORED: the jsdom layers' runners end in .test.jsx too.
    if (f === 'playtest/local.playtest.test.jsx') { add(['local'], ids); continue; }
    if (f === 'playtest/online.playtest.test.jsx') { add(['online'], ids); continue; }
    if (IGNORED.some((re) => re.test(f))) continue;
    if (BROWSER_ONLY.some((re) => re.test(f))) { add(['browser'], ids); continue; }

    const game = /^src\/games\/([^/]+)\//.exec(f);
    if (game) {
      const id = folders[game[1]];
      if (!id) { add(LAYERS, ids); continue; }
      // Rules and room hooks are logic: the jsdom layers play every branch
      // of it, and a real browser adds nothing to a function's result.
      if (/\/rules\.js$|\/hooks\//.test(f)) add(['local', 'online'], [id]);
      else add(LAYERS, [id]);
      continue;
    }

    const strategy = /^playtest\/strategies\/([a-z]+)\.js$/.exec(f);
    if (strategy && ids.includes(strategy[1])) { add(LAYERS, [strategy[1]]); continue; }
    if (/^playtest\/browser\//.test(f)) { add(['browser'], ids); continue; }
    // The rooms' rules only matter where there are rooms.
    if (f === 'database.rules.json') { add(['online', 'browser'], ids); continue; }

    // Shared code, the hub, the fact and cast packs, the build, the bots'
    // own core, and anything not listed above.
    add(LAYERS, ids);
  }
  return plan;
}

// { folder: id } from each src/games/<folder>/index.js descriptor. Read as
// text: the descriptor imports JSX, which plain node cannot load.
export function gameFolders(root = '.') {
  const out = {};
  for (const d of readdirSync(`${root}/src/games`, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    const file = `${root}/src/games/${d.name}/index.js`;
    if (!existsSync(file)) continue;
    const m = /\bid:\s*'([a-z]+)'/.exec(readFileSync(file, 'utf8'));
    if (m) out[d.name] = m[1];
  }
  return out;
}

// stderr dropped: git warns about line endings on every Windows diff.
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

// Every path that differs from `sha` in the working tree: committed since,
// changed and not committed, and new files git does not ignore.
export function changedSince(sha) {
  const lines = [git('diff', '--name-only', sha), git('ls-files', '--others', '--exclude-standard')];
  return [...new Set(lines.join('\n').split('\n').map((l) => l.trim()).filter(Boolean))];
}

export const headSha = () => git('rev-parse', 'HEAD');
const known = (sha) => { try { git('cat-file', '-e', `${sha}^{commit}`); return true; } catch { return false; } };

const BASELINE = `${REPORT_DIR}/baseline.json`;
export function readBaseline() {
  try { return JSON.parse(readFileSync(BASELINE, 'utf8')); } catch { return {}; }
}
export function writeBaseline(layer, sha) {
  const b = readBaseline();
  b[layer] = { sha, at: new Date().toISOString() };
  writeFileSync(BASELINE, JSON.stringify(b, null, 1));
}

// The games one layer should play under --changed: null for "every game" (no
// baseline yet, or one git no longer knows), else the ids its diff reaches,
// possibly none.
export function changedGames(layer) {
  const sha = readBaseline()[layer]?.sha;
  if (!sha || !known(sha)) return { games: null, since: null };
  const plan = planChanged(changedSince(sha), gameFolders());
  return { games: [...plan[layer]], since: sha };
}
