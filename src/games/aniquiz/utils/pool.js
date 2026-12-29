// Which shows a clue may be ABOUT — the targeting half of the fact pack, which
// shared/utils/facts.js deliberately leaves to the game ("a Set lookup at draw
// time").
//
// A WRAPPER OVER anirank/utils/deck.js, for wavelength/utils/cards.js's reason:
// a card's id there IS franchiseTitleKey, which is exactly the fold the pack is
// keyed on, so the deck's franchise collapse and its shared-only filter give
// this game its subject keys for free. A second copy of those rules is how one
// show would read as "in play" in one game and not in another on the same
// device.
import { eligibleItems } from '../../anirank/utils/deck';
import { allSubjectKeys, resolveShowKey } from '../../../shared/utils/facts';
import { cleanShowsOff } from '../../../shared/utils/showFilter';

// The probe deck.js reads: an opinion kind applies no value filter, so every
// show on a list is eligible.
const SHOWS = { kind: 'opinion', items: 'shows' };

export const POOLS = [
  {
    id: 'shared',
    label: 'Shows everyone has',
    blurb: 'Only shows that everyone has on their list.',
  },
  {
    id: 'anyList',
    label: 'Shows anyone has',
    blurb: 'Any show on anyone’s list.',
  },
  {
    id: 'everything',
    label: 'Every popular show',
    blurb: 'Hundreds of popular shows. No list needed.',
  },
];

export const DEFAULT_POOL = 'shared';

export const needsLists = (pool) => pool !== 'everything';

/**
 * The subject keys for a pool. `index` is only consulted for 'everything'.
 *
 * Returns [] rather than everything when there is nothing to go on, because
 * facts.js's factsFor falls closed on an empty list for a stated reason: falling
 * open would silently turn "shows we share" into "every show" for exactly the
 * table whose lists failed to load.
 *
 * `showsOff` is the table's pick of shows to leave out (shared/utils/
 * showFilter.js). In the list pools it comes off each list before the pool is
 * built; in "the whole fact pack" a switched-off show is matched on its pack
 * key (`resolveShowKey`), since the pack files a franchise under its canonical
 * season and a profile may hold another member's title.
 */
export function showKeysFor(players, pool, index, showsOff = []) {
  if (pool === 'everything') {
    const off = new Set(cleanShowsOff(showsOff).flatMap((k) => [k, resolveShowKey(index, k)]));
    const all = allSubjectKeys(index, 'show');
    return off.size ? all.filter((k) => !off.has(k)) : all;
  }
  if (!players?.length) return [];
  return eligibleItems(players, { axis: SHOWS, sharedOnly: pool !== 'anyList', showsOff }).map((c) => c.id);
}

/**
 * Each player's own shows, one list of keys apiece, so a clue's wrong answers can be
 * shows the table knows (clues.js). Empty for 'everything': there the pack IS the pool.
 */
export function listsOf(players, pool, index, showsOff = []) {
  if (!needsLists(pool)) return [];
  return (players ?? []).map((p) => showKeysFor([p], 'anyList', index, showsOff));
}
