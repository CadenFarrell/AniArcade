import { describe, it, expect, vi } from 'vitest';
import { get, set, update, remove, serverTimestamp, goOffline } from 'firebase/database';
import { device, profile, seatTable, until } from './harness';
import { befriend, friendDevice } from './friendDevice';

// Friends (src/shared/services/friends.js) against the real rules in
// database.rules.json: only its owner opens a status to somebody, a request
// goes nowhere else, either side ends it for both, a closed tab reads as
// offline, and a friend's status is enough to join their room.

const PERMISSION = /permission/i;
const said = (name) => ({ name, at: serverTimestamp() });

describe('friends', () => {
  it('asks by code, waits for a yes, then shows a room, a closed tab and an end to it', async () => {
    const [ada, bo] = [await friendDevice('ada'), await friendDevice('bo')];
    const code = await bo.friends.getFriendCode();
    await ada.friends.addFriendByCode(code.toLowerCase(), 'Ada');
    // Not accepted: Bo's status is closed to Ada, and Ada's is open to Bo.
    await until(() => ada.sees(bo)?.waiting === true, { what: 'Ada is told it is waiting' });
    await expect(get(ada.at(`status/${bo.uid}`))).rejects.toThrow(PERMISSION);
    await get(bo.at(`status/${ada.uid}`));

    await until(() => bo.friends.friendsState().requests.length === 1, { what: 'the request arrives' });
    await bo.friends.acceptFriend(bo.friends.friendsState().requests[0], 'Bo');
    await until(() => ada.sees(bo)?.status && bo.sees(ada)?.status, { what: 'both see each other online' });
    // The code stood in for a name until Bo answered.
    expect(ada.names()).toEqual(['Bo']);
    expect(bo.friends.friendsState().requests).toEqual([]);

    bo.friends.setMyRoom({ game: 'aniname', room: 'ABCDE', joinable: true });
    await until(() => ada.sees(bo)?.status?.joinable, { what: 'the room shows' });
    expect(ada.sees(bo).status).toEqual({ game: 'aniname', room: 'ABCDE', joinable: true });
    bo.friends.setMyRoom(null);
    await until(() => ada.sees(bo)?.status?.game === null, { what: 'the room goes' });

    goOffline(bo.db); // a closed tab: the server runs the onDisconnect
    await until(() => ada.sees(bo) && ada.sees(bo).status === null, { what: 'Bo reads as offline' });

    await ada.friends.removeFriend(bo.uid);
    await until(() => ada.names().length === 0, { what: 'the list empties' });
    expect((await get(ada.at(`friends/${ada.uid}`))).exists()).toBe(false);
  });

  it('tells a new name to a friend’s list and a group’s board', async () => {
    const [una, vic] = [await friendDevice('una'), await friendDevice('vic')];
    await befriend(una, vic, ['Una', 'Vic']);
    await una.groups.createGroup('Us', [{ uid: vic.uid, name: 'Vic' }], 'Una');
    await until(() => vic.friends.friendsState().groupInvites.length === 1, { what: 'Vic is asked' });
    await vic.groups.joinGroup(vic.friends.friendsState().groupInvites[0], 'Vic');
    const board = () => una.friends.friendsState().groups[0]?.members ?? [];
    await until(() => board().length === 2 && vic.friends.friendsState().groups.length === 1, { what: 'both are in' });
    const before = board().find((m) => m.uid === vic.uid);

    await vic.friends.tellMyName('Victoria');
    await until(() => una.names()[0] === 'Victoria' && board().some((m) => m.name === 'Victoria'), { what: 'the new name lands' });
    // The same stay in the group, so the same games count.
    expect(board().find((m) => m.uid === vic.uid)).toEqual({ ...before, name: 'Victoria' });
    await until(() => una.sees(vic)?.status, { what: 'Una still sees Vic online' });
  });

  it('appears offline when asked to, with no invites, and comes back with both', async () => {
    const [wes, xan] = await hostWithRoom(['wes', 'xan'], 'MNPQR');
    xan.settings.setSettings({ offline: true });
    await until(() => wes.sees(xan) && wes.sees(xan).status === null, { what: 'Xan reads as offline' });
    // A room is not told either, and a friend's own status still arrives.
    xan.friends.setMyRoom({ game: 'aniname', room: 'ABCDE', joinable: true });
    xan.friends.setMyRoom(null);
    await wes.friends.inviteToRoom({ uid: xan.uid, name: 'Xan' }, 'Wes');
    await vi.waitFor(async () => expect((await get(xan.at(`gameInvites/${xan.uid}`))).exists()).toBe(true), 10_000);
    expect(invitesOf(xan)).toEqual([]);
    expect((await get(wes.at(`status/${xan.uid}`))).exists()).toBe(false);
    expect(xan.sees(wes).status).toBeTruthy();

    xan.settings.setSettings({ offline: false });
    await until(() => wes.sees(xan)?.status && invitesOf(xan).length === 1, { what: 'Xan is back, and so is the invite' });
  });

  it('ends it for both when either removes', async () => {
    const [cy, di] = [await friendDevice('cy'), await friendDevice('di')];
    await befriend(cy, di, ['Cy', 'Di']);
    await di.friends.removeFriend(cy.uid);
    await until(() => cy.names().length === 0 && di.names().length === 0, { what: 'both lists empty' });
    await expect(get(cy.at(`status/${di.uid}`))).rejects.toThrow(PERMISSION);
    await expect(get(di.at(`status/${cy.uid}`))).rejects.toThrow(PERMISSION);
  });

  it('gives a stranger nothing, and refuses what is out of shape', async () => {
    const [eve, fin, gus] = [await friendDevice('eve'), await friendDevice('fin'), await friendDevice('gus')];
    await befriend(fin, gus, ['Fin', 'Gus']);
    const refused = (p) => expect(p).rejects.toThrow(PERMISSION);
    const code = await gus.friends.getFriendCode();
    await refused(get(eve.at(`status/${fin.uid}`)));
    await refused(get(eve.at(`friends/${fin.uid}`)));
    await refused(get(eve.at(`friendRequests/${fin.uid}`)));
    await refused(get(eve.at('friendCodes')));
    await refused(get(eve.at('status')));
    await refused(set(eve.at(`friendCodes/${code}`), eve.uid));
    await refused(set(eve.at('friendCodes/ZZZZZ'), fin.uid));
    // Nobody lets themselves in: an entry is its owner's to create.
    await refused(set(eve.at(`friends/${fin.uid}/${eve.uid}`), said('Eve')));
    await refused(remove(eve.at(`friends/${fin.uid}/${gus.uid}`)));
    await refused(set(eve.at(`status/${fin.uid}`), { at: serverTimestamp() }));
    // A request needs the asker's own entry first, and is signed by them.
    await refused(set(eve.at(`friendRequests/${fin.uid}/${eve.uid}`), said('Eve')));
    await refused(set(eve.at(`friendRequests/${fin.uid}/${gus.uid}`), said('Gus')));
    const mine = eve.at(`friends/${eve.uid}/${fin.uid}`);
    await refused(set(mine, said('x'.repeat(41))));
    await refused(set(mine, { name: 'Fin', at: 5 }));
    await refused(set(mine, { ...said('Fin'), extra: 1 }));
    await refused(set(eve.at(`friends/${eve.uid}/${eve.uid}`), said('Me')));
    await refused(set(eve.at(`status/${eve.uid}`), { at: serverTimestamp(), room: 'nope' }));
    await refused(set(eve.at(`status/${eve.uid}`), { at: serverTimestamp(), extra: 1 }));
  });

  // Two friends and a real room of the first one's, opened by the rules' own path.
  async function hostWithRoom(labels, code) {
    const [a, b] = [await friendDevice(labels[0]), await friendDevice(labels[1])];
    await befriend(a, b, labels);
    await set(a.at(`rooms/${code}/createdAt`), Date.now());
    await set(a.at(`rooms/${code}/memberUids/${a.uid}`), 'host');
    await set(a.at(`rooms/${code}/open`), true);
    a.friends.setMyRoom({ game: 'aniname', room: code, joinable: true });
    return [a, b];
  }
  const invitesOf = (d) => d.friends.friendsState().invites;

  it('invites a friend, once a minute, and ends with the game or the room', async () => {
    const [jo, kit] = await hostWithRoom(['jo', 'kit'], 'JKMNP');
    await jo.friends.inviteToRoom({ uid: kit.uid, name: 'Kit' }, 'Jo');
    await until(() => invitesOf(kit).length === 1, { what: 'the invite arrives' });
    expect(invitesOf(kit)[0]).toMatchObject({ from: jo.uid, name: 'Jo', game: 'aniname', room: 'JKMNP' });
    // "Not now" deletes it, and does not shorten the wait.
    await kit.friends.dismissInvite(jo.uid);
    await expect(jo.friends.inviteToRoom({ uid: kit.uid, name: 'Kit' }, 'Jo')).rejects.toThrow(/wait a minute/);
    expect(invitesOf(kit)).toEqual([]);

    const [lou, max] = await hostWithRoom(['lou', 'max'], 'QRSTU');
    await lou.friends.inviteToRoom({ uid: max.uid, name: 'Max' }, 'Lou');
    await until(() => invitesOf(max).length === 1, { what: 'the invite arrives' });
    await set(lou.at('rooms/QRSTU/open'), false);
    await until(() => invitesOf(max).length === 0, { what: 'it goes when the game starts' });
    // And is deleted, not only hidden. (`until` takes no async test.)
    await vi.waitFor(async () => expect((await get(max.at(`gameInvites/${max.uid}`))).exists()).toBe(false), 10_000);
  });

  it('takes an invite away with its room, or with its sender’s tab', async () => {
    const [ned, oz] = await hostWithRoom(['ned', 'oz'], 'VWXYZ');
    await ned.friends.inviteToRoom({ uid: oz.uid, name: 'Oz' }, 'Ned');
    await until(() => invitesOf(oz).length === 1, { what: 'the invite arrives' });
    await remove(ned.at('rooms/VWXYZ'));
    await until(() => invitesOf(oz).length === 0, { what: 'it goes when the room closes' });

    const [pia, quin] = await hostWithRoom(['pia', 'quin'], 'ABCDF');
    await pia.friends.inviteToRoom({ uid: quin.uid, name: 'Quin' }, 'Pia');
    await until(() => invitesOf(quin).length === 1, { what: 'the invite arrives' });
    goOffline(pia.db);
    await until(() => invitesOf(quin).length === 0, { what: 'it goes with the sender' });
  });

  it('refuses an invite from a stranger, to a room the sender is not in, or with no wait behind it', async () => {
    const [ray, sue] = await hostWithRoom(['ray', 'sue'], 'GHJKL');
    const tom = await friendDevice('tom');
    const send = (d, to, over = {}, gate = serverTimestamp()) => update(d.at('/'), {
      [`gameInvites/${to.uid}/${d.uid}`]: { name: 'X', game: 'aniname', room: 'GHJKL', at: serverTimestamp(), ...over },
      ...(gate && { [`inviteGate/${d.uid}/${to.uid}`]: gate }),
    });
    const refused = (p) => expect(p).rejects.toThrow(PERMISSION);
    await get(tom.at('friendCodes/AAAAA')); // the connection is signed in: a refusal below is a real one
    await refused(send(tom, sue));
    await refused(send(sue, ray)); // a friend, but not in that room
    await refused(send(ray, sue, {}, null));
    await refused(send(ray, sue, { extra: 1 }));
    await refused(send(ray, sue, { room: 'nope' }));
    await refused(set(ray.at(`inviteGate/${ray.uid}/${sue.uid}`), 5));
    await refused(get(tom.at(`gameInvites/${sue.uid}`)));
    await send(ray, sue);
    await refused(remove(tom.at(`gameInvites/${sue.uid}/${ray.uid}`)));
    await refused(send(ray, sue));
  });

  it('finds the table’s devices from the room, and joins a friend’s lobby from their status', async () => {
    const [hal, ivy] = [await friendDevice('hal'), await friendDevice('ivy')];
    await befriend(hal, ivy, ['Hal', 'Ivy']);
    const HOOK = ['src/games/anipeek/hooks/usePeekRoom.js', 'usePeekRoom'];
    const [A, B, C] = [device('fr-a', ...HOOK), device('fr-b', ...HOOK), device('fr-c', ...HOOK)];
    try {
      const code = await seatTable([A, B], [profile('Ada'), profile('Bo')]);
      const uids = await hal.friends.readRoomUids(code);
      expect(uids).toEqual({ ada: A.r.handoff.uid, bo: B.r.handoff.uid });
      ivy.friends.setMyRoom({ game: 'anipeek', room: code, joinable: true });
      await until(() => hal.sees(ivy)?.status?.room, { what: 'the room shows' });
      await C.mount();
      await until(() => C.r.uid, { what: 'the third device signs in' });
      await C.act((r) => r.joinRoom(hal.sees(ivy).status.room, profile('Cat')));
      await until(() => A.r.players.length === 3, { what: 'the friend is at the table' });
    } finally {
      [A, B, C].forEach((d) => d.unmount());
    }
  });
});
