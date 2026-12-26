// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('../../../shared/services/firebase', () => ({ firebaseEnabled: false }));
import LocalSession from './LocalSession';
import { suggestionsFor } from '../categories';

const players = [{ id: 'a', name: 'Ann', animeList: [] }, { id: 'b', name: 'Ben', animeList: [] }];
const open = () => render(
  <LocalSession
    players={players}
    rounds={1}
    proposalCap={6}
    categoryPool="characters"
    categorySource="table"
    onFinish={() => {}}
    onQuit={() => {}}
  />,
);
const listed = () => screen.getAllByRole('button').filter((b) => b.hasAttribute('aria-pressed'));

beforeEach(() => localStorage.clear());
afterEach(cleanup);

it('shows the whole list, narrows it by typing, and keeps it when one is taken', async () => {
  const user = userEvent.setup();
  open();
  await user.click(screen.getByRole('button', { name: /looking away — Ready/ }));
  expect(listed()).toHaveLength(suggestionsFor('characters').length);

  await user.click(screen.getByRole('button', { name: 'Can fly' }));
  expect(listed()).toHaveLength(suggestionsFor('characters').length);
  expect(screen.getByRole('button', { name: 'Lock in “Can fly”' })).toBeTruthy();

  const box = screen.getByRole('textbox');
  await user.clear(box);
  await user.type(box, 'glasses');
  expect(listed().map((b) => b.textContent)).toEqual(['Wears glasses']);
});

// Ann comes back to the device to pick for Ben: nothing about the list may have
// changed, or the difference is Ann's category.
it('does not give away the clause just locked for the player now picking', async () => {
  const user = userEvent.setup();
  localStorage.setItem('anitag_custom_categories', JSON.stringify([{ id: 'custom_x', label: 'Owns a boat', custom: true }]));
  const look = () => listed().map((b) => [b.textContent, b.className]);
  open();
  await user.click(screen.getByRole('button', { name: /looking away — Ready/ }));
  const before = look();
  expect(before[0][0]).toContain('Owns a boat');
  await user.click(listed()[0]);
  await user.click(screen.getByRole('button', { name: /^Lock in “/ }));
  await user.click(screen.getByRole('button', { name: /looking away — Ready/ }));
  expect(look()).toEqual(before);
});
