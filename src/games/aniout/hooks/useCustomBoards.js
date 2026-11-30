import { useCallback, useState } from 'react';
import { storage } from '../../../shared/services/storage';
import { normalizeBoard } from '../boards';

// The boards a player has built, kept on this device — the shape of AniTag's
// useCustomCategories (itself from AniWave's useCustomSpectra): one key holding
// the whole collection, every read normalized so a board saved by an older
// build is repaired or dropped with no migration flag, and nothing touching
// localStorage except shared/services. Per-game key, the `<game>_*` convention.
const BOARDS_KEY = 'aniout_custom_boards';

// Exported for a deal made outside any editor (LocalGame's Start and "Play
// again"), which must read what is saved NOW rather than a hook's copy from
// whenever it mounted.
export function loadBoards() {
  return load();
}

function load() {
  const raw = storage.getItem(BOARDS_KEY);
  if (!Array.isArray(raw)) return [];
  // normalizeBoard returns null for anything that is not a playable board,
  // which is exactly what must never reach a deal. Dropping it is the repair.
  return raw.map(normalizeBoard).filter(Boolean);
}

/**
 * { boards, saveBoard, deleteBoard } over that key.
 *
 * Every write re-reads storage first, so the setup screen's editor and a
 * lobby's publishing effect, if both are ever mounted, write each other's last
 * change through rather than over it.
 */
export function useCustomBoards() {
  const [boards, setBoards] = useState(load);

  const update = useCallback((fn) => {
    const next = fn(load());
    storage.setItem(BOARDS_KEY, next);
    setBoards(next);
  }, []);

  // Upsert by id, like every other editor in the arcade. Returns the stored
  // shape, or null when the draft is not a playable board yet.
  const saveBoard = useCallback((draft) => {
    const saved = normalizeBoard(draft);
    if (!saved) return null;
    update((prev) => (prev.some((b) => b.id === saved.id)
      ? prev.map((b) => (b.id === saved.id ? saved : b))
      : [...prev, saved]));
    return saved;
  }, [update]);

  const deleteBoard = useCallback((id) => {
    update((prev) => prev.filter((b) => b.id !== id));
  }, [update]);

  return { boards, saveBoard, deleteBoard };
}
