import { useCallback, useEffect, useMemo, useRef } from 'react';
import { ref, runTransaction, set } from 'firebase/database';
import { getFirebaseDb } from '../../../shared/services/firebase';
import { useRoomCore } from '../../../shared/hooks/useRoomCore';
import { dealGame, dealtKeys } from '../deal';
import { dealtBoardIds, normalizeBoard, roomBoards } from '../boards';
import { readRecentDeals, rememberDealt } from '../../../shared/utils/recentDeals';
import * as rules from '../rules';

// Per-game, so a saved AniOut room cannot clobber another game's.
const ROOM_KEY = 'aniout_online_room';

const initialState = (localProfile) => ({
  view: 'lobby',
  hostId: localProfile.id,
  deal: null,
  game: null,
  players: [localProfile],
});

// Named fields only, for the reason rules.normalizeGame gives. The roster's
// lists are repaired too: RTDB drops a player's empty animeList, and the pool
// is computed from those copies.
const normalizeState = (val) => ({
  view: val.view,
  hostId: val.hostId ?? null,
  presence: val.presence ?? {},
  players: (val.players ?? []).map((p) => ({
    ...p,
    animeList: (p.animeList ?? []).map((a) => ({ ...a, characters: a.characters ?? [] })),
  })),
  deal: rules.normalizeDeal(val.deal),
  game: rules.normalizeGame(val.game),
  // Custom boards in the lobby (boards.js): whether the host's settings want
  // them, and each seat's published list. Every board is re-normalized, since
  // a guest's device wrote it.
  boardsWanted: val.boardsWanted === true,
  boards: Object.fromEntries(Object.entries(val.boards ?? {})
    .map(([pid, list]) => [pid, rules.listOf(list).map(normalizeBoard).filter(Boolean)])),
});

/**
 * The Firebase twin of useOutRound.
 *
 * **The answer and the picks are in state/, a stated concession** — AniQuiz's
 * and AniPeek's. Everyone looks at the same cards, so there is no device that
 * may hold the odd one and none that may not: secrets/ and assignments/ both
 * hide a value from SOME players, and this one is hidden from all of them until
 * the reveal. A pick is the same story — a secrets/ node would hide it from the
 * table, but the deal it is graded against already sits in state/, so a player
 * reading the database could read the answer itself. The screens never show
 * either before the reveal; that is the guarantee, the same one every other
 * game here gives about its own state/.
 *
 * Every handler acts as THIS device's seat and ignores the id OutRound passes
 * first, so a phone can only ever move for its own player.
 */
export function useOutRoom() {
  const core = useRoomCore({
    storageKey: ROOM_KEY,
    playersPath: 'players',
    initialState,
    normalizeState,
  });
  const {
    roomCode, myPlayerId, state, isHost, patchState, bestEffort, once, setSyncError,
    roster, rosterRef,
  } = core;

  const deal = state?.deal ?? null;
  const game = state?.game ?? null;

  // Transaction callbacks are created once per action and must not close over
  // a stale render's deal.
  const dealRef = useRef(deal);
  useEffect(() => { dealRef.current = deal; }, [deal]);

  // Every move is one transaction on state/game, normalized inside the
  // callback (it sees the raw stored value). An empty patch — a rule's guard
  // tripping, e.g. a second device pressing Next on a round that already moved —
  // aborts rather than rewriting the same value.
  const applyGame = useCallback((fn) => {
    const db = getFirebaseDb();
    return runTransaction(ref(db, `rooms/${roomCode}/state/game`), (raw) => {
      const g = rules.normalizeGame(raw);
      if (!g || !dealRef.current) return undefined;
      const { patch } = fn(g, dealRef.current);
      if (!patch || Object.keys(patch).length === 0) return undefined;
      return { ...g, ...patch };
    }).catch((e) => {
      setSyncError(e?.message || 'Couldn’t reach the room. Check your connection.');
    });
  }, [roomCode, setSyncError]);

  // The host deals from the players actually here, then publishes the deal and
  // the opening game in one patch, so no device ever sees a game with no deal.
  // The boards a deal would draw from right now: the host's own and every
  // seat's published list (boards.roomBoards). The lobby's trial deal and the
  // real one both read it, so they cannot disagree.
  //
  // Keyed on the text: state is a new object on every change in the room, and the
  // lobby deals a whole trial game whenever this one is new.
  const boardsText = JSON.stringify(state?.boards ?? {});
  const published = useMemo(() => JSON.parse(boardsText), [boardsText]);
  const tableBoards = useCallback((own = []) => roomBoards(
    own, myPlayerId, published, rosterRef.current.activeIds,
  ), [myPlayerId, published, rosterRef]);

  const startGame = useCallback(async (settings, pack, ownBoards = []) => {
    if (!isHost) return;
    const dealtIn = rosterRef.current.active;
    // Only the host deals, so only the host's device remembers what it dealt.
    const res = dealGame(dealtIn, settings, pack, Math.random, {
      recent: readRecentDeals('aniout'),
      boards: settings.customBoards === 'off' ? [] : tableBoards(ownBoards),
      recentBoards: readRecentDeals('aniout-boards'),
    });
    if (res.error) {
      setSyncError(res.error);
      return;
    }
    rememberDealt('aniout', dealtKeys(res.deal));
    const boardIds = dealtBoardIds(res.deal);
    if (boardIds.length) rememberDealt('aniout-boards', boardIds);
    const db = getFirebaseDb();
    await bestEffort(set(ref(db, `rooms/${roomCode}/open`), false));
    await patchState({
      deal: res.deal,
      game: rules.startGame(dealtIn.map((p) => p.id), res.deal),
      view: 'round',
      // The published lists have done their job; each lobby republishes on
      // its way back.
      boards: null,
    });
  }, [isHost, rosterRef, roomCode, patchState, bestEffort, setSyncError, tableBoards]);

  // --- Custom boards in the lobby ---
  //
  // The host's settings live on the host's device until Start, so a guest
  // cannot see whether boards are wanted. The host says so in one field,
  // `state/boardsWanted`, and each phone publishes its own boards to
  // `state/boards/{seat}` only while it is true (and clears them when it goes
  // false), so a room that never turns the setting on never holds anybody's
  // boards. The node is in state/ because the deal is: AniOut's stated
  // concession (CLAUDE.md) is that a room's answers are readable there anyway.
  const setBoardsWanted = useCallback((wanted) => {
    if (!isHost || Boolean(state?.boardsWanted) === Boolean(wanted)) return undefined;
    return bestEffort(patchState({ boardsWanted: Boolean(wanted) }));
  }, [isHost, state?.boardsWanted, bestEffort, patchState]);

  const publishBoards = useCallback((list) => {
    if (!roomCode || !myPlayerId) return undefined;
    const db = getFirebaseDb();
    return bestEffort(set(ref(db, `rooms/${roomCode}/state/boards/${myPlayerId}`), list?.length ? list : null));
  }, [roomCode, myPlayerId, bestEffort]);

  const returnToLobby = useCallback(async () => {
    const db = getFirebaseDb();
    await bestEffort(set(ref(db, `rooms/${roomCode}/open`), true));
    return patchState({ view: 'lobby', deal: null, game: null });
  }, [roomCode, patchState, bestEffort]);

  const me = myPlayerId;
  const pick = useCallback((_, choice) =>
    applyGame((g, d) => rules.submitPick(g, d, me, choice, rosterRef.current.activeIds)), [applyGame, me, rosterRef]);
  // The host's to press (HostNext); a second press's transaction aborts.
  const next = useCallback(() => (isHost
    ? applyGame((g) => rules.nextRound(g))
    : Promise.resolve()), [isHost, applyGame]);
  // Accept a typed reason at the reveal, as THIS seat — the rule refuses one's own.
  const accept = useCallback((ownerId, groupIndex = null) =>
    applyGame((g, d) => rules.acceptReason(g, d, ownerId, me, groupIndex)), [applyGame, me]);

  // --- Departure reconciliation ---
  //
  // useRoomCore has already moved the crown. What an absence breaks in THIS
  // game is the pick gate: the last player everyone was waiting on may be the
  // one who left. settleIfComplete answers that; any device may run it — a
  // transaction that aborts if somebody got there first.
  //
  // The one-shot key names the round and the phase, because the view stays
  // 'round' all game and useRoomCore only re-arms keys on a view change.
  const turnKey = game ? `${game.round}:${game.phase}` : '';
  useEffect(() => {
    if (!roomCode || !state || !myPlayerId || state.view !== 'round' || !game || !deal) return;
    const ids = roster.activeIds;

    if (roster.active.length < rules.ONLINE_MIN_PLAYERS && game.phase !== 'finished') {
      once('end', () => applyGame((g) => rules.endGame(g)));
      return;
    }
    if (game.phase === 'finished') {
      once('finished-results', () => patchState({ view: 'results' }));
      return;
    }
    const { patch } = rules.settleIfComplete(game, deal, ids);
    if (patch && Object.keys(patch).length) {
      once(`settle:${turnKey}:${ids.join(',')}`, () =>
        applyGame((g, d) => rules.settleIfComplete(g, d, rosterRef.current.activeIds)));
    }
  }, [roomCode, state, myPlayerId, game, deal, roster, turnKey, once, applyGame, patchState, rosterRef]);

  // The way out of a game everybody else has left (AloneScreen).
  const seeScores = useCallback(() => applyGame((g) => rules.endGame(g)), [applyGame]);

  return {
    ...core,
    seeScores,
    view: state?.view,
    deal,
    game,
    startGame, returnToLobby,
    pick, next, accept,
    boardsWanted: state?.boardsWanted === true,
    tableBoards, setBoardsWanted, publishBoards,
  };
}
