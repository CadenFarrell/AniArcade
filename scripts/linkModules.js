// Gives a git worktree the main checkout's node_modules, as a link. Imported for that
// effect by lint.js and gate.js; `node scripts/linkModules.js` does it by hand.
//
// .claude/settings.json asks Claude Code to do this (worktree.symlinkDirectories), but
// Windows lets only an administrator, or an account with Developer Mode on, make a
// symlink, and Claude Code then carries on without one and says nothing (2026-12-23).
// A junction needs no such right. Does nothing in the main checkout, on CI, or where
// there is a node_modules already.
import { existsSync, readFileSync, statSync, symlinkSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const dot = path.join(root, '.git');
if (!existsSync(`${root}/node_modules`) && existsSync(dot) && statSync(dot).isFile()) {
  // A worktree's .git is a file: "gitdir: <main checkout>/.git/worktrees/<name>".
  const gitdir = path.resolve(root, readFileSync(dot, 'utf8').replace(/^gitdir:/, '').trim());
  const main = path.resolve(gitdir, '../../..');
  if (existsSync(`${main}/node_modules`)) {
    symlinkSync(`${main}/node_modules`, `${root}/node_modules`, 'junction');
    console.log(`Linked node_modules from ${main}`);
  }
}
