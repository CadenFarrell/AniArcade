import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onValue, ref, runTransaction, set } from 'firebase/database';
import { getFirebaseDb } from '../../../shared/services/firebase';
import { useRoomCore } from '../../../shared/hooks/useRoomCore';
import { useDeadline } from '../../../shared/hooks/useDeadline';
import { readRecentDeals, rememberDealt } from '../../../shared/utils/recentDeals';
import { cleanShowsOff } from '../../../shared/utils/showFilter';
import { FIRST_CLOCK_MS } from '../../../shared/utils/matchOpening';
import { buildIndex, judgeAnswer } from '../answers';
import { dealRound, openGame } from '../deal';
import { offKeys, pickedOff, rungId } from '../prompts';
import * as rules from '../rules';

const GAME_ID = 'anidodge';
// Per-game, so a saved AniDodge room cannot clobber another game's.
const ROOM_KEY = 'anidodge_online_room';

const initialState = (localProfile) => ({
  view: 'lobby',
  hostId: localProfile.id,
  game: null,
  showsOff: [],
  players: [localProfile],
});

// Named fields only: every normalizer here rebuilds from them (useRoomCore
// reads `next`/`night` off the raw snapshot). The roster's lists are repaired
// too — RTDB drops an empty animeList, and the answer index is built from
// these copies.
const normalizeState = (val) => ({
  view: val.view,
  hostId: val.hostId ?? null,
  presence: val.presence ?? {},
  players: (val.players ?? []).map((p) => ({
    ...p,
    animeList: (p.animeList ?? []).map((a) => ({ ...a, characters: a.characters ?? [] })),
  })),
  showsOff: cleanShowsOff(val.showsOff),
  game: rules.normalizeGame(val.game),
});

/**
 * The Firebase twin of useDodgeRound.
 *
 * **What is hidden, and from whom.** A locked answer is hidden from EVERYONE
 * until the round publishes — above all the judge's, which is the whole game.
 * So each device writes its own answer to `secrets/{me}` (owner-read), stamped
 * with the game and round, and `state/` learns only THAT it locked
 * (`submitted`). Once everyone here has locked, or the clock has run out, each
 * device publishes its own answer into `state/` (AniFake's publishCard: no
 * device ever reveals anyone else's), and the round closes once all are in —
 * or PUBLISH_GRACE_MS after the deadline, counting a missing one blank.
 *
 * **The judge's device deals.** It is the one seat certain to be here all round
 * (the judge leaving ends the game, or taking turns that round), so it deals the ladder's rungs (or the three
 * options) and remembers them in its recentDeals. Every device grades its own
 * answer against its own index of the room's lists plus its pack; a forged
 * verdict is possible but shown on every phone at the reveal, the trust every
 * game here puts in its players.
 *
 * Every handler acts as THIS device's seat and ignores the id DodgeRound
 * passes first, so a phone can only ever move for its own player.
 */
export function useDodgeRoom(pack = null) {
  const core = useRoomCore({
    storageKey: ROOM_KEY,
    playersPath: 'players',
    initialState,
    normalizeState,
  });
  const {
    roomCode, myPlayerId, state, isHost, patchState, bestEffort, once, setSyncError,
    roster, rosterRef, serverOffsetRef,
  } = core;
  const me = myPlayerId;
  const game = state?.game ?? null;
  const players = state?.players;
  const now = useCallback(() => Date.now() + serverOffsetRef.current, [serverOffsetRef]);
  const activeIds = useCallback(() => rosterRef.current.activeIds, [rosterRef]);

  // The seated table's lists plus this device's pack: what an answer is graded
  // against, and what the judge's device deals from.
  // Keyed on the seats as text: the game is a new object on every snapshot, and
  // the judge changes every round when they take turns, neither of which may
  // cost an index rebuilt from everybody's whole list.
  const seatKey = game ? JSON.stringify(rules.seatIds(game)) : '[]';
  const seated = useMemo(() => {
    const ids = JSON.parse(seatKey);
    return (players ?? []).filter((p) => ids.includes(p.id));
  }, [players, seatKey]);
  const index = useMemo(() => buildIndex(seated, pack), [seated, pack]);
  const indexRef = useRef(index);
  const gameRef = useRef(game);
  useEffect(() => { indexRef.current = index; gameRef.current = game; }, [index, game]);

  // --- My locked answer (secrets/, a sibling of state/) ---
  const [secret, setSecret] = useState(null);
  const [secretLoaded, setSecretLoaded] = useState(false);
  useEffect(() => {
    if (!roomCode || !me) return undefined;
    const db = getFirebaseDb();
    const unsub = onValue(
      ref(db, `rooms/${roomCode}/secrets/${me}`),
      (snap) => { setSecret(snap.val() ?? null); setSecretLoaded(true); },
      () => { setSecret(null); setSecretLoaded(true); },
    );
    return () => { unsub(); setSecret(null); setSecretLoaded(false); };
  }, [roomCode, me]);
  // A stamp, never a clear: last round's answer is still sitting there, and
  // only one stamped with this game and round is this round's.
  const mine = secret && game && secret.forGame === game.id && secret.forRound === game.round ? secret.answer ?? null : null;

  // Every move is one transaction on state/game, normalized inside the
  // callback (it sees the raw stored value). An empty patch aborts.
  const applyGame = useCallback((fn) => {
    const db = getFirebaseDb();
    return runTransaction(ref(db, `rooms/${roomCode}/state/game`), (raw) => {
      const g = rules.normalizeGame(raw);
      if (!g) return undefined;
      const { patch } = fn(g);
      if (!patch || Object.keys(patch).length === 0) return undefined;
      return { ...g, ...patch };
    }).catch((e) => {
      setSyncError(e?.message || 'Couldn’t reach the room. Check your connection.');
    });
  }, [roomCode, setSyncError]);

  // --- Lobby → game ---
  const startGame = useCallback(async (settings, judgePick) => {
    if (!isHost) return;
    const table = rosterRef.current.active;
    if (table.length < rules.ONLINE_MIN_PLAYERS) return;
    const db = getFirebaseDb();
    await bestEffort(set(ref(db, `rooms/${roomCode}/open`), false));
    // The judge's device deals the first prompt (below), so the game starts
    // with none; `showsOff` rides along for it.
    await patchState({
      game: openGame(table, settings, judgePick),
      showsOff: pickedOff(buildIndex(table, pack), table.length, settings),
      view: 'round',
    });
  }, [isHost, rosterRef, roomCode, patchState, bestEffort, pack]);

  const returnToLobby = useCallback(async () => {
    const db = getFirebaseDb();
    await bestEffort(set(ref(db, `rooms/${roomCode}/open`), true));
    return patchState({ view: 'lobby', game: null });
  }, [roomCode, patchState, bestEffort]);

  // --- The judge's device deals ---
  const [recent] = useState(() => readRecentDeals(GAME_ID));
  const showsOff = state?.showsOff;
  const off = useMemo(() => offKeys(showsOff, pack), [showsOff, pack]);
  const dealKey = game ? `${game.id}:${game.round}` : '';
  const needsDeal = Boolean(game && state?.view === 'round' && game.phase === 'prompt' && !game.rung
    && !game.options.length && game.mode !== rules.MODES.WRITE && game.judgeId === me);
  useEffect(() => {
    if (!needsDeal || !roomCode) return;
    // The first round's clock starts as the title card goes.
    once(`deal:${dealKey}`, () => applyGame((g) => dealRound(g, indexRef.current, {
      off, recent, now: now() + (g.round === 0 ? FIRST_CLOCK_MS : 0),
    })));
  }, [needsDeal, dealKey, roomCode, once, applyGame, off, recent, now]);
  // Remember what was dealt, on the dealing device only, once it is in.
  const rung = game?.rung ?? null;
  const rungKey = rung ? rungId(rung) : '';
  const iDeal = Boolean(game && game.judgeId === me);
  const round = game?.round ?? 0;
  // Added to this game's own deals once this device has dealt in it. Taking
  // turns, a phone's first is whenever its turn comes, not round one.
  const extend = game && rules.isTurns(game) ? game.judges.slice(0, round).includes(me) : round > 0;
  useEffect(() => {
    if (iDeal && rungKey && !rungKey.startsWith('any')) rememberDealt(GAME_ID, [rungKey], { extend });
  }, [iDeal, rungKey, round, extend]);

  // --- Answering ---
  /** Locks my answer; returns why it was refused (the judge only), or null. */
  const lock = useCallback(async (_, text) => {
    const g = gameRef.current;
    if (!g || g.phase !== 'answer' || g.submitted[me]) return null;
    const judged = judgeAnswer(indexRef.current, g.rung, text);
    const why = rules.refusal(g, me, judged);
    if (why) return why;
    const db = getFirebaseDb();
    try {
      // The answer first, so a lock in the room always has one behind it.
      await set(ref(db, `rooms/${roomCode}/secrets/${me}`), { forGame: g.id, forRound: g.round, answer: judged });
    } catch (e) {
      setSyncError(e?.message || 'Couldn’t lock in your answer. Check your connection.');
      return null;
    }
    await applyGame((gg) => rules.markSubmitted(gg, me, now()));
    return null;
  }, [me, roomCode, applyGame, now, setSyncError]);
  // A run-out on this phone: a blank, locked like any answer.
  const timeOut = useCallback((id) => lock(id, ''), [lock]);

  // --- The clock ---
  //
  // The screen drains to the deadline. ANSWER_GRACE_MS later every device
  // publishes what it has (a lock sent in the last instant lands first), and
  // PUBLISH_GRACE_MS later any device closes the round without whoever has
  // still not published, so a phone that died mid-round cannot hold the room.
  const answering = game?.phase === 'answer' && game.deadlineAt != null;
  const clock = useDeadline(answering ? game.deadlineAt : null, {
    offsetMs: core.serverOffset,
    windowMs: game?.answerMs ?? null,
  });
  const publishClock = useDeadline(answering ? game.deadlineAt + rules.ANSWER_GRACE_MS : null, { offsetMs: core.serverOffset });
  const closeClock = useDeadline(answering ? game.deadlineAt + rules.PUBLISH_GRACE_MS : null, { offsetMs: core.serverOffset });

  // --- Publishing, closing, settling, departures ---
  useEffect(() => {
    if (!roomCode || !state || !me || state.view !== 'round' || !game) return;
    const active = roster.activeIds;
    const key = `${game.id}:${game.round}`;

    if (game.phase === 'finished') {
      once(`results:${game.id}`, () => patchState({ view: 'results' }));
      return;
    }

    // What an absence broke (the judge gone, too few dodgers), and every
    // phase that is simply done: an answer phase with every answer published,
    // a reveal with nothing left to rule on. Any device may run it; the
    // transaction re-checks.
    const settled = rules.settleIfComplete(game, active);
    if (settled.patch && Object.keys(settled.patch).length) {
      once(`settle:${key}:${game.phase}:${active.join(',')}`, () =>
        applyGame((g) => rules.settleIfComplete(g, rosterRef.current.activeIds)));
      return;
    }

    if (game.phase === 'answer') {
      // Publish my own answer once everyone here is in, or the clock is out.
      const due = rules.everyoneSubmitted(game, active) || publishClock.expired;
      if (due && secretLoaded && mine && game.submitted[me] && !game.answers[me]) {
        once(`publish:${key}`, () => applyGame((g) => rules.publishAnswer(g, me, mine)));
      }
      if (closeClock.expired) {
        once(`close:${key}`, () => applyGame((g) => rules.closeAnswers(g, rosterRef.current.activeIds, { force: true })));
      }
    }
  }, [roomCode, state, me, game, roster, once, applyGame, patchState, rosterRef, secretLoaded, mine,
    publishClock.expired, closeClock.expired]);

  // The way out of a game everybody else has left (AloneScreen).
  const seeScores = useCallback(() => applyGame((g) => rules.endGame(g)), [applyGame]);

  return {
    ...core,
    seeScores,
    view: state?.view,
    game,
    index,
    clock,
    startGame,
    returnToLobby,
    lock,
    timeOut,
    pick: useCallback((_, i) => applyGame((g) => rules.pickOption(g, me, i, now())), [applyGame, me, now]),
    write: useCallback((_, text) => applyGame((g) => rules.writePrompt(g, me, text, now())), [applyGame, me, now]),
    // A vote, not a ruling: the table decides by majority (rules.tallyVotes).
    rule: useCallback((_, target, accept) =>
      applyGame((g) => rules.rule(g, me, target, accept, activeIds(), { vote: true })), [applyGame, me, activeIds]),
    challenge: useCallback(() => applyGame((g) => rules.challenge(g, me)), [applyGame, me]),
    takeIt: useCallback(() => applyGame((g) => rules.acceptWrong(g, me)), [applyGame, me]),
    // The host's to press (HostNext); a second press's transaction aborts.
    next: useCallback(() => (isHost
      ? applyGame((g) => rules.nextRound(g, activeIds()))
      : Promise.resolve()), [isHost, applyGame, activeIds]),
  };
}
