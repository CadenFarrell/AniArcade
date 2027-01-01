// @vitest-environment jsdom
//
// The browser's back button through the real hub: in and out of a game, and never out of a round
// without asking. The parts are shared/services/browserBack.test.jsx.
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HubScreen from './HubScreen';
import { games } from './registry';
import { makeProfile, renderArcade, seedProfiles } from '../shared/testing/arcade';
import { findHub, findTile, preloadArcade, serveOnlyOwnFiles, tileFor } from '../shared/testing/hub';
import { LAST_TABLES_KEY, LATEST_TABLE } from '../shared/utils/autoSeat';

vi.mock('../shared/services/firebase', () => ({ firebaseEnabled: false }));

beforeAll(async () => {
  await preloadArcade();
  await import('../shared/services/browserBack');
}, 60_000);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  serveOnlyOwnFiles();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

// A change of scene, then React: longer than waitFor's one second on a busy machine.
const WAIT = { timeout: 4000 };
const spares = () => window.history.state?.aniBack ?? 0;
const pressBack = async () => {
  await waitFor(() => expect(spares()).toBeGreaterThan(0), WAIT);
  await act(() => new Promise((r) => {
    window.addEventListener('popstate', () => r(), { once: true });
    window.history.back();
  }));
};
const game = games.find((g) => g.id === 'aniact');

it('goes back a screen at a time, asks mid-round, and leaves from the menu', async () => {
  const table = ['Ana', 'Ben', 'Cy', 'Dee'].map((n) => makeProfile(n));
  seedProfiles(table);
  localStorage.setItem(LAST_TABLES_KEY, JSON.stringify({ [LATEST_TABLE]: table.map((p) => p.id) }));
  const user = userEvent.setup();
  renderArcade(<HubScreen />);
  expect(spares()).toBe(0);

  await user.click(tileFor(game));
  await findHub();
  await user.click(screen.getByRole('button', { name: /play on this device/i }));
  const start = () => screen.getByRole('button', { name: /start game|^start$/i });
  await waitFor(() => expect(start().disabled).toBe(false), WAIT);

  // Setup to the cover, and in again.
  await pressBack();
  await user.click(await screen.findByRole('button', { name: /play on this device/i }, WAIT));
  await waitFor(() => expect(start().disabled).toBe(false), WAIT);
  await user.click(start());
  await waitFor(() => expect(localStorage.getItem('aniact_session')).toBeTruthy(), WAIT);

  // Mid-round it asks. Kept playing, it asks again; a second press in a row leaves.
  await pressBack();
  expect(await screen.findByRole('heading', { name: 'Leave the game?' }, WAIT)).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Keep playing' }));
  expect(screen.queryByRole('heading', { name: 'Leave the game?' })).toBeNull();
  expect(screen.getByRole('button', { name: /^hub$/i })).toBeTruthy();

  await pressBack();
  await screen.findByRole('heading', { name: 'Leave the game?' }, WAIT);
  await pressBack();
  await findTile(game);
  // Nothing between the menu and wherever the player came from.
  await waitFor(() => expect(spares()).toBe(0), WAIT);
}, 30_000);

it('closes the rules sheet, then leaves the cover for the menu', async () => {
  seedProfiles([makeProfile('Ana')]);
  const user = userEvent.setup();
  renderArcade(<HubScreen />, { showHowTo: true });
  await user.click(tileFor(game));
  await findHub(); // the sheet waits for the tile to land
  await screen.findByRole('dialog', {}, WAIT);
  await pressBack();
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), WAIT);
  await pressBack();
  await findTile(game);
  await waitFor(() => expect(spares()).toBe(0), WAIT);
}, 30_000);
