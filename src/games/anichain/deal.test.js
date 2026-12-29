import { describe, expect, it } from 'vitest';
import { chainPool, dealCard, drawCharacter } from './deal';
import { castIndex } from './chainWords';

const show = (title, names, role = 'MAIN') => ({ title, characters: names.map((name) => ({ name, role, imageUrl: `https://x/${name}.jpg` })) });

const players = [
  { id: 'a', animeList: [show('Naruto', ['Naruto Uzumaki', 'Sasuke Uchiha']), show('Bleach', ['Ichigo Kurosaki'])] },
  { id: 'b', animeList: [show('Naruto', ['Naruto Uzumaki', 'Sasuke Uchiha'])] },
  { id: 'c', animeList: [show('One Piece', ['Monkey D. Luffy']), show('Side', ['Extra Person'], 'SUPPORTING')] },
];

describe('chainPool', () => {
  it('keeps main characters, or everyone when nobody is marked main', () => {
    expect(chainPool(players, 'main').map((c) => c.entry.name)).not.toContain('Extra Person');
    expect(chainPool(players, 'all').map((c) => c.entry.name)).toContain('Extra Person');
    const nobodyMain = [{ id: 'x', animeList: [show('Side', ['Extra Person'], 'SUPPORTING')] }];
    expect(chainPool(nobodyMain, 'main')).toHaveLength(1);
  });
});

describe('drawCharacter', () => {
  it('prefers someone a giver and a guesser both hold', () => {
    for (let i = 0; i < 20; i++) {
      const c = drawCharacter(players, { givers: ['a', 'c'], guessers: ['b'] }, () => (i / 20));
      expect(['Naruto Uzumaki', 'Sasuke Uchiha']).toContain(c.name);
    }
  });

  it('falls back to what a giver holds, then to anyone, and never repeats', () => {
    const c = drawCharacter(players, { givers: ['c'], guessers: ['a'] }, () => 0);
    expect(['Monkey D. Luffy']).toContain(c.name);
    const used = chainPool(players).map((x) => x.entry.id);
    expect(drawCharacter(players, { used })).toBeNull();
  });

  it('deals a card with its banned words', () => {
    const c = drawCharacter(players, { givers: ['a'], guessers: ['b'] }, () => 0);
    const card = dealCard(castIndex(players), c);
    expect(card.character).toEqual(c);
    expect(card.banned.map((b) => b.word)).toContain('naruto');
  });
});

describe('drawCharacter and the last few games', () => {
  const both = Array.from({ length: 10 }, (_, i) => `Shared ${i}`);
  const table = [
    { id: 'a', animeList: [show('Both', both), show('Only A', ['Lone One'])] },
    { id: 'b', animeList: [show('Both', both)] },
  ];
  const keys = chainPool(table).filter((c) => c.owners.size === 2).map((c) => c.entry.id);
  const draws = (recent) => new Set(Array.from({ length: 100 }, (_, i) => (
    drawCharacter(table, { givers: ['a'], guessers: ['b'], recent }, () => i / 100).key)));

  it('leans fresh, but never past what both sides know', () => {
    expect([...draws(new Set(keys.slice(0, 2)))].sort()).toEqual(keys.slice(2).sort());
    expect([...draws(new Set(keys))].sort()).toEqual([...keys].sort());
  });
});
