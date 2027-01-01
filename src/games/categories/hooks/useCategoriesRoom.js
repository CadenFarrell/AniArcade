import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ref, onValue, get, set, update, runTransaction } from 'firebase/database';
import { getFirebaseDb } from '../../../shared/services/firebase';
import { useRoomCore } from '../../../shared/hooks/useRoomCore';
import { useCustomCategories } from './useCustomCategories';
import { customIdsIn, dealCategories, getCategory } from '../categories';
import { readRecentDeals, rememberDealt } from '../../../shared/utils/recentDeals';
import {
  agreedPick, isLocked, lockPick, newPick, readBoard, roundStamp,
} from '../../../shared/utils/pickBoard';
import { isOneRound } from '../../../shared/utils/match';
import * as rules from '../rules';

const ROOM_KEY = 'anitag_online_room';

// The Firebase-backed twin of useCategoriesRound. Same pure rules; the room
// lifecycle comes from shared/hooks/useRoomCore.js.
//
// A CLAUSE LIVES IN assignments/{playerId}: read AND write denied to the
// assignee, allowed to everyone else. A value about you that you alone must not
// learn — the AniGuess shape, already deployed, so no database.rules.json
// change was needed. (secrets/ is the opposite row of CLAUDE.md's table — only
// the owner reads it — and putting a clause there would show it to exactly the
// one player it is hidden from.)
//
// THE TABLE PICKS (the default): everyone but the target can put a clause up in
// the target's own slot and approve one, and all of them stay up until everybody
// still here approves the same one (shared/utils/pickBoard.js, AniGuess's too).
// Locking writes the agreed clause to the slot's `category`, the field the round
// reads, then the flag in state/ (rules.recordPick); the target's device never
// wrote or read any of it. Putting a clause up approves it, so at two players a
// pick is one tap.
//
// RANDOM: NOBODY DEALS THEIR OWN, and the deal is split across two devices to
// guarantee it. The host writes every slot except its own; the first other
// seated player writes the host's. Both writes are legal under the deployed
// rule and the forbidden one is rejected by Firebase rather than by a
// client-side check, so a bug there is a PERMISSION_DENIED in the console
// instead of a silent leak. That is where this game escapes AniFake's "whoever
// computes the deal learns it" concession rather than inheriting it.
//
// ONE RESIDUAL LIMIT OF THAT SPLIT, recorded rather than designed around: the
// second dealer cannot read its own category, so when it draws the host's it
// cannot rule out the one clause it holds itself. It excludes every category it
// CAN see, leaving a roughly one-in-a-dozen chance the host and that one player
// end a round holding the same clause. Unfixable without a server — any device
// able to exclude every dealt category would by construction know its own.
//
// A PLAYER'S WRITTEN CATEGORIES NEVER ENTER ROOM STATE, either way. Each
// device draws or offers from the built-ins plus ITS OWN local list, and only
// the clause actually in play is published — the same rule AniWave applies to
// written spectra. Putting them in state/settings would have been simpler and
// would have published everything a player has ever written to everybody in the
// room, most of which no round will ever use.
const initialState = (localProfile) => ({
  view: 'lobby',
  hostId: localProfile.id,
  settings: null,
  game: null,
  totalScores: {},
  players: [localProfile],
});

function normalizeState(raw) {
  if (!raw) return raw;
  return {
    ...raw,
    players: Array.isArray(raw.players) ? raw.players.filter(Boolean) : [],
    totalScores: raw.totalScores ?? {},
    // Every clause revealed in an earlier round of this game, for the random
    // deal to exclude. Public by now (attachCategory wrote each onto its
    // result at the turn's end). RTDB drops the empty array.
    seenCategories: Array.isArray(raw.seenCategories) ? raw.seenCategories.filter(Boolean) : [],
    // The single point round state enters the hook — so nothing downstream, and
    // least of all rules.js, ever sees the shapes RTDB drops.
    game: rules.normalizeGame(raw.game),
  };
}

export function useCategoriesRoom() {
  const core = useRoomCore({
    storageKey: ROOM_KEY,
    playersPath: 'players',
    initialState,
    normalizeState,
  });
  const {
    roomCode, myPlayerId, state, isHost, players, hostId,
    patchState, once, setSyncError, roster,
  } = core;

  // This device's own written categories — read here rather than passed in,
  // because both dealing effects live in this hook and neither screen that
  // renders them has any reason to hold the list. See the header for why they
  // are never published.
  const { categories: myCustom, markPlayed } = useCustomCategories();

  const game = state?.game ?? null;
  const settings = state?.settings ?? null;
  // Read off the ROUND, not off settings: the round is what rules.js acts on,
  // and a lobby that could still write settings mid-game would otherwise change
  // how a round already in flight is being set up.
  const tablePicks = rules.isTablePicked(game);
  // Memoized because it feeds two effects' dependency arrays: the bare
  // conditional mints a new [] every render when the setting is off, which
  // re-runs both deal effects forever.
  const extraCategories = useMemo(
    () => (settings?.useCustom === false ? [] : myCustom),
    [settings?.useCustom, myCustom],
  );
  const playerIds = useMemo(() => players.map((p) => p.id), [players]);
  const activeIds = roster.activeIds;
  const departedIds = roster.departedIds;

  // What every clause is stamped with. The match id because rounds count from 0
  // again on a rematch (pickBoard.js).
  const stamp = roundStamp(state?.matchId, game?.round ?? 0);

  const seatId = game?.seatId ?? null;
  const iAmSeat = !!seatId && seatId === myPlayerId;

  // WHO OWES AN ANSWER — resolved once here and passed everywhere else. See
  // rules.requiredJudges.
  const judgeIds = useMemo(
    () => (game ? rules.requiredJudges(game, playerIds, departedIds) : []),
    [game, playerIds, departedIds],
  );
  const iMustRule = (
    !!myPlayerId
    && judgeIds.includes(myPlayerId)
    && typeof game?.pending?.verdicts?.[myPlayerId] !== 'boolean'
  );

  // --- the hot seat's category ------------------------------------------------
  //
  // assignments/ is a SIBLING of state/, so useRoomCore's subscription never
  // sees it and this needs its own. Precedent: useRoom.js's assignments listener
  // and useAniFakeRoom's dealt-card listener.
  //
  // Watches the SEAT rather than this device: what a judge needs to rule is the
  // clause of whoever is naming, and what this device is denied is only its own.
  // So the subscription simply never opens on the seat's own device — there is
  // nothing for it to be refused, and no error path to swallow.
  const [seatSpec, setSeatSpec] = useState(null);
  useEffect(() => {
    // No setState in this branch: the previous run's cleanup already nulled it
    // on any dependency change, and it starts null. Setting it here as well is
    // the synchronous-setState-in-an-effect that react-hooks forbids, and it
    // would be a redundant cascading render even where it is legal.
    if (!roomCode || !seatId || seatId === myPlayerId) return undefined;
    const db = getFirebaseDb();
    const node = ref(db, `rooms/${roomCode}/assignments/${seatId}`);
    const unsub = onValue(node, (snap) => setSeatSpec(snap.val() ?? null), () => setSeatSpec(null));
    return () => { unsub(); setSeatSpec(null); };
  }, [roomCode, seatId, myPlayerId]);

  // A category from a previous round is still sitting in that node. The stamp is
  // what makes it invisible rather than wrong — assignments are STAMPED, never
  // cleared, because a clear is N writes that can half-fail and leave the
  // previous answer readable. Same trick as AniGuess's assignment stamp and
  // AniFake's forRound/forDeal pair.
  const seatCategory = (
    game && game.phase !== 'picking' && seatSpec && seatSpec.forRound === stamp
      && rules.toSpec(seatSpec.category)
      ? getCategory(seatSpec.category)
      : null
  );

  // --- the table picks: everyone's picks ------------------------------------
  //
  // Whose clause the table is picking right now. Derived from the picks and the
  // ACTIVE roster on every render — a target who closes their tab is simply
  // skipped, and nobody can be stuck waiting on a pick for somebody absent.
  const pickTargetId = game ? rules.pickingFor(game, playerIds, departedIds) : null;
  const iAmPickTarget = !!pickTargetId && pickTargetId === myPlayerId;

  // The picks, on every device EXCEPT the target's — whose device is
  // refused the node, so the subscription is simply never opened there, exactly
  // as the seat's own clause is never read on the seat's device.
  const [pickNode, setPickNode] = useState(null);
  useEffect(() => {
    if (!roomCode || !pickTargetId || pickTargetId === myPlayerId) return undefined;
    const db = getFirebaseDb();
    const node = ref(db, `rooms/${roomCode}/assignments/${pickTargetId}`);
    const unsub = onValue(node, (snap) => setPickNode(snap.val() ?? null), () => setPickNode(null));
    return () => { unsub(); setPickNode(null); };
  }, [roomCode, pickTargetId, myPlayerId]);

  // Everybody whose approval the pick needs: every active player but the
  // target. A departure shrinks it, so a closed tab cannot hold a pick open.
  const approverIds = useMemo(
    () => (pickTargetId ? activeIds.filter((id) => id !== pickTargetId) : []),
    [activeIds, pickTargetId],
  );
  const pickBoard = useMemo(
    () => readBoard(pickNode, { stamp, seatIds: playerIds, voterIds: approverIds })
      .filter((p) => rules.toSpec(p.value)),
    [pickNode, stamp, playerIds, approverIds],
  );
  const agreed = agreedPick(pickBoard, approverIds);

  // The clauses already locked in this round that this device can read, so
  // "Deal one at random" does not hand two players the same one. Read once per
  // target rather than subscribed: a locked clause does not change, and the
  // set only grows when the target moves on.
  //
  // Keyed on primitives (a joined id list, the stamp) rather than on `game`,
  // which is a new object on every write and would re-read them all each time.
  const [takenLabels, setTakenLabels] = useState([]);
  const picking = game?.phase === 'picking';
  const pickedKey = game ? Object.keys(game.picked ?? {}).sort().join(',') : '';
  useEffect(() => {
    if (!roomCode || !picking || iAmPickTarget) return undefined;
    const ids = pickedKey.split(',').filter((id) => id && id !== myPlayerId);
    let live = true;
    const db = getFirebaseDb();
    Promise.all(ids.map((id) => get(ref(db, `rooms/${roomCode}/assignments/${id}`))))
      .then((snaps) => {
        if (!live) return;
        setTakenLabels(snaps
          .map((snap) => snap.val())
          .filter((v) => v?.forRound === stamp && rules.toSpec(v.category))
          .map((v) => getCategory(v.category).label));
      })
      // A failed read only means the random button might repeat a clause.
      .catch(() => {});
    return () => { live = false; };
  }, [roomCode, picking, stamp, pickedKey, iAmPickTarget, myPlayerId]);

  // --- what this device put in play -------------------------------------------
  //
  // Only the device that dealt or proposed a clause remembers it: into
  // recentDeals, so its next deal and its picker reach for others first, and —
  // for a written one — retired from its own list (each is used once; see
  // categories.js). No other device could do either: a written category is on
  // exactly one device's list, and markPlayed ignores an id it does not hold.
  // The session's first note starts a recent-deals entry and the rest extend
  // it, so one evening is one entry rather than pushing out the last three.
  const notedRef = useRef(false);
  const markPlayedRef = useRef(markPlayed);
  useEffect(() => { markPlayedRef.current = markPlayed; }, [markPlayed]);
  const noteDealt = useCallback((specs) => {
    const valid = specs.filter((spec) => rules.toSpec(spec));
    if (!valid.length) return;
    rememberDealt('anitag', valid.map((spec) => getCategory(spec).id), { extend: notedRef.current });
    notedRef.current = true;
    const ids = customIdsIn(valid);
    if (ids.length) markPlayedRef.current(ids);
  }, []);

  // --- dealing (a random deal only) --------------------------------------------

  const seated = useMemo(
    () => (roster.activeIds.length ? roster.activeIds : playerIds),
    [roster.activeIds, playerIds],
  );
  // Deterministic, so every device agrees who the second dealer is without a
  // write. Re-derives if that player leaves, which is what re-arms the one-shot
  // below rather than leaving the host's slot empty forever.
  const secondDealerId = seated.find((id) => id !== hostId) ?? null;

  // The host deals every slot but its own.
  useEffect(() => {
    if (!roomCode || !game || !isHost || state?.view !== 'round' || tablePicks) return;
    const others = seated.filter((id) => id !== hostId);
    if (!others.length) return;
    // Keyed on the round: useRoomCore clears its one-shots on a VIEW change and
    // the view stays 'round' all game, so without the round in the key this
    // fires once and round two is dealt nothing. The `secret:${round}` note in
    // useWavelengthRoom is the same lesson.
    once(`deal:${game.round}`, async () => {
      const db = getFirebaseDb();
      // Self-healing rather than trusting the latch: if a slot this device is
      // responsible for is already stamped for this round, the deal happened.
      const probe = await get(ref(db, `rooms/${roomCode}/assignments/${others[0]}`));
      if (probe.val()?.forRound === stamp) return;
      const dealt = dealCategories(others, Math.random, {
        pool: settings?.categoryPool,
        extra: extraCategories,
        exclude: state?.seenCategories ?? [],
        opinion: settings?.opinionCategories === true,
        recent: readRecentDeals('anitag'),
      });
      await Promise.all(others.map((id) => set(
        ref(db, `rooms/${roomCode}/assignments/${id}`),
        { category: dealt[id], forRound: stamp },
      )));
      noteDealt(Object.values(dealt), game.round);
    });
  }, [roomCode, game, stamp, tablePicks, isHost, hostId, seated, settings, extraCategories, state?.view, state?.seenCategories, once,
      noteDealt]);

  // One other device deals the host's, because the host may not deal its own.
  useEffect(() => {
    if (!roomCode || !game || state?.view !== 'round' || tablePicks) return;
    if (!hostId || myPlayerId !== secondDealerId) return;
    // Keyed on this dealer as well as the round, so a dealer who leaves before
    // writing hands the job on rather than latching it closed.
    once(`dealhost:${game.round}:${myPlayerId}`, async () => {
      const db = getFirebaseDb();
      const hostSlot = ref(db, `rooms/${roomCode}/assignments/${hostId}`);
      const existing = await get(hostSlot);
      if (existing.val()?.forRound === stamp) return;
      // Everything this device is ALLOWED to see, so the host does not get a
      // clause somebody else already holds. Its own is the one it cannot rule
      // out — see the header for why that is unfixable without a server.
      const visible = await Promise.all(
        seated
          .filter((id) => id !== myPlayerId && id !== hostId)
          .map((id) => get(ref(db, `rooms/${roomCode}/assignments/${id}`))),
      );
      const taken = visible
        .map((snap) => snap.val()?.category)
        .filter((spec) => rules.toSpec(spec));
      const dealt = dealCategories([hostId], Math.random, {
        pool: settings?.categoryPool,
        extra: extraCategories,
        exclude: [...taken, ...(state?.seenCategories ?? [])],
        opinion: settings?.opinionCategories === true,
        recent: readRecentDeals('anitag'),
      });
      await set(hostSlot, { category: dealt[hostId], forRound: stamp });
      noteDealt(Object.values(dealt), game.round);
    });
  }, [roomCode, game, stamp, tablePicks, hostId, myPlayerId, secondDealerId, seated, settings,
      extraCategories, state?.view, state?.seenCategories, once, noteDealt]);

  // --- round mutations --------------------------------------------------------
  //
  // Every mutation of the round funnels through one transaction on state/game so
  // two devices acting at the same instant can't lose each other's write. The
  // callback re-normalizes, because a transaction callback sees the RAW stored
  // value rather than the subscription's repaired one.
  const applyRound = useCallback((fn) => {
    const db = getFirebaseDb();
    return runTransaction(ref(db, `rooms/${roomCode}/state/game`), (raw) => {
      const current = rules.normalizeGame(raw);
      if (!current) return; // abort — no round yet
      const { patch } = fn(current);
      if (!patch || Object.keys(patch).length === 0) return; // abort — rule no-op
      return { ...current, ...patch };
    }).catch((e) => {
      setSyncError(e?.message || 'Couldn’t reach the room. Check your connection.');
    });
  }, [roomCode, setSyncError]);

  const startGame = useCallback(async (nextSettings) => {
    if (!isHost) return;
    // Deal from the players actually here: a departed player should not be
    // handed the opening turn.
    const ids = roster.active.map((p) => p.id);
    await patchState({
      settings: nextSettings,
      totalScores: {},
      bankedRound: null,
      seenCategories: null,
      roundLog: null,
      matchId: crypto.randomUUID(),
      game: rules.startRound(ids.length ? ids : playerIds, {
        round: 0,
        cap: nextSettings.proposalCap,
        source: nextSettings.categorySource,
        hints: nextSettings.hints,
      }),
      view: 'round',
    });
  }, [isHost, patchState, roster, playerIds]);

  /**
   * THE TABLE PICKS: this device puts a clause up for the current target, or
   * swaps its own for another, and approves it. Only this device's own two
   * paths, so it never touches anyone else's pick.
   */
  const proposeCategory = useCallback(async (spec) => {
    const category = rules.toSpec(spec);
    if (!category || !roomCode || !myPlayerId || !game || !pickTargetId) return;
    if (pickTargetId === myPlayerId) return;
    const pick = newPick(category, stamp);
    try {
      await update(ref(getFirebaseDb(), `rooms/${roomCode}/assignments/${pickTargetId}`), {
        [`picks/${myPlayerId}`]: pick, [`votes/${myPlayerId}`]: pick.id,
      });
    } catch (e) {
      setSyncError(e?.message || 'Couldn’t save that category. Check your connection.');
    }
  }, [roomCode, myPlayerId, game, stamp, pickTargetId, setSyncError]);

  /** This device's one approval: a pick's id, or null to take it back. */
  const approvePick = useCallback(async (pickId) => {
    if (!roomCode || !myPlayerId || !pickTargetId) return;
    try {
      await set(ref(getFirebaseDb(), `rooms/${roomCode}/assignments/${pickTargetId}/votes/${myPlayerId}`), pickId);
    } catch (e) {
      setSyncError(e?.message || 'Couldn’t save your approval. Check your connection.');
    }
  }, [roomCode, myPlayerId, pickTargetId, setSyncError]);

  const propose = useCallback((text) => (
    applyRound((g) => rules.proposeName(g, myPlayerId, text))
  ), [applyRound, myPlayerId]);

  const declare = useCallback((guess) => (
    applyRound((g) => rules.declareCategory(g, myPlayerId, guess))
  ), [applyRound, myPlayerId]);

  /**
   * This device rules.
   *
   * Recomputes the required list INSIDE the transaction rather than passing the
   * memo in, so the answer this write is checked against is the one the stored
   * round implies at the moment it lands — not the one this device rendered
   * some seconds ago with a different roster.
   *
   * Who may call this at all is requiredJudges' answer and this hook's job to
   * enforce — rules.judge deliberately takes no roster, for the reason stated
   * there. The screen only renders the buttons for a judge who owes an answer,
   * and rules.judge refuses anyone not on the list anyway.
   */
  const rule = useCallback((verdict) => (
    applyRound((g) => rules.judge(
      g, myPlayerId, verdict, rules.requiredJudges(g, playerIds, departedIds),
      // The roster again, for the seat rather than for the verdict: a settled
      // name hands the seat on, and rules.judge has no other way to know who
      // sits next. Resolved inside the transaction with everything else.
      playerIds, departedIds,
    ))
  ), [applyRound, myPlayerId, playerIds, departedIds]);

  // A hint: the seat asks, and the first of the others to answer gives it. The
  // transaction decides who was first; a later answer finds the round back in
  // `naming` and is a no-op.
  const askHint = useCallback(() => (
    applyRound((g) => rules.askHint(g, myPlayerId))
  ), [applyRound, myPlayerId]);
  const cancelHint = useCallback(() => (
    applyRound((g) => rules.cancelHint(g, myPlayerId))
  ), [applyRound, myPlayerId]);
  const giveHint = useCallback((text) => (
    applyRound((g) => rules.giveHint(
      g, myPlayerId, text, rules.requiredJudges(g, playerIds, departedIds),
    ))
  ), [applyRound, myPlayerId, playerIds, departedIds]);

  const pass = useCallback(() => (
    applyRound((g) => rules.passTurn(g, myPlayerId))
  ), [applyRound, myPlayerId]);

  // The host's version, for a hot seat who has stopped responding without
  // disconnecting. A different rules function rather than pass-with-a-flag —
  // see rules.abandonTurn.
  const abandonTurn = useCallback(() => (
    applyRound((g) => rules.abandonTurn(g))
  ), [applyRound]);

  // The host's to press (HostNext), like the round's end.
  const nextTurn = useCallback(() => (
    isHost ? applyRound((g) => rules.nextTurn(g, playerIds, departedIds)) : undefined
  ), [isHost, applyRound, playerIds, departedIds]);

  const nextRound = useCallback(async () => {
    if (!isHost || !game) return;
    const ids = roster.activeIds.length ? roster.activeIds : playerIds;
    // The round's clauses, revealed on its results, join what the next random
    // deal leaves out. Local play has always excluded last round's; online the
    // deal used to exclude nothing, so a short game could hand a player the
    // clause they had just solved.
    const revealed = Object.values(game.results ?? {}).map((r) => r?.category).filter((c) => rules.toSpec(c));
    await patchState({
      seenCategories: [...(state?.seenCategories ?? []), ...revealed],
      // The round's line again, now that every clause has been attached.
      [`roundLog/${game.round}`]: rules.roundLogLine(game, playerIds),
      game: rules.startRound(ids, {
        round: game.round + 1,
        // All from the ROUND rather than from settings, so none can drift
        // mid-session if the lobby is ever able to write settings again.
        cap: game.cap,
        source: game.source,
        hints: game.hints,
      }),
    });
  }, [isHost, game, state?.seenCategories, patchState, roster, playerIds]);

  const finish = useCallback(() => (
    isHost ? patchState({
      view: 'results',
      ...(game ? { [`roundLog/${game.round}`]: rules.roundLogLine(game, playerIds) } : {}),
    }) : undefined
  ), [isHost, patchState, game, playerIds]);

  // Back to the lobby with the settings intact, so a table can retune and go
  // again without re-entering the room code.
  const returnToLobby = useCallback(() => (
    isHost ? patchState({ view: 'lobby', game: null, bankedRound: null }) : undefined
  ), [isHost, patchState]);

  // --- locking a pick ------------------------------------------------------------
  //
  // Once every other active player approves one clause, any device that can see
  // it locks it in — not only the host, who may be the target and so cannot see
  // it at all. The clause first and the flag second, since the round reads the
  // clause the moment the flag lands. Keyed on the pick, and false gives the key
  // back when a vote moved before the lock landed. The state transaction checks
  // the target is still the one being picked for, so two devices racing lock it
  // once. Opening the round rides in the same write when this was the last pick.
  useEffect(() => {
    if (!game || state?.view !== 'round' || game.phase !== 'picking') return;
    if (!agreed || !pickTargetId || iAmPickTarget) return;
    const target = pickTargetId;
    once(`pick:${stamp}:${target}:${agreed.id}`, async () => {
      const res = await runTransaction(
        ref(getFirebaseDb(), `rooms/${roomCode}/assignments/${target}`),
        (node) => lockPick(node, { stamp, seatIds: playerIds, voterIds: approverIds, field: 'category' }),
      );
      if (!isLocked(res.snapshot.val(), stamp)) return false;
      return applyRound((g) => {
        if (rules.pickingFor(g, playerIds, departedIds) !== target) return { patch: {} };
        const picked = rules.recordPick(g, target);
        if (!Object.keys(picked.patch).length) return picked;
        const begun = rules.beginNaming({ ...g, ...picked.patch }, activeIds);
        return { patch: { ...picked.patch, ...begun.patch } };
      });
    });
  }, [game, stamp, state?.view, agreed, pickTargetId, iAmPickTarget, once, applyRound, roomCode,
      playerIds, approverIds, departedIds, activeIds]);

  // Whoever put the clause up notes it once the table agrees, the moment it
  // locks (above): theirs is the list it came from.
  useEffect(() => {
    if (!game || game.phase !== 'picking' || !agreed) return;
    if (agreed.by !== myPlayerId) return;
    once(`noted:${stamp}:${pickTargetId}:${agreed.id}`, () => noteDealt([agreed.value]));
  }, [game, stamp, agreed, myPlayerId, pickTargetId, once, noteDealt]);

  // --- opening the first go ------------------------------------------------------
  //
  // Normally the last lock opens it (above). This is the backstop for the one
  // case that does not: the last player still waiting for a clause LEAVES, so
  // "everyone here has one" becomes true with no pick at all. Host-only and
  // latched; the latch is safe against the roster shrinking further, because
  // "everyone here has a clause" over a smaller roster is still true.
  useEffect(() => {
    if (!isHost || !game || state?.view !== 'round') return;
    if (game.phase !== 'picking') return;
    if (!rules.everyonePicked(game, activeIds)) return;
    once(`begin:${game.round}`, () => applyRound((g) => rules.beginNaming(g, activeIds)));
  }, [isHost, game, state?.view, activeIds, once, applyRound]);

  // --- settling a pending nobody is left to answer ------------------------------
  //
  // THE ONE THING A DEPARTURE BREAKS THAT NO OTHER MECHANISM REPAIRS. Normally
  // rules.judge settles the moment the last required verdict lands, so this
  // never fires. But the required set SHRINKS when somebody leaves, so a
  // pending that could not settle a minute ago can settle now with no new
  // verdict at all — and nobody is going to submit one, because the device that
  // owed it is gone. See rules.settlePending.
  //
  // Deliberately NOT one-shotted and deliberately not host-only. The
  // transaction is idempotent (settlePending refuses outside `judging`) and
  // self-limiting — once it commits, the phase changes and this stops matching
  // — so the worst case is a few devices firing one aborted write each. A
  // `once` would need a key naming a pending, which has no id, and host-only
  // would break in exactly the case where the host is the one who left.
  useEffect(() => {
    if (!game || state?.view !== 'round' || game.phase !== 'judging') return;
    if (!game.pending) return;
    const required = rules.requiredJudges(game, playerIds, departedIds);
    const settleable = required.every((id) => typeof game.pending.verdicts?.[id] === 'boolean');
    if (!settleable) return;
    applyRound((g) => rules.settlePending(
      g, rules.requiredJudges(g, playerIds, departedIds), playerIds, departedIds,
    ));
  }, [game, state?.view, playerIds, departedIds, applyRound]);

  // --- publishing the answer --------------------------------------------------
  //
  // The hot seat's own device is DENIED their category, so at the end of their
  // round they are the one person who still does not know what it was. Any
  // other device may say, and the first to notice does — which is why this is
  // not gated on being the judge: a judge who leaves between ruling and
  // revealing costs nothing, and two devices racing write the same value once
  // (attachCategory refuses to overwrite).
  useEffect(() => {
    if (!game || game.phase !== 'turnEnd' || !seatId) return;
    if (iAmSeat || !seatCategory) return;
    if (game.results?.[seatId]?.category) return;
    once(`tell:${game.round}:${seatId}`, () => (
      applyRound((g) => rules.attachCategory(g, seatId, seatSpec?.category))
    ));
  }, [game, seatId, iAmSeat, seatCategory, seatSpec, once, applyRound]);

  // --- banking ----------------------------------------------------------------
  //
  // The host folds a finished round into the totals, claimed with a
  // compare-and-set so a re-render — or two devices racing — cannot double-count
  // an applyRoundScores that is deliberately not idempotent.
  useEffect(() => {
    if (!isHost || !roomCode || !game) return;
    if (game.phase !== 'roundEnd' || state?.view !== 'round') return;
    // The whole game was this round: the scores and the final screen in ONE
    // write, so no device records the results without the points. It needs no
    // claim, because the totals start from nothing and come out the same however
    // often they are written. A claim would be worse: a host who made it and then
    // left would leave the room waiting for a write nobody else may do.
    if (isOneRound(settings?.rounds)) {
      once(`finish:${game.round}`, () => patchState({
        totalScores: rules.applyRoundScores({}, rules.finalScores(game, playerIds)),
        [`roundLog/${game.round}`]: rules.roundLogLine(game, playerIds),
        bankedRound: game.round,
        view: 'results',
      }));
      return;
    }
    if (state?.bankedRound === game.round) return;
    once(`bank:${game.round}`, async () => {
      const db = getFirebaseDb();
      const claim = await runTransaction(
        ref(db, `rooms/${roomCode}/state/bankedRound`),
        (cur) => (cur === game.round ? undefined : game.round),
      );
      if (!claim.committed) return;
      // The round's line for the awards rides the same write, under the same
      // claim (AniWave's roundLog). Keyed by round, so the rewrite at
      // nextRound/finish — once every clause is attached — is idempotent.
      await patchState({
        totalScores: rules.applyRoundScores(
          state?.totalScores ?? {},
          rules.finalScores(game, playerIds),
        ),
        [`roundLog/${game.round}`]: rules.roundLogLine(game, playerIds),
      });
    });
  }, [isHost, roomCode, game, state, settings?.rounds, playerIds, patchState, once]);

  // --- departure reconciliation ----------------------------------------------
  //
  // The generic half (host migration, the one-shot itself) is useRoomCore's.
  // What stays here is deciding what an absence BROKE — and for AniTag that is
  // exactly ONE role. A departed JUDGE repairs itself: judgeIdFor derives the
  // role from the roster on every render, and a pending they owed is settled by
  // the settler above. A departed pick TARGET is skipped by pickingFor, and a
  // departed approver stops being counted. A departed spectator was never
  // blocking anything. Only the hot seat holds a turn nobody else can finish.
  //
  // Keyed on the seat as well as the round, so handing the turn to a successor
  // who then also leaves re-arms this rather than latching it closed.
  useEffect(() => {
    if (!game || !state || state.view !== 'round') return;
    if (game.phase === 'roundEnd') return;
    if (!game.seatId || !departedIds.includes(game.seatId)) return;
    once(`seat:${game.round}:${game.seatId}`, () => (
      applyRound((g) => rules.skipDepartedSeat(g, playerIds, departedIds))
    ));
  }, [game, state, departedIds, playerIds, once, applyRound]);

  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const toPlayers = useCallback(
    (ids) => ids.map((id) => byId.get(id)).filter(Boolean),
    [byId],
  );

  return {
    ...core,
    game,
    settings,
    tablePicks,
    phase: game?.phase ?? 'naming',
    seatId,
    iAmSeat,
    // Everyone who still owes an answer on the pending item — the one judge, as
    // a list (see rules.requiredJudges) — and whether this device is it.
    judgeIds,
    iMustRule,
    judges: toPlayers(judgeIds),
    pendingJudges: toPlayers(
      judgeIds.filter((id) => typeof game?.pending?.verdicts?.[id] !== 'boolean'),
    ),
    seat: byId.get(seatId) ?? null,
    // This device's own name, which useRoomCore does not return.
    myName: byId.get(myPlayerId)?.name ?? 'You',
    // Null on the hot seat's own device, always — and by a Firebase rule rather
    // than by this line. Every other device holds it from the deal or the pick.
    seatCategory,
    // THE TABLE PICKS: who for, and everyone's picks with their approvals. Empty
    // on the target's own device, which is refused the node.
    pickTarget: byId.get(pickTargetId) ?? null,
    iAmPickTarget,
    pickBoard,
    approvalsNeeded: approverIds.length,
    takenLabels,
    pickedCount: game ? activeIds.filter((id) => rules.hasPicked(game, id)).length : 0,
    // Whether this device has what it needs to play its part of the go. The seat
    // needs nothing; everyone else waits on the seat's clause, whether it was
    // dealt or picked. During the pick there is nothing to wait for — PickPhase
    // is the screen.
    dealReady: game?.phase === 'picking' || iAmSeat || !!seatCategory,
    pending: game?.pending ?? null,
    trail: game ? rules.trailFor(game, seatId) : [],
    // EVERY trail, not just the seat's — see the local hook for why. Public in
    // both, which is what makes handing the whole map to a screen safe: the
    // clauses are hidden and the evidence about them never was.
    trails: game?.trails ?? {},
    used: game ? rules.proposalsUsed(game, seatId) : 0,
    left: game ? rules.proposalsLeft(game, seatId) : 0,
    usedFor: (playerId) => (game ? rules.proposalsUsed(game, playerId) : 0),
    leftFor: (playerId) => (game ? rules.proposalsLeft(game, playerId) : 0),
    // The rotation, with departures marked — the one thing local play has no
    // equivalent of, and the reason this passes departedIds and that does not.
    order: (game ? rules.turnOrder(game, playerIds, departedIds) : []).map((row) => ({
      ...row, name: byId.get(row.playerId)?.name ?? 'Someone',
    })),
    lastPlayed: game?.lastPlayed ?? null,
    cap: game?.cap ?? 0,
    roundComplete: game ? rules.roundComplete(game, activeIds) : false,
    explain: game ? rules.explainRound(game, playerIds) : [],
    roundScores: game ? rules.finalScores(game, playerIds) : {},
    totalScores: state?.totalScores ?? {},
    // In round order; keyed by round, so it may come back as an object.
    roundLog: Object.keys(state?.roundLog ?? {})
      .sort((a, b) => Number(a) - Number(b))
      .map((k) => state.roundLog[k])
      .filter(Boolean),
    roundNumber: (game?.round ?? 0) + 1,
    totalRounds: settings?.rounds ?? 0,
    isFinalRound: (game?.round ?? 0) + 1 >= (settings?.rounds ?? 0),
    startGame,
    proposeCategory,
    approvePick,
    propose,
    declare,
    rule,
    canAskHint: rules.canAskHint(game, myPlayerId),
    askHint,
    cancelHint,
    giveHint,
    pass,
    abandonTurn,
    nextTurn,
    nextRound,
    finish,
    returnToLobby,
    // For AloneScreen. Nothing to show before a round has been scored.
    seeScores: Object.keys(state?.totalScores ?? {}).length ? finish : null,
  };
}
