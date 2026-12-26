// One background refresh pass over every profile due one: the loop
// useAutoRefreshList runs, in a chunk of its own. The hub's startup bundle has
// a budget (.size-limit.js) and this pass is ~1 KB of it that no first paint
// needs, so the hook imports it on demand. utils/listRefresh.js says why
// there is a background refresh at all; .claude/rules/list-import.md what
// keeps it correct.

import { canRefreshList } from './listSources';
import { fetchListUpdate } from './listRefresh';
import { listSourceOf } from '../utils/listImport';
import {
  applyImportedAnime,
  clearRefreshStamp,
  dueForRefresh,
  isImportOpen,
  readRefreshStamps,
  stampRefresh,
} from '../utils/listRefresh';
import '../utils/dubNameTable'; // for the merge: both lists' names in English

function sameSource(a, b) {
  const x = listSourceOf(a);
  const y = listSourceOf(b);
  return x.site === y.site && x.username.toLowerCase() === y.username.toLowerCase();
}

/**
 * Refreshes each due profile, one at a time, and resolves to what each added
 * (`[{ id, name, shows, characters }]`, for addRefreshFindings). `latest()`
 * returns the hook's latest `{ profiles, activeId, paused }`: the pass outlives
 * the render that started it, and a game opened mid-pass stops the next
 * profile starting. `getProfile` and `saveProfile` are the profile store's.
 */
export async function runRefreshPass({ latest, getProfile, saveProfile, signal }) {
  const { profiles, activeId } = latest();
  const due = dueForRefresh(profiles, {
    stamps: readRefreshStamps(),
    now: Date.now(),
    activeId,
    canRefresh: canRefreshList,
  });
  const found = [];
  // One at a time: every profile shares anilistClient's limiter, so running
  // them side by side would only queue each behind the others' 429s.
  for (const id of due) {
    if (signal.aborted || latest().paused) break;
    const profile = getProfile(id);
    if (!profile) continue;
    let update;
    try {
      update = await fetchListUpdate(profile, { signal });
    } catch (err) {
      // A cancel is not a try: nothing is stamped, so the next pass takes it.
      if (err?.name === 'AbortError' || signal.aborted) break;
      update = null;
    }
    // Stamped once the try settles, success or failure, so a renamed account or
    // a 429 waits out the six hours instead of retrying on every tab switch.
    stampRefresh(id, Date.now(), Object.keys(latest().profiles));
    if (!update) continue;
    // An import dialog would save over this from the copy it opened with
    // (isImportOpen's note), so the result is dropped and the next chance
    // takes it.
    if (isImportOpen()) {
      clearRefreshStamp(id);
      continue;
    }
    // Merged into the profile as it is NOW. Deleted meanwhile, or pointed at
    // another account by a manual import: this result is for nobody.
    const current = getProfile(id);
    if (!current || !sameSource(current, profile)) continue;
    const { profile: merged, addedAnime, addedChars } = applyImportedAnime(
      current, update.importedAnimeList, update.memberIds,
    );
    saveProfile(merged);
    found.push({ id, name: merged.name, shows: addedAnime, characters: addedChars });
  }
  return found;
}
