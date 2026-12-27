// @vitest-environment jsdom
//
// The setup card's questions (ModeCard.jsx): each answer decides which are
// asked next, and none of them quietly changes another. Through the real setup
// screen, because the answers' side effects (the pool, blind) live there.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AniRankSetup from './AniRankSetup';
import ModeCard from './ModeCard';
import { makeProfile, renderArcade, seedProfiles } from '../../../shared/testing/arcade';

vi.mock('../../../shared/services/firebase', () => ({ firebaseEnabled: false }));

const group = (name) => screen.queryByRole('group', { name });
const pick = (user, question, answer) => (
  user.click(within(group(question)).getByRole('button', { name: answer }))
);
const picked = (question) => within(group(question)).getAllByRole('button', { pressed: true })
  .map((b) => b.textContent);

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
  seedProfiles([makeProfile('Ana'), makeProfile('Ben')]);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('ModeCard on the setup screen', () => {
  it('asks about the pool only for facts, and taste goes back to our lists', async () => {
    const user = userEvent.setup();
    renderArcade(<AniRankSetup onStart={() => {}} onBack={() => {}} />);
    expect(group('Whose shows?')).toBe(null);

    await pick(user, 'How is it judged?', /^Real facts/);
    await pick(user, 'Whose shows?', /^Any popular show/);
    // Its own list of modes is narrower: episode counts are a season's there.
    expect(within(group('Which question?')).queryByText('Episode count')).toBe(null);

    await pick(user, 'How is it judged?', /^Guess a friend/);
    expect(group('Whose shows?')).toBe(null);
    await pick(user, 'How is it judged?', /^Real facts/);
    expect(picked('Whose shows?')[0]).toMatch(/^Our lists/);
  });

  it('keeps shows or characters when the judging changes, and the other way round', async () => {
    const user = userEvent.setup();
    renderArcade(<AniRankSetup onStart={() => {}} onBack={() => {}} />);
    await pick(user, 'Rank what?', 'Characters');
    await pick(user, 'How is it judged?', /^Real facts/);
    expect(picked('Rank what?')).toEqual(['Characters']);
    expect(picked('Which question?')[0]).toMatch(/^Character popularity/);
    await pick(user, 'Rank what?', 'Shows');
    expect(picked('How is it judged?')[0]).toMatch(/^Real facts/);
  });

  it('never asks how a tier list is judged, and leaves no fact mode behind', async () => {
    const user = userEvent.setup();
    renderArcade(<AniRankSetup onStart={() => {}} onBack={() => {}} />);
    await pick(user, 'How is it judged?', /^Real facts/);
    await pick(user, 'What are we doing?', /^Tier list/);
    expect(screen.queryByText('Full ranking')).toBe(null);
    expect(group('How is it judged?')).toBe(null);
    expect(picked('Which question?')).toHaveLength(1);
    expect(screen.getByText(/The list is saved, with no points/)).toBeTruthy();
  });

  it('asks "This or that" only what to rank, and always about favourites', async () => {
    const user = userEvent.setup();
    const onStart = vi.fn();
    renderArcade(<AniRankSetup onStart={onStart} onBack={() => {}} />);
    await pick(user, 'How is it judged?', /^Real facts/);
    await pick(user, 'What are we doing?', /^This or that/);
    expect(group('How is it judged?')).toBe(null);
    expect(group('Which question?')).toBe(null);
    await pick(user, 'Rank what?', 'Characters');
    await user.click(screen.getByRole('button', { name: 'Open my lists' }));
    expect(onStart.mock.calls[0][0]).toMatchObject({ format: 'duel', axis: 'favchar', pool: 'lists' });
  });
});

it('asks a lobby’s comparison nothing else', () => {
  renderArcade(<ModeCard online format="tiers" axis="best" pool="lists" rounds={3} scoring />);
  expect(group('What are we doing?')).toBeTruthy();
  expect(group('Rank what?')).toBe(null);
  expect(group('Which question?')).toBe(null);
});
