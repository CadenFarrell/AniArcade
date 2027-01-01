import { TRY_AGAIN, connect, forPlayer, isPermissionDenied, say } from './connection';
import { watchGroups } from './groups';
import { settings, subscribeSettings } from './settings';
import { storage } from './storage';
import {
  FRIENDS_KEY, FRIEND_CODE_RE, HIDDEN_MS, INVITE_LASTS_MS, cleanFriendCode, cleanFriendName, generateFriendCode,
  normalizeInvites, normalizePeople, normalizeSaved, normalizeStatus,
} from '../utils/friends';

// Friends' network half (the pure half and the design are in utils/friends.js;
// the rules are database.rules.json's friendCodes, friends, friendRequests,
// status, gameInvites and inviteGate).
//
// The connection itself is connection.js's, shared with results.js.
//
// One live watch a page, on while somebody wants it: `on` is saved once a
// device has a friend, a request or a code, and holds it from the menu; a room
// screen holds it while it is up (useFriends), because that is where a request
// reaches a device that has never had a friend. A device with none of those
// opens nothing, since the free plan allows 100 connections at once.

const readSaved = () => normalizeSaved(storage.getItem(FRIENDS_KEY));
const save = (over) => storage.setItem(FRIENDS_KEY, { ...readSaved(), ...over });

// --- The store ---------------------------------------------------------------

const EMPTY = { phase: 'off', uid: null, code: null, friends: [], requests: [], seen: {}, invites: [], groups: [], groupInvites: [], groupsHeld: 0 };
// `calm` and `invited` are this page's own, so they outlive a watch that stops.
let state = { ...EMPTY, calm: false, invited: {} };
const listeners = new Set();
function publish(over) {
  state = { ...state, ...over };
  for (const fn of listeners) fn();
}
export function subscribeFriends(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
/**
 * `{ phase: 'off'|'loading'|'ready'|'error', uid, code, friends, requests, seen,
 * invites, calm, invited }`: `invites` are the live ones to this device, newest
 * first; `calm` is "this room is between games"; `invited` is `{ [uid]: when }`,
 * this device's clock, for who it has asked. `groups` and `groupInvites` are
 * groups.js's, watched here because there is one connection.
 */
export const friendsState = () => state;

// --- The watch ---------------------------------------------------------------

let holds = 0;
let standing = false;
let watch = null; // { stop } while live, with `stopped` read by the async start
let myRoom = null; // { game, room, joinable }, from useRoomCore
let leaveRoom = null; // and its way out, for an invite accepted from inside a room

const wanted = () => standing || holds > 0;
function settle() {
  if (wanted() && !watch) start();
  else if (!wanted() && watch) watch.stop();
}

/** The hub's call, once a visit: watch from the menu if this device has any reason to. */
export function keepFriends() {
  standing = readSaved().on;
  settle();
}
/** Before this device becomes somebody else: takes it offline while it still may. */
export function stopFriends() {
  standing = false;
  watch?.stop();
}
function turnOn() {
  save({ on: true });
  standing = true;
  settle();
}

/** Watch for as long as a room screen is up; returns the release. */
export function holdFriends() {
  holds += 1;
  settle();
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    holds -= 1;
    settle();
  };
}

/** The Friends page's "Try again". */
export function retryFriends() {
  watch?.stop();
  settle();
}

/** The room this device is in, or null. Only told: nothing is loaded or sent for it unless the watch is on. */
export function setMyRoom(room, leave = null) {
  leaveRoom = room ? leave : null;
  const same = myRoom?.game === room?.game && myRoom?.room === room?.room && myRoom?.joinable === room?.joinable;
  myRoom = room;
  if (!same) watch?.sendStatus?.();
  if (!same) watch?.checkInvites?.();
}

/** Leaves the room this device is in, if it is in one. */
export const leaveMyRoom = () => leaveRoom?.();

/** Whether the room is on its lobby or final results, from RoomShell: an invite may show itself there, and never over a turn. */
export function setCalm(calm) {
  if (state.calm !== calm) publish({ calm });
}

function start() {
  const stops = [];
  const statuses = new Map(); // uid → { at, stop }
  const invites = new Map(); // from → { invite, open, stop }
  const me = { stopped: false, sendStatus: null, checkInvites: null };
  me.stop = () => {
    me.stopped = true;
    if (watch === me) watch = null;
    for (const stop of stops) stop();
    for (const s of statuses.values()) s.stop();
    for (const i of invites.values()) i.stop();
    publish(EMPTY);
  };
  watch = me;
  publish({ phase: 'loading' });

  (async () => {
    const fb = await connect();
    // Nothing below may be this connection's first read: a refusal on a
    // status means "not accepted yet", and whenAuthed's race would look the same.
    await fb.whenAuthed(() => fb.get(fb.at(`friends/${fb.uid}`)));
    if (me.stopped) return;
    const saved = readSaved();
    // A cleared sign-in is a new uid, and the old one's code finds nobody.
    if (saved.code && saved.uid !== fb.uid) save({ code: null, uid: null });
    publish({ uid: fb.uid, code: saved.uid === fb.uid ? saved.code : null });

    // My own status: only while somebody may read it, and never while set to appear offline.
    const mine = fb.at(`status/${fb.uid}`);
    let connected = false;
    let shown = false;
    me.sendStatus = () => {
      if (!connected) return;
      if (!state.friends.length || settings().offline) {
        if (shown) fb.remove(mine).catch(() => {});
        shown = false;
        return;
      }
      shown = true;
      // The disconnect write first, usePresence's order and reason.
      fb.onDisconnect(mine).remove()
        .then(() => (me.stopped || settings().offline ? null : fb.set(mine, { at: fb.serverTimestamp(), ...myRoom })))
        .catch(() => { /* best effort: at worst a friend sees "Offline" */ });
    };
    stops.push(() => {
      if (!shown) return;
      fb.onDisconnect(mine).cancel().catch(() => {});
      fb.remove(mine).catch(() => {});
    });
    stops.push(fb.onValue(fb.at('.info/connected'), (snap) => {
      connected = snap.val() === true;
      me.sendStatus();
    }));

    const failed = () => { if (!me.stopped) publish({ phase: 'error' }); };
    const got = { friends: false, requests: false, groups: false, groupInvites: false };
    const changed = (which) => {
      got[which] = true;
      if (!Object.values(got).every(Boolean)) return;
      publish({ phase: 'ready' });
      // After this callback: settling may stop the listener it runs in, and one
      // write can fire several lists in turn (an accepted group invite goes a
      // moment before its group arrives), so only the end of them is judged.
      queueMicrotask(() => {
        if (me.stopped) return;
        // The last of everything gone: nothing left to connect for.
        const on = state.friends.length > 0 || state.requests.length > 0 || state.code != null
          || state.groupsHeld > 0 || state.groupInvites.length > 0;
        if (on === readSaved().on) return;
        save({ on });
        standing = on;
        settle();
      });
    };

    stops.push(fb.onValue(fb.at(`friends/${fb.uid}`), (snap) => {
      const friends = normalizePeople(snap.val());
      const seen = {};
      for (const [uid, s] of statuses) {
        const f = friends.find((x) => x.uid === uid);
        // `at` moves when they accept, and a refused listener never fires
        // again by itself, so a new `at` asks again.
        if (f && f.at === s.at) seen[uid] = state.seen[uid];
        else { s.stop(); statuses.delete(uid); }
      }
      for (const uid of Object.keys(seen)) if (!seen[uid]) delete seen[uid];
      publish({ friends, seen });
      me.sendStatus();
      for (const f of friends) {
        if (statuses.has(f.uid)) continue;
        const entry = { at: f.at, stop: () => {} };
        statuses.set(f.uid, entry);
        const see = (value) => {
          if (!me.stopped && statuses.get(f.uid) === entry) publish({ seen: { ...state.seen, [f.uid]: value } });
        };
        entry.stop = fb.onValue(
          fb.at(`status/${f.uid}`),
          (s) => see({ waiting: false, status: normalizeStatus(s.val()) }),
          () => see({ waiting: true, status: null }),
        );
      }
      changed('friends');
    }, failed));
    stops.push(fb.onValue(fb.at(`friendRequests/${fb.uid}`), (snap) => {
      publish({ requests: normalizePeople(snap.val()) });
      changed('requests');
    }, failed));

    stops.push(watchGroups({ fb, publish: (over) => { if (!me.stopped) publish(over); }, changed }));

    // Invites. Whether one still stands is worked out HERE, from the room's own
    // `open` (anyone signed in may read it): false is a game that started, and
    // nothing at all is a room that closed. So no game and no sender has to take
    // an invite back, and a sender's closed tab cannot leave one standing.
    let ahead = 0; // the server's clock less this one
    stops.push(fb.onValue(fb.at('.info/serverTimeOffset'), (snap) => { ahead = snap.val() || 0; }));
    const drop = (from) => {
      const i = invites.get(from);
      if (!i) return;
      i.stop();
      invites.delete(from);
      fb.remove(fb.at(`gameInvites/${fb.uid}/${from}`)).catch(() => {});
    };
    me.checkInvites = () => {
      for (const [from, { invite, open }] of invites) if (open === false || invite.room === myRoom?.room) drop(from);
      // Hidden, not deleted: they come back with "Appear offline" turned off.
      const live = settings().offline ? [] : [...invites.values()].filter((i) => i.open).map((i) => i.invite).sort((a, b) => b.at - a.at);
      if (JSON.stringify(live) !== JSON.stringify(state.invites)) publish({ invites: live });
    };
    stops.push(fb.onValue(fb.at(`gameInvites/${fb.uid}`), (snap) => {
      const now = normalizeInvites(snap.val());
      for (const [from, i] of invites) {
        if (now.some((n) => n.from === from && n.at === i.invite.at)) continue;
        i.stop();
        invites.delete(from);
      }
      for (const invite of now) {
        if (invites.has(invite.from)) continue;
        const entry = { invite, open: null, stop: () => {} };
        invites.set(invite.from, entry);
        const answer = (open) => {
          if (me.stopped || invites.get(invite.from) !== entry) return;
          entry.open = open;
          me.checkInvites();
        };
        const timer = setTimeout(() => answer(false), Math.max(0, invite.at + INVITE_LASTS_MS - Date.now() - ahead));
        const unwatch = fb.onValue(fb.at(`rooms/${invite.room}/open`), (s) => answer(s.val() === true), () => answer(false));
        entry.stop = () => { clearTimeout(timer); unwatch(); };
        // The first answer can come from the SDK's cache, before onValue returned.
        if (invites.get(invite.from) !== entry) entry.stop();
      }
      me.checkInvites();
    }, () => { /* rules older than this page: no invites */ }));

    let offline = settings().offline;
    stops.push(subscribeSettings(() => {
      if (settings().offline === offline) return;
      offline = !offline;
      me.sendStatus();
      me.checkInvites();
    }));

    stops.push(restWhileHidden(fb));
  })().catch(() => { if (!me.stopped) publish({ phase: 'error' }); });
}

// Gives the connection back after five minutes in a hidden tab. Never in a
// room: there a dropped connection is a player who left.
function restWhileHidden(fb) {
  let timer = null;
  let resting = false;
  const onChange = () => {
    clearTimeout(timer);
    if (document.visibilityState === 'hidden') {
      timer = setTimeout(() => {
        if (myRoom) return;
        resting = true;
        fb.goOffline(fb.db);
      }, HIDDEN_MS);
    } else if (resting) {
      resting = false;
      fb.goOnline(fb.db);
    }
  };
  document.addEventListener('visibilitychange', onChange);
  onChange();
  return () => {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onChange);
    if (resting) fb.goOnline(fb.db);
  };
}

// --- What a player presses ---------------------------------------------------

/** This device's friend code, claimed on the first ask. */
export async function getFriendCode() {
  try {
    const fb = await connect();
    const saved = readSaved();
    let code = saved.uid === fb.uid ? saved.code : null;
    for (let attempt = 0; attempt < 6 && !code; attempt++) {
      const candidate = generateFriendCode();
      try {
        await fb.whenAuthed(() => fb.get(fb.at(`friendCodes/${candidate}`)));
        // The rule refuses a code somebody has.
        await fb.set(fb.at(`friendCodes/${candidate}`), fb.uid);
        code = candidate;
      } catch (e) {
        if (!isPermissionDenied(e)) throw e;
      }
    }
    if (!code) throw new Error('no free code');
    save({ code, uid: fb.uid });
    publish({ code });
    turnOn();
    return code;
  } catch (e) {
    return say(e, TRY_AGAIN);
  }
}

/** Which device each player in a room is: `{ [playerId]: uid }`. */
export async function readRoomUids(roomCode) {
  const fb = await connect();
  return (await fb.whenAuthed(() => fb.get(fb.at(`rooms/${roomCode}/claims`)))).val() ?? {};
}

const entry = (fb, name) => ({ name: cleanFriendName(name) || 'Friend', at: fb.serverTimestamp() });

/** Asks someone to be friends, or accepts them if they asked first. */
export async function addFriend({ uid, name }, myName) {
  try {
    const fb = await connect();
    if (uid === fb.uid) throw forPlayer('That’s your own code. Send it to a friend instead.');
    const asked = (await fb.whenAuthed(() => fb.get(fb.at(`friendRequests/${fb.uid}/${uid}`)))).val();
    if (asked) {
      await acceptFriend({ uid, name: asked.name ?? name }, myName);
      return;
    }
    // One after the other: the request's rule reads the entry.
    await fb.set(fb.at(`friends/${fb.uid}/${uid}`), entry(fb, name));
    await fb.set(fb.at(`friendRequests/${uid}/${fb.uid}`), entry(fb, myName));
    turnOn();
  } catch (e) {
    say(e, TRY_AGAIN);
  }
}

/** Asks by code. Their name is not known until they accept, so the code stands in. */
export async function addFriendByCode(typed, myName) {
  const code = cleanFriendCode(typed);
  if (!FRIEND_CODE_RE.test(code)) throw new Error('A friend code is 5 letters and numbers. Check it and try again.');
  try {
    const fb = await connect();
    const uid = (await fb.whenAuthed(() => fb.get(fb.at(`friendCodes/${code}`)))).val();
    if (typeof uid !== 'string') throw forPlayer(`Nobody has the code ${code}. Check it with your friend.`);
    if ((await fb.get(fb.at(`friends/${fb.uid}/${uid}`))).exists()) {
      throw forPlayer('You’ve already added them. They’re on your list.');
    }
    await addFriend({ uid, name: code }, myName);
  } catch (e) {
    say(e, TRY_AGAIN);
  }
}

/** Accepts a request: they may see me, and their entry for me gets my name and a new `at`, which is what tells them. */
export async function acceptFriend({ uid, name }, myName) {
  try {
    const fb = await connect();
    await fb.set(fb.at(`friends/${fb.uid}/${uid}`), entry(fb, name));
    try {
      await fb.set(fb.at(`friends/${uid}/${fb.uid}`), entry(fb, myName));
    } catch (e) {
      if (!isPermissionDenied(e)) throw e;
      // No entry left to update: they removed it after asking.
      await removeFriend(uid);
      throw forPlayer('They took the request back.');
    }
    await fb.remove(fb.at(`friendRequests/${fb.uid}/${uid}`));
    turnOn();
  } catch (e) {
    say(e, TRY_AGAIN);
  }
}

/**
 * This device's player has a new name (utils/renameProfile.js): told to every friend's list and
 * every group's board. Only over a connection that is already up, since opening one to rename is
 * not worth a place among the 100, and never an error: the worst case is the old name.
 */
export async function tellMyName(myName) {
  const { phase, friends, groups } = state;
  const name = cleanFriendName(myName);
  if (phase !== 'ready' || !name) return;
  const fb = await connect();
  // Apart, not one update: a friend who has not accepted holds no entry for us, and that refusal
  // must not take the others with it.
  await Promise.allSettled([
    ...friends.map((f) => fb.set(fb.at(`friends/${f.uid}/${fb.uid}`), entry(fb, name))),
    ...groups.map((g) => fb.set(fb.at(`groups/${g.id}/members/${fb.uid}/name`), name)),
  ]);
}

/** Ends it for both, and any request either way. Also "Not now", which leaves the asker free to ask again. */
export async function removeFriend(uid) {
  try {
    const fb = await connect();
    // My own entry first: that one is what lets them see me.
    await fb.remove(fb.at(`friends/${fb.uid}/${uid}`));
    await Promise.all([
      `friends/${uid}/${fb.uid}`, `friendRequests/${fb.uid}/${uid}`, `friendRequests/${uid}/${fb.uid}`,
    ].map((path) => fb.remove(fb.at(path)).catch((e) => { if (!isPermissionDenied(e)) throw e; })));
  } catch (e) {
    say(e, TRY_AGAIN);
  }
}

/**
 * Asks someone into the room this device is in. The rules allow one a minute.
 * `group` is one you are both in, which is what lets you ask a groupmate who is
 * not a friend.
 */
export async function inviteToRoom({ uid, name }, myName, group = null) {
  const room = myRoom;
  try {
    if (!room) throw forPlayer('You’re not in a room any more.');
    const fb = await connect();
    const invite = fb.at(`gameInvites/${uid}/${fb.uid}`);
    // The disconnect write first, usePresence's order and reason: closing this
    // tab takes the invite with it.
    await fb.onDisconnect(invite).remove();
    // One write: the invite's rule reads the gate's new value.
    await fb.update(fb.at('/'), {
      [`gameInvites/${uid}/${fb.uid}`]: { ...entry(fb, myName), game: room.game, room: room.room, ...(group && { group }) },
      [`inviteGate/${fb.uid}/${uid}`]: fb.serverTimestamp(),
    });
    publish({ invited: { ...state.invited, [uid]: Date.now() } });
  } catch (e) {
    say(isPermissionDenied(e) ? forPlayer(`Couldn’t invite ${name}. If you just asked them, wait a minute first.`) : e, TRY_AGAIN);
  }
}

/** "Not now", or answered by joining. The one-minute wait stands either way: it is kept apart, in inviteGate. */
export async function dismissInvite(from) {
  publish({ invites: state.invites.filter((i) => i.from !== from) });
  try {
    const fb = await connect();
    await fb.remove(fb.at(`gameInvites/${fb.uid}/${from}`));
  } catch {
    // It goes by itself when the game starts.
  }
}
