import { describe, it, expect, vi } from 'vitest';
import { ref, get, set, remove, serverTimestamp, goOffline } from 'firebase/database';
import {
  FIREBASE_MODULE, REPO, STORAGE_MODULE, device, firebaseDevice, memStorage, profile, seatTable, until,
} from './harness';

// Friends (src/shared/services/friends.js) against the real rules in
// database.rules.json: only its owner opens a status to somebody, a request
// goes nowhere else, either side ends it for both, a closed tab reads as
// offline, and a friend's status is enough to join their room.

const PERMISSION = /permission/i;
const said = (name) => ({ name, at: serverTimestamp() });

// The real service over one simulated device. Its Firebase is handed over
// (provideFirebase), as useRoomCore does, so no later mock can be picked up.
async function friendDevice(label) {
  const fb = firebaseDevice(label);
  const storage = memStorage();
  vi.resetModules();
  vi.doMock(FIREBASE_MODULE, () => ({
    firebaseEnabled: true, getFirebaseAuth: () => fb.auth, getFirebaseDb: () => fb.db, ensureSignedIn: fb.ensureSignedIn,
  }));
  vi.doMock(STORAGE_MODULE, () => ({ storage }));
  const { whenAuthed } = await import(/* @vite-ignore */ `${REPO}/src/shared/services/whenAuthed.js`);
  const friends = await import(/* @vite-ignore */ `${REPO}/src/shared/services/friends.js`);
  friends.provideFirebase({ getFirebaseDb: () => fb.db, ensureSignedIn: fb.ensureSignedIn, whenAuthed });
  const uid = await fb.ensureSignedIn();
  return {
    ...fb, uid, friends,
    at: (path) => ref(fb.db, path),
    sees: (who) => friends.friendsState().seen[who.uid],
    names: () => friends.friendsState().friends.map((f) => f.name),
  };
}

async function befriend(a, b, [nameA, nameB]) {
  const code = await b.friends.getFriendCode();
  await a.friends.addFriendByCode(code, nameA);
  await until(() => b.friends.friendsState().requests.length === 1, { what: 'the request arrives' });
  expect(b.friends.friendsState().requests[0]).toMatchObject({ uid: a.uid, name: nameA });
  await b.friends.acceptFriend(b.friends.friendsState().requests[0], nameB);
  await until(() => a.sees(b)?.status && b.sees(a)?.status, { what: 'both see each other online' });
}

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
