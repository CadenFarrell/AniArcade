import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { ref, onValue, get, set, update, runTransaction } from 'firebase/database';
import { getFirebaseDb } from '../../../shared/services/firebase';
import { useRoomCore } from '../../../shared/hooks/useRoomCore';
import { isLocked, lockPick, newPick, readBoard, roundStamp } from '../../../shared/utils/pickBoard';
import { notReady } from '../../../shared/utils/ready';
import { useRememberDealt } from '../../../shared/hooks/useRememberDealt';
import { characterNameKey } from '../../../shared/utils/character';
import * as rules from '../rules';

// Which room this device is in, so a refresh / accidental tab close drops the
// player straight back into the game instead of the join screen. Firebase
// persists the anonymous uid itself, so the membership rules still pass.
const ROOM_KEY = 'aniguess_online_room';

// The state/ subtree a fresh AniGuess room starts with.
const initialState = (localProfile) => ({
  view: 'setup',
  hostId: localProfile.id,
  gameSession: { players: [localProfile], settings: null },
  assignmentIndex: 0,
  currentPlayerIndex: 0,
  lockedPositions: [],
  peekedPlayers: [],
  questionLogs: {},
  turnCounts: {},
  roundNumber: 1,
  totalScores: {},
  // Every finished round's locks, keyed by round number, for the final
  // leaderboard's awards (rules.matchAwards).
  roundHistory: null,
  turnState: { pendingAction: null },
});

// Realtime Database doesn't store empty objects/arrays — a {} or [] written to
// a path simply doesn't exist on read-back. useRoomCore runs this at the single
// point state enters the hook, so every internal use (including passing straight
// into src/games/aniguess/rules.js) sees safe defaults rather than undefined.
const normalizeState = (val) => ({
  ...val,
  // Rooms created before the host role existed have no hostId node at all. Make
  // the absence explicit rather than undefined, so useRoomCore's fallback is the
  // single place that decides what "no crown" means — and so the migration
  // transaction has one value to CAS on.
  hostId: val.hostId ?? null,
  lockedPositions: val.lockedPositions ?? [],
  peekedPlayers: val.peekedPlayers ?? [],
  questionLogs: val.questionLogs ?? {},
  turnCounts: val.turnCounts ?? {},
  totalScores: val.totalScores ?? {},
  roundHistory: val.roundHistory ?? {},
  turnState: val.turnState ?? { pendingAction: null },
  lastOutcome: val.lastOutcome ?? null,
  // Same quirk: a room where nobody has written presence yet reads back with no
  // node at all.
  presence: val.presence ?? {},
  // Same quirk one level down: a player who joins with an empty list has no
  // animeList on read-back, and every consumer calls .reduce/.some on it
  // unguarded. Likewise a title with no characters.
  gameSession: val.gameSession && {
    ...val.gameSession,
    players: (val.gameSession.players ?? []).map((p) => ({
      ...p,
      animeList: (p.animeList ?? []).map((a) => ({
        ...a,
        characters: a.characters ?? [],
      })),
    })),
  },
});

// Mirrors useGameFlow.js's handler API, but persists via Firebase Realtime
// Database (update()/runTransaction()) instead of useState, and adds the
// multiplayer-only concepts (myPlayerId, isMyTurn/isMyAssignmentTurn, and the
// pendingAction redirect that keeps the guesser's own device from ever
// receiving their assigned character). Reuses the same pure src/games/aniguess/rules.js
// functions useGameFlow.js uses, so turn/scoring logic can't drift between
// local and online mode.
//
// The room lifecycle itself — codes, memberUids/claims/open, create/join, the
// state subscription, presence and host migration — lives in
// shared/hooks/useRoomCore.js and is shared with every other online game.
export function useRoom() {
  const core = useRoomCore({
    storageKey: ROOM_KEY,
    playersPath: 'gameSession/players',
    initialState,
    normalizeState,
  });
  const {
    roomCode, myPlayerId, state, isHost,
    patchState, viewLeft, guard, bestEffort, once, setSyncError,
    rosterRef, roster,
  } = core;

  // readAssignment runs inside effects that deliberately don't re-subscribe on
  // every state change, so it reads the stamp through a ref instead of a dep.
  // useRoom's effects flush before those of the component calling it, so this
  // is up to date by the time any readAssignment caller runs.
  const stamp = roundStamp(state?.matchId, state?.roundNumber ?? 1);
  const stampRef = useRef(stamp);
  useEffect(() => { stampRef.current = stamp; }, [stamp]);

  // During the assignment phase, non-assignee devices watch everyone's picks for
  // the current assignee, in the secret assignments/{playerId} slot that the
  // assignee's own device is denied (shared/utils/pickBoard.js).
  const assigneeId = state?.view === 'assignment'
    ? state?.gameSession?.players?.[state?.assignmentIndex]?.id ?? null
    : null;
  // As useGameFlow does, on every phone: any of them may roll the next game's.
  useRememberDealt('aniguess', state && state.view === rules.roundEndView(state.gameSession?.settings)
    ? state.lockedPositions.filter((l) => l.character?.name).map((l) => characterNameKey(l.character.name))
    : null, { extend: (state?.roundNumber ?? 1) > 1 });

  const [pickNode, setPickNode] = useState(null);
  useEffect(() => {
    if (!roomCode || !assigneeId || assigneeId === myPlayerId) return undefined;
    const unsub = onValue(
      ref(getFirebaseDb(), `rooms/${roomCode}/assignments/${assigneeId}`),
      (snap) => setPickNode(snap.val()),
      () => setPickNode(null),
    );
    return () => { unsub(); setPickNode(null); };
  }, [roomCode, assigneeId, myPlayerId]);

  // Everyone here but the assignee has to approve. A departure shrinks it, so a
  // closed tab cannot hold a pick open.
  const seats = state?.gameSession?.players;
  const { activeIds: hereIds } = roster;
  const seatIds = useMemo(() => (seats ?? []).map((p) => p.id), [seats]);
  const voterIds = useMemo(
    () => (assigneeId ? hereIds.filter((id) => id !== assigneeId) : []),
    [hereIds, assigneeId],
  );
  // The reveal waits for everyone reading it. Any one of them could close it
  // on the rest (Caden, 2026-12-26). Not HostNext: the host may be the assignee,
  // who sees no card. Named by round and seat, since a round has one per player.
  const revealKey = state?.view === 'reveal' ? `reveal:${state.roundNumber}:${state.assignmentIndex}` : null;
  const revealeeId = seats?.[state?.assignmentIndex]?.id;
  const readerIds = useMemo(
    () => (revealKey ? hereIds.filter((id) => id !== revealeeId) : []),
    [revealKey, hereIds, revealeeId],
  );
  const { ready, markReady } = core.handoff;
  const revealWaiting = useMemo(() => notReady(readerIds, ready, revealKey), [readerIds, ready, revealKey]);
  const markRevealReady = useCallback(() => markReady(revealKey), [markReady, revealKey]);

  const pickBoard = useMemo(
    () => readBoard(pickNode, { stamp, seatIds, voterIds }),
    [pickNode, stamp, seatIds, voterIds],
  );

  // The one secrecy-sensitive path: written by whoever assigns (never the
  // assignee), read by whoever needs it to render Reveal/resolve a guess
  // (also never the assignee — enforced server-side by database.rules.json).
  // Assignments are overwritten, not cleared, between rounds, so the forRound
  // stamp is what makes a stale pick unreadable rather than silently wrong.
  const readAssignment = useCallback(async (playerId) => {
    const db = getFirebaseDb();
    const snap = await get(ref(db, `rooms/${roomCode}/assignments/${playerId}`));
    const v = snap.val();
    if (!v || v.forRound !== stampRef.current) return null;
    return v.character ?? null;
  }, [roomCode]);

  const handleStartGame = useCallback((session) => {
    // Guarded so only the host can start, even though the UI already hides the
    // control from everyone else — two devices starting at once would each deal
    // a different character pool from their own view of who is still here.
    if (!isHost) return Promise.resolve();
    const initial = rules.startGame(session);
    const db = getFirebaseDb();
    // Close the room to newcomers in the same breath as starting.
    return bestEffort(set(ref(db, `rooms/${roomCode}/open`), false))
      .then(() => patchState({
        gameSession: initial.gameSession,
        assignmentIndex: initial.assignmentIndex,
        currentPlayerIndex: initial.currentPlayerIndex,
        lockedPositions: initial.lockedPositions,
        peekedPlayers: initial.peekedPlayers,
        questionLogs: initial.questionLogs,
        turnCounts: initial.turnCounts,
        roundNumber: initial.roundNumber,
        // Half of every assignment's stamp: rounds count from 1 again on a rematch.
        matchId: crypto.randomUUID(),
        totalScores: initial.totalScores,
        roundHistory: null,
        lastOutcome: null,
        view: 'assignment',
      }));
  }, [patchState, roomCode, bestEffort, isHost]);

  // From the final leaderboard back to the lobby, the table still seated. It
  // used to be "Play Again" = everyone leaves, which dissolved the room the
  // table wanted a rematch in. Host-only, like every other game's: the lobby
  // is where the host starts, and two devices resetting at once would race.
  // Only the match's own story is cleared — handleStartGame rebuilds every
  // round field from scratch anyway — so a guest still on the leaderboard
  // moves with the view rather than reading a half-reset table.
  const returnToLobby = useCallback(async () => {
    if (!isHost) return;
    const db = getFirebaseDb();
    await bestEffort(set(ref(db, `rooms/${roomCode}/open`), true));
    return patchState({
      view: 'setup', lastOutcome: null, roundHistory: null,
      turnState: { pendingAction: null },
    });
  }, [isHost, roomCode, patchState, bestEffort]);

  // The table picks together: every non-assignee has a pick and a vote of their
  // own, so this device never writes over anybody else's. Putting a pick up
  // approves it, in the same write, UNLESS this is the only voter: one approval
  // is then everybody's, and a random pick would lock before it could be looked at.
  const proposeCharacter = useCallback((character) => {
    if (!assigneeId) return Promise.resolve();
    const pick = newPick(character, stamp);
    return guard(update(ref(getFirebaseDb(), `rooms/${roomCode}/assignments/${assigneeId}`), {
      [`picks/${myPlayerId}`]: pick,
      ...(voterIds.length > 1 && { [`votes/${myPlayerId}`]: pick.id }),
    }));
  }, [assigneeId, roomCode, myPlayerId, stamp, voterIds, guard]);

  // This device's one approval: a pick's id, or null to take it back.
  const approvePick = useCallback((pickId) => {
    if (!assigneeId) return Promise.resolve();
    return guard(set(
      ref(getFirebaseDb(), `rooms/${roomCode}/assignments/${assigneeId}/votes/${myPlayerId}`), pickId,
    ));
  }, [assigneeId, roomCode, myPlayerId, guard]);

  // Once everyone approves one pick (OnlineGame watches for it): write it where
  // readAssignment looks, then move everyone to the reveal. Every device may run
  // it, and the first to commit decides which pick it was. False when it did not
  // lock, a vote having moved or the write failed, so the caller can try again.
  const lockInAssignment = useCallback(async () => {
    if (!assigneeId) return false;
    const db = getFirebaseDb();
    try {
      const res = await runTransaction(
        ref(db, `rooms/${roomCode}/assignments/${assigneeId}`),
        (node) => lockPick(node, { stamp, seatIds, voterIds, field: 'character' }),
      );
      if (!isLocked(res.snapshot.val(), stamp)) return false;
      // Only from the assignment screen: a slow device must not pull the table back.
      await runTransaction(ref(db, `rooms/${roomCode}/state/view`), (cur) => (
        cur === 'assignment' || cur == null ? 'reveal' : undefined
      ));
      return true;
    } catch (e) {
      setSyncError(e?.message || 'Couldn’t reach the room. Check your connection.');
      return false;
    }
  }, [assigneeId, roomCode, stamp, seatIds, voterIds, setSyncError]);

  const handleRevealDone = useCallback(() => {
    const { patch, next } = rules.revealDone(state, rosterRef.current.departedIds);
    return patchState({ ...patch, view: next });
  }, [state, patchState, rosterRef]);

  // Unlike local play — where the whole table watches one screen — a remote
  // guesser's turn ends the moment they ask or guess, so the result would
  // scroll past unseen. lastOutcome is the shared "here's what just happened"
  // line every device shows until the next action replaces it.
  const outcomeFor = useCallback((logEntry) => {
    const player = state.gameSession.players[state.currentPlayerIndex];
    return {
      // Whose action it was, so their device alone sounds the result (the
      // yes/no to THEIR question, THEIR wrong guess) — see OnlineGame.
      playerId: player.id,
      name: player.name,
      kind: logEntry.type,
      text: logEntry.text,
      answer: logEntry.answer ?? null,
      // Which log line this was, so a mis-tapped answer can be corrected.
      entryId: logEntry.id ?? null,
      correct: logEntry.correct ?? null,
      at: Date.now(),
    };
  }, [state]);

  // The turn rotation skips anyone who has left — nobody can act on their
  // behalf, so landing on them would stall the room.
  //
  // `character` is the guesser's, passed by the answering device that read it
  // (never the guesser's own, which cannot): a lock carries it so the solve
  // screen can show who they were. A turn that was the last of the final
  // chances (rules.turnsLeft) locks them out and goes to that screen.
  const afterTurn = useCallback((result, logEntry) => (
    result.next === 'correctGuess'
      ? patchState({ ...result.patch, lastOutcome: null, view: 'correctGuess' })
      : patchState({ ...result.patch, lastOutcome: outcomeFor(logEntry) })
  ), [patchState, outcomeFor]);

  const handleTurnComplete = useCallback((logEntry, character = null) => (
    afterTurn(rules.turnComplete(state, logEntry, rosterRef.current.departedIds, character), logEntry)
  ), [state, afterTurn, rosterRef]);

  const handleCorrectGuess = useCallback((logEntry, character = null) => {
    const { patch } = rules.correctGuess(state, logEntry, rosterRef.current.departedIds, character);
    // The celebration screen says everything — no banner needed after it.
    return patchState({ ...patch, lastOutcome: null, view: 'correctGuess' });
  }, [state, patchState, rosterRef]);

  const handleWrongGuess = useCallback((logEntry, character = null) => (
    afterTurn(rules.wrongGuess(state, logEntry, rosterRef.current.departedIds, character), logEntry)
  ), [state, afterTurn, rosterRef]);

  // The guesser gave up. Resolved by an answering device, like a guess, so the
  // lock can carry the character the guesser's own device cannot read.
  const handleGiveUp = useCallback((character = null) => {
    const { patch, next } = rules.giveUp(state, rosterRef.current.departedIds, character);
    if (!next) return Promise.resolve();
    return patchState({ ...patch, lastOutcome: null, view: next });
  }, [state, patchState, rosterRef]);

  // Two different things want to fold lockedPositions into totalScores: a round
  // ending normally (finishRound) and a room emptying out mid-round (the
  // endSession hatch). Either can get there first, every device renders the
  // Continue button that triggers the former, and applyRoundScores is not
  // idempotent — so they have to be mutually exclusive, not merely ordered.
  //
  // Whoever commits this transaction owns the banking for that round; everyone
  // else skips it. Keyed by round number rather than a boolean so the next
  // round re-arms itself and nothing ever has to clear the marker.
  // Deliberately does NOT swallow a failed transaction: "somebody else is
  // banking this round" and "the write didn't happen" need different responses
  // from the callers, and conflating them silently loses a round's points.
  const claimRoundBanking = useCallback(async (roundNumber) => {
    if (roundNumber == null) return false;
    const db = getFirebaseDb();
    const res = await runTransaction(ref(db, `rooms/${roomCode}/state/bankedRound`), (cur) =>
      (cur === roundNumber ? undefined : roundNumber)
    );
    return res.committed;
  }, [roomCode]);

  const finishRound = useCallback((locked) => {
    // Guarding the whole sequence, not each write: if the claim throws we must
    // not move the room on, or the round would end with its points unbanked and
    // no way back to re-apply them.
    return guard((async () => {
      // Bank before moving the room on. Taking the claim first means a room
      // that empties out in this exact instant still lands on the right totals
      // — endSession finds the claim gone and leaves them alone.
      if (await claimRoundBanking(state.roundNumber)) {
        await patchState({
          totalScores: rules.applyRoundScores(state.totalScores, locked),
          // The round's story rides the same claimed write as its points.
          [`roundHistory/${state.roundNumber}`]: locked,
        });
      } else if (await viewLeft(state.view)) {
        return; // the winner moves the room on, after the totals
      }
      // Never drag the room back off the leaderboard: endSession may have ended
      // the session while we were banking, and once it has, its view wins. The
      // plain patch this replaced would have overwritten it and stranded
      // everyone on the round-end screen of a session that was already over.
      const db = getFirebaseDb();
      await runTransaction(ref(db, `rooms/${roomCode}/state/view`), (cur) =>
        (cur === 'leaderboard' ? undefined : rules.roundEndView(state.gameSession?.settings))
      );
    })());
  }, [state, patchState, roomCode, guard, claimRoundBanking, viewLeft]);

  const handlePeek = useCallback(() => {
    const player = state.gameSession.players[state.currentPlayerIndex];
    return patchState({ peekedPlayers: [...state.peekedPlayers, player.id] });
  }, [state, patchState]);

  // Host-only, and self-guarded for the same reason as handleStartGame: two
  // devices dealing a new round at once would each compute a different starting
  // index from their own view of who is still here, and the later write would
  // silently win.
  const handleNewRound = useCallback(() => {
    if (!isHost) return Promise.resolve();
    const { patch, next } = rules.newRound(state, rosterRef.current.departedIds);
    return patchState({ ...patch, lastOutcome: null, view: next });
  }, [state, patchState, isHost, rosterRef]);

  // Host-only: ending the session is irreversible for everyone in the room.
  const handleEndSession = useCallback(() => {
    if (!isHost) return Promise.resolve();
    return patchState({ view: 'leaderboard' });
  }, [patchState, isHost]);

  // The guesser's device only ever writes raw text here — it never reads its
  // own assignment. Any other device resolves it (see resolvePendingAction).
  const submitPendingAction = useCallback((kind, text) => {
    const askedBy = state.gameSession.players[state.currentPlayerIndex].id;
    return patchState({
      turnState: { pendingAction: { id: crypto.randomUUID(), kind, text, askedBy, resolved: false } },
    });
  }, [state, patchState]);

  // Transaction-guarded so two answering devices can't both resolve the same
  // pending question/guess. Returns the pendingAction that was claimed, or
  // null if someone else already resolved it first (or the write failed).
  const resolvePendingAction = useCallback(async () => {
    const db = getFirebaseDb();
    const pendingRef = ref(db, `rooms/${roomCode}/state/turnState/pendingAction`);
    try {
      const result = await runTransaction(pendingRef, (current) => {
        if (!current || current.resolved) return; // abort
        return { ...current, resolved: true };
      });
      if (!result.committed) return null;
      return result.snapshot.val();
    } catch (e) {
      setSyncError(e?.message || 'Couldn’t reach the room. Check your connection.');
      return null;
    }
  }, [roomCode, setSyncError]);

  // "Not sure": this device's player does not know. A transaction on the whole
  // node, not a write to unsure/{me}: a press that lands just after the question
  // was answered would otherwise leave a stub pendingAction with nothing in it
  // but `unsure`, and the next asker would wait on it forever.
  const markUnsure = useCallback((questionId) => guard(runTransaction(
    ref(getFirebaseDb(), `rooms/${roomCode}/state/turnState/pendingAction`),
    (current) => {
      if (!current || current.resolved || current.id !== questionId) return; // abort
      return { ...current, unsure: { ...current.unsure, [myPlayerId]: true } };
    },
  )), [roomCode, myPlayerId, guard]);

  // Nobody knew: the question goes away and the same player asks again. No
  // rules.turnComplete, so the turn is neither counted nor passed.
  const dropUnsureQuestion = useCallback(async () => {
    const claimed = await resolvePendingAction();
    if (!claimed) return;
    await patchState({
      turnState: { pendingAction: null },
      lastOutcome: outcomeFor({ type: 'unsure', text: claimed.text }),
    });
  }, [resolvePendingAction, patchState, outcomeFor]);

  // Somebody tapped Yes for No. Puts the asker's log right, then the banner
  // every device shows; `at` is new, so the asker's phone sounds the answer it
  // should have had. The banner is a transaction because the next result may
  // have replaced it, and a correction must not bring the old one back.
  const fixAnswer = useCallback((answer) => {
    const { playerId, entryId } = state?.lastOutcome ?? {};
    if (!playerId || !entryId) return Promise.resolve();
    const base = `rooms/${roomCode}/state`;
    const db = getFirebaseDb();
    return guard((async () => {
      await runTransaction(ref(db, `${base}/questionLogs/${playerId}`),
        (log) => (log ? rules.correctAnswer(log, entryId, answer) : log));
      await runTransaction(ref(db, `${base}/lastOutcome`), (cur) => {
        if (!cur) return cur;
        if (cur.entryId !== entryId || cur.answer === answer) return undefined; // abort
        return { ...cur, answer, corrected: true, at: Date.now() };
      });
    })());
  }, [state?.lastOutcome, roomCode, guard]);

  const clearPendingAction = useCallback(() => {
    return patchState({ turnState: { pendingAction: null } });
  }, [patchState]);

  const currentGuesser = state?.gameSession?.players?.[state.currentPlayerIndex];
  const assignmentPlayer = state?.gameSession?.players?.[state.assignmentIndex];
  const hasPeeked = state?.peekedPlayers?.includes(currentGuesser?.id) ?? false;
  const lastLocked = state?.lockedPositions?.[state.lockedPositions.length - 1];
  const isMyAssignmentTurn = myPlayerId != null && assignmentPlayer?.id === myPlayerId;
  const isMyTurn = myPlayerId != null && currentGuesser?.id === myPlayerId;

  // --- Departure reconciliation ----------------------------------------------
  //
  // useRoomCore has already moved the crown if the host went; what's left is the
  // AniGuess-specific half — which of *this game's* phases a departure can wedge.
  const stateRef = useRef(state);
  useEffect(() => { stateRef.current = state; }, [state]);

  // Fewer than two players left is no longer a game. Ends the session on the
  // leaderboard, banking the in-progress round so the standings reflect where
  // it actually got to. claimRoundBanking is what stops the points being
  // applied twice — by a second device running this, or by a finishRound racing
  // it from the other direction.
  const endSession = useCallback(async () => {
    const snapshot = stateRef.current;
    const locked = snapshot?.lockedPositions ?? [];

    // Bank BEFORE flipping the view, so a failed claim can re-arm and retry
    // from a clean slate — once the room reads 'leaderboard' the transaction
    // below aborts forever, and a retry could never bank the round at all.
    //
    // Claiming rather than assuming this round is unbanked: a room sitting on
    // the round-end screen has already had its points applied by finishRound,
    // and host-gated round ends made that the common case, since the room now
    // waits there for the host rather than for whoever clicks first. Losing the
    // claim means someone else has it covered, so leave the totals alone.
    let claimed = false;
    try {
      claimed = locked.length > 0 && await claimRoundBanking(snapshot?.roundNumber);
    } catch {
      return false; // transient — the view is untouched, so a retry is clean
    }
    if (claimed) {
      await patchState({
        totalScores: rules.applyRoundScores(snapshot.totalScores ?? {}, locked),
        [`roundHistory/${snapshot.roundNumber}`]: locked,
        lockedPositions: [],
      });
    }

    const db = getFirebaseDb();
    const res = await runTransaction(ref(db, `rooms/${roomCode}/state/view`), (cur) =>
      (cur === 'leaderboard' ? undefined : 'leaderboard')
    ).catch(() => null);
    if (!res) return false; // transient failure — try again on a later render
    return true;
  }, [roomCode, patchState, claimRoundBanking]);

  useEffect(() => {
    if (!roomCode || !state || !myPlayerId) return;
    const { activeIds, departedIds } = roster;
    const active = roster.active;
    const view = state.view;

    if (!view || view === 'setup' || view === 'leaderboard') return;

    if (active.length < 2) {
      once(`end:${view}`, () => endSession());
      return;
    }

    // Choosing a character for someone who isn't there to guess it is wasted
    // effort, and the assignee's own device is the only one that can move the
    // reveal along on their behalf.
    if (view === 'assignment' || view === 'reveal') {
      const assignee = state.gameSession?.players?.[state.assignmentIndex];
      if (assignee && departedIds.includes(assignee.id)) {
        once(`assign:${state.roundNumber}:${state.assignmentIndex}`, () => {
          const { patch, next } = rules.skipDepartedAssignment(state, departedIds);
          if (!next) return;
          return patchState({ ...patch, view: next });
        });
      }
      return;
    }

    if (view === 'game') {
      // Only the guesser's own device can ask or guess, so their turn has to
      // pass on without them.
      const guesser = state.gameSession?.players?.[state.currentPlayerIndex];
      if (guesser && departedIds.includes(guesser.id)) {
        once(`turn:${state.roundNumber}:${state.currentPlayerIndex}:${activeIds.join(',')}`, () => {
          const { patch } = rules.skipDepartedTurn(state, departedIds);
          if (!Object.keys(patch).length) return;
          return patchState(patch);
        });
        return;
      }

      // A question left hanging by someone who has since gone can never be
      // answered to them; clear it so the room isn't stuck on "waiting".
      const pending = state.turnState?.pendingAction;
      if (pending && !pending.resolved && departedIds.includes(pending.askedBy)) {
        once(`pending:${state.roundNumber}:${pending.askedBy}:${pending.text}`,
          () => clearPendingAction());
        return;
      }

      // Here rather than on the button, because the last answerer who might
      // have known can also leave. The asker's device stays out of it, as it
      // does for every answer.
      if (pending?.askedBy !== myPlayerId && rules.everyoneUnsure(pending, activeIds)) {
        once(`unsure:${pending.id}`, () => dropUnsureQuestion());
      }
    }
  }, [
    roomCode, state, myPlayerId, roster,
    once, patchState, clearPendingAction, dropUnsureQuestion, endSession,
  ]);

  // One device moves the reveal on: the first reader still here. If they go, the
  // next one is first.
  useEffect(() => {
    if (!revealKey || !readerIds.length || revealWaiting.length || readerIds[0] !== myPlayerId) return;
    once(revealKey, handleRevealDone);
  }, [revealKey, readerIds, revealWaiting, myPlayerId, once, handleRevealDone]);

  return {
    uid: core.uid, roomCode, myPlayerId,
    error: core.error, syncError: core.syncError,
    dismissError: core.dismissError, dismissSyncError: core.dismissSyncError,
    createRoom: core.createRoom, joinRoom: core.joinRoom, leaveRoom: core.leaveRoom,
    // Next game, same table: shared/utils/handoff.js.
    handoff: core.handoff,
    // The host's settings, for a guest's lobby: hooks/useLobbySettings.js.
    lobbySettings: core.lobbySettings,
    updateMyProfile: core.updateMyProfile, setView: core.setView,
    view: state?.view,
    hostId: core.hostId, isHost, hostName: core.hostName,
    gameSession: state?.gameSession,
    assignmentIndex: state?.assignmentIndex,
    currentPlayerIndex: state?.currentPlayerIndex,
    lockedPositions: state?.lockedPositions ?? [],
    peekedPlayers: state?.peekedPlayers ?? [],
    questionLogs: state?.questionLogs ?? {},
    turnCounts: state?.turnCounts ?? {},
    roundNumber: state?.roundNumber,
    totalScores: state?.totalScores ?? {},
    // In round order. Each round's locks may come back index-keyed (RTDB).
    roundHistory: Object.keys(state?.roundHistory ?? {})
      .sort((a, b) => Number(a) - Number(b))
      .map((k) => Object.values(state.roundHistory[k] ?? {})),
    // Final chances for the last player still guessing (rules.turnsLeft).
    turnsLeft: state?.gameSession?.players ? rules.turnsLeft(state, core.departedIds) : null,
    pendingAction: state?.turnState?.pendingAction ?? null,
    lastOutcome: state?.lastOutcome ?? null,
    pickBoard, voterIds, revealWaiting, markRevealReady,
    currentGuesser, assignmentPlayer, hasPeeked, lastLocked,
    isMyAssignmentTurn, isMyTurn,
    // The roster minus anyone who left or timed out. Components should count
    // these, not gameSession.players, for anything the room has to wait on.
    activePlayers: core.activePlayers,
    activeIds: core.activeIds,
    departedIds: core.departedIds,
    playerStatuses: core.playerStatuses,
    alone: core.alone,
    seeScores: endSession,
    dropping: core.dropping,
    graceMs: core.graceMs,
    handleStartGame, proposeCharacter, lockInAssignment, approvePick, handleRevealDone,
    handleTurnComplete, handleCorrectGuess, handleWrongGuess, handleGiveUp,
    finishRound, handlePeek, handleNewRound, handleEndSession, returnToLobby,
    submitPendingAction, resolvePendingAction, clearPendingAction, markUnsure, fixAnswer,
    readAssignment,
  };
}
