// The one-tap Refresh with nobody watching: fetch a profile's list from the
// account it was imported from, keep only what the checklist would have
// preselected (new shows, new seasons, casts saved before `favourites`), and
// fetch those casts. The pure half — who is due, what gets written, what the
// hub says — is utils/listRefresh.js; the timing is hooks/useAutoRefreshList.js.
//
// Every step is ListImport's own (fetchListEntries → groupIntoFranchises →
// classifyImportGroups → buildImportedAnime), with the profile's saved filters
// (importSettingsOf), so a list refreshed in the background is the list a
// manual Refresh would have made.

import { buildImportedAnime } from './importGroups';
import { fetchListEntries } from './listSources';
import { groupIntoFranchises } from '../utils/franchise';
import { listSourceOf } from '../utils/listImport';
import { importSettingsOf, listStatuses } from '../utils/listRefresh';
import { classifyImportGroups } from '../utils/profileMerge';

/**
 * Resolves to `{ importedAnimeList, memberIds }` for applyImportedAnime, or
 * null when the list holds nothing new. NOT merged here: the caller merges
 * into the profile as it stands when this resolves, so an edit made during
 * the fetch (a deleted show, a chosen face) is not rolled back. Throws what
 * the fetch throws, AbortError included.
 */
export async function fetchListUpdate(profile, { signal } = {}) {
  const { site, username } = listSourceOf(profile);
  const settings = importSettingsOf(profile);
  const { entries } = await fetchListEntries(site, username, {
    statusIn: listStatuses(settings.includeCurrent),
    signal,
  });
  if (entries.length === 0) return null;

  const groups = groupIntoFranchises(entries);
  const { suggested } = classifyImportGroups(profile, groups);
  if (suggested.size === 0) return null;

  return buildImportedAnime(groups.filter((g) => suggested.has(g.key)), {
    signal,
    minSupportingFavourites: settings.minSupportingFavourites,
    mainOnly: settings.mainOnly,
  });
}
