// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('../../../shared/services/firebase', () => ({ firebaseEnabled: false }));
import LocalSession from './LocalSession';

// A hint from asking to landing, through the real local session: one device is
// every player, so the same screen asks, answers and carries on.
const players = [{ id: 'a', name: 'Ann', animeList: [] }, { id: 'b', name: 'Ben', animeList: [] }];
const open = (props = {}) => render(
  <LocalSession
    players={players}
    rounds={1}
    proposalCap={6}
    categoryPool="characters"
    categorySource="random"
    onFinish={() => {}}
    onQuit={() => {}}
    {...props}
  />,
);

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('hints on the turn screen', () => {
  it('asks, lets somebody name one that fits, and leaves the turn where it was', async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole('button', { name: /^get a hint/i }));
    await user.type(screen.getByRole('textbox', { name: 'A character that fits' }), 'Levi');
    await user.click(screen.getByRole('button', { name: 'Give this hint' }));
    expect(screen.getByText('4 names left')).toBeTruthy();
    expect(screen.getByRole('heading', { name: "Ann's turn" })).toBeTruthy();
    expect(screen.getByText('Hint')).toBeTruthy();
  });

  it('can be called off for nothing', async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole('button', { name: /^get a hint/i }));
    await user.click(screen.getByRole('button', { name: 'Never mind the hint' }));
    expect(screen.getByText('6 names left')).toBeTruthy();
  });

  it('is not offered when the table turned hints off', () => {
    open({ hints: false });
    expect(screen.queryByRole('button', { name: /hint/i })).toBeNull();
  });
});
