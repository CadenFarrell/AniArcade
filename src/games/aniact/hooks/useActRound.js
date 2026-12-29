import { useCallback, useEffect, useMemo, useState } from 'react';
import { useDeadline } from '../../../shared/hooks/useDeadline';
import { readRecentDeals, rememberDealt } from '../../../shared/utils/recentDeals';
import { offerCards } from '../deal';
import { kindsOf } from '../prefs';
import * as rules from '../rules';

// Local persistence for one AniAct game: the rules decide, this only holds the
// state. The online twin (useActRoom) keeps the same handler names.
//
// **The offer lives beside the game, never in it** — `offer` is this hook's
// own state, as `secrets/{actorId}` is online — and the game learns what was
// acted only from publishReveal, on the way to the next turn. Every player is
// here, so the active roster is the whole table; the clock is Date.now().
export function useActRound(players, teams, settings, { resumed = null, onProgress = null } = {}) {
  const ids = useMemo(() => players.map((p) => p.id), [players]);
  const [game, setGame] = useState(() => resumed?.game ?? rules.startGame({ teams, ...settings, kinds: kindsOf(settings) }));
  const [offer, setOffer] = useState(() => resumed?.offer ?? dealOffer(players, game));

  // LocalGame keeps the game as it goes, so a refresh can offer it back.
  useEffect(() => { onProgress?.({ game, offer }); }, [game, offer, onProgress]);

  // Rules run inside the updater so two quick taps both see current state.
  const apply = useCallback((fn) => setGame((g) => ({ ...g, ...(fn(g).patch || {}) })), []);

  // The bar drains on the screen's clock; the turn closes on a timer set for
  // the deadline itself (told it is past the grace a typed guess gets online).
  const deadline = game.phase === 'acting' ? game.deadlineAt : null;
  const clock = useDeadline(deadline, { windowMs: game.actMs });
  useEffect(() => {
    if (deadline == null) return undefined;
    const t = setTimeout(() => {
      apply((g) => rules.timeUp(g, g.deadlineAt + rules.GRACE_MS));
    }, Math.max(0, deadline - Date.now()));
    return () => clearTimeout(t);
  }, [deadline, apply]);

  const current = offer.turn === game.turn ? offer : { choices: [], pick: null };

  return {
    game,
    clock,
    choices: current.choices,
    card: current.pick,
    /** The actor picks (in private); the clock waits for "Start acting". */
    choose: useCallback((key) => setOffer((o) => ({ ...o, pick: o.choices.find((c) => c.key === key) ?? o.pick })), []),
    start: useCallback(() => apply((g) => {
      const dealt = rules.markDealt(g, g.deal).patch;
      return { patch: { ...dealt, ...rules.startActing({ ...g, ...dealt }, g.actor, Date.now(), current.pick?.kind).patch } };
    }), [apply, current.pick]),
    got: useCallback(() => apply((g) => rules.markGot(g, Date.now())), [apply]),
    giveUp: useCallback(() => apply((g) => rules.giveUp(g, g.actor)), [apply]),
    // The card goes into the game here, so the log has it; then the next
    // actor's offer is dealt. Lists that have run dry end the game.
    next: useCallback(() => {
      let g = game;
      if (current.pick) g = { ...g, ...rules.publishReveal(g, g.turn, current.pick).patch };
      g = { ...g, ...rules.nextTurn(g, ids).patch };
      if (g.phase === 'choosing') {
        const dealt = dealOffer(players, g);
        setOffer(dealt);
        if (!dealt.choices.length) g = { ...g, ...rules.endGame(g).patch };
      }
      setGame(g);
    }, [game, current.pick, ids, players]),
  };
}

// The actor's choices for the turn on screen, never a card this game already
// played. Remembered as dealt on this device, so the next game leans away from
// them (shared/utils/recentDeals.js).
function dealOffer(players, game) {
  const choices = offerCards(players, game.actor, rules.guessersOf(game), {
    count: game.choices,
    used: rules.usedKeys(game),
    kinds: game.kinds,
    showsOff: game.showsOff,
    recent: readRecentDeals('aniact'),
  });
  rememberDealt('aniact', choices.map((c) => c.key), { extend: game.turn > 0 });
  return { turn: game.turn, choices, pick: null };
}
