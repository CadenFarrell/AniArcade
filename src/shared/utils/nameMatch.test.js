import { describe, expect, it } from 'vitest';
import { matchesName } from './nameMatch';

describe('matchesName', () => {
  it('takes the whole name or whole words of it, in any order', () => {
    for (const t of ['Levi Ackerman', 'ackerman levi', 'levi', 'ACKERMAN']) expect(matchesName('Levi Ackerman', t), t).toBe(true);
    expect(matchesName('C.C.', 'cc')).toBe(true);
    expect(matchesName('Monkey D. Luffy', 'luffy')).toBe(true);
  });

  it('forgives long vowels and one wrong letter in a long word', () => {
    expect(matchesName('Kazuma Satou', 'sato')).toBe(true);
    expect(matchesName('Levi Ackerman', 'akerman')).toBe(true);
    expect(matchesName('Sasuke Uchiha', 'sasuek')).toBe(true);
    expect(matchesName('Levi', 'Levy')).toBe(false);
    expect(matchesName('Naruto Uzumaki', 'boruto')).toBe(false);
  });

  it('refuses chunks, filler and initials', () => {
    for (const t of ['ack', 'lev', '', '  ', 'l']) expect(matchesName('Levi Ackerman', t), t).toBe(false);
    expect(matchesName('Princess of the Klaxosaurs', 'the')).toBe(false);
    expect(matchesName('Monkey D. Luffy', 'd')).toBe(false);
  });

  it('refuses what fits somebody else as well, but not the whole name', () => {
    const others = ['Levi Ackerman', 'Mikasa Ackerman'];
    expect(matchesName('Levi Ackerman', 'ackerman', others)).toBe(false);
    expect(matchesName('Levi Ackerman', 'levi', others)).toBe(true);
    expect(matchesName('Sakura', 'sakura', ['Sakura Haruno'])).toBe(true);
    expect(matchesName('Sakura Haruno', 'sakura', ['Sakura'])).toBe(false);
  });
});
