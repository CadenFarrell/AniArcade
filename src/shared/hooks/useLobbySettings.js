import { useEffect, useMemo } from 'react';
import { mergePrefs } from '../utils/gamePrefs';

// The settings this lobby will play with, the host's answer on every device.
//
// They live on the host's device until Start, so a guest's lobby used to read
// its OWN saved ones: wrong counts, and told to import a list for a game that
// needed none. The host's lobby now writes its whole settings object to
// state/lobbySettings as it changes (useRoomCore), and everyone else reads that.
//
// `own` is this device's settings; `defaults` the game's DEFAULT_PREFS, the
// schema a shared copy is read back against, so a host on another build cannot
// put a missing or misshapen option into a guest's card.
//
// Travels as one JSON string. RTDB would otherwise drop an empty `showsOff` and
// reorder the keys, and "has this changed?" would never settle.
//
// A new host writes theirs the moment the crown reaches them, since this runs
// in their lobby too.
export const SHARE_DELAY_MS = 300;

export function useLobbySettings(room, own, defaults) {
  const { isHost, lobbySettings, handoff } = room;
  const shared = lobbySettings?.value ?? null;
  const share = lobbySettings?.share;
  const json = JSON.stringify(own);
  // Held a moment, so stepping a number five times is one write.
  useEffect(() => {
    if (!isHost || !share || shared === json) return undefined;
    const id = setTimeout(() => share(json), SHARE_DELAY_MS);
    return () => clearTimeout(id);
  }, [isHost, share, shared, json]);

  // Back in the lobby, the last game's "play this next" taps are answered. Once,
  // as the host's lobby opens: a lobby takes suggestions of its own (NextGame.jsx's
  // ChangeGame), and clearing whenever there were any wiped each as it landed.
  const stale = isHost && Object.keys(handoff?.wishes ?? {}).length > 0;
  const clearWishes = handoff?.clearWishes;
  useEffect(() => {
    if (stale) clearWishes?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keyed on the string: a guest's room object is new on every snapshot, and
  // the lobbies memoize whole pools on this.
  const theirs = useMemo(() => {
    let read = null;
    try { read = JSON.parse(shared); } catch { /* not ours to fix: the defaults show */ }
    return mergePrefs(read, defaults);
  }, [shared, defaults]);
  return isHost ? own : theirs;
}
