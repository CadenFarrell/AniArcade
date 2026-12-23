import { existsSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { GAME_ART } from './gameArt';
import { GAME_ART_CREDITS } from './gameArtCredits';

vi.mock('../services/firebase', () => ({ firebaseEnabled: false }));

const { games } = await import('../../hub/registry');
const PUBLIC = new URL('../../../public', import.meta.url);

// A game with no print is not an error anywhere: Backdrop falls back to the
// arcade's own, and the new game looks like the hub.
describe('the print behind each game', () => {
  it.each(games.map((g) => [g.id]))('%s has one, on disk, versioned and credited', (id) => {
    const art = GAME_ART[id];
    expect(art, `add ${id} to gameArt.js`).toBeTruthy();
    // firebase.json serves /art/games/ immutable: a changed file needs a new name.
    expect(art.src).toMatch(new RegExp(`^/art/games/${id}-v\\d+\\.webp$`));
    expect(existsSync(new URL(`.${art.src}`, `${PUBLIC.href}/`))).toBe(true);
    expect(art.focus).toMatch(/^\d+% \d+%$/);
    expect(art.sun).toHaveLength(2);

    const credit = GAME_ART_CREDITS[id];
    expect(credit, `add ${id} to gameArtCredits.js`).toBeTruthy();
    expect(credit.licence).toBe('Public domain (CC0)');
    expect(credit.url).toMatch(/^https:\/\/www\.metmuseum\.org\/art\/collection\/search\/\d+$/);
  });

  it('gives no two games the same print, and keeps none for a game that is gone', () => {
    const ids = games.map((g) => g.id).sort();
    expect(Object.keys(GAME_ART).sort()).toEqual(ids);
    expect(Object.keys(GAME_ART_CREDITS).sort()).toEqual(ids);
    expect(new Set(Object.values(GAME_ART_CREDITS).map((c) => c.url)).size).toBe(ids.length);
  });
});
