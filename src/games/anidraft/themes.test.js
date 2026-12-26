import { describe, expect, it } from 'vitest';
import { roleOf } from './roles';
import { ROLES_PER_ROUND } from './rules';
import { PARTS, THEMES, dealTheme, themeOf } from './themes';

describe('themes', () => {
  it('have five parts each, all with their own legal id', () => {
    for (const t of THEMES) expect(t.parts, t.id).toHaveLength(ROLES_PER_ROUND);
    expect(new Set(PARTS.map((p) => p.id)).size).toBe(PARTS.length);
    for (const p of PARTS) {
      expect(p.id).toMatch(/^[a-z-]+$/);
      expect(roleOf(p.id).name).toBe(p.name);
    }
  });

  it('shuffles through all of them before one comes back', () => {
    const had = [];
    for (let i = 0; i < THEMES.length; i++) had.push(dealTheme('shuffle', had).theme);
    expect(new Set(had).size).toBe(THEMES.length);
    for (let i = 0; i < 20; i++) expect(dealTheme('shuffle', had).theme).not.toBe(had.at(-1));
  });

  it('deals the one that was named, with its parts', () => {
    expect(dealTheme('heist', ['heist'])).toEqual({ theme: 'heist', roles: themeOf('heist').parts.map((p) => p.id) });
    expect(themeOf('from-the-future').question).toBeTruthy();
  });
});
