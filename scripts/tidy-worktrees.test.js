// Against real git repos in a temp folder: what matters here is what git and the file
// system do, which a fake would only repeat back.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { tidyWorktrees } from './tidy-worktrees.js';

let root;
let main;
const LATER = Date.now() + 2 * 60 * 60 * 1000;
const git = (dir, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: dir, encoding: 'utf8', stdio: 'pipe' }).trim();
const at = (name) => path.join(main, '.claude', 'worktrees', name);
const make = (name) => git(main, 'worktree', 'add', '-q', '-b', `worktree-${name}`, at(name), 'main');
const commit = (dir, file) => {
  writeFileSync(path.join(dir, file), file);
  git(dir, 'add', file);
  git(dir, 'commit', '-qm', file);
};
const sweep = (options) => tidyWorktrees({ cwd: main, now: LATER, ...options });
const reasonFor = (result, name) => result.kept.find((k) => k.name === name)?.why;

beforeEach(() => {
  root = realpathSync.native(mkdtempSync(path.join(tmpdir(), 'tidy-')));
  main = path.join(root, 'main');
  mkdirSync(main);
  git(main, 'init', '-q', '-b', 'main');
  writeFileSync(path.join(main, '.gitignore'), 'node_modules\n.claude/worktrees\n');
  git(main, 'add', '.');
  git(main, 'commit', '-qm', 'start');
  git(main, 'update-ref', 'refs/remotes/origin/main', 'main');
});
afterEach(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));

it('removes a shipped worktree and its branch, and never the packages it links to', () => {
  make('done');
  commit(at('done'), 'work');
  git(at('done'), 'update-ref', 'refs/remotes/origin/main', 'HEAD');
  mkdirSync(path.join(main, 'node_modules'));
  writeFileSync(path.join(main, 'node_modules', 'real'), '');
  symlinkSync(path.join(main, 'node_modules'), path.join(at('done'), 'node_modules'), 'junction');

  expect(sweep().removed).toEqual(['done']);
  expect(existsSync(at('done'))).toBe(false);
  expect(existsSync(at('.removing-done'))).toBe(false);
  expect(git(main, 'branch', '--list', 'worktree-done')).toBe('');
  expect(git(main, 'worktree', 'list')).not.toContain('done');
  expect(existsSync(path.join(main, 'node_modules', 'real'))).toBe(true);
});

it('keeps unshipped, uncommitted, held and detached work, even when named', () => {
  const all = ['ahead', 'dirty', 'held', 'detached'];
  all.forEach(make);
  commit(at('ahead'), 'work');
  writeFileSync(path.join(at('dirty'), 'new-file'), '');
  git(main, 'config', 'branch.worktree-held.held', 'true');
  git(at('detached'), 'checkout', '-q', '--detach');

  const result = sweep({ names: all });
  expect(result.removed).toEqual([]);
  expect(reasonFor(result, 'ahead')).toMatch(/not on main/);
  expect(reasonFor(result, 'dirty')).toMatch(/uncommitted/);
  expect(reasonFor(result, 'held')).toMatch(/hold/);
  expect(reasonFor(result, 'detached')).toMatch(/no branch/);
  all.forEach((name) => expect(existsSync(at(name))).toBe(true));
});

it("respects a running session's lock and one set by hand, but not a dead session's", () => {
  ['live', 'dead', 'byhand'].forEach(make);
  git(main, 'worktree', 'lock', '--reason', 'claude session live (pid 1)', at('live'));
  git(main, 'worktree', 'lock', '--reason', 'claude session dead (pid 2)', at('dead'));
  git(main, 'worktree', 'lock', at('byhand'));

  const result = sweep({ running: (pid) => pid === 1 });
  expect(result.removed).toEqual(['dead']);
  expect(result.kept.map((k) => k.name).sort()).toEqual(['byhand', 'live']);
});

it('leaves a fresh one to the next sweep unless it is named, and never the one it runs in', () => {
  make('fresh');
  expect(reasonFor(sweep({ now: Date.now() }), 'fresh')).toMatch(/last hour/);
  expect(reasonFor(sweep({ cwd: at('fresh'), names: ['fresh'] }), 'fresh')).toMatch(/in it/);
  expect(sweep({ now: Date.now(), names: ['fresh'] }).removed).toEqual(['fresh']);
});

it('finishes a delete that was cut off, and says when a name is unknown', () => {
  mkdirSync(at('.removing-old'), { recursive: true });
  expect(reasonFor(sweep({ names: ['nope'] }), 'nope')).toMatch(/no such/);
  expect(existsSync(at('.removing-old'))).toBe(false);
});
