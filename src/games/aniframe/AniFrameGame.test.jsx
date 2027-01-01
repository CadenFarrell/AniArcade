// @vitest-environment jsdom
//
// A whole local game through the real screens: the pack loaded, a frame
// uncovered, a buzz and a right answer, a wrong one, the reveal's episode line,
// and on to "Final Scores". The rules and deal tests prove the arithmetic;
// this proves a table gets from Start to the results without a dead end, and
// that the frame is the one dealt.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AniFrameGame from './AniFrameGame';
import { renderArcade, seedProfiles } from '../../shared/testing/arcade';
import { profileIdFromName } from '../../shared/utils/profileStats';
import { STILL_PREFIX } from '../../shared/utils/stillsFormat';

vi.mock('../../shared/services/firebase', () => ({
  firebaseEnabled: false,
  getFirebaseAuth: () => { throw new Error('firebase touched in a local-only test'); },
  getFirebaseDb: () => { throw new Error('firebase touched in a local-only test'); },
  ensureSignedIn: () => { throw new Error('firebase touched in a local-only test'); },
}));

// A two-show pack: one frame each, so the image says which show was dealt.
const PACK = {
  'stills/index.json': { current: 'v1', generatedAt: '2026-12-08', shows: 2 },
  'stills/v1/index.json': {
    version: 'v1',
    shows: {
      mushishi: [1, 'Mushishi', null, 2005, 200000, 1, null],
      trigun: [2, 'Trigun', null, 1998, 150000, 2, null],
    },
    aliases: {},
  },
  'stills/v1/1.json': { f: [[3, 'The Green Seat', 'mushi.jpg', 1]] },
  'stills/v1/2.json': { f: [[5, 'Murder Machine', 'trigun.jpg', 1]] },
};
const TITLE_BY_IMAGE = { [`${STILL_PREFIX}mushi.jpg`]: 'Mushishi', [`${STILL_PREFIX}trigun.jpg`]: 'Trigun' };

let fetched;
beforeEach(() => {
  localStorage.clear();
  fetched = [];
  // Only this site's own packs: local play fetches nothing else. The fact pack
  // (usePackBackfill) answers 404, which is a normal "no repair".
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const path = String(url).replace(/^\//, '');
    fetched.push(path);
    if (path.startsWith('facts/')) return { ok: false, status: 404, json: async () => null };
    if (!(path in PACK)) throw new Error(`unexpected fetch: ${url}`);
    return { ok: true, status: 200, json: async () => PACK[path] };
  }));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const frame = () => screen.getByRole('img', { name: /which anime is it/i });

describe('AniFrame, on one device', () => {
  // First: a failed load is forgotten, but a good one is kept for the module's
  // life (shared/services/stillsPack.js), so this must run before any game loads it.
  it('says so in words when the frames cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const user = userEvent.setup();
    seedProfiles([{ id: profileIdFromName('Ann'), name: 'Ann', animeList: [] }]);
    localStorage.setItem('aniarcade_game_prefs', JSON.stringify({ aniframe: { pool: 'popular' } }));
    localStorage.setItem('aniarcade_last_tables', JSON.stringify({ aniframe: [profileIdFromName('Ann')] }));
    renderArcade(<AniFrameGame onExit={() => {}} />);
    await user.click(screen.getByRole('button', { name: /play on this device/i }));
    expect(await screen.findByText(/couldn.t load the list of frames/i)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /start game/i }));
    expect(await screen.findByText(/couldn.t load the frames/i)).toBeTruthy();
  });

  it('plays a Race game from Start to Final Scores', async () => {
    const user = userEvent.setup();
    seedProfiles([{ id: profileIdFromName('Ann'), name: 'Ann', animeList: [] }]);
    localStorage.setItem('aniarcade_game_prefs', JSON.stringify({ aniframe: { pool: 'popular', roundSize: 2, mode: 'race' } }));
    localStorage.setItem('aniarcade_last_tables', JSON.stringify({ aniframe: [profileIdFromName('Ann')] }));
    renderArcade(<AniFrameGame onExit={() => {}} />);
    await user.click(screen.getByRole('button', { name: /play on this device/i }));

    const go = screen.getByRole('button', { name: /start game/i });
    await waitFor(() => expect(go.disabled).toBe(false));
    expect(screen.getByText(/2 shows in play/)).toBeTruthy();
    await user.click(go);

    // Frame 1: buzzing waits for the picture, then a right answer.
    await waitFor(() => expect(frame()).toBeTruthy());
    const first = TITLE_BY_IMAGE[frame().getAttribute('src')];
    expect(frame().getAttribute('referrerpolicy')).toBe('no-referrer');
    const buzz = screen.getByRole('button', { name: /buzz ann/i });
    expect(buzz.disabled).toBe(true);
    fireEvent.load(frame());
    // Loaded, but still under the match's title card: covered, and nobody can buzz.
    expect(screen.getByText('Get ready…')).toBeTruthy();
    expect(buzz.disabled).toBe(true);
    await waitFor(() => expect(buzz.disabled).toBe(false), { timeout: 2000 });
    expect(screen.queryByText('Get ready…')).toBeNull();
    await user.click(buzz);
    await user.type(screen.getByRole('combobox', { name: /which anime is this/i }), first);
    await user.click(screen.getByRole('button', { name: /lock in/i }));
    expect(await screen.findByText(/^Season 1, episode \d+: /)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /next frame/i }));

    // Frame 2: the other show, and a miss ends it for a table of one.
    await waitFor(() => expect(TITLE_BY_IMAGE[frame().getAttribute('src')]).not.toBe(first));
    fireEvent.load(frame());
    await user.click(screen.getByRole('button', { name: /buzz ann/i }));
    await user.type(screen.getByRole('combobox', { name: /which anime is this/i }), 'Naruto');
    await user.click(screen.getByRole('button', { name: /lock in/i }));
    await user.click(await screen.findByRole('button', { name: /see results/i }));

    expect(await screen.findByRole('heading', { name: 'Final Scores' })).toBeTruthy();
    expect(screen.getByText('The 2 frames')).toBeTruthy();
    expect(fetched.every((p) => /^(stills|facts)\//.test(p))).toBe(true);
  });

  it('asks for the season when it is required, and holds Lock in until one is picked', async () => {
    const user = userEvent.setup();
    seedProfiles([{ id: profileIdFromName('Ann'), name: 'Ann', animeList: [] }]);
    localStorage.setItem('aniarcade_game_prefs', JSON.stringify({ aniframe: { pool: 'popular', roundSize: 2, mode: 'race', seasonMode: 'required' } }));
    localStorage.setItem('aniarcade_last_tables', JSON.stringify({ aniframe: [profileIdFromName('Ann')] }));
    renderArcade(<AniFrameGame onExit={() => {}} />);
    await user.click(screen.getByRole('button', { name: /play on this device/i }));
    const go = screen.getByRole('button', { name: /start game/i });
    await waitFor(() => expect(go.disabled).toBe(false));
    await user.click(go);
    await waitFor(() => expect(frame()).toBeTruthy());
    fireEvent.load(frame());
    await waitFor(() => expect(screen.getByRole('button', { name: /buzz ann/i }).disabled).toBe(false), { timeout: 2000 });
    await user.click(screen.getByRole('button', { name: /buzz ann/i }));
    await user.type(screen.getByRole('combobox', { name: /which anime is this/i }), TITLE_BY_IMAGE[frame().getAttribute('src')]);
    const lock = screen.getByRole('button', { name: /lock in/i });
    expect(lock.disabled).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Season 2' }));
    await user.click(lock);
    // Both shows' frames are season 1.
    expect(await screen.findByText(/not season 2/)).toBeTruthy();
    expect(screen.getByText(/^Season 1, episode \d+: /)).toBeTruthy();
  });
});
