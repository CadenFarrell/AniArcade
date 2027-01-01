import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { loadFactPack } from '../services/factPack';
import { currentNameStyle, loadNames, subscribeNameStyle } from '../services/nameStyle';
import { packInNameStyle } from '../utils/packNames';
import '../utils/dubNameTable';

// The pack, with a status a setup screen can say out loud. loadFactPack
// resolves null rather than throwing (see its header) precisely so that this —
// the first screen that needs it — reports "could not load" instead of a crash.
//
// Every device in a room loads its own copy. The host needs it to deal; a guest
// needs it only for the typed-answer suggestions, which is why a guest whose
// pack failed can still play — grading reads the clue, never the pack.
//
// Its characters come in the names this device, or its room, reads: a list's
// character is looked up in it by name (packInNameStyle).
export function useFactPack() {
  const style = useSyncExternalStore(subscribeNameStyle, currentNameStyle);
  const [state, setState] = useState({ pack: null, status: 'loading', style });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    Promise.all([loadFactPack(), loadNames(style)])
      .then(([pack]) => packInNameStyle(pack, style), () => null)
      .then((pack) => {
        if (live) setState({ pack, status: pack ? 'ready' : 'failed', style });
      });
    return () => { live = false; };
  }, [attempt, style]);

  // loadFactPack drops a failed promise, so asking again genuinely refetches.
  const retry = useCallback(() => {
    setState({ pack: null, status: 'loading', style });
    setAttempt((n) => n + 1);
  }, [style]);

  // Joining a room that reads names the other way: the pack held is in the wrong ones.
  if (state.style !== style) return { pack: null, status: 'loading', retry };
  return { pack: state.pack, status: state.status, retry };
}
