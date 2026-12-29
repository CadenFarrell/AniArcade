import { useCallback, useState } from 'react';
import { storage } from '../services/storage';
import { useProfileStore } from '../context/profileContext';

// Said on the Hub button's "Leave the game?" sheet. "Lost" is only for a device
// whose storage refused the save (full, or blocked in a private window).
export const SAVED_LINE = 'Your game is saved. You can resume it next time.';
export const LOST_LINE = 'This game will be lost.';

/**
 * A one-device game that survives a refresh or a closed tab, one per game, under
 * `<gameId>_session`. Every LocalGame but AniGuess's uses it (AniGuess keeps its
 * own older format, hooks/useGameSession.js, and shares only the prompt).
 *
 * PLAYERS ARE SAVED AS IDS, never as objects. A seated player is a whole profile
 * (every show, every character, every cover URL), and aniguess_profiles already
 * runs to hundreds of KB on this origin: a second copy would risk the quota to
 * repeat what is one lookup away. `take` reads them back from the profile store,
 * so a game somebody has since been deleted from is not offered at all.
 *
 * A save is a device's own and is not in the account save (utils/accountSave.js):
 * the table it belongs to is sitting round this screen.
 *
 *   offer    { players, data } of a game left unfinished, or null. Read ONCE, at
 *            mount: the game on screen writes the same key all the time, and must
 *            not offer itself back.
 *   take     answers the offer: `{ players, data, away }`, or null if it can no
 *            longer be resumed. `away` is the ms since the last save (withTimeLeft).
 *   save     (players, data) after every change. Plain JSON only.
 *   clear    the game is over, abandoned or replaced: nothing to come back to.
 *            Call it no later than the final results, or resuming would finish the
 *            same game again and the play history would count it twice.
 *   leave    what the Hub button's `confirm` should say now: null with no game on.
 *
 * Raise `version` when a game's saved shape changes in a way its own code cannot
 * read; the old save is then dropped rather than resumed into a broken screen.
 * A save with no version is version 1: AniTune's and AniFrame's predate the field.
 */
export function useSavedGame(gameId, { version = 1 } = {}) {
  const key = `${gameId}_session`;
  const { profiles } = useProfileStore();
  const [saved, setSaved] = useState(() => {
    const found = storage.getItem(key);
    if (found === null) return null;
    if ((found.v ?? 1) === version && seat(found, profiles)) return found;
    storage.removeItem(key);
    return null;
  });
  // null: no game on. true: the last write stuck. false: it did not.
  const [kept, setKept] = useState(null);

  const save = useCallback((players, data) => {
    setKept(storage.setItem(key, { ...data, v: version, at: Date.now(), playerIds: players.map((p) => p.id) }));
  }, [key, version]);

  const clear = useCallback(() => {
    storage.removeItem(key);
    setSaved(null);
    setKept(null);
  }, [key]);

  const players = saved && seat(saved, profiles);

  const take = () => {
    if (!players) { clear(); return null; }
    setSaved(null);
    return { players, data: saved, away: Math.max(0, Date.now() - (saved.at ?? Date.now())) };
  };

  return {
    offer: players ? { players, data: saved } : null,
    take,
    save,
    clear,
    leave: kept === null ? null : kept ? SAVED_LINE : LOST_LINE,
  };
}

// The saved table from the profiles on this device, or null if anyone is missing.
function seat(saved, profiles) {
  const ids = saved?.playerIds;
  if (!Array.isArray(ids) || !ids.length) return null;
  const players = ids.map((id) => profiles?.[id]);
  return players.every(Boolean) ? players : null;
}

/**
 * A saved round with its clock put back. Deadlines are kept as absolute instants,
 * so one written before the tab closed has usually passed: resumed as it was, the
 * turn would end the moment it appeared. Moving it by the time spent away leaves
 * the table exactly what it had at the last save.
 */
export function withTimeLeft(game, away) {
  return Number.isFinite(game?.deadlineAt) ? { ...game, deadlineAt: game.deadlineAt + away } : game;
}

/**
 * useSavedGame for the games whose whole LocalGame is `game` — `{ players, n, …what
 * setup chose and dealt }`, null at setup — with the round living in its own hook.
 *
 *   onProgress(round)  from the round hook's effect, after every change. `round` is
 *                      whatever that hook needs to open again, `{ game, …beside it }`;
 *                      `game.phase` 'finished' clears the save.
 *   resume()           answers the prompt, putting `game` back with that round on it as
 *                      `resumed`, clock moved. False if there was nothing to resume.
 *   quit()             back to setup, nothing kept.
 *
 * A fresh start must leave `resumed` off the new `game`, or Play again reopens the
 * finished one.
 */
export function useSavedRound(gameId, game, setGame) {
  const saved = useSavedGame(gameId);
  const { save, clear, take } = saved;

  const onProgress = useCallback((round) => {
    if (!game) return;
    if (round.game?.phase === 'finished') { clear(); return; }
    // eslint-disable-next-line no-unused-vars -- `n` and `resumed` are this sitting's own
    const { players, n, resumed, ...start } = game;
    save(players, { start, round });
  }, [game, save, clear]);

  const resume = () => {
    const found = take();
    const { start, round } = found?.data ?? {};
    if (!start || !round) { clear(); return false; }
    setGame((g) => ({
      ...start,
      players: found.players,
      resumed: round.game ? { ...round, game: withTimeLeft(round.game, found.away) } : round,
      n: (g?.n ?? 0) + 1,
    }));
    return true;
  };

  const quit = () => { clear(); setGame(null); };

  return { ...saved, onProgress, resume, quit };
}
