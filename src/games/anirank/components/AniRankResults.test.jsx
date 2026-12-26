// @vitest-environment jsdom
//
// The boards behind "See board" on both results screens, and the subject's
// points said as a sum that matches what rules.js banks.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AniRankFinal from './AniRankFinal';
import AniRankResults from './AniRankResults';
import { READER_BONUS, finalScores } from '../rules';
import { roundResult } from '../utils/roundResult';
import { renderArcade } from '../../../shared/testing/arcade';

vi.mock('../../../shared/services/firebase', () => ({ firebaseEnabled: false }));
afterEach(cleanup);

const players = [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Ben' }, { id: 'c', name: 'Cat' }];
const deck = [0, 1, 2, 3].map((i) => ({ id: `s${i}`, title: `Show ${i}`, value: null }));
const order = (...ids) => ids.map((i) => deck[i]);
const boards = { a: order(0, 1, 2, 3), b: order(0, 1, 3, 2), c: order(3, 2, 1, 0) };
const round = { boards, deck, axis: 'best', subjectId: 'a' };
const scores = finalScores({ deck, boards, subjectId: 'a' }, ['a', 'b', 'c'], { opinion: true });

describe('a taste round’s points', () => {
  it('gives the average the subject was really paid, before the bonus', () => {
    const result = roundResult({ players, ...round });
    expect(result.guesses).toEqual([5, 0]);
    expect(result.scores).toEqual(scores);
    expect(scores).toEqual({ a: 3, b: 5 + READER_BONUS, c: 0 });
  });

  it('says the sum on the results', () => {
    renderArcade(<AniRankResults players={players} {...round} totalScores={scores} roundScores={scores} />);
    expect(screen.getByText('Ann scored 3, the average of 5 and 0.')).toBeTruthy();
  });

  it('explains nothing when no points were given', () => {
    renderArcade(<AniRankResults players={players} {...round} scoring={false} totalScores={{}} />);
    expect(screen.queryByText('How points work')).toBe(null);
    expect(screen.getAllByRole('button', { name: /^See board for / })).toHaveLength(3);
  });
});

describe('see board', () => {
  it('opens one player’s board at a time', async () => {
    const user = userEvent.setup();
    renderArcade(<AniRankResults players={players} {...round} totalScores={scores} />);
    await user.click(screen.getByRole('button', { name: 'See board for Ben' }));
    expect(screen.getByRole('button', { name: 'Hide board for Ben' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'See board for Cat' }));
    expect(screen.getAllByRole('button', { name: /^Hide board/ })).toHaveLength(1);
  });

  it('is still there on the final scores', async () => {
    const user = userEvent.setup();
    renderArcade(<AniRankFinal players={players} totalScores={scores} rounds={1} played={1} lastRound={round} />);
    expect(screen.getByRole('heading', { name: 'Last round’s boards' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'See board for Ben' }));
    expect(screen.getByText(/Show 3: you placed it 3, it belonged at 4/)).toBeTruthy();
  });
});
