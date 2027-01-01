import { expect, vi } from 'vitest';
import { ref } from 'firebase/database';
import { FIREBASE_MODULE, REPO, STORAGE_MODULE, firebaseDevice, memStorage, until } from './harness';

// The real service over one simulated device. Its Firebase is handed over
// (provideFirebase), as useRoomCore does, so no later mock can be picked up.
export async function friendDevice(label, seed = {}) {
  const fb = firebaseDevice(label);
  const storage = memStorage(seed);
  const databaseUrl = (path, token) => `http://127.0.0.1:9000/${path}.json?ns=demo-aniguess-default-rtdb&auth=${token}`;
  vi.resetModules();
  vi.doMock(FIREBASE_MODULE, () => ({
    firebaseEnabled: true, getFirebaseAuth: () => fb.auth, getFirebaseDb: () => fb.db, ensureSignedIn: fb.ensureSignedIn, databaseUrl,
  }));
  vi.doMock(STORAGE_MODULE, () => ({ storage }));
  const { whenAuthed } = await import(/* @vite-ignore */ `${REPO}/src/shared/services/whenAuthed.js`);
  const friends = await import(/* @vite-ignore */ `${REPO}/src/shared/services/friends.js`);
  const groups = await import(/* @vite-ignore */ `${REPO}/src/shared/services/groups.js`);
  const results = await import(/* @vite-ignore */ `${REPO}/src/shared/services/results.js`);
  const settings = await import(/* @vite-ignore */ `${REPO}/src/shared/services/settings.js`);
  const account = await import(/* @vite-ignore */ `${REPO}/src/shared/services/account.js`);
  const { provideFirebase } = await import(/* @vite-ignore */ `${REPO}/src/shared/services/connection.js`);
  provideFirebase({
    getFirebaseDb: () => fb.db, getFirebaseAuth: () => fb.auth, ensureSignedIn: fb.ensureSignedIn, whenAuthed, databaseUrl,
  });
  const uid = await fb.ensureSignedIn();
  return {
    ...fb, uid, storage, account, friends, groups, results, settings,
    at: (path) => ref(fb.db, path),
    sees: (who) => friends.friendsState().seen[who.uid],
    names: () => friends.friendsState().friends.map((f) => f.name),
  };
}

export async function befriend(a, b, [nameA, nameB]) {
  const code = await b.friends.getFriendCode();
  await a.friends.addFriendByCode(code, nameA);
  await until(() => b.friends.friendsState().requests.length === 1, { what: 'the request arrives' });
  expect(b.friends.friendsState().requests[0]).toMatchObject({ uid: a.uid, name: nameA });
  await b.friends.acceptFriend(b.friends.friendsState().requests[0], nameB);
  await until(() => a.sees(b)?.status && b.sees(a)?.status, { what: 'both see each other online' });
}
