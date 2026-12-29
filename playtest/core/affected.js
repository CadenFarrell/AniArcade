// Which unit tests a change can break, for `npm run gate` on the laptop. CI never asks:
// it runs every test on every push, and is what a deploy waits for. So a wrong answer
// here costs a second push, never a broken site, but it still errs towards running.
//
// Only one thing is ever left out: a test inside ANOTHER game's folder that does not
// import what changed. Those are the whole-game screen tests, about half the suite's
// time. Everything in src/hub, src/shared, playtest/core and sw always runs.
//
// Vitest's own `--changed` cannot do this here (measured 2026-12-29). Shared code
// imports hub/registry.js (useAchievements.js, soloGames.js), which imports every game,
// so it ties nearly every screen test to every game. The imports OUT of the registry
// are the one link ignored below. A game that borrows another's code imports it
// directly, and that is followed.
import path from 'node:path';

const REGISTRY = 'src/hub/registry.js';
const CODE = /\.(js|jsx|mjs)$/;
const TEST = /\.test\.jsx?$/;
const gameOf = (f) => /^src\/games\/([^/]+)\/./.exec(f)?.[1] ?? null;

// Files whose reach is known: a game's own, the other suites', docs and Claude's config.
// Any other changed file (shared code, the hub, public/, packages, config) means every test.
const CONTAINED = (f) => gameOf(f) || /^(smoke|playtest\/strategies|\.claude)\//.test(f) || f.endsWith('.md');

// Comments out first, or an example import in one would count as an import. A `//`
// needs space before it, so the one in a URL stays.
const uncommented = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');

// Every relative path a file names in an import, an `export from`, an `import()` or
// an import.meta.glob.
export function importsOf(text) {
  const code = uncommented(text);
  const plain = [
    ...code.matchAll(/\bfrom\s*(['"])(\.[^'"]*)\1/g),
    ...code.matchAll(/\bimport\s*\(?\s*(['"])(\.[^'"]*)\1/g),
  ].map((m) => m[2].split('?')[0]);
  const globs = [...code.matchAll(/import\.meta\.glob\(\s*(['"])(\.[^'"]*)\1/g)].map((m) => m[2]);
  // A list of patterns, or one built up in code, is not read here: say so.
  const unread = (code.match(/import\.meta\.glob\(/g) ?? []).length !== globs.length;
  return { plain, globs, unread };
}

const globToRegExp = (glob) => new RegExp(`^${glob
  .replace(/[.+^${}()|[\]\\]/g, '\\$&')
  .replace(/\*\*\/|\*/g, (star) => (star === '*' ? '[^/]*' : '(?:.*/)?'))}$`);

// changed: repo-relative paths, forward slashes. files: every path in the tree. read(path):
// its text. Returns { all: true, why } or { all: false, why, skip: [test files to leave out] }.
export function affectedTests({ changed, files, read }) {
  const everything = (why) => ({ all: true, why });
  if (!changed.length) return everything('nothing has changed since origin/main');
  const wide = changed.find((f) => !CONTAINED(f));
  if (wide) return everything(`${wide} can reach any game`);

  const tree = new Set(files);
  const memo = new Map();
  // null: something in it could not be followed.
  const next = (file) => {
    if (memo.has(file)) return memo.get(file);
    let out = [];
    if (file !== REGISTRY && CODE.test(file)) {
      const { plain, globs, unread } = importsOf(read(file));
      const from = path.posix.dirname(file);
      if (unread) out = null;
      for (const spec of out ? plain : []) {
        const base = path.posix.join(from, spec);
        const hit = [base, `${base}.js`, `${base}.jsx`, `${base}/index.js`, `${base}/index.jsx`].find((p) => tree.has(p));
        if (!hit) { out = null; break; }
        out.push(hit);
      }
      for (const glob of out ? globs : []) {
        const re = globToRegExp(path.posix.join(from, glob));
        out.push(...files.filter((p) => re.test(p)));
      }
    }
    memo.set(file, out);
    return out;
  };

  const hit = new Set(changed);
  const skip = [];
  for (const test of files) {
    if (!TEST.test(test) || !gameOf(test)) continue;
    const seen = new Set([test]);
    const queue = [test];
    let reached = false;
    while (queue.length && !reached) {
      const file = queue.pop();
      if (hit.has(file)) { reached = true; break; }
      const deps = next(file);
      if (!deps) return everything(`could not follow the imports in ${file}`);
      for (const d of deps) if (!seen.has(d)) { seen.add(d); queue.push(d); }
    }
    if (!reached) skip.push(test);
  }
  const games = [...new Set(changed.map(gameOf).filter(Boolean))].sort();
  return { all: false, skip, why: games.length ? `only ${games.join(', ')} changed` : 'no game changed' };
}
