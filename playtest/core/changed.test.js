import { describe, it, expect } from 'vitest';
import { planChanged } from './changed.js';

const FOLDERS = { aniguess: 'aniguess', wavelength: 'aniwave', categories: 'anitag' };
const ALL = ['aniguess', 'aniwave', 'anitag'];
const plan = (...files) => {
  const p = planChanged(files, FOLDERS);
  return { local: [...p.local].sort(), online: [...p.online].sort(), browser: [...p.browser].sort() };
};

describe('planChanged', () => {
  it('plays nothing for docs, config and other suites', () => {
    expect(plan('CLAUDE.md', '.claude/settings.json', 'smoke/aniwave.smoke.test.jsx', 'src/games/wavelength/rules.test.js'))
      .toEqual({ local: [], online: [], browser: [] });
  });

  it('plays one game, by its folder, on every layer for a screen change', () => {
    expect(plan('src/games/wavelength/components/Dial.jsx'))
      .toEqual({ local: ['aniwave'], online: ['aniwave'], browser: ['aniwave'] });
  });

  it('leaves the browser out of a rules or hook change', () => {
    expect(plan('src/games/categories/rules.js', 'src/games/categories/hooks/useOnline.js'))
      .toEqual({ local: ['anitag'], online: ['anitag'], browser: [] });
  });

  it('plays every game on every layer for shared code or an unknown file', () => {
    const every = { local: ALL.slice().sort(), online: ALL.slice().sort(), browser: ALL.slice().sort() };
    expect(plan('src/shared/components/Results.jsx')).toEqual(every);
    expect(plan('something/new.txt')).toEqual(every);
    expect(plan('playtest/core/generic.js')).toEqual(every);
  });

  it('sends styles and static media to the browser only', () => {
    expect(plan('src/index.css', 'public/music/florist-v2.mp3'))
      .toEqual({ local: [], online: [], browser: ALL.slice().sort() });
  });

  it('plays a strategy change on its own game', () => {
    expect(plan('playtest/strategies/aniguess.js'))
      .toEqual({ local: ['aniguess'], online: ['aniguess'], browser: ['aniguess'] });
  });

  it('sends a layer runner change to that layer alone', () => {
    expect(plan('playtest/browser/harness.js').local).toEqual([]);
    expect(plan('playtest/online.playtest.test.jsx')).toEqual({ local: [], online: ALL.slice().sort(), browser: [] });
  });
});
