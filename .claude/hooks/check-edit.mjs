// PostToolUse hook (Edit|Write): checks the ONE file Claude just changed for
// mistakes CI or the house rules would catch later, and hands them straight back.
//
// It never blocks: the edit has already happened. Exit 2 puts the findings on
// stderr in front of Claude, which fixes them; exit 0 says nothing. Any failure
// of the hook itself is swallowed (exit 0) — a broken check must never get in
// the way of editing.
//
// Runs after the Edit and Write tools only: a file changed from the shell is not seen.
// Lint and import casing cover src/, playtest/ and smoke/; the styling rules src/ alone.
// scripts/, sw/, workers/ and the root files wait for `npm run lint`.
//
// Three checks, each one a rule CLAUDE.md states and nothing enforced as you type:
//   1. ESLint errors (CI runs `npm run lint`; unused vars are errors here).
//   2. Import casing. Windows resolves `./playerRow` to `PlayerRow.jsx`; CI's
//      Linux does not, so the build passes here and fails there.
//   3. The styling "nevers" (.claude/rules/styling.md): min-h-screen, text-white,
//      white/N and black/N, emoji on a rendered line, and a game's Component
//      imported statically instead of through lazyGame (which pulls it into the
//      hub's startup bundle — `npm run size` catches that too, but only at build).
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installedKey } from '../../scripts/installedKey.js';

const LINT_ROOTS = ['src/', 'playtest/', 'smoke/'];
const CODE = /\.(jsx?|mjs)$/;

function readInput() {
  try {
    return JSON.parse(fs.readFileSync(0, 'utf8'));
  } catch {
    return null;
  }
}

// A comment line, by the same test icons.test.js's emoji sweep uses: comments
// may name what is banned (several explain why it is), rendered code may not.
const isComment = (line) => /^\s*(\/\/|\*|\/\*|\{\/\*)/.test(line);

// ESLint with this repo's config. Loading it is nearly all this hook costs: ESLint,
// its plugins and what they import are ~1,500 small files, 6s of an edit usually and
// 14s on a busy machine (2026-12-22), against under a second of actual rules. So the
// lot is bundled into one file, once per install (installedKey.js names it), and
// later edits load that. Same code, same config, same findings.
//
// The edit that finds no bundle lints the slow way and leaves a detached process
// building one. Anything wrong with the bundle falls back the same way, and so does
// esbuild going missing: it is Vite's dependency, not ours.
const BUNDLES = 'node_modules/.cache/check-edit';
async function linter(root) {
  try {
    const file = path.join(root, BUNDLES, `${installedKey(root)}.mjs`);
    if (fs.existsSync(file)) {
      const { ESLint, config } = await import(pathToFileURL(file).href);
      return new ESLint({ cwd: root, overrideConfigFile: true, overrideConfig: config });
    }
    spawn(process.execPath, [fileURLToPath(import.meta.url), '--bundle', file], {
      cwd: root, detached: true, stdio: 'ignore', windowsHide: true,
    }).unref();
  } catch { /* the slow way, below */ }
  const { ESLint } = await import('eslint');
  return new ESLint({ cwd: root });
}

async function bundle(file) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  // Two edits at once may both build: each writes its own file, and the rename is
  // what publishes it, so nothing ever loads a half-written bundle.
  const tmp = `${file}.${process.pid}.tmp`;
  const { build } = await import('esbuild');
  await build({
    stdin: { contents: "export { ESLint } from 'eslint'; export { default as config } from './eslint.config.js';", resolveDir: process.cwd() },
    bundle: true, platform: 'node', format: 'esm', outfile: tmp, logLevel: 'error',
    // Optional packages nothing here installs, asked for only if a config uses them.
    external: ['jiti', 'jiti/package.json', '@babel/preset-typescript', '@babel/preset-typescript/package.json'],
    // The CommonJS inside expects these three.
    banner: {
      js: "import{createRequire as __c}from'node:module';import{fileURLToPath as __f}from'node:url';import{dirname as __d}from'node:path';"
        + 'const require=__c(import.meta.url),__filename=__f(import.meta.url),__dirname=__d(__filename);',
    },
  });
  fs.renameSync(tmp, file);
  // Bundles of earlier installs. Week-old ones only: worktrees share this folder, and two
  // whose ESLint configs differ would otherwise delete each other's on every edit.
  const old = Date.now() - 7 * 24 * 3600_000;
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (f.endsWith('.mjs') && p !== path.normalize(file) && fs.statSync(p).mtimeMs < old) fs.rmSync(p, { force: true });
  }
}

// The checkout a path is in: the nearest folder up with a `.git`, which is a folder in
// the main checkout and a one-line file in a worktree.
function checkoutOf(from) {
  for (let dir = from; ; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, '.git'))) return dir;
    if (dir === path.dirname(dir)) return null;
  }
}

// The `.git` folder a checkout shares with its worktrees, so two of the same repo compare equal.
function repoOf(checkout) {
  if (!checkout) return null;
  const dot = path.join(checkout, '.git');
  if (fs.statSync(dot).isDirectory()) return fs.realpathSync.native(dot);
  const gitdir = path.resolve(checkout, fs.readFileSync(dot, 'utf8').replace(/^gitdir:/, '').trim());
  return fs.realpathSync.native(path.resolve(gitdir, fs.readFileSync(path.join(gitdir, 'commondir'), 'utf8').trim()));
}

// Which checkout to judge the file by. The file's own, since a session can move into a
// worktree while CLAUDE_PROJECT_DIR goes on naming the folder it started in. Null when the
// file is another project's: these rules are not that project's.
function rootFor(abs, cwd) {
  const own = checkoutOf(path.dirname(abs));
  if (!own) return cwd;
  return repoOf(own) === repoOf(checkoutOf(path.dirname(fileURLToPath(import.meta.url)))) ? own : null;
}

async function lint(abs, root) {
  const eslint = await linter(root);
  if (await eslint.isPathIgnored(abs)) return [];
  const [result] = await eslint.lintFiles([abs]);
  return (result?.messages ?? [])
    .filter((m) => m.severity === 2)
    .map((m) => `${m.line}:${m.column} ${m.message}${m.ruleId ? ` (${m.ruleId})` : ''}`);
}

// Walks a relative specifier segment by segment against the real directory
// listings, so a segment that only matches case-insensitively is caught even
// on a filesystem that would happily open it.
function casingProblem(fromDir, spec) {
  const parts = spec.split('/');
  let dir = fromDir;
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (part === '.' || part === '') continue;
    if (part === '..') { dir = path.dirname(dir); continue; }
    let names;
    try { names = fs.readdirSync(dir); } catch { return null; }
    const last = i === parts.length - 1;
    const wanted = last
      ? [part, ...['.js', '.jsx', '.mjs', '.json'].map((e) => part + e)]
      : [part];
    if (wanted.some((w) => names.includes(w))) {
      dir = path.join(dir, part);
      continue;
    }
    const near = names.find((n) => wanted.some((w) => w.toLowerCase() === n.toLowerCase()));
    if (near) return `"${spec}": "${part}" is "${near}" on disk — Linux CI will not find it`;
    return null; // missing outright: ESLint/the build will say so, not a casing issue
  }
  return null;
}

function importCasing(abs, text) {
  const out = [];
  const re = /(?:from\s+|import\s*\(\s*|import\s+)['"](\.{1,2}\/[^'"]+)['"]/g;
  for (const m of text.matchAll(re)) {
    const problem = casingProblem(path.dirname(abs), m[1]);
    if (problem) out.push(problem);
  }
  return out;
}

function styleRules(rel, text) {
  const out = [];
  const isTest = /\.test\.jsx?$/.test(rel);
  const lines = text.split('\n');
  lines.forEach((line, i) => {
    if (isComment(line)) return;
    const at = `${i + 1}:`;
    if (/\bmin-h-screen\b/.test(line)) out.push(`${at} min-h-screen — viewport heights are dvh (min-h-dvh)`);
    if (/\btext-white\b/.test(line)) out.push(`${at} text-white — neutral colour is a role: text-paper on a fill, fg-* on the page`);
    if (/\b(?:bg|text|border|from|to|via|ring|fill|stroke)-(?:white|black)\/\d/.test(line)) {
      out.push(`${at} white/N or black/N — neutral colour is a role (fg-*, scrim, wash), never an opacity`);
    }
    if (!isTest && rel.endsWith('.jsx') && /\p{Extended_Pictographic}/u.test(line)) {
      out.push(`${at} emoji on a rendered line — use <Icon name> from shared/ui/icons.js`);
    }
  });
  if (/^src\/games\/[^/]+\/index\.js$/.test(rel)) {
    const m = text.match(/^import\s+\w+\s+from\s+['"]\.\/\w*Game['"]/m);
    if (m) out.push(`"${m[0]}" — a game's Component is lazyGame(() => import('./<Title>Game')), never a static import`);
  }
  return out;
}

async function main() {
  const input = readInput();
  const file = input?.tool_input?.file_path;
  if (!file) return 0;
  const cwd = input.cwd || process.cwd();
  const abs = path.resolve(cwd, file);
  const root = rootFor(abs, cwd);
  if (!root) return 0;
  const rel = path.relative(root, abs).split(path.sep).join('/');
  if (rel.startsWith('..') || !fs.existsSync(abs)) return 0;

  const inLintRoot = LINT_ROOTS.some((r) => rel.startsWith(r));
  const isCode = CODE.test(rel);
  const isStyled = rel.startsWith('src/') && /\.(jsx?|css)$/.test(rel);
  if (!(inLintRoot && isCode) && !isStyled) return 0;

  const text = fs.readFileSync(abs, 'utf8');
  const findings = [];
  if (inLintRoot && isCode) {
    for (const f of await lint(abs, root)) findings.push(`lint ${f}`);
    for (const f of importCasing(abs, text)) findings.push(`import casing ${f}`);
  }
  if (isStyled) for (const f of styleRules(rel, text)) findings.push(`style ${f}`);

  if (findings.length === 0) return 0;
  process.stderr.write(`check-edit found ${findings.length} problem(s) in ${rel}:\n${findings.map((f) => `  - ${f}`).join('\n')}\n`);
  return 2;
}

// A direct run (`node check-edit.mjs --all`) sweeps every file the hook would
// check, for a first pass over the tree or after changing a rule here.
async function sweep() {
  const root = process.cwd();
  const files = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(jsx?|mjs|css)$/.test(e.name)) files.push(p);
    }
  };
  for (const r of LINT_ROOTS) if (fs.existsSync(r)) walk(r);
  let total = 0;
  for (const f of files) {
    const rel = path.relative(root, f).split(path.sep).join('/');
    const text = fs.readFileSync(f, 'utf8');
    const hits = [
      ...(CODE.test(rel) ? importCasing(path.resolve(f), text).map((x) => `import casing ${x}`) : []),
      ...(rel.startsWith('src/') ? styleRules(rel, text).map((x) => `style ${x}`) : []),
    ];
    for (const h of hits) console.log(`${rel}: ${h}`);
    total += hits.length;
  }
  console.log(`${files.length} files, ${total} finding(s) (lint not included: run npm run lint)`);
}

if (process.argv[2] === '--bundle') {
  bundle(process.argv[3]).catch((e) => { console.error(e); process.exit(1); });
} else if (process.argv.includes('--all')) {
  sweep().catch((e) => { console.error(e); process.exit(1); });
} else {
  main().then((code) => process.exit(code), () => process.exit(0));
}
