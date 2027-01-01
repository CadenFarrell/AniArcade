import { ACHIEVEMENTS_KEY, normalizeAchievements } from './achievements';
import { mergePart } from './accountSave';
import { LAST_TABLES_KEY, normalizeLastTables } from './autoSeat';
import { HISTORY_KEY, normalizeHistory } from './history';
import { REFRESHED_KEY } from './listRefresh';
import { profileIdFromName } from './profileStats';

// Gives a saved profile another name (settled with Caden 2027-01-01).
//
// A profile's id IS its folded name, so a rename is a move: everything filed
// under the old id goes to the new one, and the old name is replaced wherever
// another profile on this device played with them. A new key that is filed by
// profile id, or that holds players' names, has to be added here.
//
// On demand with the list page: nothing the menu paints with may import it.

const PROFILES = 'aniguess_profiles';
const ACTIVE = 'aniarcade_active_profile';
const TIER_LISTS = 'anirank_tier_lists';

export const cleanProfileName = (raw) => String(raw ?? '').trim().replace(/\s+/g, ' ');

/** Why this name cannot be used, in words for the player, or null if it can. */
export function renameProblem(profiles, id, rawName) {
  const name = cleanProfileName(rawName);
  if (!name) return 'Type a name first.';
  const taken = profiles?.[profileIdFromName(name)];
  return taken && profileIdFromName(name) !== id ? `There’s already a profile called ${taken.name} on this device.` : null;
}

// A paused one-device game and a saved room hold the old id all the way through
// (scores, turns, seats), in a shape only the game itself knows, so they cannot
// be moved and would come back with nobody in that seat.
const holds = {
  _session: (saved, id) => saved?.playerIds?.includes?.(id)
    // AniGuess's own older format.
    || saved?.gameSession?.players?.some?.((p) => p?.id === id),
  _online_room: (saved, id) => saved?.playerId === id,
};
const keysHolding = (storage, id, suffix) => storage.keys()
  .filter((key) => key.endsWith(suffix) && holds[suffix](storage.getItem(key), id));
const gameOf = (suffix) => (key) => key.slice(0, -suffix.length);

/** What a rename would end: the ids of the games paused here, and of those with a room, that this player is in. */
export function renameCosts(storage, id, rawName) {
  if (profileIdFromName(cleanProfileName(rawName)) === id) return { paused: [], rooms: [] };
  return {
    paused: keysHolding(storage, id, '_session').map(gameOf('_session')),
    rooms: keysHolding(storage, id, '_online_room').map(gameOf('_online_room')),
  };
}

// `map[from]` moved to `map[to]`. A deleted profile leaves its record behind, so
// there can be one under the new name already: the two are joined the way two
// devices' copies are, and nothing is lost.
function moved(map, from, to, part, key) {
  if (from === to || !(from in map)) return map;
  const { [from]: mine, ...rest } = map;
  if (!(to in rest)) return { ...rest, [to]: mine };
  return { ...rest, ...mergePart(part, { [key]: { [to]: mine } }, { [key]: { [to]: rest[to] } })[key] };
}
const mapValues = (map, fn) => Object.fromEntries(Object.entries(map).map(([k, v]) => [k, fn(v, k)]));
const isMap = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x);

/**
 * Renames in storage and returns the new id, or null if the browser would not
 * keep it. The caller has asked `renameProblem` first, and reads the profiles
 * again after (`reloadProfiles`).
 */
export function renameProfile(storage, id, rawName) {
  const name = cleanProfileName(rawName);
  const to = profileIdFromName(name);
  const all = storage.getItem(PROFILES) ?? {};
  if (!all[id] || renameProblem(all, id, name)) return null;

  // First, and the one that can fail: it is hundreds of KB, and with it refused
  // nothing else has moved.
  const { [id]: profile, ...others } = all;
  if (!storage.setItem(PROFILES, { ...others, [to]: { ...profile, id: to, name } })) return null;
  if (storage.getItem(ACTIVE) === id) storage.setItem(ACTIVE, to);

  const edit = (key, fn) => {
    const value = storage.getItem(key);
    if (isMap(value)) storage.setItem(key, fn(value));
  };
  const named = (n) => (profileIdFromName(n) === id ? name : n);
  edit(HISTORY_KEY, (raw) => mapValues(
    moved(normalizeHistory(raw), id, to, 'history', HISTORY_KEY),
    (lines, whose) => (whose === to ? lines : lines.map((e) => ({
      ...e,
      with: e.with.map(named),
      ...(e.others && { others: e.others.map((o) => ({ ...o, name: named(o.name) })) }),
    }))),
  ));
  edit(ACHIEVEMENTS_KEY, (raw) => mapValues(
    moved(normalizeAchievements(raw), id, to, 'achievements', ACHIEVEMENTS_KEY),
    (rec, whose) => (whose === to ? { ...rec, name } : {
      ...rec,
      stats: { ...rec.stats, met: [...new Set(rec.stats.met.map((m) => (m === id ? to : m)))] },
    }),
  ));
  if (to === id) return to;

  edit(TIER_LISTS, (raw) => moved(raw, id, to, 'made', TIER_LISTS));
  edit(LAST_TABLES_KEY, (raw) => mapValues(normalizeLastTables(raw), (ids) => [...new Set(ids.map((p) => (p === id ? to : p)))]));
  edit(REFRESHED_KEY, ({ [id]: at, ...rest }) => (at == null ? rest : { ...rest, [to]: at }));
  for (const suffix of Object.keys(holds)) keysHolding(storage, id, suffix).forEach((key) => storage.removeItem(key));
  return to;
}
