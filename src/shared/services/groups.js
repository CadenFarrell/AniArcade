import {
  GROUPS_KEY, cleanGroupName, groupCounts, groupSignature, newGroupId, nextMaker, normalizeGroup,
  normalizeGroupInvites, normalizeSavedGroups,
} from '../utils/groups';
import { cleanFriendName } from '../utils/friends';
import { normalizeResults } from '../utils/results';
import { TRY_AGAIN, connect, forPlayer, isPermissionDenied, say } from './connection';
import { ownResults, rangeOf } from './results';
import { storage } from './storage';

// Groups' network half (the design is in utils/groups.js; the rules are
// database.rules.json's groups, groupInvites, playerGroups and groupResults).
// The live half runs inside the friends watch (friends.js), one connection.

const readSaved = () => normalizeSavedGroups(storage.getItem(GROUPS_KEY));

export const declinedTables = () => readSaved().declined;
export function declineTable(key) {
  const saved = readSaved();
  storage.setItem(GROUPS_KEY, { ...saved, declined: [...saved.declined.filter((k) => k !== key), key].slice(-50) });
}

// --- The watch ----------------------------------------------------------------

/**
 * Follows this device's groups and the invites to one. `publish` gets
 * `{ groups, groupInvites, groupsHeld }` (`groupsHeld` counts the ones still
 * loading), `changed(which)` hears that a list has answered. Returns the stop.
 */
export function watchGroups({ fb, publish, changed }) {
  const live = new Map(); // gid → { at, group, stop, answered }
  let stopped = false;
  const tell = () => {
    if (stopped) return;
    publish({
      groups: [...live.values()].flatMap((e) => e.group ?? []).sort((a, b) => a.name.localeCompare(b.name)),
      groupsHeld: live.size,
    });
    if ([...live.values()].every((e) => e.answered)) changed('groups');
  };
  const stopIndex = fb.onValue(fb.at(`playerGroups/${fb.uid}`), (snap) => {
    const mine = snap.val() ?? {};
    // A new time is a group joined again after leaving: a refused listener
    // never fires again by itself, so it is asked for afresh.
    for (const [id, e] of live) if (mine[id] !== e.at) { e.stop(); live.delete(id); }
    for (const [id, at] of Object.entries(mine)) {
      if (live.has(id)) continue;
      const entry = { at, group: null, answered: false, stop: () => {} };
      live.set(id, entry);
      entry.stop = fb.onValue(fb.at(`groups/${id}`), (s) => {
        if (stopped || live.get(id) !== entry) return;
        entry.group = normalizeGroup(id, s.val());
        entry.answered = true;
        tell();
        if (entry.group) syncGroup(entry.group).catch(() => {});
      }, () => {
        // Removed from it, or it is gone. The index keeps the line, which costs
        // one refused read a visit; deleting on a refusal could lose a real one.
        if (live.get(id) === entry) live.delete(id);
        tell();
      });
    }
    tell();
  }, () => changed('groups'));
  const stopInvites = fb.onValue(fb.at(`groupInvites/${fb.uid}`), (snap) => {
    publish({ groupInvites: normalizeGroupInvites(snap.val()) });
    changed('groupInvites');
  }, () => changed('groupInvites'));
  return () => {
    stopped = true;
    stopIndex();
    stopInvites();
    for (const e of live.values()) e.stop();
  };
}

// --- The games ------------------------------------------------------------------

const groupGames = async (fb, id, range) => normalizeResults((await fb.get(rangeOf(fb, `groupResults/${id}`, range))).val());

// Copies the games that count and are not there yet, and returns the whole list.
// The rules take each once, and one update is all or nothing, so losing a race
// to another member means reading again.
async function fill(fb, group, range) {
  for (let attempt = 0; ; attempt++) {
    const [mine, theirs] = await Promise.all([ownResults(fb, range), groupGames(fb, group.id, range)]);
    const have = new Set(theirs.map((r) => r.id));
    const missing = mine.filter((r) => !have.has(r.id) && groupCounts(group, r));
    if (!missing.length) return theirs;
    try {
      await fb.update(fb.at('/'), Object.fromEntries(
        missing.map(({ id, ...record }) => [`groupResults/${group.id}/${id}`, record]),
      ));
      return [...theirs, ...missing];
    } catch (e) {
      if (!isPermissionDenied(e) || attempt > 2) return theirs;
    }
  }
}

const syncing = new Set();
// After somebody joins, declines or leaves, other games may count: every member
// looks through all of its own, once for each change.
async function syncGroup(group) {
  const signature = groupSignature(group);
  if (group.members.length < 2 || readSaved().synced[group.id] === signature) return;
  const key = `${group.id}:${signature}`;
  if (syncing.has(key)) return;
  syncing.add(key);
  try {
    await fill(await connect(), group, null);
    const saved = readSaved();
    storage.setItem(GROUPS_KEY, { ...saved, synced: { ...saved.synced, [group.id]: signature } });
  } finally {
    syncing.delete(key);
  }
}

/** A game just saved, into each of these groups it counts for. */
export async function fileInGroups(result, groups) {
  const counting = groups.filter((g) => groupCounts(g, result));
  if (!counting.length) return;
  const fb = await connect();
  const { id, ...record } = result;
  // Refused is another member's device having filed it first.
  await Promise.all(counting.map((g) => fb.set(fb.at(`groupResults/${g.id}/${id}`), record).catch(() => {})));
}

/** The group's games in `range` (null for all time), with any of this device's that were missed. */
export async function readGroupGames(group, range) {
  return fill(await connect(), group, range);
}

// --- What a player presses ------------------------------------------------------

const GONE = 'That group isn’t there any more.';
const run = async (action, refused = TRY_AGAIN) => {
  try {
    return await action(await connect());
  } catch (e) {
    return say(isPermissionDenied(e) ? forPlayer(refused) : e, TRY_AGAIN);
  }
};

// `game` is a saved game both were in: it lets somebody be asked who is not a friend.
const asked = (fb, gid, group, { uid, name, game = null }, myName, from) => ({
  [`groups/${gid}/invited/${uid}`]: { name: cleanFriendName(name) || 'Someone', from, by: fb.uid, ...(game && { game }) },
  [`groupInvites/${uid}/${gid}`]: { group, byName: cleanFriendName(myName) || 'A friend', by: fb.uid, at: fb.serverTimestamp() },
});

/** Makes a group with this device in it and asks everybody in `people` (`[{ uid, name, game? }]`). */
export function createGroup(rawName, people, myName) {
  return run(async (fb) => {
    const gid = newGroupId();
    const name = cleanGroupName(rawName) || 'Our group';
    // One after another: each rule reads the write before it.
    await fb.set(fb.at(`groups/${gid}/createdAt`), fb.serverTimestamp());
    await fb.set(fb.at(`groups/${gid}/maker`), fb.uid);
    const filled = fb.update(fb.at('/'), {
      [`groups/${gid}/name`]: name,
      [`groups/${gid}/members/${fb.uid}`]: { name: cleanFriendName(myName) || 'Someone', from: 0, at: fb.serverTimestamp() },
      ...Object.assign({}, ...people.map((p) => asked(fb, gid, name, p, myName, 0))),
      [`playerGroups/${fb.uid}/${gid}`]: fb.serverTimestamp(),
    });
    await filled.catch(async (e) => {
      await fb.remove(fb.at(`groups/${gid}`)).catch(() => {}); // the empty start of it
      throw e;
    });
    return gid;
  }, 'Couldn’t make that group. Somebody in it may have removed you as a friend.');
}

export function addToGroup(group, person, myName) {
  return run((fb) => fb.update(fb.at('/'), asked(fb, group.id, group.name, person, myName, fb.serverTimestamp())),
    `Couldn’t invite ${person.name}. You can only add people who are your friends.`);
}

export function joinGroup(invite, myName) {
  return run(async (fb) => {
    const spot = (await fb.get(fb.at(`groups/${invite.id}/invited/${fb.uid}`))).val();
    if (!spot) {
      await fb.remove(fb.at(`groupInvites/${fb.uid}/${invite.id}`));
      throw forPlayer(GONE);
    }
    await fb.update(fb.at('/'), {
      [`groups/${invite.id}/members/${fb.uid}`]: {
        name: cleanFriendName(myName) || spot.name, from: spot.from === 0 ? 0 : fb.serverTimestamp(), at: fb.serverTimestamp(),
      },
      [`groups/${invite.id}/invited/${fb.uid}`]: null,
      [`groupInvites/${fb.uid}/${invite.id}`]: null,
      [`playerGroups/${fb.uid}/${invite.id}`]: fb.serverTimestamp(),
    });
  }, GONE);
}

/** "Not now" on an invite (`uid` null), or taking back one that was sent. */
export function cancelGroupInvite(gid, uid = null) {
  return run((fb) => fb.update(fb.at('/'), {
    [`groups/${gid}/invited/${uid ?? fb.uid}`]: null,
    [`groupInvites/${uid ?? fb.uid}/${gid}`]: null,
  }));
}

export function renameGroup(group, name) {
  return run((fb) => fb.set(fb.at(`groups/${group.id}/name`), cleanGroupName(name)));
}

const gone = (fb, group, uid) => ({
  [`groups/${group.id}/members/${uid}`]: null,
  [`groups/${group.id}/past/${uid}`]: { from: group.members.find((m) => m.uid === uid)?.from ?? 0, until: fb.serverTimestamp() },
});

/** The maker takes somebody out. */
export function removeFromGroup(group, uid) {
  return run((fb) => fb.update(fb.at('/'), gone(fb, group, uid)), 'Only the person who made the group can remove someone.');
}

/** Leaves. A maker hands over to the longest-standing member; the last one out deletes the group. */
export function leaveGroup(group) {
  return run((fb) => {
    const next = nextMaker(group, fb.uid);
    const index = { [`playerGroups/${fb.uid}/${group.id}`]: null };
    if (!next) {
      return fb.update(fb.at('/'), {
        ...index,
        [`groups/${group.id}`]: null,
        [`groupResults/${group.id}`]: null,
        ...Object.fromEntries(group.invited.map((p) => [`groupInvites/${p.uid}/${group.id}`, null])),
      });
    }
    return fb.update(fb.at('/'), {
      ...index,
      ...gone(fb, group, fb.uid),
      ...(group.maker === fb.uid && { [`groups/${group.id}/maker`]: next }),
    });
  });
}
