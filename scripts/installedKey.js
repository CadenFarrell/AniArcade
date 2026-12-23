// A short hash that changes whenever the installed packages, the ESLint config or
// Node itself does. Names the caches that must not outlive them: the lint results
// (scripts/lint.js) and the edit hook's linter bundle (.claude/hooks/check-edit.mjs).
//
// ESLint keys its own cache on each plugin's declared version, which is not enough:
// eslint-plugin-react-refresh declares none, and react-hooks declares 7.0.0 whatever
// is installed, so an upgrade would go on serving results from the old rules.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export function installedKey(root = process.cwd()) {
  const h = createHash('sha256').update(process.version);
  // npm's record of what is really in node_modules, rewritten by every install.
  for (const f of ['node_modules/.package-lock.json', 'eslint.config.js']) h.update(readFileSync(`${root}/${f}`));
  return h.digest('hex').slice(0, 16);
}
