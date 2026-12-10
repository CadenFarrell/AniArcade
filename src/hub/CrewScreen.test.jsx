// @vitest-environment jsdom
//
// The crew board end to end on this side of the network: the real screen and
// the real services/crew.js, over an in-memory stand-in for Realtime Database
// that refuses what the rules refuse where it matters here (a taken code, a
// join to no crew, a line that already exists). The rules themselves are
// checked against the emulator in smoke/crew.smoke.test.js.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CrewScreen from './CrewScreen';
import { flushCrewOutbox, postCrewGame, readCrews } from '../shared/services/crew';
import { CREWS_KEY, OUTBOX_KEY, shiftMonth } from '../shared/utils/crew';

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
    get: async (path) => ({ val: () => read(path) ?? null }),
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
    const rows = await screen.findAllByRole('listitem');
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
