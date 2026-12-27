// The one Firebase connection behind friends (friends.js) and saved results
// (results.js).
//
// FIREBASE IS NEVER IMPORTED STATICALLY: the hub reaches
// these files, and a device with no friends must touch no network.

export const isPermissionDenied = (e) => /permission/i.test(`${e?.code ?? ''} ${e?.message ?? ''}`);
/** An error whose words are meant for the player. */
export const forPlayer = (text) => Object.assign(new Error(text), { forPlayer: true });
/** Throws `e` if it was written for the player, else `text`. */
export const say = (e, text) => { throw e?.forPlayer ? e : new Error(text); };
export const TRY_AGAIN = 'That didn’t go through. Check your connection and try again.';

// A room already has Firebase loaded, and hands it over (useRoomCore) so that
// both are the same connection. In the smoke suite it is more than a saving:
// this module's own import would fetch whichever simulated device was mocked
// last, and act as the wrong player.
let provided = null;
export function provideFirebase(fb) { provided = fb; }

/** services/firebase.js and whenAuthed, however this page came by them. */
export const firebaseParts = async () => provided
  ?? Promise.all([import('./firebase'), import('./whenAuthed')]).then(([a, b]) => ({ ...a, ...b }));

let connection = null;
/** Signing in to another account is another uid, and `connect` holds the old one. */
export function forgetConnection() { connection = null; }
export function connect() {
  connection ??= (async () => {
    const [sdk, fb] = await Promise.all([
      import('firebase/database'),
      firebaseParts(),
    ]);
    const uid = await fb.ensureSignedIn();
    const db = fb.getFirebaseDb();
    return { ...sdk, db, uid, whenAuthed: fb.whenAuthed, at: (path) => sdk.ref(db, path) };
  })();
  connection.catch(() => { connection = null; });
  return connection;
}
