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
const sections = () => screen.getAllByRole('button').filter((b) => b.hasAttribute('aria-expanded'));

beforeEach(() => localStorage.clear());
afterEach(cleanup);

it('folds the whole list into sections, one open at a time, and searches them all', async () => {
  const user = userEvent.setup();
  open();
  await user.click(screen.getByRole('button', { name: /looking away\. Ready/ }));
  // Everything starts closed, and the counts add up to the whole list.
  expect(listed()).toHaveLength(0);
  const total = sections().reduce((n, b) => n + Number(b.textContent.match(/\((\d+)\)/)[1]), 0);
  expect(total).toBe(suggestionsFor('characters').length);

  await user.click(screen.getByRole('button', { name: /^Fighting and powers/ }));
  await user.click(screen.getByRole('button', { name: 'Can fly' }));
  // Opening another closes the first, which stays marked as holding the choice.
  await user.click(screen.getByRole('button', { name: /^Looks/ }));
  expect(screen.queryByRole('button', { name: 'Can fly' })).toBeNull();
  expect(screen.getByRole('button', { name: /^Fighting and powers.*has your choice/ })).toBeTruthy();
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
  open();
  // Every section in turn, as somebody hunting for a difference would read it.
  const look = async () => {
    const seen = [sections().map((b) => [b.textContent, b.getAttribute('aria-expanded')])];
    for (const name of sections().map((b) => b.textContent)) {
      const bar = () => sections().find((b) => b.textContent === name);
      if (bar().getAttribute('aria-expanded') === 'false') await user.click(bar());
      seen.push(listed().map((b) => [b.textContent, b.className]));
    }
    return seen;
  };
  await user.click(screen.getByRole('button', { name: /looking away\. Ready/ }));
  const before = await look();
  expect(before[1][0][0]).toContain('Owns a boat');
  await user.click(screen.getByRole('button', { name: /^Your own \(/ }));
  await user.click(listed()[0]);
  await user.click(screen.getByRole('button', { name: /^Lock in “/ }));
  await user.click(screen.getByRole('button', { name: /looking away\. Ready/ }));
  expect(await look()).toEqual(before);
});
