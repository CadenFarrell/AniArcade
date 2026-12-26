import { describe, it, expect } from 'vitest';
import { castmates, isCorrectGuess } from './guessMatch';

const spike = { name: 'Spike Spiegel' };
const withNicks = { name: 'Edward Elric', nicknames: ['Fullmetal', 'Ed'] };

describe('isCorrectGuess', () => {
  it('accepts the exact name, ignoring case and padding', () => {
    expect(isCorrectGuess(spike, 'Spike Spiegel')).toBe(true);
    expect(isCorrectGuess(spike, '  spike spiegel  ')).toBe(true);
    expect(isCorrectGuess(spike, 'SPIKE SPIEGEL')).toBe(true);
  });

  it('accepts a partial name, because players say the first name out loud', () => {
    expect(isCorrectGuess(spike, 'spike')).toBe(true);
    expect(isCorrectGuess(spike, 'spiegel')).toBe(true);
  });

  it('refuses a chunk of a word, so nobody can fish', () => {
    expect(isCorrectGuess(spike, 'spi')).toBe(false);
    expect(isCorrectGuess({ name: 'Levi Ackerman' }, 'ack')).toBe(false);
  });

  it('refuses a part of the name a castmate shares', () => {
    const list = [{ title: 'Attack on Titan', characters: [{ name: 'Levi Ackerman' }, { name: 'Mikasa Ackerman' }] }];
    const levi = { name: 'Levi Ackerman', series: 'Attack on Titan' };
    const others = castmates(levi, list);
    expect(isCorrectGuess(levi, 'ackerman', others)).toBe(false);
    expect(isCorrectGuess(levi, 'levi', others)).toBe(true);
    expect(castmates(levi, [])).toEqual([]);
  });

  it('rejects an empty or whitespace-only guess', () => {
    expect(isCorrectGuess(spike, '')).toBe(false);
    expect(isCorrectGuess(spike, '   ')).toBe(false);
  });

  it('rejects a different character', () => {
    expect(isCorrectGuess(spike, 'faye valentine')).toBe(false);
  });

  it('accepts a nickname the same way it accepts the name', () => {
    expect(isCorrectGuess(withNicks, 'Fullmetal')).toBe(true);
  });

  it('takes a short nickname whole, never the start of a longer one', () => {
    expect(isCorrectGuess(withNicks, 'Ed')).toBe(true);
    expect(isCorrectGuess({ name: 'Someone', nicknames: ['Edward'] }, 'ed')).toBe(false);
  });

  it('handles a character with no nicknames at all', () => {
    expect(isCorrectGuess(spike, 'nope')).toBe(false);
    expect(isCorrectGuess({ name: 'Spike', nicknames: [] }, 'nope')).toBe(false);
  });
});
