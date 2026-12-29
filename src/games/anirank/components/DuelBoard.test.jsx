// @vitest-environment jsdom
//
// "This or that" through the real screens: name a list, sort, pick, and read
// the ranking, then come back to it later. The order itself is duel.test.js's.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import TierMode from '../TierMode';
import { makeProfile, renderArcade, seedProfiles } from '../../../shared/testing/arcade';

vi.mock('../../../shared/services/firebase', () => ({ firebaseEnabled: false }));

const ana = makeProfile('Ana', 4);
beforeEach(() => { localStorage.clear(); seedProfiles([ana]); });
afterEach(cleanup);

// Ben has seen none of Ana's shows, which must not empty Ana's ranking.
const ben = { ...makeProfile('Ben', 1), animeList: [] };
const open = (axis) => renderArcade(
  <TierMode players={[ana, ben]} sharedOnly axis={axis} format="duel" onBack={() => {}} />
);
const press = (user, name) => user.click(screen.getByRole('button', { name }));
const ASKING = /^(Which do you like more\?|Still like this one more\?|Last time: which one wins\?)$/;
const pickFirst = async (user) => {
  while (screen.queryByText(ASKING)) {
    const pair = screen.getAllByRole('button').filter((b) => /^(Test Show|Hero)/.test(b.textContent));
    pair.sort((a, b) => a.textContent.localeCompare(b.textContent));
    await user.click(pair[0]);
  }
};

it('ranks shows from piles to scores, and carries on after leaving', async () => {
  const user = userEvent.setup();
  open('best');
  await press(user, /New list for Ana/);
  await press(user, 'Create');
  expect(screen.getByRole('heading', { name: 'Favourite shows' })).toBeTruthy();

  await press(user, 'Not for me');
  await press(user, 'Undo');
  expect(screen.getByText('4 left to sort.')).toBeTruthy();
  for (const pile of ['Love it', 'Love it']) await press(user, pile);

  cleanup();
  open('best');
  await press(user, /^Favourite shows/);
  expect(screen.getByText('2 left to sort.')).toBeTruthy();
  await press(user, 'Love it');
  await press(user, 'Like it');
  await pickFirst(user);

  expect(screen.getByRole('heading', { name: 'Your ranking' })).toBeTruthy();
  const rows = screen.getAllByRole('listitem').map((li) => li.textContent);
  expect(rows[0]).toBe('1Test Show A10.0');
  expect(rows[2]).toBe('3Test Show C8.5');
  expect(rows[3]).toBe('4Test Show D8.4');

  await user.click(screen.getByRole('button', { name: /Test Show C/ }));
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Move to “Like it”' }));
  expect(screen.getByText('These aren’t in order yet.')).toBeTruthy();
  await press(user, /^Put these in order \(about 1 pick\)/);
  expect(screen.getByText('Which do you like more?')).toBeTruthy();
});

it('makes a double-check look like one, and marks the card that is ahead', async () => {
  const user = userEvent.setup();
  open('best');
  await press(user, /New list for Ana/);
  await press(user, 'Create');
  for (const pile of ['Love it', 'Love it', 'Not for me', 'Not for me']) await press(user, pile);
  const pairOf = () => screen.getAllByRole('button').filter((b) => /^Test Show/.test(b.textContent));
  expect(screen.getByText('Which do you like more?')).toBeTruthy();
  expect(screen.queryByText('Double-check')).toBeNull();
  const winner = pairOf()[0].textContent;
  await user.click(pairOf()[0]);

  expect(screen.getByText('Double-check')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Still like this one more?' })).toBeTruthy();
  const ahead = pairOf().filter((b) => /Ahead right now$/.test(b.textContent));
  expect(ahead.map((b) => b.textContent)).toEqual([`${winner}Ahead right now`]);

  await user.click(pairOf().find((b) => !ahead.includes(b)));
  expect(screen.getByRole('heading', { name: 'Last time: which one wins?' })).toBeTruthy();
  await user.click(pairOf()[0]);
  expect(screen.getByRole('heading', { name: 'Your ranking' })).toBeTruthy();
});

it('starts characters by choosing who is in it', async () => {
  const user = userEvent.setup();
  open('fight');
  await press(user, /New list for Ana/);
  await press(user, 'Create');
  expect(screen.getByRole('button', { name: 'Pick at least 2' }).disabled).toBe(true);
  await press(user, /HeroA Lead/);
  await press(user, /HeroB Lead/);
  await press(user, 'Rank these 2');
  await press(user, 'Love it');
  await press(user, 'Love it');
  await pickFirst(user);
  expect(screen.getByRole('heading', { name: 'Your ranking' })).toBeTruthy();
  expect(screen.getAllByRole('listitem')).toHaveLength(2);
});
