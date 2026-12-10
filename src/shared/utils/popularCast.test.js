import { describe, expect, it } from 'vitest';
import { castFromPages, edgesFor } from './popularCast';

const node = (id, name, { image = `${name}.png`, favourites = 100 } = {}) => ({
  id, name: { full: name }, gender: 'Female', image: { large: image }, description: '', favourites,
});
const pages = new Map([
  ['1:1', { genres: ['Drama'], hasNextPage: true, edges: [{ role: 'MAIN', node: node(1, 'Frieren') }, { role: 'SUPPORTING', node: node(2, 'Heiter', { favourites: 9000 }) }] }],
  ['1:2', { genres: ['Drama'], hasNextPage: false, edges: [{ role: 'MAIN', node: node(3, 'Fern') }, { role: 'MAIN', node: node(4, 'Faceless', { image: '' }) }] }],
  ['2:1', { genres: [], hasNextPage: false, edges: [{ role: 'SUPPORTING', node: node(5, 'Extra') }] }],
]);
const show = (anilistId, title) => ({ anilistId, title, cover: `${title}.jpg`, year: 2023, popularity: 1000 });

describe('castFromPages', () => {
  it('reads every page the pack holds for a show', () => {
    expect(edgesFor(pages, 1)).toHaveLength(4);
    expect(edgesFor(pages, 3)).toEqual([]);
  });

  it('keeps the main cast with a portrait, in the profile’s anime shape', () => {
    const [entry, ...rest] = castFromPages([show(1, 'Frieren'), show(2, 'Side Show'), show(3, 'Not In Pack')], pages);
    expect(rest).toEqual([]);
    expect(entry).toMatchObject({ id: 'anilist_anime_1', title: 'Frieren', coverImageUrl: 'Frieren.jpg', startDate: { year: 2023 } });
    expect(entry.characters.map((c) => [c.name, c.role, c.genres])).toEqual([
      ['Frieren', 'Main', ['Drama']], ['Fern', 'Main', ['Drama']],
    ]);
  });

  it('gives the same pool for the same input', () => {
    expect(castFromPages([show(1, 'Frieren')], pages)).toEqual(castFromPages([show(1, 'Frieren')], pages));
  });
});
