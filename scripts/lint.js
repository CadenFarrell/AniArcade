// `npm run lint`: ESLint over the whole tree, remembering results for files that have
// not changed. Extra arguments go through (`npm run lint -- --fix`).
//
// Safe to remember because every rule here reads one file at a time, a file with an
// error is never cached, and the cache's name changes with the installed packages and
// the config (installedKey.js). CI never uses it, so a push is always linted whole.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import './linkModules.js';
import { installedKey } from './installedKey.js';

const bin = path.join(path.dirname(createRequire(import.meta.url).resolve('eslint/package.json')), 'bin/eslint.js');
const cache = process.env.CI ? [] : ['--cache', '--cache-location', `node_modules/.cache/eslint/${installedKey()}`];
const { status } = spawnSync(process.execPath, [bin, '.', ...cache, ...process.argv.slice(2)], { stdio: 'inherit' });
process.exit(status ?? 1);
