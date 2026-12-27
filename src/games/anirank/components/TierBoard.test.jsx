// @vitest-environment jsdom
//
// A tier list's two views through the real screens: the rows have to survive a
// look at the ranking, which is the whole promise of the toggle. Taps only,
// since jsdom cannot drag; where a drop lands is tiers.test.js's.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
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
    .toEqual([`1${titles[1]}, row S`, `2${titles[0]}, row B`]);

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
  expect(screen.queryByText(/, row/)).toBe(null);
  await press(user, 'Tiers');
  expect(saved().rows.map((r) => r.cards.length)).toEqual([1, 1, 0, 0, 0]);
});
