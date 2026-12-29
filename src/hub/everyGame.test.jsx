// @vitest-environment jsdom
//
// Every other suite covers a pure rules module or one game's screens; this one covers
// the part none of them can reach — that each registered game actually MOUNTS: the hub
// tile opens the mode picker, the picker opens local play, and the way back out lands
// on the menu. A render crash anywhere on that path is caught by the per-game
// ErrorBoundary, which a player sees as one game being broken and which no rules test
// would ever notice.
//
// Apart from HubScreen.test.jsx so the two run side by side: vitest shares files between
// its workers, never the tests inside one, and together they were a third of the suite.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HubScreen from './HubScreen';
import { games } from './registry';
import { makeProfile, renderArcade, seedProfiles } from '../shared/testing/arcade';
import { findHub, findTile, preloadArcade, serveOnlyOwnFiles, tileFor } from '../shared/testing/hub';

// vitest loads .env.local, and that file points at PRODUCTION Firebase. Forcing
// the unconfigured build is what keeps this suite off the network — and it is
// the build every test here is about: local play must work with no Firebase.
vi.mock('../shared/services/firebase', () => ({
  firebaseEnabled: false,
  getFirebaseAuth: () => { throw new Error('firebase touched in a local-only test'); },
  getFirebaseDb: () => { throw new Error('firebase touched in a local-only test'); },
  ensureSignedIn: () => { throw new Error('firebase touched in a local-only test'); },
}));

const CRASH = /something went wrong/i;

beforeAll(preloadArcade, 60_000);

let errors;
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  serveOnlyOwnFiles();
  // Reduced motion swaps screens at once instead of playing the wipe (hub/useWipe.js).
  // It is the same half second whichever game is under it, and played four times for
  // each of seventeen games it was 37s of this suite spent waiting (2026-12-29, Caden's
  // OK). HubScreen.test.jsx plays the real one.
  vi.stubGlobal('matchMedia', vi.fn((q) => ({ matches: q.includes('reduce'), media: q })));
  // ErrorBoundary logs through console.error, as does React for a failed
  // render — collect both so a test can assert the screen was clean.
  errors = [];
  vi.spyOn(console, 'error').mockImplementation((...args) => { errors.push(args); });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe.each(games.map((g) => [g.title, g]))('%s', (_title, game) => {
  for (const seeded of [false, true]) {
    const who = seeded ? 'with a saved profile' : 'with no profile at all';

    it(`opens its mode picker and local setup ${who}`, async () => {
      if (seeded) seedProfiles([makeProfile('Caden'), makeProfile('Ayu')]);
      const user = userEvent.setup();
      renderArcade(<HubScreen />);

      await user.click(tileFor(game));
      // find, not get: a game's code loads on demand (shared/utils/lazyGame.js),
      // so it mounts a tick after the tap rather than in the same render.
      const local = await screen.findByRole('button', { name: /play on this device/i });
      // Unconfigured build: the online path is offered but cannot be taken.
      expect(screen.getByRole('button', { name: /play online/i }).disabled).toBe(true);

      await user.click(local);
      expect(screen.queryByText(CRASH)).toBeNull();
      expect(screen.getByRole('button', { name: /^hub$/i })).toBeTruthy();
      expect(errors).toEqual([]);
      // Asserted, not left to the stub's throw: a caller that swallows a failed
      // fetch would otherwise hide the request from this test entirely.
      for (const [url] of fetch.mock.calls) expect(String(url)).toMatch(/\/(facts|stills)\//);
    });
  }

  it('returns to the menu from the mode picker and from local setup', async () => {
    seedProfiles([makeProfile('Caden')]);
    const user = userEvent.setup();
    renderArcade(<HubScreen />);

    await user.click(tileFor(game));
    await user.click(await findHub());
    await user.click(await findTile(game));
    await user.click(await screen.findByRole('button', { name: /play on this device/i }));
    // Setup is not mid-session, so the Hub button must leave without pausing
    // to ask (HubButton's PauseScreen).
    await user.click(await findHub());
    expect(screen.queryByRole('button', { name: 'Leave to the hub' })).toBeNull();
    await findTile(game);
    for (const g of games) expect(tileFor(g)).toBeTruthy();
    expect(errors).toEqual([]);
    // Three menus drawn and searched by role: slow enough beside the rest of the suite
    // to have passed the default five seconds (2026-12-29).
  }, 15_000);
});
