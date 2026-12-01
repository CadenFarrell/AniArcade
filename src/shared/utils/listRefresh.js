// The pure half of keeping a list current: which saved profiles are due a
// background refresh, what the refresh writes, and how the hub says what it
// found. The network half is services/listRefresh.js, the timing
// hooks/useAutoRefreshList.js.
//
// Why there is a background refresh at all: a list only grew when a player
// remembered to press Refresh, and nobody does — the show finished last week
// was missing from tonight's games. So the hub re-reads every saved profile's
// list on open, and on coming back to the tab, once it is AUTO_REFRESH_MS old.
// Every saved profile, not only the main one (Caden's call, 2026-11-30): a
// couch's friends never open the hub on this device themselves.
//
// It is the manual Refresh's own path with nobody watching: the same
// checklist classification picks what is new, so a refresh that finds nothing
// costs the list fetch alone, and a show the player deleted stays deleted —
// its ids are still in `anilistImportedIds`, so it classifies 'known'. (One
// gap, the manual path's too: a deleted show that then airs a new season is
// 'partial' and comes back with it.)

import { mergeAnimeIntoProfile, mergeImportedAnilistIds } from './profileMerge';

// Six hours: opening the arcade again the same evening fetches nothing, the
// next day does (Caden's pick, 2026-11-30).
export const AUTO_REFRESH_MS = 6 * 60 * 60 * 1000;

// When each profile's list was last TRIED, by profile id. Its own key, never a
// field on the profile: a profile write moves `profileFingerprint`, which would
// republish the profile into any room it sits in on every attempt. Not in
// PRESERVED_KEYS — a crash reset forgetting it costs one early refresh.
export const REFRESHED_KEY = 'aniarcade_list_refreshed';

export function readRefreshStamps() {
  try {
    const stamps = JSON.parse(localStorage.getItem(REFRESHED_KEY) || '{}');
    return stamps && typeof stamps === 'object' && !Array.isArray(stamps) ? stamps : {};
  } catch {
    return {};
  }
}

function writeRefreshStamps(stamps) {
  try {
    localStorage.setItem(REFRESHED_KEY, JSON.stringify(stamps));
  } catch {
    // Storage full or blocked: the next focus simply tries again early.
  }
}

// Stamped on the ATTEMPT, success or not, so a renamed account or AniList's
// 429 waits out the six hours instead of retrying on every tab switch. A
// manual import stamps too, so the list it just fetched is not fetched again a
// minute later. `keepIds`, when given, drops the stamps of deleted profiles.
export function stampRefresh(id, at, keepIds = null) {
  if (typeof id !== 'string' || !id) return;
  const stamps = readRefreshStamps();
  const next = keepIds
    ? Object.fromEntries(Object.entries(stamps).filter(([key]) => keepIds.includes(key)))
    : stamps;
  writeRefreshStamps({ ...next, [id]: at });
}

// For a fetch whose result was thrown away (see isImportOpen), so the next
// chance takes it rather than waiting six hours on nothing.
export function clearRefreshStamp(id) {
  const stamps = readRefreshStamps();
  if (!(id in stamps)) return;
  delete stamps[id];
  writeRefreshStamps(stamps);
}

/**
 * The ids due a refresh, in the order to run them: the main profile first (it
 * is the one on screen), then by `lastUsedAt`, most recent first. A profile is
 * due when `canRefresh` accepts it (a saved account on a site that can be asked
 * by username — services/listSources.js's canRefreshList) and it was last tried
 * AUTO_REFRESH_MS ago or never. `canRefresh` is passed in because it reads the
 * build's env (the MAL proxy), which keeps this file pure.
 */
export function dueForRefresh(profiles, { stamps = {}, now, activeId = null, canRefresh }) {
  return Object.values(profiles ?? {})
    .filter((p) => p?.id && canRefresh(p))
    .filter((p) => {
      const at = Number(stamps[p.id]);
      return !Number.isFinite(at) || at <= 0 || now - at >= AUTO_REFRESH_MS;
    })
    .sort((a, b) => (b.id === activeId) - (a.id === activeId)
      || (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0))
    .map((p) => p.id);
}

// The filters a profile's list was last imported with, so a refresh — one tap
// or none — applies them rather than reverting to the defaults and pulling in
// characters the player had filtered out. The defaults are the import
// screen's own.
export function importSettingsOf(profile) {
  const saved = profile?.anilistImportSettings ?? {};
  return {
    includeCurrent: saved.includeCurrent ?? false,
    minSupportingFavourites: saved.minSupportingFavourites ?? 100,
    mainOnly: saved.mainOnly ?? false,
  };
}

// The list statuses an import reads: finished shows, plus watching ones when
// the player asked for them.
export function listStatuses(includeCurrent) {
  return includeCurrent ? ['COMPLETED', 'CURRENT'] : ['COMPLETED'];
}

/**
 * What a successful import writes: the merged list, `extra` (the import
 * screen's listSource and settings; a background refresh passes none, as the
 * account and filters are unchanged), and the AniList ids now covered.
 * Returns mergeAnimeIntoProfile's counts beside the new profile.
 *
 * The coverage is recorded rather than inferred: mergeAnimeIntoProfile
 * collapses a franchise's seasons into ONE entry, so the surviving entry id
 * cannot say which seasons were fetched — and that is exactly what the next
 * import's checklist has to answer to spot a newly aired season.
 */
export function applyImportedAnime(base, importedAnimeList, memberIds, extra = {}) {
  const { profile: merged, ...counts } = mergeAnimeIntoProfile(base, importedAnimeList);
  return {
    ...counts,
    profile: {
      ...merged,
      ...extra,
      anilistImportedIds: mergeImportedAnilistIds(base?.anilistImportedIds, memberIds),
    },
  };
}

// While any import dialog is open, a background refresh throws its result
// away: the dialog merges into the profile as it was when its own import
// started, so a background write landing first would be silently undone when
// the dialog saves.
let openImports = 0;

// Called from ListImport's mount effect; returns the release for its cleanup.
export function holdImportOpen() {
  openImports += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    openImports -= 1;
  };
}

export function isImportOpen() {
  return openImports > 0;
}

// Adds one run's findings to what the notice already shows, one line per
// profile, so two refreshes before the player looks read as one.
export function addRefreshFindings(findings, more) {
  const byId = new Map(findings.map((f) => [f.id, { ...f }]));
  for (const f of more) {
    const prev = byId.get(f.id);
    byId.set(f.id, prev
      ? { ...prev, name: f.name, shows: prev.shows + f.shows, characters: prev.characters + f.characters }
      : { ...f });
  }
  return [...byId.values()].filter((f) => f.shows > 0 || f.characters > 0);
}

function plural(n, word) {
  return `${n} new ${word}${n === 1 ? '' : 's'}`;
}

/**
 * The hub's one sentence for what the background refresh added:
 * "Added 2 new shows to your list and 1 new show to Sam's list." A profile
 * that only gained characters (a new season of a show it had) says so in
 * characters, because "0 new shows" reads as nothing happened. Empty string
 * when nothing was added.
 */
export function refreshNotice(findings, activeId) {
  const parts = findings
    .filter((f) => f.shows > 0 || f.characters > 0)
    .map((f) => {
      const what = f.shows > 0 ? plural(f.shows, 'show') : plural(f.characters, 'character');
      const whose = f.id === activeId ? 'your list' : `${f.name}'s list`;
      return `${what} to ${whose}`;
    });
  if (parts.length === 0) return '';
  const joined = parts.length === 1
    ? parts[0]
    : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  return `Added ${joined}.`;
}
