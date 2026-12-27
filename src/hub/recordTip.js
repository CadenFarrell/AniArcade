// Whether to point the main profile at its record, once, on the menu.
//
// The record's only way in from the menu is a trophy with no word beside it, so
// a new player never learned their wins were being kept. The tip waits for a
// first finished game because an empty record has nothing to show, and it is one
// line rather than part of a tour: Caden's friends skipped the long directions
// (playtest, 2026-12-26).
//
// Seen for good once pressed, dismissed, or once any record has been opened by
// another way: per DEVICE, since it teaches where a button is. localStorage and
// guarded (services/storage.js), like welcomeSeen. Not in PRESERVED_KEYS: a
// crash reset showing it once more is harmless.
import { storage } from '../shared/services/storage';

export const RECORD_TIP_KEY = 'aniarcade_record_tip_seen';

// utils/history.js's HISTORY_KEY, spelled out: importing that file would put the
// whole of it in the hub's startup bundle (npm run size) to ask whether a list
// is empty. recordTip.test.js holds the two together.
const HISTORY = 'aniarcade_history';

export function readRecordTip(profileId) {
  if (!profileId || storage.getItem(RECORD_TIP_KEY)) return false;
  const games = storage.getItem(HISTORY)?.[profileId];
  return Array.isArray(games) && games.length > 0;
}

export function markRecordTipSeen() {
  storage.setItem(RECORD_TIP_KEY, true);
}
