import { describe, expect, it } from 'vitest';
import { asQuestion } from './asQuestion';

describe('asQuestion', () => {
  it.each([
    ['am I human', 'am I human?'],
    ['am I human?', 'am I human?'],
    ['am I human???', 'am I human?'],
    ['am I human ? ', 'am I human?'],
    ['am I human?!', 'am I human?'],
    ['am I human.', 'am I human?'],
    ['am I human？', 'am I human?'],
    ['am I from Steins;Gate 0', 'am I from Steins;Gate 0?'],
    ['is it K-On! or not', 'is it K-On! or not?'],
  ])('%s', (typed, sent) => {
    expect(asQuestion(typed)).toBe(sent);
  });

  it('is empty when there are no words', () => {
    for (const raw of ['', '   ', '???', ' ? ', null, undefined]) expect(asQuestion(raw)).toBe('');
  });
});
