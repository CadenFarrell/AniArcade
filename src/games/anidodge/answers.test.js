import { describe, expect, it } from 'vitest';
import { answersFor, buildIndex, judgeAnswer, promptText, sameAnswer } from './answers';
import { PLAYERS } from './testTable';

const index = buildIndex(PLAYERS);
const rung = (of, parts) => ({ of, parts, text: null, ladder: 0, depth: parts.length });

describe('promptText', () => {
  it('reads a show rung as one sentence, whatever order the parts came in', () => {
    expect(promptText(rung('shows', []))).toBe('Any anime');
    expect(promptText(rung('shows', [{ t: 'genre', k: 'action', l: 'Action' }]))).toBe('Action anime');
    expect(promptText(rung('shows', [
      { t: 'studio', k: 'studio alpha', l: 'Studio Alpha' },
      { t: 'genre', k: 'action', l: 'Action' },
      { t: 'decade', k: '2000', l: '2000s' },
      { t: 'format', k: 'MOVIE', l: 'films' },
    ]))).toBe('Action anime films from the 2000s animated by Studio Alpha');
    expect(promptText(rung('shows', [{ t: 'source', k: 'ORIGINAL', l: '' }]))).toBe('Anime with an original story');
  });

  it('reads a character rung the same way', () => {
    expect(promptText(rung('characters', []))).toBe('Any anime character');
    expect(promptText(rung('characters', [
      { t: 'mains', k: 'show a story', l: 'Show A Story' },
      { t: 'gender', k: 'Female', l: 'female' },
    ]))).toBe('Female main characters from Show A Story');
    expect(promptText(rung('characters', [
      { t: 'hair', k: 'pink', l: 'pink hair' },
      { t: 'eyes', k: 'blue', l: 'blue eyes' },
    ]))).toBe('Characters with pink hair and blue eyes');
    expect(promptText({ of: 'any', parts: [], text: 'Anime with a cat' })).toBe('Anime with a cat');
  });
});

describe('judgeAnswer', () => {
  const action = rung('shows', [{ t: 'genre', k: 'action', l: 'Action' }]);

  it('is right for an answer on record, by any spelling of the title', () => {
    expect(answersFor(index, action).size).toBe(12);
    expect(judgeAnswer(index, action, 'Show A Story')).toMatchObject({ verdict: 'right', key: 'show a story' });
    // Show E is index 4: Action (4 % 4 = 0).
    expect(judgeAnswer(index, action, '  show   E story ')).toMatchObject({ verdict: 'right', label: 'Show E Story' });
  });

  it('is wrong for a show we know is not one, and says why', () => {
    expect(judgeAnswer(index, action, 'Show B Story')).toMatchObject({ verdict: 'wrong', why: 'not listed in that genre' });
    const films = rung('shows', [{ t: 'format', k: 'MOVIE', l: 'films' }]);
    expect(judgeAnswer(index, films, 'Show A Story')).toMatchObject({ verdict: 'wrong', why: 'a TV series' });
  });

  it('sends what it has never heard of to the table, and a blank is wrong', () => {
    expect(judgeAnswer(index, action, 'Cowboy Bebop')).toMatchObject({ verdict: 'pending', key: '?cowboy bebop' });
    expect(judgeAnswer(index, action, '  ')).toMatchObject({ verdict: 'wrong', why: 'blank', text: '' });
  });

  it('rules a known character out only on their full name', () => {
    const femaleA = rung('characters', [
      { t: 'cast', k: 'show a story', l: 'Show A Story' },
      { t: 'gender', k: 'Female', l: 'female' },
    ]);
    expect(judgeAnswer(index, femaleA, 'Hero0 Clan0')).toMatchObject({ verdict: 'right' });
    expect(judgeAnswer(index, femaleA, 'Hero0 Clan1')).toMatchObject({ verdict: 'wrong', why: 'listed as male' });
    expect(judgeAnswer(index, femaleA, 'Hero1 Clan0')).toMatchObject({ verdict: 'wrong', why: 'not in this show' });
    // A first name alone that fits nobody here is the table's to rule on.
    expect(judgeAnswer(index, femaleA, 'Clan1')).toMatchObject({ verdict: 'pending' });
  });

  it('marks every answer to a written prompt for the table, but still says what it took it for', () => {
    const written = { of: 'any', parts: [], text: 'Shows with a cat' };
    expect(judgeAnswer(index, written, 'show a story')).toMatchObject({ verdict: 'pending', key: 'show a story', label: 'Show A Story' });
  });
});

describe('sameAnswer', () => {
  it('matches one show or character however it was typed', () => {
    const a = { text: 'Kakashi', key: '?kakashi', label: 'Kakashi' };
    const b = { text: 'Kakashi Hatake', key: 'kakashi hatake', label: 'Kakashi Hatake' };
    expect(sameAnswer(a, b)).toBe(true);
    expect(sameAnswer({ text: 'Naruto', key: 'naruto', label: 'Naruto' }, { text: 'naruto', key: 'naruto', label: 'Naruto' })).toBe(true);
  });

  it('keeps two answers on record apart by their key, and never matches a blank', () => {
    expect(sameAnswer({ text: 'Hero0 Clan0', key: 'hero0 clan0' }, { text: 'Hero0 Clan1', key: 'hero0 clan1' })).toBe(false);
    expect(sameAnswer({ text: '' }, { text: '' })).toBe(false);
    // An initial is not a name: "D" alone matches nothing.
    expect(sameAnswer({ text: 'D', key: '?d' }, { text: 'Monkey D. Luffy', key: '?monkey d. luffy' })).toBe(false);
  });
});
