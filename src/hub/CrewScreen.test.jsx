// @vitest-environment jsdom
//
// The crew board end to end on this side of the network: the real screen and
// the real services/crew.js, over an in-memory stand-in for Realtime Database
// that refuses what the rules refuse where it matters here (a taken code, a
// join to no crew, a line that already exists, an undo of a line that is
// another device's, over an hour old or not there). The rules themselves are
// checked against the emulator in smoke/crew.smoke.test.js.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CrewScreen from './CrewScreen';
import { flushCrewOutbox, lastCrewPost, postCrewGame, readCrews, undoCrewLines } from '../shared/services/crew';
import { CREWS_KEY, OUTBOX_KEY, UNDO_MS } from '../shared/utils/crew';
import { shiftMonth } from '../shared/utils/months';

const db = vi.hoisted(() => ({ tree: {}, signIns: 0 }));

vi.mock('../shared/services/firebase', () => ({
  firebaseEnabled: true,
  getFirebaseDb: () => 'db',
  ensureSignedIn: async () => { db.signIns += 1; return 'uid-me'; },
}));

vi.mock('firebase/database', () => {
  const parts = (path) => path.split('/').filter(Boolean);
  const read = (path) => parts(path).reduce((node, k) => (node == null ? undefined : node[k]), db.tree);
  const denied = () => Object.assign(new Error('PERMISSION_DENIED: Permission denied'), { code: 'PERMISSION_DENIED' });
  return {
    ref: (_db, path) => path,
    get: async (path) => ({ val: () => read(path) ?? null, exists: () => read(path) != null }),
    set: async (path, value) => {
      const p = parts(path);
      if (p[2] === 'createdAt' && read(path) != null) throw denied();
      if (p[2] === 'members' && read(`crews/${p[1]}/createdAt`) == null) throw denied();
      if (p[2] === 'lines' && read(path) != null) throw denied();
      let node = db.tree;
      for (const k of p.slice(0, -1)) node = node[k] ??= {};
      node[p.at(-1)] = structuredClone(value);
    },
    remove: async (path) => {
      const p = parts(path);
      if (p[2] === 'lines') {
        const line = read(path);
        if (line?.by !== 'uid-me' || line.at <= Date.now() - 3_600_000) throw denied();
      }
      const parent = read(p.slice(0, -1).join('/'));
      if (parent) delete parent[p.at(-1)];
    },
  };
});

const table = [{ id: 'p1', name: 'Caden' }, { id: 'p2', name: 'Ayu' }, { id: 'p3', name: 'Mo' }];

beforeEach(() => {
  db.tree = {};
  db.signIns = 0;
  localStorage.clear();
});
afterEach(cleanup);

describe('the crew board', () => {
  it('starts a crew, posts a local game and ranks it', async () => {
    const user = userEvent.setup();
    render(<CrewScreen profileName="Caden" onBack={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Start a crew' }));
    expect(await screen.findByRole('heading', { name: 'Caden’s crew' })).toBeTruthy();
    const [crew] = readCrews();
    expect(db.tree.crews[crew.code].members['uid-me']).toBe(true);
    expect(await screen.findByText(/No games this month yet/)).toBeTruthy();

    // A local game: this device recorded all three players.
    postCrewGame({ game: 'aniquiz', table, winnerIds: ['p2'], places: { p1: 2, p2: 1, p3: 3 }, forIds: ['p1', 'p2', 'p3'] });
    await flushCrewOutbox();
    expect(localStorage.getItem(OUTBOX_KEY)).toBe(null);
    expect(Object.keys(db.tree.crews[crew.code].lines)).toHaveLength(3);

    await user.click(screen.getByRole('button', { name: /Refresh/ }));
    await screen.findByText(/^Posted from this device/);
    // The standings are the first list; the games to undo are the second.
    const rows = within(screen.getAllByRole('list')[0]).getAllByRole('listitem');
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringMatching(/^.*Ayu.*1 game · 1 win2pts$/),
      expect.stringMatching(/^.*Caden.*You.*1 game · 0 wins1pt$/),
      expect.stringMatching(/^.*Mo.*0pts$/),
    ]);
  });

  it('keeps last month off this month, behind the stepper and All time', async () => {
    const user = userEvent.setup();
    db.tree = {
      crews: {
        ABCDE: {
          createdAt: 1,
          name: 'Gang',
          members: { 'uid-me': true },
          lines: {
            k1: { at: shiftMonth(Date.now(), -1) + 1000, game: 'aniquiz', name: 'Ayu', pts: 1, size: 2, won: true },
          },
        },
      },
    };
    localStorage.setItem(CREWS_KEY, JSON.stringify([{ code: 'ABCDE', name: 'Gang' }]));
    render(<CrewScreen profileName="Caden" onBack={() => {}} />);
    expect(await screen.findByText(/No games this month yet/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Next month' }).disabled).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByText(/Ayu/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Previous month' }).disabled).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Next month' }));
    await user.click(screen.getByRole('button', { name: 'All time' }));
    expect(screen.getByText(/Ayu/)).toBeTruthy();
  });

  it('says so when a code names no crew, and joins one that exists', async () => {
    const user = userEvent.setup();
    db.tree = { crews: { FGHJK: { createdAt: 1, name: 'Night owls' } } };
    render(<CrewScreen profileName="Caden" invited="ABCDE" onBack={() => {}} />);
    const code = screen.getByLabelText('Crew code');
    expect(code.value).toBe('ABCDE');
    await user.click(screen.getByRole('button', { name: 'Join' }));
    expect(await screen.findByText('There is no crew ABCDE. Check the code.')).toBeTruthy();
    expect(readCrews()).toEqual([]);

    await user.clear(code);
    await user.type(code, 'fghjk');
    await user.click(screen.getByRole('button', { name: 'Join' }));
    expect(await screen.findByRole('heading', { name: 'Night owls' })).toBeTruthy();
    expect(readCrews()).toEqual([{ code: 'FGHJK', name: 'Night owls' }]);
  });

  it('leaves a crew, dropping what was queued for it', async () => {
    const user = userEvent.setup();
    db.tree = { crews: { ABCDE: { createdAt: 1, name: 'Gang', members: { 'uid-me': true } } } };
    localStorage.setItem(CREWS_KEY, JSON.stringify([{ code: 'ABCDE', name: 'Gang' }]));
    render(<CrewScreen profileName="Caden" onBack={() => {}} />);
    await screen.findByText(/No games this month yet/);
    await user.click(screen.getByRole('button', { name: 'Leave Gang' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Leave crew' }));
    expect(await screen.findByRole('button', { name: 'Start a crew' })).toBeTruthy();
    expect(readCrews()).toEqual([]);
    await waitFor(() => expect(db.tree.crews.ABCDE.members?.['uid-me']).toBeUndefined());
  });
});

describe('undoing a game', () => {
  const games = [{ id: 'aniquiz', title: 'AniQuiz' }];
  const inGang = (lines) => {
    db.tree = { crews: { ABCDE: { createdAt: 1, name: 'Gang', members: { 'uid-me': true }, ...(lines && { lines }) } } };
    localStorage.setItem(CREWS_KEY, JSON.stringify([{ code: 'ABCDE', name: 'Gang' }]));
  };
  const post = () => postCrewGame({ game: 'aniquiz', table, winnerIds: ['p1'], places: {}, forIds: ['p1', 'p2', 'p3'] });

  it('takes a game this device posted off the board, and leaves everyone else’s', async () => {
    const user = userEvent.setup();
    inGang({ theirs: { at: Date.now(), game: 'aniquiz', name: 'Zoe', pts: 1, size: 2, won: true, by: 'uid-them' } });
    post();
    await flushCrewOutbox();
    render(<CrewScreen profileName="Caden" games={games} onBack={() => {}} />);
    expect(await screen.findByText('Posted from this device in the last hour')).toBeTruthy();
    const undos = screen.getAllByRole('button', { name: /^Undo AniQuiz/ });
    expect(undos).toHaveLength(1);
    await user.click(undos[0]);
    expect(await screen.findByText('AniQuiz is off the board.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Posted from this device in the last hour')).toBeNull());
    expect(Object.keys(db.tree.crews.ABCDE.lines)).toEqual(['theirs']);
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  it('drops a game still queued offline, which no later flush posts', async () => {
    inGang();
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    post();
    await undoCrewLines(lastCrewPost().refs);
    expect(localStorage.getItem(OUTBOX_KEY)).toBe(null);
    online.mockReturnValue(true);
    await flushCrewOutbox();
    expect(db.tree.crews.ABCDE.lines).toBeUndefined();
    online.mockRestore();
  });

  it('waits for a game on its way, then takes it off', async () => {
    inGang();
    post();
    await undoCrewLines(lastCrewPost().refs);
    expect(Object.keys(db.tree.crews.ABCDE.lines ?? {})).toEqual([]);
    expect(localStorage.getItem(OUTBOX_KEY)).toBe(null);
  });

  it('says why when it cannot: no signal for a posted game, or the hour is up', async () => {
    inGang();
    post();
    await flushCrewOutbox();
    const { refs } = lastCrewPost();
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await expect(undoCrewLines(refs)).rejects.toThrow(/Connect to the internet/);
    online.mockRestore();
    for (const line of Object.values(db.tree.crews.ABCDE.lines)) line.at -= UNDO_MS;
    await expect(undoCrewLines(refs)).rejects.toThrow(/too late/);
    expect(Object.keys(db.tree.crews.ABCDE.lines)).toHaveLength(3);
  });
});

describe('posting a game', () => {
  it('touches no network on a device in no crew', async () => {
    postCrewGame({ game: 'aniquiz', table, winnerIds: ['p1'], forIds: ['p1'] });
    await flushCrewOutbox();
    expect(db.signIns).toBe(0);
    expect(localStorage.getItem(OUTBOX_KEY)).toBe(null);
  });

  it('keeps a line queued while offline, and a resend never posts it twice', async () => {
    db.tree = { crews: { ABCDE: { createdAt: 1, name: 'Gang', members: { 'uid-me': true } } } };
    localStorage.setItem(CREWS_KEY, JSON.stringify([{ code: 'ABCDE', name: 'Gang' }]));
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    postCrewGame({ game: 'aniquiz', table, winnerIds: ['p1'], forIds: ['p1'] });
    await flushCrewOutbox();
    const queued = JSON.parse(localStorage.getItem(OUTBOX_KEY));
    expect(queued).toHaveLength(1);
    expect(db.tree.crews.ABCDE.lines).toBeUndefined();

    online.mockReturnValue(true);
    await flushCrewOutbox();
    expect(Object.keys(db.tree.crews.ABCDE.lines)).toEqual([queued[0].key]);
    // The same line again (an answer lost on the way back): refused, dropped.
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(queued));
    await flushCrewOutbox();
    expect(Object.keys(db.tree.crews.ABCDE.lines)).toHaveLength(1);
    expect(localStorage.getItem(OUTBOX_KEY)).toBe(null);
    online.mockRestore();
  });
});
