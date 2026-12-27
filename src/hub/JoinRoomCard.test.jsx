// @vitest-environment jsdom
//
// "Join a room" on the Friends page: from a typed code to the right game's online
// screen, with the code handed on. The database is a stub here; the real rules
// are smoke/roomLookup.smoke.test.js's.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HubScreen from './HubScreen';
import { games } from './registry';
import { HUB_VIEWS } from './onDemand';
import { makeProfile, renderArcade, seedProfiles } from '../shared/testing/arcade';

const rooms = vi.hoisted(() => ({}));
vi.mock('../shared/services/onlineAvailable', () => ({ onlineAvailable: true }));
vi.mock('../shared/services/firebase', () => ({
  firebaseEnabled: true,
  getFirebaseAuth: () => null,
  getFirebaseDb: () => ({}),
  // Signs in for the lookup; the room hook's own calls are stubbed below.
  ensureSignedIn: async () => 'uid-1',
}));
vi.mock('firebase/database', async (original) => ({
  ...await original(),
  ref: (_, path) => ({ path }),
  get: async ({ path }) => {
    const [, code, field] = String(path).split('/');
    const value = rooms[code]?.[field] ?? null;
    return { exists: () => value !== null, val: () => value };
  },
  onValue: () => () => {},
}));

// Whole-hub renders and typing: just past the default 5s on a busy laptop.
vi.setConfig({ testTimeout: 20_000 });

const aniout = games.find((g) => g.id === 'aniout');
// Every hub view, the first visit's welcome included: its first import under
// vitest can outlast findBy's one-second wait (as in RecordScreen.test.jsx).
beforeAll(() => Promise.all([aniout.Component.preload(), ...HUB_VIEWS.map((v) => v.preload())]), 60_000);
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  for (const code of Object.keys(rooms)) delete rooms[code];
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function typeCode(user, code) {
  await user.click(screen.getByRole('button', { name: 'Friends' }));
  await user.type(await screen.findByRole('textbox', { name: 'Room code' }), `${code}{Enter}`);
}

describe('Join a room', () => {
  it('opens the room’s own game, on its online screen, asking who is joining', async () => {
    rooms.ABCDE = { createdAt: 1, game: 'aniout' };
    const user = userEvent.setup();
    localStorage.setItem('aniarcade_howto_seen', JSON.stringify(['aniout']));
    renderArcade(<HubScreen />);
    // No profile yet, so the first visit's welcome is up first.
    await user.click(await screen.findByRole('button', { name: 'Not now' }));
    await typeCode(user, 'abcde');
    expect(await screen.findByRole('heading', { name: 'Join room ABCDE' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Play Online' })).toBeTruthy();
  });

  it('says what is wrong with a code, and stays open', async () => {
    rooms.FGHJK = { createdAt: 1 };
    seedProfiles([makeProfile('Caden')]);
    const user = userEvent.setup();
    renderArcade(<HubScreen />);
    await typeCode(user, 'ZZZZZ');
    expect(await screen.findByText(/no room ZZZZZ/i)).toBeTruthy();

    const box = screen.getByRole('textbox', { name: 'Room code' });
    await user.clear(box);
    await user.type(box, 'FGHJK{Enter}');
    expect(await screen.findByText(/share the invite link/i)).toBeTruthy();
  });
});
