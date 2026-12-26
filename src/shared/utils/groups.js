import { computeRankedPlayers } from './ranking';
import { resultPoints } from './results';

// Groups: friends whose online games together add up to one board (settled with
// Caden 2026-12-26, replacing a board joined by code). No codes: a player is ticked by
// a friend, or offered "Save this group?" after three games with the same table,
// and is in only once they accept.
//
//   groups/{gid}/ createdAt, name, maker
//                 members/{uid} → { name, from, at }
//                 invited/{uid} → { name, from, by, game? }
//                 past/{uid}    → { from, until }
//   groupInvites/{to}/{gid}     → { group, byName, by, at }
//   playerGroups/{uid}/{gid}    → when, so a device can find its groups
//   groupResults/{gid}/{id}     → a copy of a saved game (results.js)
//
// WHAT COUNTS (groupCounts): a game that everybody who was in the group AT THAT
// TIME played. `from` says since when: 0 for the people it was made with, so
// games from before the group count too, else when they joined, so older games
// go on counting without them. Somebody ticked at the start who has not answered
// is still needed, or the board would jump when they do. `past` keeps the people
// who left needed for the games of their time, so nothing is recounted; their
// own row goes.
//
// services/groups.js is the network half; `.claude/rules/groups.md`.

/** `{ synced: { [gid]: signature }, declined: [table key] }`. Kept by a crash reset. */
export const GROUPS_KEY = 'aniarcade_groups';
export const GROUP_NAME_MAX = 30;
export const GROUP_MAX = 20;
/** How many games the same people finish before "Save this group?", and how far back to look. */
export const SAVE_AFTER = 3;
export const SAVE_LOOK_BACK = 50;

export const cleanGroupName = (raw) => String(raw ?? '').trim().replace(/\s+/g, ' ').slice(0, GROUP_NAME_MAX).trim();

const ID_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';
/** Never shown to anyone: a group is not joined by its id. */
export function newGroupId(random = Math.random) {
  let id = '';
  for (let i = 0; i < 20; i++) id += ID_CHARS[Math.floor(random() * ID_CHARS.length)];
  return id;
}

export function normalizeSavedGroups(raw) {
  const v = raw && typeof raw === 'object' ? raw : {};
  return {
    synced: v.synced && typeof v.synced === 'object' ? v.synced : {},
    declined: Array.isArray(v.declined) ? v.declined.filter((k) => typeof k === 'string') : [],
  };
}

const num = (n) => (typeof n === 'number' ? n : 0);
const people = (raw, make) => Object.entries(raw && typeof raw === 'object' ? raw : {})
  .flatMap(([uid, p]) => (p && typeof p === 'object' ? [{ uid, ...make(p) }] : []));

/** A `groups/{gid}` node, or null when it is not one. Members longest-standing first. */
export function normalizeGroup(id, raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.name !== 'string' || !raw.members) return null;
  const named = (p) => ({ name: typeof p.name === 'string' && p.name ? p.name : 'Someone', from: num(p.from) });
  return {
    id,
    name: raw.name,
    maker: typeof raw.maker === 'string' ? raw.maker : null,
    members: people(raw.members, (p) => ({ ...named(p), at: num(p.at) })).sort((a, b) => a.at - b.at || (a.uid < b.uid ? -1 : 1)),
    invited: people(raw.invited, (p) => ({ ...named(p), by: p.by ?? null })),
    past: people(raw.past, (p) => ({ from: num(p.from), until: num(p.until) })),
  };
}

export function normalizeGroupInvites(raw) {
  return people(raw, (i) => ({ group: i.group, byName: i.byName, at: num(i.at) }))
    .filter((i) => typeof i.group === 'string' && typeof i.byName === 'string')
    .map(({ uid: id, ...i }) => ({ id, ...i }))
    .sort((a, b) => b.at - a.at);
}

/** Whether a saved game is one of the group's. */
export function groupCounts(group, result) {
  const { at, players } = result;
  const needed = [
    ...group.members.filter((m) => m.from <= at),
    ...group.invited.filter((m) => m.from === 0),
    ...group.past.filter((m) => m.from <= at && at < m.until),
  ];
  return needed.length > 1 && needed.every((m) => m.uid in players);
}

/** Changes whenever a different set of games would count, so a device knows to look through its own again. */
export function groupSignature({ members, invited, past }) {
  return JSON.stringify([
    members.map((m) => [m.uid, m.from]).sort(),
    invited.filter((m) => m.from === 0).map((m) => m.uid).sort(),
    past.map((m) => [m.uid, m.from, m.until]).sort(),
  ]);
}

/**
 * The board, best first, ties sharing a place: `[{ id, name, total, played,
 * wins, position }]`, `id` a uid. Members only, each from when they joined.
 * Beating somebody from outside the group is still a point: points work the
 * same everywhere.
 */
export function groupStandings(group, results, { from = 0, to = Infinity } = {}) {
  const rows = group.members.map((m) => ({ id: m.uid, name: m.name, total: 0, played: 0, wins: 0 }));
  const since = Object.fromEntries(group.members.map((m) => [m.uid, m.from]));
  for (const result of results) {
    if (result.at < from || result.at >= to || !groupCounts(group, result)) continue;
    const pts = resultPoints(result);
    for (const row of rows) {
      if (!(row.id in pts) || result.at < since[row.id]) continue;
      row.total += pts[row.id];
      row.played += 1;
      if (result.players[row.id] === 1) row.wins += 1;
    }
  }
  const played = rows.filter((r) => r.played > 0);
  return computeRankedPlayers(played, Object.fromEntries(played.map((r) => [r.id, r.total])));
}

/** One key for a set of people, whatever order they come in. */
export const tableKey = (uids) => [...uids].sort().join('|');

/** Whether exactly these people, three or more, have finished enough games to be offered a group. */
export function worthSaving(results, uids) {
  const key = tableKey(uids);
  return uids.length > 2 && results.filter((r) => tableKey(Object.keys(r.players)) === key).length >= SAVE_AFTER;
}

export const isGroupOf = (group, uids) => tableKey([...group.members, ...group.invited].map((m) => m.uid)) === tableKey(uids);

/** Who takes over when `uid` goes: the longest-standing of the rest, or null when nobody is left. */
export const nextMaker = (group, uid) => group.members.find((m) => m.uid !== uid)?.uid ?? null;

/** "Ayu, Bo and Kai", cut to fit, for a group saved from a table. */
export const defaultGroupName = (names) => cleanGroupName(
  names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0],
);
