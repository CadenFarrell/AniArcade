// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('../../../shared/services/firebase');
import ProfileProvider from '../../../shared/context/ProfileProvider';
import Leaderboard from './Leaderboard';

afterEach(cleanup);

it('tells a one-round match’s round on the final results, and no other match’s', () => {
  const players = [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Ben' }];
  const roundHistory = [[
    { playerId: 'b', name: 'Ben', unsolved: true, points: 0, turnsUsed: 6, character: { name: 'Goku' } },
    { playerId: 'a', name: 'Ann', position: 1, points: 3, turnsUsed: 3, character: { name: 'Levi' } },
  ]];
  const tree = (rounds) => (
    <ProfileProvider>
      <Leaderboard players={players} totalScores={{ a: 3, b: 0 }} roundNumber={1} roundHistory={roundHistory} rounds={rounds} onEditLists={() => {}} />
    </ProfileProvider>
  );
  const { rerender } = render(tree(1));
  expect(screen.getByText('as Levi')).toBeTruthy();
  expect(screen.getByText('as Goku').parentElement.textContent).toContain('Out');
  rerender(tree(2));
  expect(screen.queryByText('as Levi')).toBeNull();
});
