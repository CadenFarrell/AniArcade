import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildIndex, judgeAnswer } from '../answers';
import { dealRound } from '../deal';
import { offKeys, pickedOff, rungId } from '../prompts';
import { readRecentDeals, rememberDealt } from '../../../shared/utils/recentDeals';
import * as rules from '../rules';

const GAME_ID = 'anidodge';

// Local persistence for one AniDodge game: the rules decide, this only holds
// the state. The online twin (useDodgeRoom) keeps the same handler names, each
// taking the acting player's id, so DodgeRound never branches on where the
// state lives.
//
// One device, passed round: each player types in private, so there is no
// shared deadline — every player's own clock is on the screen (LocalClock,
// from when they hold the device), and a run-out arrives here as a blank
// answer. The prompts are dealt as the round opens, inside the same update,
// so no render ever shows a round with nothing to answer.
export function useDodgeRound(players, opening, pack, settings, { resumed = null, onProgress = null } = {}) {
  const index = useMemo(() => buildIndex(players, pack), [players, pack]);
  const off = useMemo(() => offKeys(pickedOff(index, players.length, settings), pack), [index, players, settings, pack]);
  // What this device dealt lately: a preference, read once a game.
  const [recent] = useState(() => readRecentDeals(GAME_ID));
  const withDeal = useCallback(
    (g) => ({ ...g, ...dealRound(g, index, { off, recent }).patch }),
    [index, off, recent],
  );
  const [game, setGame] = useState(() => resumed?.game ?? withDeal(opening));

  // LocalGame keeps the game as it goes, so a refresh can offer it back.
  useEffect(() => { onProgress?.({ game }); }, [game, onProgress]);
  // The answer and refusal checks read the latest state between renders.
  const gameRef = useRef(game);
  useEffect(() => { gameRef.current = game; }, [game]);

  const apply = useCallback((fn) => {
    setGame((g) => {
      const { patch } = fn(g);
      if (!patch || !Object.keys(patch).length) return g;
      return withDeal({ ...g, ...patch });
    });
  }, [withDeal]);

  // Remember each rung once it is on screen (not inside the updater, which
  // StrictMode runs twice), as part of this game's deals after the first.
  const rung = game.rung;
  const round = game.round;
  useEffect(() => {
    if (rung && rung.of !== 'any') rememberDealt(GAME_ID, [rungId(rung)], { extend: round > 0 || Boolean(resumed) });
  }, [rung, round, resumed]);

  /**
   * Locks `id`'s answer; returns why it was refused (the judge only), or null.
   * The last answer in closes the answer phase and the reveal comes up.
   */
  const lock = useCallback((id, text) => {
    const judged = judgeAnswer(index, gameRef.current.rung, text);
    const why = rules.refusal(gameRef.current, id, judged);
    if (why) return why;
    apply((g) => {
      const next = { ...g, ...rules.submit(g, id, judged).patch };
      return { patch: { ...next, ...rules.closeAnswers(next).patch } };
    });
    return null;
  }, [apply, index]);

  return {
    game,
    index,
    lock,
    // A run-out: blank, never refused (a blank judge simply catches nobody).
    timeOut: useCallback((id) => apply((g) => {
      const next = { ...g, ...rules.submit(g, id, { text: '' }).patch };
      return { patch: { ...next, ...rules.closeAnswers(next).patch } };
    }), [apply]),
    pick: useCallback((id, i) => apply((g) => rules.pickOption(g, id, i)), [apply]),
    write: useCallback((id, text) => apply((g) => rules.writePrompt(g, id, text)), [apply]),
    // The table rules in person; one tap stands for it.
    rule: useCallback((_, target, accept) => apply((g) => rules.rule(g, null, target, accept)), [apply]),
    challenge: useCallback((id) => apply((g) => rules.challenge(g, id)), [apply]),
    takeIt: useCallback((id) => apply((g) => rules.acceptWrong(g, id)), [apply]),
    settle: useCallback(() => apply((g) => rules.settleRound(g, null, { force: true })), [apply]),
    next: useCallback(() => apply((g) => rules.nextRound(g)), [apply]),
  };
}
