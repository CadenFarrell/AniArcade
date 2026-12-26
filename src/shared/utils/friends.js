import { CREW_CODE_RE, cleanCrewCode, generateCrewCode } from './crew';

// Friends: who may see that this device is online, and join its room (settled
// with Caden 2026-12-26). A crew (crew.js) is a shared points board; a friend
// is one other DEVICE, since there are no accounts and an anonymous Firebase
// uid is all a player has.
//
//   friendCodes/{CODE}          → uid           claimed once
//   friends/{uid}/{friendUid}   → { name, at }  "this person may see my status"
//   friendRequests/{to}/{from}  → { name, at }
//   status/{uid}                → { at, game?, room?, joinable? }
//   gameInvites/{to}/{from}     → { name, game, room, at }  "come and play"
//   inviteGate/{from}/{to}      → when, so nobody is asked twice in a minute
//
// ONE ENTRY IS ONE PERMISSION, and only its owner can create it. Asking writes
// your own entry (they may see you) and a request; accepting writes theirs. So
// a friend whose status you are refused is one who has not answered yet.
// Either side's Remove deletes both entries.
//
// This file is the pure half. services/friends.js has the network half, and the
// rules in database.rules.json mirror the caps. `.claude/rules/friends.md`.

/** `{ code, uid, on }`: this device's friend code, and whether to connect from the menu. Kept by a crash reset. */
export const FRIENDS_KEY = 'aniarcade_friends';
export const FRIEND_NAME_MAX = 40;
// A tab nobody is looking at gives its connection back: the free plan has 100.
export const HIDDEN_MS = 5 * 60 * 1000;
// Before the same person can be invited again: the rules' 60000, and a second
// more, so a button that comes back is never refused.
export const INVITE_AGAIN_MS = 61 * 1000;
// A backstop. An invite normally goes when its game starts, its room closes or
// its sender's tab does; a room everybody crashed out of stays open for a day.
export const INVITE_LASTS_MS = 30 * 60 * 1000;

// Crew and room codes' alphabet and length, in a namespace of its own.
export const FRIEND_CODE_RE = CREW_CODE_RE;
export const cleanFriendCode = cleanCrewCode;
export const generateFriendCode = generateCrewCode;

export const cleanFriendName = (raw) => String(raw ?? '').trim().replace(/\s+/g, ' ').slice(0, FRIEND_NAME_MAX).trim();

/** What the device stored, repaired. */
export function normalizeSaved(raw) {
  const v = raw && typeof raw === 'object' ? raw : {};
  const code = typeof v.code === 'string' && FRIEND_CODE_RE.test(v.code) && typeof v.uid === 'string' ? v.code : null;
  return { code, uid: code ? v.uid : null, on: v.on === true };
}

/** A `friends/{uid}` or `friendRequests/{uid}` node as `[{ uid, name, at }]`, oldest first. */
export function normalizePeople(raw) {
  return Object.entries(raw && typeof raw === 'object' ? raw : {})
    .flatMap(([uid, p]) => {
      const name = cleanFriendName(p?.name);
      return name ? [{ uid, name, at: typeof p.at === 'number' ? p.at : 0 }] : [];
    })
    .sort((a, b) => a.at - b.at || (a.uid < b.uid ? -1 : 1));
}

/** A `status/{uid}` node, or null when they are offline. A room counts only whole. */
export function normalizeStatus(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const inRoom = typeof raw.game === 'string' && raw.game && typeof raw.room === 'string' && FRIEND_CODE_RE.test(raw.room);
  return inRoom ? { game: raw.game, room: raw.room, joinable: raw.joinable === true } : { game: null, room: null, joinable: false };
}

/** A `gameInvites/{uid}` node as `[{ from, name, game, room, at }]`, newest first. */
export function normalizeInvites(raw) {
  return Object.entries(raw && typeof raw === 'object' ? raw : {})
    .flatMap(([from, i]) => {
      const name = cleanFriendName(i?.name);
      const whole = name && typeof i.game === 'string' && i.game && FRIEND_CODE_RE.test(i.room) && typeof i.at === 'number';
      return whole ? [{ from, name, game: i.game, room: i.room, at: i.at }] : [];
    })
    .sort((a, b) => b.at - a.at || (a.from < b.from ? -1 : 1));
}

// Joinable, playing, online, offline, then those who have not answered.
const rank = ({ waiting, status }) => {
  if (waiting) return 4;
  if (!status) return 3;
  if (!status.game) return 2;
  return status.joinable ? 0 : 1;
};

/**
 * The friends list as drawn: `[{ uid, name, line, room, waiting, here }]`, the
 * ones to join first. `seen` is `{ [uid]: { waiting, status } }`, and a friend
 * not in it is still loading. `room` is `{ gameId, code }` only where Join would
 * work; a game this build lacks is named by nothing and never joined.
 */
export function friendRows(friends, seen, games) {
  return friends
    .map((f) => ({ ...f, ...(seen[f.uid] ?? { status: null, waiting: false }), loading: !seen[f.uid] }))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
    .map(({ uid, name, waiting, status, loading }) => {
      const game = games.find((g) => g.id === status?.game) ?? null;
      const line = () => {
        if (loading) return 'Checking…';
        if (waiting) return 'Hasn’t accepted yet';
        if (!status) return 'Offline';
        if (!status.game) return 'Online';
        const title = game?.title ?? 'a game';
        return status.joinable ? `In a lobby: ${title}` : `Playing ${title}`;
      };
      return {
        uid, name, waiting,
        here: !waiting && status != null,
        line: line(),
        room: !waiting && status?.joinable && game ? { gameId: game.id, code: status.room } : null,
      };
    });
}
