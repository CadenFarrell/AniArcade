// Who a local setup screen seats before anyone touches it. The pure half —
// hooks/useAutoSeat.js reads storage and the profile store and hands it here.
//
// Every local setup screen calls this, the solo-capable games (AniRank, AniTune,
// AniQuiz) included at a minimum of one: they once seated only the main profile,
// and a game night that moved from AniFake to AniQuiz lost the whole couch.
//
// The order of preference:
//
//   1. the table this device last STARTED any game with (LATEST_TABLE) — a game
//      night moves one couch from game to game, and seating each game's own old
//      table instead is how a table of four switched games and came out three;
//   2. failing that (a device whose map predates LATEST_TABLE), the table this
//      device last started THIS game with;
//   3. then, up to the game's minimum, whoever the main profile most recently
//      played with (play history), then the profile picker's own order.
//
// Trimmed to the game's `max` (AniDraft's 8), main profile first. Never more than
// the device holds: with one profile this is just [active], as it always was.

import { profileIdFromName, summarizeProfiles } from './profileStats.js';

// { [gameId]: profileId[] }, seat order. A convenience that rebuilds itself on
// the next Start, so it is not in resetKeys.js's PRESERVED_KEYS.
export const LAST_TABLES_KEY = 'aniarcade_last_tables';

// Repairs whatever is stored, the way normalizeHistory does: a hand-edited or
// half-written value costs that game its remembered table, never the screen.
export function normalizeLastTables(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [game, ids] of Object.entries(raw)) {
    if (!Array.isArray(ids)) continue;
    const clean = [...new Set(ids.filter((id) => typeof id === 'string' && id !== ''))];
    if (clean.length) out[game] = clean;
  }
  return out;
}

// The entry in the same map holding the table last started in ANY game. '*' can
// never be a game id, and normalizeLastTables keeps it like any other entry, so
// it needs no key of its own.
export const LATEST_TABLE = '*';

// The table a game's setup starts from: the latest, else that game's own.
export function lastTableFor(tables, gameId) {
  return tables[LATEST_TABLE] ?? tables[gameId] ?? [];
}

export const rememberedIds = (players = []) => players.map((p) => p.id);

/**
 * Everyone but the main profile, best companion first. `history` is the main
 * profile's own lines (newest last). A line names the others rather than
 * holding their ids — so it still reads right after a profile is deleted — and
 * a profile id IS the folded name, so folding a name finds the profile. Names
 * that fold to nobody on this device (an online opponent) are skipped.
 */
export function rankCompanions({ profiles = {}, activeId = null, history = [] }) {
  const ranked = [];
  const seen = new Set([activeId]);
  const take = (id) => {
    if (seen.has(id) || !profiles[id]) return;
    seen.add(id);
    ranked.push(id);
  };
  for (let i = history.length - 1; i >= 0; i -= 1) {
    for (const name of history[i]?.with ?? []) take(profileIdFromName(name));
  }
  // The picker's order (most recently used, then by name), so a device with no
  // history yet seats whoever the picker would have listed first anyway.
  for (const row of summarizeProfiles(profiles, activeId)) take(row.id);
  return ranked;
}

/**
 * The seated profiles, in seat order: the main profile first, then the last
 * table (whoever of it still exists), then companions until `min` is reached,
 * never past `max`. No main profile means nobody — the screen's "Nobody seated
 * yet" note explains how to set one, and seating somebody else would make them
 * "You".
 */
export function autoSeat({ profiles = {}, activeId = null, lastTable = [], history = [], min = 1, max = Infinity }) {
  const active = activeId ? profiles[activeId] : null;
  if (!active) return [];
  const ids = [activeId];
  for (const id of lastTable) {
    if (ids.length >= max) break;
    if (profiles[id] && !ids.includes(id)) ids.push(id);
  }
  if (ids.length < min) {
    for (const id of rankCompanions({ profiles, activeId, history })) {
      if (ids.length >= min) break;
      if (!ids.includes(id)) ids.push(id);
    }
  }
  return ids.map((id) => profiles[id]);
}
