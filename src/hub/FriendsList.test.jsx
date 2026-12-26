// @vitest-environment jsdom
//
// The friends list on this side of the network: the real screens and the real
// services/friends.js over an in-memory Realtime Database that enforces the
// rules that matter here (whose status may be read, who may write an entry).
// The rules themselves are smoke/friends.smoke.test.js's.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const db = vi.hoisted(() => ({ tree: {}, watchers: new Set(), signIns: 0, online: true }));

vi.mock('../shared/services/firebase', () => ({
  firebaseEnabled: true,
  getFirebaseAuth: () => null,
  getFirebaseDb: () => 'db',
  ensureSignedIn: async () => { db.signIns += 1; return 'me'; },
}));
vi.mock('firebase/database', () => {
  const parts = (path) => path.split('/').filter(Boolean);
  const read = (path) => (path === '.info/connected' ? db.online
    : parts(path).reduce((node, k) => (node == null ? undefined : node[k]), db.tree) ?? null);
  const denied = () => Object.assign(new Error('PERMISSION_DENIED: Permission denied'), { code: 'PERMISSION_DENIED' });
  const mayRead = (path) => {
    const [node, uid] = parts(path);
    return node !== 'status' || uid === 'me' || read(`friends/${uid}/me`) != null;
  };
  const snap = (path) => ({ val: () => structuredClone(read(path)), exists: () => read(path) != null });
  const write = (path, value) => {
    const [node, a, b] = parts(path);
    if (node === 'friends' && a !== 'me' && (b !== 'me' || read(path) == null)) throw denied();
    if (node === 'friendCodes' && read(path) != null) throw denied();
    let at = db.tree;
    for (const k of parts(path).slice(0, -1)) at = at[k] ??= {};
    if (value == null) delete at[parts(path).at(-1)];
    else at[parts(path).at(-1)] = structuredClone(value);
    db.changed();
  };
  db.changed = () => { for (const w of db.watchers) w(); };
  return {
    ref: (_db, path) => path,
    serverTimestamp: () => Date.now(),
    get: async (path) => { if (!mayRead(path)) throw denied(); return snap(path); },
    set: async (path, value) => write(path, value),
    remove: async (path) => write(path, null),
    onDisconnect: () => ({ remove: async () => {}, cancel: async () => {} }),
    goOffline: () => { db.online = false; },
    goOnline: () => { db.online = true; },
    onValue: (path, fn, refused) => {
      let last;
      const watcher = () => {
        const now = JSON.stringify(read(path));
        if (now === last) return;
        last = now;
        fn(snap(path));
      };
      if (!mayRead(path)) { queueMicrotask(() => refused()); return () => {}; }
      db.watchers.add(watcher);
      queueMicrotask(watcher);
      return () => db.watchers.delete(watcher);
    },
  };
});

const games = [{ id: 'aniname', title: 'AniName' }];
const KEY = 'aniarcade_friends';
let service;
let FriendsList;
let AddFriends;
const other = (path, value) => act(async () => {
  const p = path.split('/');
  let at = db.tree;
  for (const k of p.slice(0, -1)) at = at[k] ??= {};
  if (value == null) delete at[p.at(-1)]; else at[p.at(-1)] = value;
  db.changed();
});
const show = (props = {}) => render(<FriendsList myName="Caden" games={games} onRoom={() => {}} {...props} />);

beforeEach(async () => {
  Object.assign(db, { tree: {}, signIns: 0, online: true });
  db.watchers.clear();
  localStorage.clear();
  vi.resetModules();
  service = await import('../shared/services/friends');
  ({ default: FriendsList } = await import('./FriendsList'));
  ({ default: AddFriends } = await import('../shared/components/AddFriends'));
});
afterEach(cleanup);

describe('the friends list', () => {
  it('connects to nothing on a device with no friends', async () => {
    service.keepFriends();
    service.setMyRoom({ game: 'aniname', room: 'ABCDE', joinable: true });
    show();
    await act(async () => {});
    expect(screen.getByText(/Nobody here yet/)).toBeTruthy();
    expect(db.signIns).toBe(0);
  });

  it('asks by code, then shows them once they accept, and joins their lobby', async () => {
    const user = userEvent.setup();
    const onRoom = vi.fn();
    db.tree.friendCodes = { ABCDE: 'ayu' };
    show({ invited: 'ABCDE', onRoom });
    // A link fills the code in and stops there.
    expect(db.signIns).toBe(0);
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByText('Hasn’t accepted yet')).toBeTruthy();
    expect(db.tree.friendRequests.ayu.me.name).toBe('Caden');

    await other('friends/ayu/me', { name: 'Caden', at: 5 });
    await other('friends/me/ayu', { name: 'Ayu', at: 6 });
    expect(await screen.findByText('Offline')).toBeTruthy();
    await other('status/ayu', { at: 7, game: 'aniname', room: 'QRSTU', joinable: true });
    expect(await screen.findByText('In a lobby: AniName')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Join Ayu' }));
    expect(onRoom).toHaveBeenCalledWith({ gameId: 'aniname', code: 'QRSTU' });
    await other('status/ayu/joinable', false);
    expect(await screen.findByText('Playing AniName')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Join Ayu' })).toBe(null);
  });

  it('shows a request, accepts it, reports this device’s room, and removes both ways', async () => {
    const user = userEvent.setup();
    db.tree = { friends: { ayu: { me: { name: 'ABCDE', at: 1 } } }, friendRequests: { me: { ayu: { name: 'Ayu', at: 1 } } } };
    localStorage.setItem(KEY, JSON.stringify({ on: true }));
    service.keepFriends();
    show();
    await user.click(await screen.findByRole('button', { name: 'Accept Ayu as a friend' }));
    expect(await screen.findByText('Offline')).toBeTruthy();
    expect(db.tree.friends.ayu.me.name).toBe('Caden');
    expect(db.tree.friendRequests.me.ayu).toBe(undefined);

    service.setMyRoom({ game: 'aniname', room: 'ABCDE', joinable: true });
    await waitFor(() => expect(db.tree.status.me).toMatchObject({ game: 'aniname', room: 'ABCDE', joinable: true }));
    service.setMyRoom(null);
    await waitFor(() => expect(Object.keys(db.tree.status.me)).toEqual(['at']));

    await user.click(screen.getByRole('button', { name: 'Remove Ayu' }));
    await user.click(screen.getAllByRole('button', { name: 'Remove Ayu' }).at(-1));
    expect(await screen.findByText(/Nobody here yet/)).toBeTruthy();
    expect(db.tree.friends).toEqual({ me: {}, ayu: {} });
    // Nothing left to connect for, so the next visit does not.
    await waitFor(() => expect(JSON.parse(localStorage.getItem(KEY)).on).toBe(false));
    expect(service.friendsState().phase).toBe('off');
  });

  it('gives out a code, and says plainly when one finds nobody', async () => {
    const user = userEvent.setup();
    show();
    await user.click(screen.getByRole('button', { name: 'Get my code' }));
    const { code } = await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem(KEY));
      expect(saved.code).toMatch(/^[A-HJ-NP-Z2-9]{5}$/);
      return saved;
    });
    expect(db.tree.friendCodes[code]).toBe('me');
    expect(await screen.findByText(code)).toBeTruthy();

    await user.type(screen.getByLabelText('Friend code'), code);
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByText(/That’s your own code/)).toBeTruthy();
    await user.clear(screen.getByLabelText('Friend code'));
    await user.type(screen.getByLabelText('Friend code'), code === 'ZZZZZ' ? 'YYYYY' : 'ZZZZZ');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByText(/Nobody has the code/)).toBeTruthy();
  });
});

describe('adding friends at a table', () => {
  const room = {
    roomCode: 'ABCDE',
    myPlayerId: 'caden',
    players: [{ id: 'caden', name: 'Caden' }, { id: 'ayu', name: 'Ayu' }, { id: 'mo', name: 'Mo' }],
    playerStatuses: { mo: 'left' },
    handoff: { uid: 'me' },
  };

  it('adds in one tap, and answers a request where it arrives', async () => {
    const user = userEvent.setup();
    db.tree = { rooms: { ABCDE: { claims: { caden: 'me', ayu: 'ayu', mo: 'mo' } } } };
    render(<AddFriends room={room} />);
    // Mo has left the room.
    await user.click(await screen.findByRole('button', { name: 'Add Ayu as a friend' }));
    expect(screen.queryByRole('button', { name: 'Add Mo as a friend' })).toBe(null);
    expect(await screen.findByText('Asked')).toBeTruthy();

    // Ayu asked too, a moment later: accepting is one press here.
    await other('friends/ayu/me', { name: 'Caden', at: 5 });
    await other('friendRequests/me/ayu', { name: 'Ayu', at: 5 });
    await user.click(await screen.findByRole('button', { name: 'Accept Ayu as a friend' }));
    await waitFor(() => expect(screen.queryByText(/Ayu/)).toBe(null));
  });

  it('draws nothing where there is no real room', () => {
    const { container } = render(<AddFriends room={{ ...room, handoff: {} }} />);
    expect(container.textContent).toBe('');
    expect(db.signIns).toBe(0);
  });
});
