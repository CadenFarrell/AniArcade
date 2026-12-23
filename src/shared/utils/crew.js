import { nightPoints } from './night';
import { profileIdFromName } from './profileStats';
import { computeRankedPlayers } from './ranking';

// The crew board: a standing table that a group of friends shares across their
// devices, for as long as they keep playing (friend-scale roadmap, settled with
// Caden 2026-12-10). Game night (night.js) lives and dies with its rooms; play
// history (history.js) never leaves the device. A crew is the one record that
// does both: it outlives every room and is readable on every device in it.
//
// Settled: membership by a crew code (each DEVICE joins, once); every game the
// device records counts, local or online, on trust; ranked by game night's
// scoring, a point for every player you finished above; this month by default,
// with all-time beside it. There are no accounts, no referee and no admin. The
// device that posted a game can take it back for an hour (a test game, somebody
// seated under the wrong name); after that, and for everyone else, it stays.
//
// The data is `crews/{code}/lines/{key} = { at, game, name, pts, size, won, by }`,
// where `by` is the posting device's uid (absent on lines from before undo
// existed, which therefore cannot be undone), with ONE LINE PER PERSON PER GAME, written by the device that recorded that
// person. That is exactly what play history records: online, each device only
// its own player (the room's history scope); locally, everyone seated. So two
// devices at one online table never post the same person twice, and a friend
// whose phone never joined still counts at a local table. The price is that a
// game is not one object on the board, only the people in it. Nothing on the
// board needs it to be: standings are per person.
//
// A person is a FOLDED NAME (profileIdFromName), as in history's head-to-head
// and the night: a friend's profile id on their own phone is not the id it has
// on yours. Names are a field, never a key, for night.js's reason (`.`, `$`,
// `/` and `[` are refused in Realtime Database keys).
//
// This file is the pure half. services/crew.js holds the network half and the
// two localStorage keys. The rules in database.rules.json mirror every cap
// below; `.claude/rules/crews.md` explains the design.

/** This device's crews, `[{ code, name }]`. Kept by a crash reset (resetKeys.js). */
export const CREWS_KEY = 'aniarcade_crews';
/** Lines waiting to be sent, `[{ code, key, line }]`: a local game played with no signal posts later. */
export const OUTBOX_KEY = 'aniarcade_crew_outbox';
// A year of a busy device's games, about, and a bound on a device left offline.
// Past it the OLDEST lines go: a month that has ended counts least.
export const OUTBOX_MAX = 500;

// The rules' caps, mirrored so a real write is cut to fit rather than refused.
export const CREW_NAME_MAX = 30;
export const PLAYER_NAME_MAX = 40;
export const GAME_ID_MAX = 40;
export const SIZE_MAX = 20;
// How late a queued line may arrive. The rule bounds `at` (client time) to the
// last 30 days, so an outbox line older than that would be refused anyway.
export const LATE_MAX_MS = 30 * 24 * 60 * 60 * 1000;
// How long the device that posted a game may take it back, counted from when
// the game ended (`at`), not from when it reached the board. The rule's own
// number, so a longer one here would only offer an Undo the server refuses.
export const UNDO_MS = 60 * 60 * 1000;

// The room alphabet (useRoomCore's CODE_CHARS: no 0/O/1/I), 5 characters.
// Crew codes are a namespace of their own, so a crew and a room may share one.
export const CREW_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CREW_CODE_RE = /^[A-HJ-NP-Z2-9]{5}$/;

export function generateCrewCode(random = Math.random) {
  let code = '';
  for (let i = 0; i < 5; i++) code += CREW_CODE_CHARS[Math.floor(random() * CREW_CODE_CHARS.length)];
  return code;
}

/** A typed code, cleaned: upper case, no spaces. Valid or not is CREW_CODE_RE's call. */
export function cleanCrewCode(raw) {
  return String(raw ?? '').replace(/\s+/g, '').toUpperCase();
}

/** A crew name as stored: trimmed, inner runs of space collapsed, capped. */
export function cleanCrewName(raw) {
  return String(raw ?? '').trim().replace(/\s+/g, ' ').slice(0, CREW_NAME_MAX).trim();
}

/** The name a new crew gets when its creator types none. */
export function defaultCrewName(profileName) {
  const name = cleanCrewName(profileName);
  return name ? cleanCrewName(`${name}’s crew`) : 'Our crew';
}

/** The stored list of this device's crews, repaired: well-formed codes, each once. */
export function normalizeCrews(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const c of raw) {
    if (!c || typeof c !== 'object' || !CREW_CODE_RE.test(c.code) || seen.has(c.code)) continue;
    seen.add(c.code);
    out.push({ code: c.code, name: typeof c.name === 'string' && c.name ? c.name : c.code });
  }
  return out;
}

const cleanNumber = (n) => (typeof n === 'number' && Number.isFinite(n) ? n : null);

/**
 * The lines one finished game posts: `[{ at, game, name, pts, size, won }]`,
 * one for each player in `forIds`. Empty when the game ranks nobody (a table
 * of one, an AniRank round nobody won), for nightPoints' reasons, because a
 * line worth nothing to anyone is only noise in "games played".
 *
 * `forIds` are the ids history actually took a line for (useRecordResult's
 * `added`), so a results screen that mounts twice posts once.
 */
export function crewLinesForGame({ game, table = [], winnerIds = [], places = {}, forIds = [], at }) {
  const points = nightPoints({ table, winnerIds, places });
  if (!points || typeof game !== 'string' || !game) return [];
  const size = Math.min(table.length, SIZE_MAX);
  return table.flatMap((p, i) => {
    const name = String(p.name ?? '').trim().slice(0, PLAYER_NAME_MAX);
    if (!forIds.includes(p.id) || !name) return [];
    return [{
      at,
      game: game.slice(0, GAME_ID_MAX),
      name,
      pts: Math.min(points[i].pts, size - 1),
      size,
      won: winnerIds.includes(p.id),
    }];
  });
}

/** One stored line, repaired, or null when it is not one. */
export function cleanCrewLine(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const at = cleanNumber(raw.at);
  const size = cleanNumber(raw.size);
  const pts = cleanNumber(raw.pts);
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (at == null || !name || typeof raw.game !== 'string' || !raw.game) return null;
  return {
    at,
    game: raw.game,
    name,
    pts: pts != null && pts > 0 ? pts : 0,
    size: size != null && size >= 2 ? size : 2,
    won: raw.won === true,
    ...(typeof raw.by === 'string' && raw.by ? { by: raw.by } : {}),
  };
}

/**
 * A crew as read: `{ name, lines }`, the lines oldest first. `lines` is a map
 * keyed by push key (never a list, so no holes to repair), and an empty map is
 * not stored at all, so a new crew comes back with none. Each line keeps its
 * `key`, which is what an undo deletes.
 */
export function normalizeCrew(raw, code = '') {
  const value = raw && typeof raw === 'object' ? raw : {};
  const lines = Object.entries(value.lines && typeof value.lines === 'object' ? value.lines : {})
    .flatMap(([key, line]) => {
      const clean = cleanCrewLine(line);
      return clean ? [{ ...clean, key }] : [];
    })
    .sort((a, b) => a.at - b.at);
  return {
    name: typeof value.name === 'string' && value.name ? value.name : code,
    lines,
  };
}

/**
 * The board, best first, ties sharing a place (computeRankedPlayers, by name
 * within a tie): `[{ id, name, total, played, wins, position }]`, where `id`
 * is the folded name and `total` the points. Only lines with `from <= at < to`
 * count; either bound null is open. A player is shown under the latest
 * spelling they played under, which is why `lines` must be oldest first.
 */
export function crewStandings(lines, { from = null, to = null } = {}) {
  const rows = new Map();
  for (const line of lines ?? []) {
    if ((from != null && line.at < from) || (to != null && line.at >= to)) continue;
    const id = profileIdFromName(line.name);
    const row = rows.get(id) ?? { id, name: line.name, total: 0, played: 0, wins: 0 };
    rows.set(id, {
      ...row,
      name: line.name,
      total: row.total + line.pts,
      played: row.played + 1,
      wins: row.wins + (line.won ? 1 : 0),
    });
  }
  const players = [...rows.values()];
  return computeRankedPlayers(players, Object.fromEntries(players.map((p) => [p.id, p.total])));
}

/**
 * The games this device can still take back, newest first:
 * `[{ at, game, names, keys }]`. A game is not one object on the board, but
 * every line one device posts for it carries the same `at`, to the millisecond,
 * so that and the game id put it back together.
 */
export function undoableGames(lines, uid, now) {
  const games = new Map();
  for (const line of lines ?? []) {
    if (!uid || line.by !== uid || line.at <= now - UNDO_MS) continue;
    const id = `${line.at}:${line.game}`;
    const game = games.get(id) ?? { at: line.at, game: line.game, names: [], keys: [] };
    game.names.push(line.name);
    game.keys.push(line.key);
    games.set(id, game);
  }
  return [...games.values()].sort((a, b) => b.at - a.at);
}

/** The local-time calendar month holding `date`: `{ from, to }` in ms, `to` exclusive. */
export function monthRange(date) {
  const d = new Date(date);
  return {
    from: new Date(d.getFullYear(), d.getMonth(), 1).getTime(),
    to: new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime(),
  };
}

/** The first moment of the month `by` months from the one holding `date` (negative is earlier). */
export function shiftMonth(date, by) {
  const d = new Date(date);
  return new Date(d.getFullYear(), d.getMonth() + by, 1).getTime();
}

/** "December 2026". */
export function monthLabel(date, locale) {
  return new Date(date).toLocaleDateString(locale, { month: 'long', year: 'numeric' });
}

/** The earliest month any line falls in, as its first moment, or null with no lines. */
export function firstMonth(lines) {
  if (!lines?.length) return null;
  return monthRange(Math.min(...lines.map((l) => l.at))).from;
}

// A line's key in the crew, made on the device that queues it, so a resend is
// the same write: the rule refuses a line that already exists, which is how a
// send whose answer was lost (a tab closed mid-write) never counts twice. Time
// first, so the keys sort like Realtime Database's own push keys; 12 random
// characters after it make two devices' keys in one millisecond collide about
// never.
const KEY_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';
export function lineKey(at, random = Math.random) {
  let tail = '';
  for (let i = 0; i < 12; i++) tail += KEY_CHARS[Math.floor(random() * KEY_CHARS.length)];
  return `${Math.max(0, Math.floor(at)).toString(36)}-${tail}`;
}

/** The stored outbox, repaired. */
export function normalizeOutbox(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item) => item && typeof item === 'object'
    && CREW_CODE_RE.test(item.code) && typeof item.key === 'string' && item.key
    && cleanCrewLine(item.line));
}

/**
 * The outbox with a game's lines added, once for each of this device's crews,
 * capped at OUTBOX_MAX (oldest dropped). Never mutates.
 */
export function queueCrewLines(outbox, crews, lines, random = Math.random) {
  const added = crews.flatMap((crew) => lines.map((line) => ({ code: crew.code, key: lineKey(line.at, random), line })));
  const next = [...outbox, ...added];
  return next.length > OUTBOX_MAX ? next.slice(next.length - OUTBOX_MAX) : next;
}

/** The outbox without what is too old for the rules to take (LATE_MAX_MS, less a minute's margin). */
export function dropStale(outbox, now) {
  return outbox.filter((item) => item.line.at > now - LATE_MAX_MS + 60_000);
}
