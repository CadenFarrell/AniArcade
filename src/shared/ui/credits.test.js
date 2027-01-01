import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART, LOGO, MUSIC, SOUND_PACKS } from './credits';

// Every failure here is a silent one in the browser: a print that is missing
// renders an empty panel, and a 404 under /art/ is not a console error anybody
// reads.
const PUBLIC = new URL('../../../public', import.meta.url);

describe('the prints', () => {
  it.each(Object.entries(ART))('%s ships its file and is a public-domain museum object', (_key, art) => {
    expect(existsSync(new URL(`.${art.src}`, `${PUBLIC.href}/`))).toBe(true);
    expect(art.licence).toBe('Public domain (CC0)');
    expect(art.url).toMatch(/^https:\/\/www\.metmuseum\.org\//);
  });
});

describe('the logo', () => {
  it('ships its file and is CC0', () => {
    expect(existsSync(new URL(`.${LOGO.src}`, `${PUBLIC.href}/`))).toBe(true);
    expect(LOGO.licence).toBe('Public domain (CC0)');
  });

  // Named by the screens that draw them, so a typo is a missing picture nobody sees.
  it.each([
    'title-wink-3', 'tails-3', 'rest-wink-3', 'rest-grin-3', 'rest-happy-3', 'rest-worry-3', 'rest-surprise-3',
    'side-grin-3', 'up-grin-3', 'up-happy-3', 'up-wink-3',
  ])('Kachi’s %s picture ships', (name) => {
    expect(existsSync(new URL(`./kachi/${name}.webp`, `${PUBLIC.href}/`))).toBe(true);
  });
});

describe('the sounds', () => {
  it.each(SOUND_PACKS.map((s) => [s.title, s]))('%s is CC0, with its artist and page', (_title, s) => {
    expect(s.licence).toBe('Public domain (CC0)');
    expect(s.artist).toBeTruthy();
    expect(s.url).toMatch(/^https:/);
  });
});

describe('the music', () => {
  it.each(MUSIC.map((m) => [m.title, m]))('%s ships its file, versioned, and is CC0', (_title, m) => {
    expect(existsSync(new URL(`.${m.src}`, `${PUBLIC.href}/`))).toBe(true);
    // firebase.json serves /music/ immutable: a changed file needs a new name.
    expect(m.src).toMatch(/^\/music\/[a-z-]+-v\d+\.mp3$/);
    expect(m.licence).toBe('Public domain (CC0)');
  });
});
