import { describe, expect, it } from 'vitest';
import { affectedTests, importsOf } from './affected.js';

// A small arcade: AniDraft borrows AniChain's pool, and shared code imports the
// registry, which is what defeats vitest's own --changed.
const TREE = {
  'src/hub/registry.js': "import a from '../games/anichain';\nimport b from '../games/anidraft';\nimport c from '../games/aniturf';",
  'src/hub/Hub.test.jsx': "import { games } from './registry';",
  'src/shared/solo.js': "import { games } from '../hub/registry';",
  'src/games/resume.test.jsx': "import { games } from '../hub/registry';",
  'src/games/anichain/index.js': "export default { Component: lazyGame(() => import('./Game')) };",
  'src/games/anichain/Game.jsx': "import { pool } from './rules';\nimport '../../shared/solo';",
  'src/games/anichain/rules.js': 'export const pool = 1;',
  'src/games/anichain/Game.test.jsx': "import Game from './Game';",
  'src/games/anidraft/index.js': "export default { Component: lazyGame(() => import('./Game')) };",
  'src/games/anidraft/Game.jsx': "export { pool } from '../anichain/rules';\nimport '../../shared/solo';",
  'src/games/anidraft/Game.test.jsx': "import Game from './Game';",
  'src/games/aniturf/index.js': "export default { Component: lazyGame(() => import('./Game')) };",
  'src/games/aniturf/Game.jsx': "import '../../shared/solo';",
  'src/games/aniturf/Game.test.jsx': "import Game from './Game';",
};
const ask = (changed, tree = TREE) => affectedTests({ changed, files: Object.keys(tree), read: (f) => tree[f] });

describe('affectedTests', () => {
  it('leaves out only the other games’ own tests when one game changed', () => {
    const { all, skip, why } = ask(['src/games/aniturf/Game.jsx']);
    expect(all).toBe(false);
    expect(skip).toEqual(['src/games/anichain/Game.test.jsx', 'src/games/anidraft/Game.test.jsx']);
    expect(why).toBe('only aniturf changed');
  });

  it('keeps the tests of a game that borrows the changed code', () => {
    expect(ask(['src/games/anichain/rules.js']).skip).toEqual(['src/games/aniturf/Game.test.jsx']);
  });

  it('runs a test that changed itself', () => {
    expect(ask(['src/games/aniturf/Game.test.jsx']).skip).not.toContain('src/games/aniturf/Game.test.jsx');
  });

  it('runs everything for anything that could reach any game', () => {
    for (const f of ['src/shared/solo.js', 'src/hub/registry.js', 'src/games/resume.test.jsx', 'src/index.css',
      'vite.config.js', 'package.json', 'public/facts/index.json', 'playtest/core/table.js', 'something/new.txt']) {
      expect(ask(['src/games/aniturf/Game.jsx', f]).all, f).toBe(true);
    }
    expect(ask([]).all).toBe(true);
  });

  it('is not widened by docs, bots or the smoke suite', () => {
    const { all, skip } = ask(['src/games/aniturf/Game.jsx', 'CLAUDE.md', 'smoke/aniturf.smoke.test.js', 'playtest/strategies/aniturf.js', '.claude/settings.json']);
    expect(all).toBe(false);
    expect(skip).toHaveLength(2);
  });

  it('runs everything when an import cannot be followed', () => {
    const broken = { ...TREE, 'src/games/anichain/Game.jsx': "import x from './gone';" };
    expect(ask(['src/games/aniturf/Game.jsx'], broken)).toEqual({ all: true, why: 'could not follow the imports in src/games/anichain/Game.jsx' });
    const list = { ...TREE, 'src/games/anichain/Game.jsx': "const m = import.meta.glob(['./a.js', './b.js']);" };
    expect(ask(['src/games/aniturf/Game.jsx'], list).all).toBe(true);
  });

  it('follows a glob', () => {
    const tree = { ...TREE, 'src/games/anichain/Game.jsx': "const all = import.meta.glob('../*/Game.jsx');" };
    expect(ask(['src/games/aniturf/Game.jsx'], tree).skip).toEqual(['src/games/anidraft/Game.test.jsx']);
  });
});

describe('importsOf', () => {
  it('reads every form over any number of lines, and ignores comments and packages', () => {
    const { plain } = importsOf([
      "import React from 'react';", "import {\n  a,\n  b,\n} from './many';", "import './side.css';",
      "export * from '../up';", "const x = () => import('./lazy');", "import raw from './raw.js?raw';",
      "// import y from './comment';", "/* import z from './block' */", "const url = 'https://x.y'; import q from './after';",
    ].join('\n'));
    expect(plain.sort()).toEqual(['../up', './after', './lazy', './many', './raw.js', './side.css']);
  });
});
