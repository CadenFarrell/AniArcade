import { useCallback, useEffect, useState } from 'react';
import * as rules from '../rules';

// One device, one game: the local twin of useAniTurfRoom. The key lives here in
// memory, because on a single device there is no one to hide it from but the
// people at the table — and the screens do that, by showing it only between a
// handoff and "Give the clue".
//
// Every change goes through a functional setState, so two presses in one tick
// (a double-tapped Guess) each see the other's result rather than one render's
// stale game.
export function useAniTurfRound({ board, teams, clueGivers, toFind, rivals, startTeam }, { resumed = null, onProgress = null } = {}) {
  const [state, setState] = useState(() => {
    // No `last`: the guess before the refresh is not news.
    if (resumed) return { ...resumed, last: null };
    let game = rules.startGame({ board, teams, clueGivers, startTeam, toFind, rivals });
    const key = rules.dealKey(game);
    // Both clue-givers "have" the key at once: it is on this device.
    for (const team of rules.TEAMS) game = { ...game, ...rules.confirmKey(game, team, game.keyNo).patch };
    return { game, key, last: null }; // last: the latest guess's outcome, for the impact frame
  });

  // LocalGame keeps the game as it goes, so a refresh can offer it back.
  useEffect(() => { onProgress?.(state); }, [state, onProgress]);

  const update = useCallback((fn) => setState((s) => {
    const patch = fn(s);
    return patch ? { ...s, ...patch } : s;
  }), []);

  const giveClue = useCallback((word, number) => update((s) => {
    const team = s.game.turn;
    const { patch } = rules.giveClue(s.game, team, word, number, s.game.clueGivers[team]);
    return Object.keys(patch).length ? { game: { ...s.game, ...patch } } : null;
  }), [update]);

  const claim = useCallback((cell) => update((s) => {
    const { patch, outcome } = rules.resolveClaim(s.game, { cell, owner: rules.ownerOf(s.key, cell) });
    if (!outcome) return null;
    const game = { ...s.game, ...patch };
    return { game, last: { outcome, key: game.log.length } };
  }), [update]);

  const stop = useCallback(() => update((s) => {
    const { patch } = rules.stopGuessing(s.game, s.game.turn);
    return Object.keys(patch).length ? { game: { ...s.game, ...patch } } : null;
  }), [update]);

  return { ...state, giveClue, claim, stop };
}
