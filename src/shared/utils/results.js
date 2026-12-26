import { placePoints, tablePlaces } from './night';

// Saved games: every finished ONLINE game, kept once, that every shared
// scoreboard adds up (settled with Caden 2026-12-26). Local games stay in play
// history (history.js), which never leaves the device.
//
//   results/{uid}/{id} = { at, room, game, players: { [uid]: place } }
//   id = `${at}_${room}`, `at` a 13-digit server time
//
// - The same record under every player, written in ONE update, so a game is
//   saved for everyone or for nobody. Each device reads only its own list, and
//   that is enough: a game with a friend in it is a game this device was in.
// - A player is a DEVICE (uid), never a name, so a score survives a rename and
//   cannot be shared by two people called Kai.
// - PLACES are kept and points worked out (night.js's placePoints), so no two
//   boards can count one game differently. 0 is "unplaced": behind everyone.
// - The id starts with the time, so a month is a key range (roomIndex's trick)
//   and needs no index.
//
// Nothing changes a saved game, and there is no undo (Caden turned that down).
// services/results.js is the network half; `.claude/rules/results.md`.

const ID_RE = /^\d{13}_[A-HJ-NP-Z2-9]{5}$/;
export const resultId = (at, room) => `${Math.floor(at)}_${room}`;

/**
 * The record for a finished game, or null when there is nothing to keep: it
 * ranked nobody, or a player's device is unknown (saved without them, everyone
 * else's points would be wrong for good). `uids` is `{ [playerId]: uid }`.
 */
export function makeResult({ id, room, game, table, winnerIds, places, uids }) {
  const placed = tablePlaces({ table, winnerIds, places });
  const at = Number(id.slice(0, 13));
  if (!placed || !ID_RE.test(id) || id !== resultId(at, room)) return null;
  const players = {};
  for (const [i, p] of table.entries()) {
    const uid = uids?.[p.id];
    if (typeof uid !== 'string' || uid in players) return null;
    players[uid] = placed[i] ?? 0;
  }
  return { at, room, game, players };
}

/** A stored list as `[{ id, at, room, game, players }]`, oldest first. */
export function normalizeResults(raw) {
  return Object.entries(raw && typeof raw === 'object' ? raw : {})
    .flatMap(([id, r]) => {
      const players = r?.players && typeof r.players === 'object' ? r.players : {};
      const whole = ID_RE.test(id) && typeof r?.at === 'number' && typeof r.game === 'string'
        && Object.keys(players).length > 1 && Object.values(players).every((p) => typeof p === 'number');
      return whole ? [{ id, at: r.at, room: id.slice(14), game: r.game, players }] : [];
    })
    .sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** What a saved game is worth: `{ [uid]: points }`. */
export function resultPoints(result) {
  const uids = Object.keys(result.players);
  const pts = placePoints(uids.map((uid) => result.players[uid]));
  return Object.fromEntries(uids.map((uid, i) => [uid, pts[i]]));
}

/** Two players over the games both were in: `{ together, me, them, level }`, `me` being how often `mine` finished ahead. */
export function headToHead(results, mine, theirs) {
  const out = { together: 0, me: 0, them: 0, level: 0 };
  for (const { players } of results) {
    if (!(mine in players) || !(theirs in players)) continue;
    const [a, b] = [players[mine] || Infinity, players[theirs] || Infinity];
    out.together += 1;
    if (a === b) out.level += 1;
    else out[a < b ? 'me' : 'them'] += 1;
  }
  return out;
}
