import { getFirebaseAuth } from './firebase';

// A refusal from the rules. Firebase reports it as code PERMISSION_DENIED on
// some calls and only in the message on others.
const isPermissionDenied = (e) => /permission/i.test(`${e?.code ?? ''} ${e?.message ?? ''}`);

// Forces a fresh ID token. The database connection re-authenticates whenever
// the token changes, which is the point: see whenAuthed.
async function refreshAuthToken() {
  try {
    await getFirebaseAuth()?.currentUser?.getIdToken(true);
  } catch {
    // Offline or signed out: the retry fails the same way and says so.
  }
}

// A device can hold a signed-in user while its database connection is signed
// out, so its very first room access (createdAt, which anyone signed in may
// read and an unclaimed one write) comes back "Permission denied". Found by the
// AniTurf playtest, and pinned down from the SDK's own log on GitHub's runners:
// a connection opened while sign-in is still going asks for a token, and if the
// real one arrives before that older lookup resolves, the lookup's null
// overwrites it (PersistentConnection.establishConnection_). Nothing ever sends
// the token again, so no wait alone recovers. useRoomCore avoids it by touching
// the database only once there is a uid; this is the net under that.
//
// The refresh goes out before EVERY retry, not only the first: the SDK passes a
// token on only when it differs from the last, and one minted in the same second
// as the sign-in is identical, so the first refresh can do nothing at all.
//
// Wrap ONLY a call that a signed-in device is always allowed to make — there a
// refusal can only mean this race, never a real "no" that the wait (~5.5s in
// all) would merely delay.
const AUTH_SETTLE_MS = [250, 750, 1500, 3000];
export async function whenAuthed(call) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await call();
    } catch (e) {
      if (!isPermissionDenied(e) || attempt >= AUTH_SETTLE_MS.length) throw e;
      await refreshAuthToken();
      await new Promise((resolve) => setTimeout(resolve, AUTH_SETTLE_MS[attempt]));
    }
  }
}
