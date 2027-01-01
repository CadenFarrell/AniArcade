// Deletes the worktrees (and their branches) whose work is finished, and leaves every other.
//
//   node scripts/tidy-worktrees.js              sweep: what a session start runs
//   node scripts/tidy-worktrees.js short-names  this one only, and say why if it stays: /ship
//
// Finished means all of: every commit is on origin/main, nothing uncommitted, no running
// session has it locked, and the branch is not on hold. Only Claude Code's own worktrees are
// looked at (.claude/worktrees/, on a branch); /ship's deploy checkout is neither.
//
// A worktree made a minute ago passes all of that too: it has no commits yet. Its session's
// lock covers it, but one made or entered by hand has none, so the sweep also wants an hour
// without git activity. Naming one skips that wait, and nothing else.
import { execFileSync } from 'node:child_process';
import {
  existsSync, lstatSync, readdirSync, readFileSync, renameSync, rmSync, statSync, unlinkSync,
} from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const QUIET_MS = 60 * 60 * 1000;
const DOOMED = '.removing-';

function isRunning(pid) {
  try {
    process.kill(pid, 0); // signal 0 only asks
    return true;
  } catch (e) {
    return e.code !== 'ESRCH'; // EPERM: there, but not ours to signal
  }
}

const mtime = (file) => (existsSync(file) ? statSync(file).mtimeMs : 0);

// The link to the main checkout's packages goes first, by itself: `git worktree remove
// --force` followed it once and deleted the real ones (2026-10-27).
function deleteFolder(dir) {
  const modules = path.join(dir, 'node_modules');
  if (lstatSync(modules, { throwIfNoEntry: false })?.isSymbolicLink()) unlinkSync(modules);
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

export function tidyWorktrees({ cwd = process.cwd(), names = [], now = Date.now(), running = isRunning } = {}) {
  // --no-optional-locks: a status must not write another session's index, nor make it look busy.
  const git = (dir, ...args) => execFileSync('git', ['--no-optional-locks', ...args], {
    cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
  const succeeds = (...args) => {
    try { git(...args); return true; } catch { return false; }
  };

  // Resolved, because git prints forward slashes on Windows and path.join does not.
  const main = path.dirname(path.resolve(git(cwd, 'rev-parse', '--path-format=absolute', '--git-common-dir')));
  const home = path.join(main, '.claude', 'worktrees');
  const removed = [];
  const kept = [];
  if (!existsSync(home)) return { removed, kept };

  const whyKeep = (dir, named) => {
    const inside = path.relative(dir, path.resolve(cwd));
    if (!inside.startsWith('..') && !path.isAbsolute(inside)) return 'this session is in it';
    const gitDir = path.resolve(git(dir, 'rev-parse', '--absolute-git-dir'));
    // A folder that lost its .git answers for the main checkout.
    if (path.dirname(gitDir) !== path.join(main, '.git', 'worktrees')) return 'not a worktree of its own';
    const lock = path.join(gitDir, 'locked');
    if (existsSync(lock)) {
      // "claude session <name> (pid 123)". A crashed session leaves its lock behind; any
      // other wording is a lock somebody set on purpose.
      const pid = readFileSync(lock, 'utf8').match(/^claude .*\(pid (\d+)/)?.[1];
      if (!pid || running(Number(pid))) return 'locked by a running session, or by hand';
    }
    const branch = git(dir, 'branch', '--show-current');
    if (!branch) return 'on no branch (or mid-rebase)';
    if (succeeds(main, 'config', '--get', `branch.${branch}.held`)) return 'on hold';
    if (!succeeds(dir, 'merge-base', '--is-ancestor', 'HEAD', 'origin/main')) return 'has commits that are not on main';
    if (git(dir, 'status', '--porcelain')) return 'has uncommitted changes';
    const active = Math.max(mtime(path.join(gitDir, 'logs', 'HEAD')), mtime(path.join(gitDir, 'index')));
    if (!named && now - active < QUIET_MS) return 'used in the last hour';
    return null;
  };

  for (const name of readdirSync(home)) {
    const dir = path.join(home, name);
    if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) continue;
    try {
      if (name.startsWith(DOOMED)) { // an earlier run was cut off mid-delete
        deleteFolder(dir);
        continue;
      }
      if (names.length && !names.includes(name)) continue;
      const why = whyKeep(dir, names.includes(name));
      if (why) {
        kept.push({ name, why });
        continue;
      }
      const branch = git(dir, 'branch', '--show-current');
      // Renamed before anything is deleted: Windows refuses while a program is running in the
      // folder, so one in use stays whole instead of losing half its files.
      const doomed = path.join(home, `${DOOMED}${name}`);
      renameSync(dir, doomed);
      // Twice: the second --force is for a dead session's lock. The folder is already gone
      // from here, so git only forgets it.
      git(main, 'worktree', 'remove', '--force', '--force', dir);
      git(main, 'branch', '-D', branch);
      removed.push(name);
      deleteFolder(doomed);
    } catch (e) {
      const why = ['EBUSY', 'EPERM', 'EACCES'].includes(e.code) ? 'a program is still using the folder' : e.message;
      kept.push({ name, why });
    }
  }
  for (const name of names) {
    if (![...removed, ...kept.map((k) => k.name)].includes(name)) kept.push({ name, why: 'no such worktree' });
  }
  return { removed, kept };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const names = process.argv.slice(2);
  const { removed, kept } = tidyWorktrees({ names });
  // A session start hands this to Claude, so a sweep with nothing to do says nothing.
  if (removed.length) console.log(`Removed finished worktrees (all on main): ${removed.join(', ')}`);
  if (names.length) for (const { name, why } of kept) console.log(`Kept ${name}: ${why}`);
}
