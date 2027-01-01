// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('../../../shared/services/firebase');
vi.mock('../hooks/useCategoriesRound', () => ({ useCategoriesRound: vi.fn() }));
import { useCategoriesRound } from '../hooks/useCategoriesRound';
import ProfileProvider from '../../../shared/context/ProfileProvider';
import AniTagResults from './AniTagResults';
import LocalSession from './LocalSession';

const players = [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Ben' }];
const explain = [
  { playerId: 'a', took: true, solved: true, guess: 'wears glasses', used: 3, points: 7, category: 'glasses' },
  { playerId: 'b', took: true, solved: false, guess: '', used: 10, points: 0, category: 'villain' },
];
afterEach(cleanup);

function atTheEnd(rounds) {
  useCategoriesRound.mockReturnValue({
    phase: 'roundEnd', roundNumber: 1, totalRounds: rounds, isFinalRound: rounds === 1,
    explain, totalScores: { a: 7, b: 0 }, log: ['line'],
  });
  const onFinish = vi.fn();
  render(<ProfileProvider><LocalSession players={players} rounds={rounds} onFinish={onFinish} onQuit={() => {}} /></ProfileProvider>);
  return onFinish;
}

describe('a one-round AniTag game', () => {
  it('goes straight to the final scores, with the round’s rows', () => {
    const onFinish = atTheEnd(1);
    expect(onFinish.mock.calls).toEqual([[{ a: 7, b: 0 }, ['line'], explain]]);
    expect(screen.queryByText(/Round 1 of/)).toBeNull();
  });

  it('a longer game still stops between rounds', () => {
    expect(atTheEnd(3)).not.toHaveBeenCalled();
    expect(screen.getByText('Round 1 of 3')).toBeTruthy();
  });

  it('shows the rows on the final scores only when it is given them', () => {
    const props = { players, totalScores: { a: 7, b: 0 }, onBack: () => {} };
    const { rerender } = render(<ProfileProvider><AniTagResults {...props} /></ProfileProvider>);
    expect(screen.queryByText('Everyone’s round')).toBeNull();
    rerender(<ProfileProvider><AniTagResults {...props} explain={explain} /></ProfileProvider>);
    expect(screen.getByText('Got it with “wears glasses”')).toBeTruthy();
  });
});
