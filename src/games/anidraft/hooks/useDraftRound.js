import { useCallback, useEffect, useState } from 'react';
import { firstDeal, reshuffleDeal, roundDeal } from '../deal';
import { useRememberDealt } from '../../../shared/hooks/useRememberDealt';
import { readRecentDeals } from '../../../shared/utils/recentDeals';
import * as rules from '../rules';

// Local persistence for one AniDraft game: the rules decide, this only holds
// the state. The online twin (useDraftRoom) keeps the same handler names.
//
// Everyone is on one device, so the "active" roster is the whole table, there
// is no pick clock (`now` stays null), and the device deals every board.
export function useDraftRound(players, settings, { resumed = null, onProgress = null } = {}) {
  const [game, setGame] = useState(() => resumed?.game ?? rules.startGame({
    ids: players.map((p) => p.id),
    mode: settings.mode,
    dealFrom: settings.dealFrom,
    themePick: settings.theme,
    rounds: rules.roundsFor(settings.rounds, players.length),
    pool: settings.pool,
    showsOff: settings.showsOff ?? [],
    sharedOnly: settings.sharedOnly,
    pickClock: 0,
    roleDeck: settings.roleDeck,
    customRoles: settings.customRoles,
    ...firstDeal(players, { ...settings, themePick: settings.theme, recent: readRecentDeals('anidraft') }),
  }));

  // LocalGame keeps the game as it goes, so a refresh can offer it back.
  useEffect(() => { onProgress?.({ game }); }, [game, onProgress]);

  // Rules run inside the updater so two quick taps both see current state. A
  // deal drawn in there may be drawn twice under StrictMode; only one lands.
  const apply = useCallback((fn) => {
    setGame((g) => {
      const { patch } = fn(g);
      return patch && Object.keys(patch).length ? { ...g, ...patch } : g;
    });
  }, []);

  useRememberDealt('anidraft', game.board.map((c) => c.key), { extend: game.round > 0 });

  return {
    game,
    pick: useCallback((card, slot, why = null) => apply((g) => rules.makePick(g, rules.currentPicker(g), card, slot, { why })), [apply]),
    // `pick` is a theme id when one was named (a build only).
    reshuffle: useCallback((pick = null) => apply((g) => {
      const { roles, theme } = reshuffleDeal(g, pick);
      return rules.reshuffleRoles(g, roles, theme);
    }), [apply]),
    // A ballot, and — when it was the last one — the vote's close in the same
    // update, so the reveal follows the last voter without another tap.
    vote: useCallback((voter, choices) => apply((g) => {
      const cast = rules.castBallot(g, voter, choices);
      if (!Object.keys(cast.patch).length) return cast;
      const closed = rules.closeVote({ ...g, ...cast.patch });
      return { patch: { ...cast.patch, ...closed.patch } };
    }), [apply]),
    revealNext: useCallback(() => apply((g) => rules.revealNext(g, g.shown)), [apply]),
    // `players` is fixed for a game: LocalGame remounts the round on a replay.
    next: useCallback(() => apply((g) => rules.nextRound(g, roundDeal(players, g, Math.random, readRecentDeals('anidraft')))), [apply, players]),
  };
}
