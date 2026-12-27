// @vitest-environment jsdom
//
// A tier list's two views through the real screens: the rows have to survive a
// look at the ranking, which is the whole promise of the toggle. Taps only,
// since jsdom cannot drag: where a drop lands is tiers.test.js's and
// tierDrop.test.js's, and playtest/browser/drag.spec.js drags for real.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TierMode from '../TierMode';
import { makeProfile, renderArcade, seedProfiles } from '../../../shared/testing/arcade';

vi.mock('../../../shared/services/firebase', () => ({ firebaseEnabled: false }));

const ana = makeProfile('Ana', 4);
beforeEach(() => { localStorage.clear(); seedProfiles([ana]); });
afterEach(cleanup);

const press = (user, name) => user.click(screen.getByRole('button', { name }));
const newBoard = async (user) => {
  renderArcade(<TierMode players={[ana]} sharedOnly={false} axis="best" format="tiers" onBack={() => {}} />);
  await press(user, /New list for Ana/);
  await press(user, 'Create');
};
const saved = () => Object.values(JSON.parse(localStorage.getItem('anirank_tier_lists'))[ana.id])[0];
const place = async (user, title, where) => {
  await press(user, title);
  await press(user, where);
};

it('numbers the rows as one ranking and brings them back', async () => {
  const user = userEvent.setup();
  await newBoard(user);
  expect(screen.getByText('Sort your shows into rows. Top row: Best. Bottom row: Worst.')).toBeTruthy();
  const titles = screen.getAllByRole('button', { name: /^Test Show/ }).map((b) => b.title);
  await place(user, titles[0], /Place in B/);
  await place(user, titles[1], /Place in S/);
  const { rows } = saved();

  await press(user, 'Ranking');
  expect(screen.queryByRole('dialog')).toBe(null);
  expect(screen.getByText('Put your shows in order. Number 1: Best. Last place: Worst.')).toBeTruthy();
  expect(screen.getAllByTitle(/^Test Show/).slice(0, 2).map((b) => b.textContent))
    .toEqual([`1${titles[1]}`, `2${titles[0]}`]);

  await press(user, 'Tiers');
  expect(saved()).toMatchObject({ format: 'tiers', rows });

  // Placed from the ranking: last, in the lowest row in use.
  await press(user, 'Ranking');
  await place(user, titles[2], /Place at the bottom/);
  expect(saved().rows[2].cards).toHaveLength(2);
});

it('ranks from nothing without filing it all under S', async () => {
  const user = userEvent.setup();
  await newBoard(user);
  await press(user, 'Ranking');
  const titles = screen.getAllByRole('button', { name: /^Test Show/ }).map((b) => b.title);
  await place(user, titles[0], /Place at the bottom/);
  await place(user, titles[1], /Place at the bottom/);
  await press(user, 'Tiers');
  expect(saved().rows.map((r) => r.cards.length)).toEqual([1, 1, 0, 0, 0]);
});

it('puts a held card in the place of the one tapped, in both views', async () => {
  const user = userEvent.setup();
  await newBoard(user);
  const [a, b, c, d] = screen.getAllByRole('button', { name: /^Test Show/ }).map((x) => x.title);
  const order = () => screen.getAllByTitle(/^Test Show/).slice(0, 3).map((x) => x.title);
  await place(user, a, 'Place in S');
  await place(user, b, 'Place in A');
  await place(user, c, a);
  expect(saved().rows.map((r) => r.cards.length)).toEqual([2, 1, 0, 0, 0]);
  expect(order()).toEqual([c, a, b]);

  // The rows keep their sizes: b is S now, and a is pushed into A.
  await press(user, 'Ranking');
  const line = screen.getByRole('slider', { name: 'Where S ends' });
  expect(line.getAttribute('aria-valuetext')).toBe('After number 2');
  await user.click(screen.getByTitle(b));
  await user.click(screen.getByTitle(c));
  expect(order()).toEqual([b, c, a]);
  expect(saved().rows.map((r) => r.cards.length)).toEqual([2, 1, 0, 0, 0]);

  // Back to the strip, which makes its row one smaller.
  await user.click(screen.getByTitle(c));
  await press(user, 'Unplace');
  expect(saved().rows.map((r) => r.cards.length)).toEqual([1, 1, 0, 0, 0]);

  // The strip only picks up: tapping a second unplaced card holds that one.
  await user.click(screen.getByTitle(c));
  await user.click(screen.getByTitle(d));
  expect(screen.getByText(`Holding ${d}`)).toBeTruthy();
  await press(user, 'Cancel');
  await user.type(screen.getByRole('searchbox'), 'zzz');
  expect(screen.getByText('Nothing matches that search.')).toBeTruthy();
});

it('can still place a held card while the rows are being edited', async () => {
  const user = userEvent.setup();
  await newBoard(user);
  await press(user, 'Edit rows');
  expect(screen.getByRole('textbox', { name: 'Rename row S' })).toBeTruthy();
  await place(user, /^Test Show A/, 'Place in S');
  expect(saved().rows[0].cards).toHaveLength(1);
  expect(screen.getByRole('textbox', { name: 'Rename row S' })).toBeTruthy();
});

it('moves where a tier ends from the keyboard, and keeps hold of the line', async () => {
  const user = userEvent.setup();
  await newBoard(user);
  const [a, b, c] = screen.getAllByRole('button', { name: /^Test Show/ }).map((x) => x.title);
  for (const title of [a, b, c]) await place(user, title, 'Place in S');
  await press(user, 'Ranking');
  const line = screen.getByRole('slider', { name: 'Where S ends' });
  act(() => line.focus());
  await user.keyboard('{ArrowUp}{ArrowUp}');
  expect(document.activeElement).toBe(line);
  expect(saved().rows.map((r) => r.cards)).toMatchObject([{ length: 1 }, { length: 2 }, [], [], []]);
  // Down again past the line under it, which it pushes along.
  await user.keyboard('{End}');
  expect(saved().rows.map((r) => r.cards.length)).toEqual([3, 0, 0, 0, 0]);
});

it('hides the tier lines for this list, and keeps its tiers', async () => {
  const user = userEvent.setup();
  await newBoard(user);
  const [a, b] = screen.getAllByRole('button', { name: /^Test Show/ }).map((x) => x.title);
  await place(user, a, 'Place in S');
  await place(user, b, 'Place in A');
  await press(user, 'Ranking');
  const { rows } = saved();
  await press(user, 'Hide tier lines');
  expect(screen.queryByRole('slider', { name: /ends$/ })).toBe(null);
  expect(saved().hideLines).toBe(true);
  expect(saved().rows).toEqual(rows);
  await press(user, 'Tiers');
  expect(saved().rows).toEqual(rows);
  await press(user, 'Ranking');
  await press(user, 'Show tier lines');
  expect(screen.getByRole('slider', { name: 'Where S ends' })).toBeTruthy();
  expect(saved().hideLines).toBeUndefined();
});

it('names a new list with Tab and makes it with Enter', async () => {
  const user = userEvent.setup();
  renderArcade(<TierMode players={[ana]} sharedOnly={false} axis="best" format="tiers" onBack={() => {}} />);
  await press(user, /New list for Ana/);
  expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Name' }));
  await user.keyboard('best');
  await user.tab();
  await user.keyboard('{Enter}');
  expect(saved().name).toBe('Best shows');
});

it('picks up the top match with Enter and goes back to the search once it is placed', async () => {
  const user = userEvent.setup();
  await newBoard(user);
  const title = screen.getAllByRole('button', { name: /^Test Show/ }).at(-1).title;
  const box = screen.getByRole('searchbox');
  await user.type(box, '{Enter}');
  expect(screen.queryByText(/^Holding/)).toBe(null);
  await user.type(box, `${title}{Enter}`);
  expect(screen.getByText(`Holding ${title}`)).toBeTruthy();
  await press(user, 'Place in S');
  expect(saved().rows[0].cards).toHaveLength(1);
  expect(document.activeElement).toBe(screen.getByRole('searchbox'));
  expect(screen.getByRole('searchbox').value).toBe('');
});

it('makes the strip wider from the keyboard, and remembers it', async () => {
  const user = userEvent.setup();
  await newBoard(user);
  const handle = screen.getByRole('slider', { name: 'Width of the unplaced cards' });
  const before = Number(handle.getAttribute('aria-valuenow'));
  act(() => handle.focus());
  await user.keyboard('{ArrowLeft}');
  expect(Number(handle.getAttribute('aria-valuenow'))).toBe(before + 40);
  expect(JSON.parse(localStorage.getItem('anirank_strip_width'))).toBe(before + 40);
});
