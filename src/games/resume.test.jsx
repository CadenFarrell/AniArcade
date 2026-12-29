// @vitest-environment jsdom
//
// Every one-device game, closed in the middle and picked up again (useSavedGame.js).
//
// Two things are pinned for each, through its real screens. A game comes back as it was
// left. And A PRIVATE SCREEN COMES BACK SHUT: whoever refreshed the page is not
// necessarily whoever had the device, so a resumed card, ballot or picker has to be
// behind its "pass the device" screen again. AniTune, AniFrame and AniGuess kept their
// games before this; the bots cover them (they deal off the network, or save their own way).
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { loadStaticPacks, respondStatic } from '../../playtest/fakes/staticPacks';
import { FIXTURE_PROFILES } from '../../playtest/core/scenarios';
import HubScreen from '../hub/HubScreen';
import { games } from '../hub/registry';
import { LAST_TABLES_KEY, LATEST_TABLE } from '../shared/utils/autoSeat';
import { renderArcade, seedProfiles } from '../shared/testing/arcade';

vi.mock('../shared/services/firebase', () => ({
  firebaseEnabled: false,
  getFirebaseAuth: () => { throw new Error('firebase touched in a local-only test'); },
  getFirebaseDb: () => { throw new Error('firebase touched in a local-only test'); },
  ensureSignedIn: () => { throw new Error('firebase touched in a local-only test'); },
}));

// The first player's way past the pass screen, for the games that open on one. The rest
// open in front of the whole table, and `move` is a first move they can make there.
const GAMES = [
  ['anirank', { pass: /ready|show me|i'm /i }],
  ['anirank', { prefs: { blind: true, pace: 'card' }, move: /^place .* in slot 1$/i }],
  ['anifake', { pass: /show me|ready/i }],
  ['aniwave', { pass: /show me/i }],
  ['anitag', { prefs: { categorySource: 'table' }, pass: /look(ing)? away|ready/i }],
  ['aniquiz', { move: /200|100/ }],
  ['aniturf', { pass: /show me/i }],
  ['anipeek', {}],
  ['aniout', { pass: /ready/i }],
  ['aniname', {}],
  ['anichain', { pass: /show us/i }],
  ['anidraft', {}],
  ['anisketch', { pass: /ready/i }],
  ['anidodge', {}],
  ['aniact', { pass: /ready/i }],
];

// The bots' players: real lists, which some of these games need before they will start.
const table = FIXTURE_PROFILES.slice(0, 4);
const page = () => document.body.textContent.replace(/\s+/g, ' ');
let packs;
beforeAll(async () => {
  packs = await loadStaticPacks();
  await Promise.all(games.map((g) => g.Component.preload()));
}, 60_000);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  seedProfiles(table);
  // All four on the couch, as after a last game: enough for any of them to start.
  localStorage.setItem(LAST_TABLES_KEY, JSON.stringify({ [LATEST_TABLE]: table.map((p) => p.id) }));
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const own = respondStatic(packs, String(url));
    if (own) return own;
    throw new Error(`unexpected fetch: ${url}`);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function openLocal(user, id) {
  const { title } = games.find((g) => g.id === id);
  renderArcade(<HubScreen />);
  await user.click(screen.getByRole('button', { name: (n) => n.includes(title) && !n.startsWith('Pin ') }));
  await user.click(await screen.findByRole('button', { name: /play on this device/i }));
}

describe.each(GAMES)('%s', (id, { prefs, pass, move }) => {
  const saved = () => JSON.parse(localStorage.getItem(`${id}_session`));

  it('comes back as it was left, with any private screen shut', async () => {
    if (prefs) localStorage.setItem('aniarcade_game_prefs', JSON.stringify({ [id]: prefs }));
    const user = userEvent.setup();
    await openLocal(user, id);
    await screen.findByRole('button', { name: /start game|^start$/i });
    await waitFor(() => expect(screen.getByRole('button', { name: /start game|^start$/i }).disabled).toBe(false));
    await user.click(screen.getByRole('button', { name: /start game|^start$/i }));
    await waitFor(() => expect(saved()).toBeTruthy());

    let left = page();
    if (move) {
      const first = screen.getAllByRole('button').find((b) => !b.disabled && move.test(b.getAttribute('aria-label') ?? b.textContent));
      expect(first, 'a first move to make').toBeTruthy();
      await user.click(first);
      expect(page()).not.toBe(left);
      left = page();
    }
    if (pass) {
      const button = screen.getAllByRole('button').find((b) => pass.test(b.textContent));
      expect(button, 'a pass screen to get past').toBeTruthy();
      // AniFake ignores a press in a card's first moments (SecretReveal's ARM_MS).
      await new Promise((r) => { setTimeout(r, 450); });
      await user.click(button);
      expect(page(), 'the private screen').not.toBe(left);
    }
    const kept = saved();

    // The tab closes.
    cleanup();
    await openLocal(user, id);
    expect(await screen.findByRole('heading', { name: /resume game/i })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('button', { name: /^resume game$/i }).disabled).toBe(false));
    await user.click(screen.getByRole('button', { name: /^resume game$/i }));
    await waitFor(() => expect(page()).toBe(left));
    expect({ ...saved(), at: 0 }).toEqual({ ...kept, at: 0 });

    // And it is not offered over the game it already is.
    await user.click(screen.getByRole('button', { name: /^hub$/i }));
    expect(screen.getByText(/your game is saved/i)).toBeTruthy();
  });

  it('goes for good on Start Fresh', async () => {
    localStorage.setItem(`${id}_session`, JSON.stringify({ v: 1, playerIds: table.map((p) => p.id), start: {}, round: { game: {} } }));
    const user = userEvent.setup();
    await openLocal(user, id);
    await user.click(await screen.findByRole('button', { name: /start fresh/i }));
    expect(screen.queryByRole('heading', { name: /resume game/i })).toBeNull();
    expect(saved()).toBeNull();
  });
});
