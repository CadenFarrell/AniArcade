// @vitest-environment jsdom
//
// A whole local game through the real screens: four players in two teams, each
// actor behind a handoff, a private pick, the clock, then "They got it" or
// "Skip turn", through every reveal to "Final Scores". The rules tests prove
// the points; this proves a couch gets from Start to the results.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AniActGame from './AniActGame';
import { renderArcade, seedProfiles } from '../../shared/testing/arcade';
import { profileIdFromName } from '../../shared/utils/profileStats';

vi.mock('../../shared/services/firebase', () => ({
  firebaseEnabled: false,
  getFirebaseAuth: () => { throw new Error('firebase touched in a local-only test'); },
  getFirebaseDb: () => { throw new Error('firebase touched in a local-only test'); },
  ensureSignedIn: () => { throw new Error('firebase touched in a local-only test'); },
}));

const listFor = (name) => ['Naruto', 'Bleach', 'Show Three', 'Show Four', 'Show Five', 'Show Six'].map((title, i) => ({
  id: `${name}_s${i}`,
  title,
  characters: [{ id: `c${i}`, name: `Hero ${i}`, role: 'Main', imageUrl: `https://s4.anilist.co/c/${i}.jpg`, favourites: 10 }],
}));
const makeTable = (names) => names.map((n) => ({ id: profileIdFromName(n), name: n, animeList: listFor(n) }));

let errors;
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async (url) => { throw new Error(`unexpected fetch: ${url}`); }));
  errors = vi.spyOn(console, 'error');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function openSetup(user, names) {
  seedProfiles(makeTable(names));
  renderArcade(<AniActGame onExit={() => {}} />);
  await user.click(screen.getByRole('button', { name: /play on this device/i }));
  for (const n of names) {
    if (screen.queryByRole('button', { name: new RegExp(`remove ${n}`, 'i') })) continue;
    await user.click(screen.getByRole('button', { name: /add player/i }));
    await user.click(screen.getByRole('button', { name: new RegExp(`add ${n} to this game`, 'i') }));
    const close = screen.queryByRole('button', { name: /^close$/i });
    if (close) await user.click(close);
  }
}

describe('AniAct, played locally', { timeout: 60000 }, () => {
  it('acts, scores, skips and finishes', async () => {
    const user = userEvent.setup();
    await openSetup(user, ['Caden', 'Ayu', 'Ben', 'Dee']);
    const go = screen.getByRole('button', { name: /start game/i });
    await waitFor(() => expect(go.disabled).toBe(false));
    await user.click(go);

    // Red gets both of its cards; Blue skips both.
    for (let turn = 0; turn < 4; turn++) {
      await user.click(await screen.findByRole('button', { name: /— ready$/i }));
      expect(screen.getByRole('heading', { name: /pick what to act/i })).toBeTruthy();
      const choices = screen.getAllByRole('button', { name: /^act out /i });
      expect(choices).toHaveLength(3);
      const name = choices[0].getAttribute('aria-label').replace('Act out ', '');
      await user.click(choices[0]);
      await user.click(screen.getByRole('button', { name: /^start acting$/i }));

      expect(screen.getByRole('heading', { name: /act it out!/i })).toBeTruthy();
      // The device is about to be passed across: the answer is not on it.
      expect(screen.queryByText(name)).toBeNull();
      await user.click(screen.getByRole('button', { name: turn % 2 ? /^skip turn$/i : /^they got it$/i }));

      expect(await screen.findByRole('heading', { name: turn % 2 ? /turn skipped/i : /they got it!/i })).toBeTruthy();
      expect(screen.getByText(name)).toBeTruthy();
      await user.click(screen.getByRole('button', { name: turn < 3 ? /^next turn$/i : /^see results$/i }));
    }

    expect(await screen.findByRole('heading', { name: /final scores/i })).toBeTruthy();
    expect(screen.getByText(/every turn/i)).toBeTruthy();
    expect(errors).not.toHaveBeenCalled();
  }, 30000);

  it('holds Start for a table of three', async () => {
    const user = userEvent.setup();
    await openSetup(user, ['Caden', 'Ayu', 'Ben']);
    expect(screen.getByRole('button', { name: /start game/i }).disabled).toBe(true);
    expect(screen.getByText(/needs 4 players/i)).toBeTruthy();
  });
});
