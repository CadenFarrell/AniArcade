// @vitest-environment jsdom
//
// The friends list on this side of the network: the real screens and the real
// services/friends.js over an in-memory Realtime Database that enforces the
// rules that matter here (whose status may be read, who may write an entry).
// The rules themselves are smoke/friends.smoke.test.js's.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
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
    get: async (path) => {
      if (typeof path === 'object') {
        const { from = '', to = '~' } = path;
        const inside = Object.entries(read(path.path) ?? {}).filter(([k]) => k >= from && k <= to);
        return { val: () => (inside.length ? Object.fromEntries(inside) : null) };
      }
      if (!mayRead(path)) throw denied();
      return snap(path);
    },
    query: (path, ...by) => Object.assign({ path }, ...by),
    orderByKey: () => ({}),
    startAt: (from) => ({ from }),
    endAt: (to) => ({ to }),
    limitToLast: () => ({}),
    set: async (path, value) => write(path, value),
    remove: async (path) => write(path, null),
    update: async (_root, paths) => { for (const [path, value] of Object.entries(paths)) write(path, value); },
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
let InviteFriends;
let GameInvite;
let GroupsCard;
let SaveGroup;
let results;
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
  ({ default: InviteFriends } = await import('../shared/components/InviteFriends'));
  ({ default: GameInvite } = await import('./GameInvite'));
  ({ default: GroupsCard } = await import('./GroupsCard'));
  ({ default: SaveGroup } = await import('../shared/components/SaveGroup'));
  results = await import('../shared/services/results');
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

describe('you and a friend', () => {
  it('adds up the games both played, this month or all time', async () => {
    const user = userEvent.setup();
    const game = (at, players) => ({ [`${at}_ABCDE`]: { at, room: 'ABCDE', game: 'aniname', players } });
    const now = Date.now();
    const old = now - 40 * 24 * 60 * 60 * 1000;
    db.tree = {
      friends: { me: { ayu: { name: 'Ayu', at: 1 } }, ayu: { me: { name: 'Caden', at: 1 } } },
      results: { me: { ...game(now, { me: 1, ayu: 2 }), ...game(now + 1, { me: 1, bo: 2 }), ...game(old, { me: 2, ayu: 1, bo: 2 }), ...game(old + 1, { me: 3, ayu: 1 }) } },
    };
    localStorage.setItem(KEY, JSON.stringify({ on: true }));
    service.keepFriends();
    show();
    await user.click(await screen.findByRole('button', { name: 'You and Ayu' }));
    const dialog = within(screen.getByRole('dialog', { name: 'You and Ayu' }));
    expect(await dialog.findByText(/1 online game together/)).toBeTruthy();
    expect(dialog.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['You1', 'Ayu0']);
    await user.click(dialog.getByRole('button', { name: 'All time' }));
    expect(await dialog.findByText(/3 online games together/)).toBeTruthy();
    expect(dialog.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['You1', 'Ayu2']);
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
    // Says what a friend is for, until this device has one.
    expect(await screen.findByText(/join each other’s rooms without a code/)).toBeTruthy();
    // Mo has left the room.
    await user.click(await screen.findByRole('button', { name: 'Add Ayu as a friend' }));
    expect(await screen.findByText('Friends see when you’re online and can join your room.')).toBeTruthy();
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

describe('inviting friends to a game', () => {
  const room = {
    roomCode: 'ABCDE',
    myPlayerId: 'caden',
    players: [{ id: 'caden', name: 'Caden' }, { id: 'ayu', name: 'Ayu' }],
    playerStatuses: {},
    handoff: { uid: 'me' },
  };
  const said = (name) => ({ name, at: 1 });
  const invite = (over) => ({ name: 'Ayu', game: 'aniname', room: 'QRSTU', at: Date.now(), ...over });

  it('lists the friends who are on and not here, and asks each once a minute', async () => {
    const user = userEvent.setup();
    const everyone = { ayu: said('Ayu'), bo: said('Bo'), cy: said('Cy') };
    db.tree = {
      rooms: { ABCDE: { claims: { caden: 'me', ayu: 'ayu' }, open: true } },
      friends: { me: everyone, ayu: { me: said('Caden') }, bo: { me: said('Caden') }, cy: { me: said('Caden') } },
      status: { ayu: { at: 1 }, bo: { at: 1 } },
    };
    service.setMyRoom({ game: 'aniname', room: 'ABCDE', joinable: true });
    render(<InviteFriends room={room} />);
    await user.click(await screen.findByRole('button', { name: 'Invite Bo' }));
    expect(await screen.findByText('Invited')).toBeTruthy();
    expect(db.tree.gameInvites.bo.me).toMatchObject({ name: 'Caden', game: 'aniname', room: 'ABCDE' });
    expect(db.tree.inviteGate.me.bo).toEqual(expect.any(Number));
    expect(screen.queryByRole('button', { name: /^Invite/ })).toBe(null); // Ayu is here, Cy is offline
    await other('status/bo', null);
    expect(await screen.findByText(/None of your friends are online/)).toBeTruthy();
  });

  it('draws nothing for a player with no friends', async () => {
    db.tree = { rooms: { ABCDE: { claims: { caden: 'me' } } } };
    const { container } = render(<InviteFriends room={room} />);
    await waitFor(() => expect(service.friendsState().phase).toBe('ready'));
    expect(container.textContent).toBe('');
  });

  const receive = async (props) => {
    localStorage.setItem(KEY, JSON.stringify({ on: true }));
    db.tree = {
      friends: { me: { ayu: said('Ayu') } },
      rooms: { QRSTU: { open: true } },
      gameInvites: { me: { ayu: invite() } },
    };
    service.keepFriends();
    const onJoin = vi.fn();
    render(<GameInvite games={games} inGame={false} onJoin={onJoin} {...props} />);
    expect((await screen.findAllByText('Ayu invited you to AniName')).length).toBeGreaterThan(0);
    return onJoin;
  };

  it('joins in one press from the menu, and deletes the invite', async () => {
    const user = userEvent.setup();
    const onJoin = await receive();
    await user.click(screen.getByRole('button', { name: 'Join' }));
    expect(onJoin).toHaveBeenCalledWith({ gameId: 'aniname', code: 'QRSTU', leave: service.leaveMyRoom });
    await waitFor(() => expect(db.tree.gameInvites.me.ayu).toBe(undefined));
    expect(screen.queryByText(/invited you/)).toBe(null);
  });

  it('is only a strip during a game, and asks before leaving it', async () => {
    const user = userEvent.setup();
    const onJoin = await receive({ inGame: true });
    expect(screen.queryByRole('button', { name: 'Join' })).toBe(null);
    await user.click(screen.getByRole('button', { name: 'Ayu invited you to AniName' }));
    await user.click(screen.getByRole('button', { name: 'Join' }));
    expect(onJoin).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Leave and join' }));
    expect(onJoin).toHaveBeenCalledTimes(1);
  });

  it('shows in full in a lobby, and "Not now" ends it', async () => {
    const user = userEvent.setup();
    act(() => service.setCalm(true));
    await receive({ inGame: true });
    await user.click(screen.getByRole('button', { name: 'Not now' }));
    await waitFor(() => expect(db.tree.gameInvites.me.ayu).toBe(undefined));
  });

  it.each([
    ['its game starts', () => other('rooms/QRSTU/open', false)],
    ['its room closes', () => other('rooms/QRSTU', null)],
    ['the sender takes it back', () => other('gameInvites/me/ayu', null)],
    ['this device is already in that room', () => act(async () => service.setMyRoom({ game: 'aniname', room: 'QRSTU', joinable: true }))],
  ])('goes when %s', async (_why, end) => {
    await receive();
    await end();
    await waitFor(() => expect(screen.queryByText(/invited you/)).toBe(null));
  });

  it('never shows one that is half an hour old', async () => {
    await receive();
    await other('gameInvites/me/bo', invite({ name: 'Bo', at: Date.now() - 31 * 60_000 }));
    await waitFor(() => expect(db.tree.gameInvites.me.bo).toBe(undefined));
    expect(screen.queryByText('and 1 more')).toBe(null);
    await other('gameInvites/me/cy', invite({ name: 'Cy', at: Date.now() - 60_000 }));
    expect(await screen.findByText('and 1 more')).toBeTruthy();
  });
});

describe('groups', () => {
  const now = Date.now();
  const game = (at, players) => ({ [`${at}_ABCDE`]: { at, room: 'ABCDE', game: 'aniname', players } });
  const friend = (uid, name) => {
    db.tree.friends ??= { me: {} };
    db.tree.friends.me[uid] = { name, at: 1 };
    db.tree.friends[uid] = { me: { name: 'Caden', at: 1 } };
  };
  const member = (name, from, at) => ({ name, from, at });
  const us = (over = {}) => {
    db.tree.playerGroups = { me: { g1: 1 } };
    db.tree.groups = {
      g1: { createdAt: 1, name: 'Us', maker: 'me', members: { me: member('Caden', 0, 1), ayu: member('Ayu', 0, 2) }, ...over },
    };
  };
  const start = () => {
    localStorage.setItem(KEY, JSON.stringify({ on: true }));
    service.keepFriends();
  };
  const room = (over = {}) => ({
    roomCode: 'ABCDE', myPlayerId: 'caden', playerStatuses: {},
    players: [{ id: 'caden', name: 'Caden' }, { id: 'ayu', name: 'Ayu' }, { id: 'bo', name: 'Bo' }],
    handoff: { uid: 'me', groupOffer: null, claimGroup: vi.fn(async () => true) }, ...over,
  });

  it('makes one from ticked friends, who are only asked', async () => {
    const user = userEvent.setup();
    friend('ayu', 'Ayu');
    friend('bo', 'Bo');
    db.tree.friends.bo = {}; // has not accepted, so cannot be ticked
    start();
    render(<GroupsCard myName="Caden" />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'New group' }).disabled).toBe(false));
    await user.click(screen.getByRole('button', { name: 'New group' }));
    const dialog = within(screen.getByRole('dialog', { name: 'New group' }));
    expect(dialog.queryByRole('checkbox', { name: /Bo/ })).toBe(null);
    await user.type(dialog.getByLabelText('Group name'), 'Us');
    await user.click(dialog.getByRole('checkbox', { name: /Ayu/ }));
    await user.click(dialog.getByRole('button', { name: 'Make group' }));
    expect(await screen.findByRole('button', { name: 'Open Us' })).toBeTruthy();
    const [[gid, made]] = Object.entries(db.tree.groups);
    expect(made).toMatchObject({ name: 'Us', maker: 'me', members: { me: { name: 'Caden', from: 0 } }, invited: { ayu: { name: 'Ayu', from: 0, by: 'me' } } });
    expect(db.tree.groupInvites.ayu[gid]).toMatchObject({ group: 'Us', byName: 'Caden' });
  });

  it('adds up the games they all played, filing the ones nobody had', async () => {
    const user = userEvent.setup();
    us();
    db.tree.results = { me: { ...game(now - 5, { me: 1, ayu: 2, bo: 3 }), ...game(now - 4, { me: 1, bo: 2 }) } };
    db.tree.groupResults = { g1: game(now - 3, { me: 2, ayu: 1 }) };
    start();
    render(<GroupsCard myName="Caden" />);
    await user.click(await screen.findByRole('button', { name: 'Open Us' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Us' }));
    // Caden 2 + 0, Ayu 1 + 1: level, and Bo is not in the group.
    const list = within((await dialog.findAllByRole('list'))[0]);
    await waitFor(() => expect(list.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringMatching(/Ayu.*2 games · 1 win.*2pts/), expect.stringMatching(/Caden.*You.*2 games · 1 win.*2pts/),
    ]));
    expect(Object.keys(db.tree.groupResults.g1)).toHaveLength(2);
  });

  it('asks before leaving, and hands the group on', async () => {
    const user = userEvent.setup();
    us();
    start();
    render(<GroupsCard myName="Caden" />);
    await user.click(await screen.findByRole('button', { name: 'Open Us' }));
    await user.click(screen.getByRole('button', { name: 'Leave group' }));
    const ask = within(screen.getByRole('dialog', { name: 'Leave Us?' }));
    expect(ask.getByText(/Ayu looks after the group/)).toBeTruthy();
    await user.click(ask.getByRole('button', { name: 'Leave group' }));
    await waitFor(() => expect(db.tree.groups.g1.maker).toBe('ayu'));
    expect(db.tree.groups.g1.members.me).toBe(undefined);
    expect(db.tree.groups.g1.past.me.from).toBe(0);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Open Us' })).toBe(null));
  });

  it('shows an invite to one, and joins only on a press', async () => {
    const user = userEvent.setup();
    us({ maker: 'ayu', members: { ayu: member('Ayu', 0, 1) }, invited: { me: { name: 'Caden', from: 0, by: 'ayu' } } });
    db.tree.playerGroups = {};
    db.tree.groupInvites = { me: { g1: { group: 'Us', byName: 'Ayu', by: 'ayu', at: now } } };
    start();
    render(<GroupsCard myName="Caden" />);
    expect(await screen.findByText('Ayu wants you in Us')).toBeTruthy();
    expect(db.tree.groups.g1.members.me).toBe(undefined);
    await user.click(screen.getByRole('button', { name: 'Join group Us' }));
    expect(await screen.findByRole('button', { name: 'Open Us' })).toBeTruthy();
    expect(db.tree.groups.g1.members.me).toMatchObject({ name: 'Caden', from: 0 });
    expect(screen.queryByText('Ayu wants you in Us')).toBe(null);
    // In a group and with no friends: still worth connecting for.
    expect(JSON.parse(localStorage.getItem(KEY)).on).toBe(true);
  });

  it('invites a whole group from a lobby, less whoever is there', async () => {
    const user = userEvent.setup();
    us({ members: { me: member('Caden', 0, 1), ayu: member('Ayu', 0, 2), bo: member('Bo', 0, 3), cy: member('Cy', 0, 4) } });
    db.tree.rooms = { ABCDE: { claims: { caden: 'me', ayu: 'ayu' } } };
    start();
    service.setMyRoom({ game: 'aniname', room: 'ABCDE', joinable: true });
    render(<InviteFriends room={room({ players: [{ id: 'caden', name: 'Caden' }, { id: 'ayu', name: 'Ayu' }] })} />);
    expect(await screen.findByText('Bo, Cy')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Invite everyone in Us' }));
    expect(await screen.findByText('Invited')).toBeTruthy();
    expect(Object.keys(db.tree.gameInvites).sort()).toEqual(['bo', 'cy']);
    expect(db.tree.gameInvites.bo.me).toMatchObject({ room: 'ABCDE', group: 'g1' });
  });

  describe('“Save this group?”', () => {
    const three = { me: 1, ayu: 2, bo: 3 };
    const finish = () => act(() => results.saveResult({ id: `${now}_ABCDE`, room: 'ABCDE' }));
    const played = (n) => {
      db.tree.rooms = { ABCDE: { claims: { caden: 'me', ayu: 'ayu', bo: 'bo' } } };
      db.tree.results = { me: Object.assign({}, ...Array.from({ length: n }, (_, i) => game(now - i, three))) };
    };

    it('asks the whole table after a third game, once claimed', async () => {
      const user = userEvent.setup();
      played(3);
      const r = room();
      render(<SaveGroup room={r} />);
      await finish();
      expect(await screen.findByText('Save this group?')).toBeTruthy();
      expect(await screen.findByDisplayValue('Caden, Ayu and Bo')).toBeTruthy();
      await user.click(screen.getByRole('button', { name: 'Save group' }));
      await waitFor(() => expect(Object.keys(db.tree.groupInvites ?? {}).sort()).toEqual(['ayu', 'bo']));
      expect(r.handoff.claimGroup).toHaveBeenCalledWith(`${now}_ABCDE`);
      const [made] = Object.values(db.tree.groups);
      expect(made.invited.bo).toMatchObject({ name: 'Bo', from: 0, game: `${now}_ABCDE` });
      await waitFor(() => expect(screen.queryByText('Save this group?')).toBe(null));
    });

    it('waits for the third', async () => {
      played(2);
      render(<SaveGroup room={room()} />);
      await finish();
      await act(async () => {});
      expect(screen.queryByText('Save this group?')).toBe(null);
    });

    it('goes when somebody else is saving it, and stays gone', async () => {
      played(3);
      const { rerender } = render(<SaveGroup room={room()} />);
      await finish();
      expect(await screen.findByText('Save this group?')).toBeTruthy();
      const claimed = room();
      claimed.handoff.groupOffer = { game: `${now}_ABCDE`, by: 'ayu', byName: 'Ayu' };
      rerender(<SaveGroup room={claimed} />);
      expect(screen.queryByText('Save this group?')).toBe(null);
      cleanup();
      render(<SaveGroup room={room()} />);
      await act(async () => {});
      expect(screen.queryByText('Save this group?')).toBe(null);
    });

    it('takes “Not now” for an answer', async () => {
      const user = userEvent.setup();
      played(3);
      render(<SaveGroup room={room()} />);
      await finish();
      await user.click(await screen.findByRole('button', { name: 'Not now' }));
      expect(screen.queryByText('Save this group?')).toBe(null);
      expect(db.tree.groups).toBe(undefined);
    });
  });
});
