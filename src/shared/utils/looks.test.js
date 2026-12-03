import { describe, it, expect } from 'vitest';
import { acceptedFor, clearlyNot, colourKey, isLooks, nearColours } from './looks';
import { validateFact } from './facts';

describe('colourKey', () => {
  it('folds what people type to the pack’s colour ids, per trait', () => {
    expect(colourKey('hair', 'Blond')).toBe('blonde');
    expect(colourKey('hair', 'golden hair')).toBe('blonde');
    expect(colourKey('eyes', 'gold')).toBe('yellow');
    expect(colourKey('hair', 'Light blue-haired')).toBe('blue');
    expect(colourKey('eyes', 'GRAY eyes')).toBe('grey');
    expect(colourKey('hair', 'silver')).toBe('silver');
    expect(colourKey('hair', 'plaid')).toBe('plaid');
  });

  it('takes "silver" for white or grey hair only', () => {
    expect(acceptedFor('hair', ['white'])).toEqual(['white', 'silver']);
    expect(acceptedFor('hair', ['black'])).toEqual(['black']);
    expect(acceptedFor('eyes', ['grey'])).toEqual(['grey']);
  });
});

describe('near colours', () => {
  it('counts a near colour as not clearly different, both ways round', () => {
    expect(nearColours(['white']).has('grey')).toBe(true);
    expect(nearColours(['grey']).has('white')).toBe(true);
    expect(clearlyNot(['blonde'], 'orange')).toBe(false);
    expect(clearlyNot(['black'], 'blonde')).toBe(true);
    // Unknown is never "clearly not".
    expect(clearlyNot(undefined, 'blonde')).toBe(false);
    expect(clearlyNot([], 'blonde')).toBe(false);
  });
});

describe('isLooks', () => {
  it('takes one or two known colours per trait and a glasses flag', () => {
    expect(isLooks({ hair: ['brown', 'black'], eyes: ['green'], glasses: false })).toBe(true);
    expect(isLooks({ eyes: ['yellow'], glasses: true })).toBe(true);
    expect(isLooks({ hair: ['yellow'], glasses: false })).toBe(false); // yellow hair is blonde
    expect(isLooks({ hair: ['red', 'pink', 'white'], glasses: false })).toBe(false);
    expect(isLooks({ hair: ['red', 'red'], glasses: false })).toBe(false);
    expect(isLooks({ glasses: true })).toBe(false);
    expect(isLooks({ hair: ['red'] })).toBe(false);
    expect(isLooks({ hair: ['red'], glasses: false, breasts: 'large' })).toBe(false);
  });

  it('is the pack’s character field', () => {
    const row = (value) => ({ kind: 'character', key: 'frieren', field: 'looks', value });
    expect(validateFact(row({ hair: ['white'], eyes: ['green'], glasses: false })).ok).toBe(true);
    expect(validateFact({ ...row({ hair: ['white'], glasses: false }), kind: 'show' }).ok).toBe(false);
  });
});
