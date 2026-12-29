// @vitest-environment jsdom
//
// A guest's lobby asks the same questions as the host's, to read. A question the
// host wrote is on their phone alone, so it has to arrive with the settings.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, screen, within } from '@testing-library/react';
import OnlineLobby from './OnlineLobby';
import { normalizeCustomPrompt } from '../axes';
import { DEFAULT_PREFS } from '../prefs';
import { makeProfile, renderArcade } from '../../../shared/testing/arcade';

vi.mock('../../../shared/services/firebase');

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const guestRoom = (shared) => {
  const players = [makeProfile('Ana'), makeProfile('Ben')];
  return {
    isHost: false, hostName: 'Ana', roomCode: 'ABCDE', players, activePlayers: players, playerStatuses: {},
    myPlayerId: players[1].id, lobbySettings: { value: JSON.stringify({ ...DEFAULT_PREFS, ...shared }), share: vi.fn() },
  };
};
const picked = (question) => within(screen.getByRole('group', { name: question }))
  .getAllByRole('button', { pressed: true }).map((b) => b.textContent);

it('shows a guest every question and the choices they could ask for', () => {
  renderArcade(<OnlineLobby room={guestRoom({ axisId: 'best' })} />);
  expect(within(screen.getByRole('group', { name: 'What are we doing?' })).getAllByRole('button')).toHaveLength(2);
  expect(picked('What are we doing?')[0]).toMatch(/^Rank ten cards/);
  expect(within(screen.getByRole('group', { name: 'Which question?' })).getAllByRole('button').length).toBeGreaterThan(2);
  expect(screen.queryByRole('button', { name: /write your own/i })).toBeNull();
});

it('shows a guest the question the host wrote', () => {
  const prompt = normalizeCustomPrompt({ id: 'custom_1', text: 'best soundtrack', items: 'shows' });
  renderArcade(<OnlineLobby room={guestRoom({ axisId: 'custom_1', prompt })} />);
  expect(picked('Which question?')[0]).toMatch(/best soundtrack/i);
  expect(screen.queryByRole('button', { name: /^edit/i })).toBeNull();
});
