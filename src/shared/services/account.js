import {
  ACCOUNT_KEY, PARTS, hasOwnData, inAppBrowser, normalizeAccount, partOf, writePart,
} from '../utils/accountSave';
import { normalizeGroup } from '../utils/groups';
import { FRIENDS_KEY, normalizeSaved } from '../utils/friends';
import { LAST_TABLES_KEY } from '../utils/autoSeat';
import { REFRESHED_KEY, isImportOpen } from '../utils/listRefresh';
import { accountHub } from './accountHub';
import { createSync } from './accountSync';
import { connect, firebaseParts, forPlayer, forgetConnection, say } from './connection';
import { keepFriends, removeFriend, stopFriends } from './friends';
import { cancelGroupInvite, leaveGroup } from './groups';
import { storage } from './storage';

// Google sign-in, optional (settled with Caden 2026-12-27; `.claude/rules/accounts.md`).
//
// The first sign-in LINKS Google to the anonymous user this device already is, so
// the uid stays and friends, groups and saved games stay with it. A second device is
// another anonymous user, and one Google account cannot belong to two: Firebase
// refuses the link, and this device becomes the account's user instead, taking
// the account's save over its own. Firebase is never imported statically here,
// for connection.js's reason.

const SAVE_AFTER_MS = 4000;
const REQUEST_MS = 30_000;

const readAccount = () => normalizeAccount(storage.getItem(ACCOUNT_KEY));
const parts = async () => {
  const [fb, sdk] = await Promise.all([firebaseParts(), import('firebase/auth')]);
  const auth = fb.getFirebaseAuth();
  await auth.authStateReady();
  return { fb, sdk, auth };
};

// --- The store -------------------------------------------------------------------

// `phase`: 'saved' | 'saving' | 'waiting' (another device's changes, for the menu)
// | 'offline' | 'full' (this browser's storage) | 'signed-out' (the browser dropped
// the sign-in; what is here stays, and signing in again carries on).
let state = { account: readAccount(), phase: 'saved' };
const listeners = new Set();
function publish(over = {}) {
  state = { ...state, ...over, account: readAccount() };
  for (const fn of listeners) fn();
}
export const accountState = () => state;
export function subscribeAccount(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// --- Saving ----------------------------------------------------------------------

async function request(path, options) {
  const account = readAccount();
  const { fb, auth } = await parts();
  const user = auth.currentUser;
  if (!user || user.isAnonymous || user.uid !== account?.uid) {
    throw Object.assign(new Error('signed out'), { code: 'signed-out' });
  }
  const res = await fetch(fb.databaseUrl(`saves/${user.uid}${path}`, await user.getIdToken()), {
    signal: AbortSignal.timeout(REQUEST_MS), ...options,
  });
  if (!res.ok && res.status !== 401) throw new Error(`save: ${res.status}`);
  return res;
}
const readSave = async (path) => {
  const res = await request(path);
  if (!res.ok) throw new Error('save: refused');
  return res.json();
};

// Signing in replaces this device's data on purpose, behind its own dialog.
let replacing = false;
const sync = createSync({
  storage,
  calm: () => replacing || (Boolean(accountHub.calm) && !isImportOpen()),
  onApplied: (part) => {
    if (part === 'profiles') accountHub.reload?.();
    if (part === 'friends') keepFriends();
  },
  remote: {
    revs: async () => (await readSave('/revs')) ?? {},
    data: (part) => readSave(`/data/${part}`),
    // One request for both: the rules take neither alone.
    write: async (part, rev, text) => (await request('', {
      method: 'PATCH', body: JSON.stringify({ [`revs/${part}`]: rev, [`data/${part}`]: text }),
    })).ok,
  },
});

// One at a time; whatever is asked for meanwhile is one more run after.
let running = null;
let queued = null;
export function syncAccount(options = {}) {
  if (running) {
    queued = { pull: Boolean(queued?.pull || options.pull) };
    return running;
  }
  if (!readAccount()) return Promise.resolve(true);
  running = (async () => {
    let whole;
    let next = options;
    do {
      queued = null;
      if (next.pull || sync.unsent()) publish({ phase: 'saving' });
      whole = await sync.run(next);
      next = queued;
    } while (next);
    publish({ phase: whole ? 'saved' : 'waiting' });
    return whole;
  })().catch((e) => {
    publish({ phase: { 'signed-out': 'signed-out', 'storage-full': 'full' }[e?.code] ?? 'offline' });
    throw e;
  }).finally(() => { running = null; });
  return running;
}
const quietly = (options) => { syncAccount(options).catch(() => {}); };

let watching = false;
let timer = null;
/** From the hub on a signed-in device: catch up, then save a few seconds after anything changes. */
export function keepAccount() {
  quietly({ pull: true });
  if (watching) return;
  watching = true;
  storage.onWrite = (key) => {
    if (!partOf(key) || !readAccount()) return;
    clearTimeout(timer);
    timer = setTimeout(quietly, SAVE_AFTER_MS);
  };
  // A phone put away may never run that timer.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') quietly(); });
  window.addEventListener('online', () => quietly({ pull: true }));
}

// --- Signing in --------------------------------------------------------------------

const WORDS = {
  'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site, then try again.',
  'auth/network-request-failed': 'Couldn’t reach Google. Check your connection and try again.',
  'auth/operation-not-allowed': 'Signing in isn’t switched on yet. Try again later.',
  'auth/user-mismatch': 'That’s a different Google account. Pick the one you’re signed in with here.',
};
const CLOSED = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'];
const FAILED = 'That didn’t work. Check your connection and try again.';
const worded = (e) => say(WORDS[e?.code] ? forPlayer(WORDS[e.code]) : e, FAILED);

const google = (sdk) => {
  const provider = new sdk.GoogleAuthProvider();
  // A shared phone may be signed in to somebody else's Google.
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
};
// How this device proves who it is. Swapped by the smoke suite, which has no
// window to open and the emulator's made-up accounts to use.
const popup = {
  link: (sdk, user) => sdk.linkWithPopup(user, google(sdk)),
  again: (sdk, user) => sdk.reauthenticateWithPopup(user, google(sdk)),
  signIn: (sdk, auth, credential) => (credential
    ? sdk.signInWithCredential(auth, credential) : sdk.signInWithPopup(auth, google(sdk))),
};

let ready = null;
/**
 * Everything signing in needs, loaded before the press: a phone only allows a
 * pop-up straight after a tap, and a download in between uses that up.
 */
export async function prepareSignIn() {
  if (inAppBrowser(navigator.userAgent)) {
    throw forPlayer('Google won’t sign you in inside this app. Open aniarcade in Safari or Chrome first.');
  }
  try {
    const { fb, sdk, auth } = await parts();
    await fb.ensureSignedIn();
    ready = { sdk, auth };
  } catch (e) {
    say(e, 'Couldn’t get Google sign-in ready. Check your connection and try again.');
  }
}

const emailOf = (user) => user.providerData.find((p) => p.providerId === 'google.com')?.email ?? user.email ?? '';
const remember = (user, over) => {
  storage.setItem(ACCOUNT_KEY, { uid: user.uid, email: emailOf(user), restoring: false, parts: {}, ...over });
  publish();
};

/**
 * Resolves `{ done: true }`, `{ done: false }` when the window was closed, or
 * `{ replaces: true, go }` when the account has a save and this device has data of
 * its own: nothing has changed yet, and `go()` is "Use my account".
 */
export async function signIn(prove = popup) {
  const { sdk, auth } = ready;
  const user = auth.currentUser;
  const before = readAccount();
  // Linked already, and the page closed before that was written down.
  if (!user.isAnonymous) {
    if (before?.uid !== user.uid) remember(user, { restoring: true });
    return finish(before?.uid !== user.uid);
  }
  try {
    const linked = await prove.link(sdk, user);
    remember(linked.user);
    keepAccount();
    return { done: true };
  } catch (e) {
    if (CLOSED.includes(e?.code)) return { done: false };
    if (e?.code !== 'auth/credential-already-in-use') return worded(e);
    const go = () => become(sdk.GoogleAuthProvider.credentialFromError(e), prove, before);
    // The browser dropped this same account's sign-in: what is here is its own.
    if (before && before.email && before.email === e.customData?.email) return go();
    return hasOwnData(storage) ? { replaces: true, go } : go();
  }
}

async function become(credential, prove, before) {
  const { sdk, auth } = ready;
  stopFriends(); // while this device may still take its own status down
  let user;
  try {
    ({ user } = await prove.signIn(sdk, auth, credential));
  } catch (e) {
    keepFriends();
    if (CLOSED.includes(e?.code)) return { done: false };
    return worded(e);
  }
  forgetConnection();
  // Rooms were joined as somebody else, and would refuse this device.
  forgetRooms();
  if (before?.uid === user.uid) storage.setItem(ACCOUNT_KEY, before);
  else remember(user, { restoring: true });
  return finish(true);
}

// Another user's data is now going under the whole page, so it is loaded in
// front of a dialog and the page starts again on it.
async function finish(reload) {
  replacing = true;
  try {
    await syncAccount({ pull: true });
  } catch {
    // `restoring` is still set, so the next visit carries on from here and
    // nothing is sent meanwhile.
    throw forPlayer('You’re signed in, but your save didn’t load. Check your connection and try again.');
  } finally {
    replacing = false;
  }
  return { done: true, reload };
}

/** "Try again" once signed in: finishes a save that did not load, or sends what is waiting. */
export const retryAccount = () => finish(Boolean(readAccount()?.restoring));

const forgetRooms = () => storage.keys().filter((k) => k.endsWith('_online_room')).forEach((k) => storage.removeItem(k));

// --- Leaving -----------------------------------------------------------------------

/**
 * Saves once more, then empties this device. Resolves false, with nothing
 * changed, when that save did not get through; `anyway` skips it.
 */
export async function signOutHere({ anyway = false } = {}) {
  if (!anyway) {
    try {
      if (!await syncAccount() || sync.unsent()) return false;
    } catch {
      return false;
    }
  }
  const { sdk, auth } = await parts();
  const before = storage.getItem(ACCOUNT_KEY);
  stopFriends();
  // First, so nothing below looks like a change to save.
  storage.removeItem(ACCOUNT_KEY);
  try {
    await sdk.signOut(auth);
  } catch (e) {
    // Since Firebase 13.5 this is refused while the browser's storage is busy, where
    // it used to look done. Still signed in, so this device keeps its account and data.
    storage.setItem(ACCOUNT_KEY, before);
    keepFriends();
    publish();
    return say(e, 'You’re still signed in. Close the arcade’s other tabs and try again.');
  }
  forgetConnection();
  for (const part of Object.keys(PARTS)) writePart(storage, part, {});
  [LAST_TABLES_KEY, REFRESHED_KEY].forEach((key) => storage.removeItem(key));
  forgetRooms();
  publish();
  return true;
}

/**
 * Deletes the account and everything online under it. What is on this device
 * stays, as it was before signing in. Resolves false when the Google window was closed.
 */
export async function deleteAccount(prove = popup) {
  const { sdk, auth } = ready;
  const user = auth.currentUser;
  try {
    // Asked again first: Firebase only deletes a user who signed in moments ago.
    await prove.again(sdk, user);
  } catch (e) {
    if (CLOSED.includes(e?.code)) return false;
    return worded(e);
  }
  const before = storage.getItem(ACCOUNT_KEY);
  // Off first, or a save on its way would put back what is being deleted.
  storage.removeItem(ACCOUNT_KEY);
  await running?.catch(() => {});
  try {
    const fb = await connect();
    const all = async (path) => (await fb.whenAuthed(() => fb.get(fb.at(path)))).val() ?? {};
    const [friends, requests, groups, invites] = await Promise.all(
      ['friends', 'friendRequests', 'playerGroups', 'groupInvites'].map((node) => all(`${node}/${fb.uid}`)),
    );
    await Promise.all([...new Set([...Object.keys(friends), ...Object.keys(requests)])].map(removeFriend));
    for (const gid of Object.keys(groups)) {
      // Refused is a group already gone, or one that removed this player.
      const raw = await fb.get(fb.at(`groups/${gid}`)).then((s) => s.val(), () => null);
      const group = raw && normalizeGroup(gid, raw);
      if (group) await leaveGroup(group);
      else await fb.remove(fb.at(`playerGroups/${fb.uid}/${gid}`));
    }
    await Promise.all(Object.keys(invites).map((gid) => cancelGroupInvite(gid)));
    const { code, uid } = normalizeSaved(storage.getItem(FRIENDS_KEY));
    if (code && uid === fb.uid) await fb.remove(fb.at(`friendCodes/${code}`));
    stopFriends();
    await fb.remove(fb.at(`saves/${fb.uid}`));
    // Last, since it is for good: only a closed uid may delete its games, and it
    // can never save another. Otherwise anybody could delete a game they lost
    // and save it again as a win. Refused is an earlier try that got this far.
    await fb.set(fb.at(`closed/${fb.uid}`), true).catch(() => {});
    await fb.remove(fb.at(`results/${fb.uid}`));
    await sdk.deleteUser(user);
  } catch (e) {
    storage.setItem(ACCOUNT_KEY, before);
    publish();
    return say(e, 'Some of it couldn’t be deleted. Check your connection and try again.');
  }
  storage.removeItem(FRIENDS_KEY);
  forgetConnection();
  forgetRooms();
  publish();
  return true;
}
