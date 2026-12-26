import { describe, expect, it } from 'vitest';
import { CODE_RE, cleanCode, generateCode } from './codes';

describe('codes', () => {
  it('are made from the alphabet they are checked against', () => {
    for (const r of [0, 0.5, 0.999999]) expect(generateCode(() => r)).toMatch(CODE_RE);
    expect('ABC0E').not.toMatch(CODE_RE);
  });
  it('are cleaned as typed', () => {
    expect(cleanCode(' ab c23 ')).toBe('ABC23');
    expect(cleanCode(null)).toBe('');
  });
});
