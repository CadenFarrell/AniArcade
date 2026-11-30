import { useCallback, useState } from 'react';
import { storage } from '../../../shared/services/storage';
import { normalizeCustomCategory } from '../categories';

// The categories a player has written, kept on this device. A line-for-line port
// of games/wavelength/hooks/useCustomSpectra.js, which was itself a port of
// anirank's useCustomPrompts — one key holding the whole collection, every read
// normalized so an entry saved by an older build is repaired without a migration
// flag, and nothing touching localStorage except shared/services.
//
// Per-game key, matching anitag_online_room. "Wears glasses" means nothing to
// AniWave, and the convention is `<game>_*` for anything not shared across the
// arcade.
const CATEGORIES_KEY = 'anitag_custom_categories';

function load() {
  const raw = storage.getItem(CATEGORIES_KEY);
  if (!Array.isArray(raw)) return [];
  // normalizeCustomCategory returns null for an entry with no label, which is
  // exactly the entry that would deal somebody a turn with nothing to induce.
  // Dropping it here is the repair; the next write persists it.
  return raw.map(normalizeCustomCategory).filter(Boolean);
}

/**
 * { categories, saveCategory, deleteCategory, markPlayed, restore, restoreAll }
 * over that key.
 *
 * Deliberately NOT a context provider, for the reason useCustomPrompts
 * documents: its consumers — the setup screen and the online lobby — are never
 * mounted at the same time, so there is no second live copy to drift. The one
 * exception is markPlayed, which a game in progress calls while the setup
 * screen is unmounted; it writes storage from the freshest read rather than
 * from this instance's state, so a second instance cannot overwrite it with a
 * stale list.
 */
export function useCustomCategories() {
  const [categories, setCategories] = useState(load);

  // Every write goes through one updater that re-reads storage first, so two
  // live instances (the online room hook and its lobby, say) each write the
  // other's last change through rather than over it.
  const update = useCallback((fn) => {
    const next = fn(load());
    storage.setItem(CATEGORIES_KEY, next);
    setCategories(next);
    return next;
  }, []);

  // Upsert by id, so the editor's save path is the same whether it is creating
  // or editing. Returns the stored shape: the caller needs it to select the
  // category it just wrote, and normalize may have changed what it handed in.
  // Editing a played category's words keeps it played — it is the same clause
  // to the people who watched it, reworded.
  const saveCategory = useCallback((draft) => {
    const saved = normalizeCustomCategory(draft);
    if (!saved) return null;
    update((prev) => {
      const i = prev.findIndex((c) => c.id === saved.id);
      return i >= 0
        ? prev.map((c) => (c.id === saved.id ? normalizeCustomCategory({ ...saved, played: c.played }) : c))
        : [...prev, saved];
    });
    return saved;
  }, [update]);

  const deleteCategory = useCallback((id) => {
    update((prev) => prev.filter((c) => c.id !== id));
  }, [update]);

  /**
   * Retires the written categories a game just used. Called with the ids this
   * device dealt or locked in; an id this device never wrote matches nothing,
   * which is what makes calling it with a whole deal safe.
   */
  const markPlayed = useCallback((ids = []) => {
    const set = new Set(ids);
    if (!set.size) return;
    update((prev) => prev.map((c) => (set.has(c.id) ? { ...c, played: true } : c)));
  }, [update]);

  const restore = useCallback((id) => {
    update((prev) => prev.map((c) => (c.id === id ? normalizeCustomCategory({ ...c, played: false }) : c)));
  }, [update]);

  const restoreAll = useCallback(() => {
    update((prev) => prev.map((c) => normalizeCustomCategory({ ...c, played: false })));
  }, [update]);

  return { categories, saveCategory, deleteCategory, markPlayed, restore, restoreAll };
}
