import { describe, expect, it } from 'vitest';
import { MOVES, answersOf, isShow, moveOf } from './moves';
import { MOVE_SOURCES } from './moveSources';

describe('the moves deck', () => {
  it('has one id and one complete entry per move', () => {
    expect(new Set(MOVES.map((m) => m.id)).size).toBe(MOVES.length);
    for (const m of MOVES) {
      expect(m.name && m.by && m.shows.length, m.id).toBeTruthy();
      for (const s of m.shows) expect(isShow([s], s), `${m.id}: ${s}`).toBe(true);
      expect(moveOf(m.id)).toBe(m);
    }
  });

  // A move nothing backs up marks a player who knows the show wrong.
  it('names the page that confirms each move', () => {
    expect(Object.keys(MOVE_SOURCES).sort()).toEqual(MOVES.map((m) => m.id).sort());
    for (const [id, [page]] of Object.entries(MOVE_SOURCES)) expect(page, id).toBeTruthy();
  });

  // Two cards one answer fits would mark a right guess on one and a wrong on
  // the other, with nothing on screen to say which was meant.
  it('never lets two moves share an answer', () => {
    const seen = new Map();
    for (const m of MOVES) {
      for (const a of answersOf(m)) {
        expect(a.length, m.id).toBeGreaterThan(1);
        expect(seen.get(a) ?? m.id, `"${a}"`).toBe(m.id);
        seen.set(a, m.id);
      }
    }
  });

  it('knows a show by the start of its title, in whole words', () => {
    expect(isShow(['Naruto'], 'Naruto: Shippuden')).toBe(true);
    expect(isShow(['Demon Slayer'], 'Demon Slayer: Kimetsu no Yaiba')).toBe(true);
    expect(isShow(['One-Punch Man'], 'One Punch Man Season 2')).toBe(true);
    expect(isShow(['Fate'], 'Fate/Zero')).toBe(true);
    expect(isShow(['Akira'], 'Akiramenai')).toBe(false);
    expect(isShow(['Naruto'], 'Boruto: Naruto Next Generations')).toBe(false);
  });
});
