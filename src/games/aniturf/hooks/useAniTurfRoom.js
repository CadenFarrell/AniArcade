import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ref, onValue, set, runTransaction } from 'firebase/database';
import { getFirebaseDb } from '../../../shared/services/firebase';
import { useRoomCore } from '../../../shared/hooks/useRoomCore';
import { drawBoard } from '../utils/board';
import { readRecentDeals, rememberDealt } from '../../../shared/utils/recentDeals';
import * as rules from '../rules';

const ROOM_KEY = 'aniturf_online_room';

const initialState = (localProfile) => ({
  view: 'lobby',
  hostId: localProfile.id,
  settings: null,
  game: null,
  totalScores: {},
  // Stamps every key written into secrets/, so last game's key — still sitting
  // there, never cleared — cannot pass for this game's.
  roundNumber: 0,
  // The lobby's team choices: `teams/{playerId}` is the side a player picked
  // (anyone may set their own; the host may move anyone), `givers/{team}` the
  // crown the host handed out. Both are only preferences until Start, which
  // settles them with rules.splitTeams / resolveGivers against who is here.
  lobby: { teams: {}, givers: {} },
  players: [localProfile],
});

const normalizeState = (val) => {
  const players = (val.players ?? []).map((p) => ({
    ...p,
    animeList: (p.animeList ?? []).map((a) => ({ ...a, characters: a.characters ?? [] })),
  }));
  return {
    view: val.view,
    hostId: val.hostId ?? null,
    settings: val.settings ?? null,
    presence: val.presence ?? {},
    totalScores: val.totalScores ?? {},
    roundNumber: val.roundNumber ?? 0,
    lobby: { teams: val.lobby?.teams ?? {}, givers: val.lobby?.givers ?? {} },
    players,
    game: rules.normalizeGame(val.game),
  };
};

// How long before a write or a listener that failed is tried again.
const RETRY_MS = 500;

// The Firebase-backed twin of useAniTurfRound. Same rules; the room lifecycle
// is shared/hooks/useRoomCore.js.
//
// The one secret is the key: whose each character is. Exactly TWO people may see
// it, the clue-givers, and everyone else — their own guessers included — must
// not. So, asking "who must not see it": everybody but the owner of the node,
// which is secrets/ (owner-read), one copy in each clue-giver's, never
// assignments/ (everyone-but-owner) and never state/.
//
// And only a clue-giver ever deals it. AniFake's host computes every card and
// so, for an instant, holds the answer; here the first team's clue-giver's OWN
// device makes the key, and a guesser's device — the host's included — never
// holds it, not even in passing.
//
//   1. The first team's clue-giver deals the key into their own node.
//   2. Whoever holds the key copies it into the other clue-giver's node until
//      that device says it has it (state/game/hasKey).
//   3. Clues open once both do (rules.confirmKey).
//
// Step 2 is also how a clue-giver who leaves is replaced: the next one gets the
// same key from the one still here. Only when both copies are gone is a new key
// dealt, under a new keyNo, agreeing with everything already on the board.
//
// A guess is answered by the guessing team's clue-giver's device: a guesser
// asks (state/game/pending), one at a time, and that device resolves it.
export function useAniTurfRoom() {
  const core = useRoomCore({
    storageKey: ROOM_KEY,
    playersPath: 'players',
    initialState,
    normalizeState,
  });
  const {
    roomCode, myPlayerId, state, isHost, players,
    patchState, viewLeft, bestEffort, once, setSyncError, rosterRef, roster,
  } = core;

  const game = state?.game ?? null;
  const roundNumber = state?.roundNumber ?? 0;

  // --- my key ----------------------------------------------------------------
  //
  // secrets/ is a sibling of state/, so useRoomCore's subscription never sees
  // it. `loaded` matters more here than in AniFake: this device WRITES a key
  // when it finds none, and acting on the empty value before the first snapshot
  // arrives would deal a second key over the real one on every refresh.
  // A refused listener is dead for good, so it is opened again: left alone it
  // would never show this device its own key, and counting the refusal as "no
  // key" would deal over a real one.
  const [secret, setSecret] = useState({ loaded: false, value: null });
  const [listenTry, setListenTry] = useState(0);
  useEffect(() => {
    if (!roomCode || !myPlayerId) return undefined;
    const db = getFirebaseDb();
    let timer = null;
    const unsub = onValue(
      ref(db, `rooms/${roomCode}/secrets/${myPlayerId}`),
      (snap) => setSecret({ loaded: true, value: snap.val() ?? null }),
      () => { timer = setTimeout(() => setListenTry((n) => n + 1), RETRY_MS); },
    );
    return () => { clearTimeout(timer); unsub(); setSecret({ loaded: false, value: null }); };
  }, [roomCode, myPlayerId, listenTry]);

  const myTeam = game ? rules.teamOf(game, myPlayerId) : null;
  const amGiver = Boolean(myTeam) && game?.clueGivers?.[myTeam] === myPlayerId;
  // A key from an earlier game, or from before both clue-givers were lost, is
  // still sitting in secrets/; the stamps are what make it invisible rather
  // than wrong.
  const raw = secret.value;
  const keyNo = game?.keyNo ?? null;
  const key = useMemo(() => (
    amGiver && raw && raw.forRound === roundNumber && raw.keyNo === keyNo ? rules.normalizeKey(raw) : null
  ), [amGiver, raw, roundNumber, keyNo]);

  // --- writes ----------------------------------------------------------------

  // Every change to the game is one transaction on state/game, so two devices
  // acting at once cannot lose each other's write. Returns false on a failed
  // write so a `once` re-arms — the same contract as AniFake's applyGame.
  const applyGame = useCallback((fn) => {
    const db = getFirebaseDb();
    return runTransaction(ref(db, `rooms/${roomCode}/state/game`), (stored) => {
      const current = rules.normalizeGame(stored);
      if (!current) return undefined;
      const { patch } = fn(current);
      if (!patch || Object.keys(patch).length === 0) return undefined;
      return { ...current, ...patch };
    }).catch((e) => {
      setSyncError(e?.message || 'Couldn’t reach the room. Check your connection.');
      return false;
    });
  }, [roomCode, setSyncError]);

  // `once`, for a step the room cannot go on without. A transaction can end
  // without committing and without an error (it ran against a game another
  // write was just replacing), and `once` alone would call that done. It also
  // only re-arms: nothing runs the effect again until the room changes, which
  // it never will if everybody is waiting on this step. So a write that did not
  // land re-runs the effects, whose own conditions say if it is still needed.
  const [retry, setRetry] = useState(0);
  const untilDone = useCallback((name, run) => once(name, async () => {
    const result = await Promise.resolve().then(run).catch(() => false);
    const landed = result === true || result?.committed === true;
    if (!landed) setTimeout(() => setRetry((n) => n + 1), RETRY_MS);
    return landed;
  }), [once]);

  const chooseTeam = useCallback((playerId, team) => (
    patchState({ [`lobby/teams/${playerId}`]: team })
  ), [patchState]);

  const setGiver = useCallback((team, playerId) => (
    isHost ? patchState({ [`lobby/givers/${team}`]: playerId }) : Promise.resolve()
  ), [isHost, patchState]);

  // Start takes two round trips, and the button is still there meanwhile, so a
  // double tap used to deal twice. The second deal replaced the first with
  // nobody marked as having the key, while the clue-givers' one-shots said they
  // had already answered, and the whole room froze on "Dealing the board…". So:
  // one start at a time, none once the game is up (a tap can come from a screen
  // that has not caught up), and a keyNo no other deal has, which every one-shot
  // below is keyed on.
  const starting = useRef(false);
  const viewRef = useRef(null);
  useEffect(() => { viewRef.current = state?.view ?? null; }, [state?.view]);
  const startGame = useCallback(async (settings) => {
    if (!isHost || starting.current || viewRef.current === 'play') return;
    // Seated from the players actually here, in join order.
    const here = rosterRef.current.active;
    const ids = here.map((p) => p.id);
    const teams = rules.splitTeams(ids, state?.lobby?.teams);
    const ready = rules.teamsReady(teams);
    if (!ready.ok) { setSyncError(ready.reason); return; }
    // Only the host deals, so only the host's device remembers the board.
    const { board, enough, available } = drawBoard(here, {
      sharedOnly: settings.sharedOnly, showsOff: settings.showsOff ?? [], recent: readRecentDeals('aniturf'),
    });
    if (!enough) {
      setSyncError(`Only ${available} characters to draw from. The board needs ${rules.CELLS}.`);
      return;
    }
    rememberDealt('aniturf', board.map((c) => c.id));
    const nextRound = roundNumber + 1;
    const db = getFirebaseDb();
    starting.current = true;
    await bestEffort(set(ref(db, `rooms/${roomCode}/open`), false));
    await patchState({
      settings,
      roundNumber: nextRound,
      game: rules.startGame({
        board,
        teams,
        clueGivers: rules.resolveGivers(teams, state?.lobby?.givers),
        startTeam: rules.pickStartTeam(),
        toFind: settings.toFind,
        rivals: settings.rivals,
        round: nextRound,
        keyNo: 1 + Math.floor(Math.random() * 1e9),
      }),
      view: 'play',
    }).finally(() => { starting.current = false; });
  }, [isHost, rosterRef, state, roundNumber, roomCode, patchState, bestEffort, setSyncError]);

  const giveClue = useCallback((word, number) => (
    applyGame((g) => (g.clueGivers[myTeam] === myPlayerId
      ? rules.giveClue(g, myTeam, word, number, myPlayerId)
      : { patch: {} }))
  ), [applyGame, myTeam, myPlayerId]);

  const requestClaim = useCallback((cell) => (
    // Refused for a clue-giver, past or present: they have seen the key.
    applyGame((g) => rules.requestClaim(g, myTeam, cell, myPlayerId))
  ), [applyGame, myTeam, myPlayerId]);

  const stop = useCallback(() => applyGame((g) => rules.stopGuessing(g, myTeam, myPlayerId)), [applyGame, myTeam, myPlayerId]);

  // Banks the game exactly once (the bankedAt claim, as in AniFake), then
  // shows the results. The host's to press (HostNext).
  const finishGame = useCallback(async () => {
    const snapshot = state?.game;
    if (!isHost || !snapshot || snapshot.phase !== 'over') return false;
    const db = getFirebaseDb();
    const claim = await runTransaction(ref(db, `rooms/${roomCode}/state/bankedAt`), (cur) => (
      cur === roundNumber ? undefined : roundNumber
    )).catch(() => null);
    if (!claim) return false;
    if (claim.committed) {
      await patchState({ totalScores: rules.applyWin(state.totalScores ?? {}, snapshot) });
    } else if (await viewLeft(state.view)) {
      return true; // the winner shows the results, after the totals
    }
    await runTransaction(ref(db, `rooms/${roomCode}/state/view`), (cur) => (cur === 'results' ? undefined : 'results'))
      .catch(() => {});
    return true;
  }, [isHost, state, roomCode, roundNumber, patchState, viewLeft]);

  // Back to the lobby with the same sides, the crown moved on one seat in each
  // team, and the room open again for anyone new.
  const returnToLobby = useCallback(async () => {
    const db = getFirebaseDb();
    await bestEffort(set(ref(db, `rooms/${roomCode}/open`), true));
    const patch = { view: 'lobby', game: null };
    if (game) {
      const givers = rules.rotateGivers(game.teams, game.clueGivers);
      for (const team of rules.TEAMS) if (givers[team]) patch[`lobby/givers/${team}`] = givers[team];
      for (const team of rules.TEAMS) for (const id of game.teams[team]) patch[`lobby/teams/${id}`] = team;
    }
    return patchState(patch);
  }, [roomCode, game, patchState, bestEffort]);

  // --- my clue-giver duties --------------------------------------------------
  //
  // Everything this device answers for, because it holds the key. Each is a
  // one-shot keyed on what it is once PER — the deal on the key number, a guess
  // on its sequence number — since the view stays 'play' for the whole game and
  // useRoomCore only re-arms one-shots on a view change.
  useEffect(() => {
    if (!roomCode || !game || !amGiver) return;
    // Game over: the key is a secret no more, and the results show it. Only a
    // clue-giver can publish it — nobody else can read it — so either one does.
    if (game.phase === 'over') {
      if (key && !game.reveal) untilDone(`reveal:${roundNumber}:${game.keyNo}`, () => applyGame((g) => rules.publishKey(g, key)));
      return;
    }
    if (state?.view !== 'play') return;
    const writeKey = (playerId, k) => set(ref(getFirebaseDb(), `rooms/${roomCode}/secrets/${playerId}`), {
      forRound: roundNumber, keyNo: game.keyNo, red: k.red, blue: k.blue, rival: k.rival,
    }).then(() => true).catch(() => false);

    // 1. No key anywhere, and it is my team's to deal.
    if (!key) {
      if (secret.loaded && rules.dealingTeam(game) === myTeam) {
        untilDone(`deal:${roundNumber}:${game.keyNo}:${myPlayerId}`, () => writeKey(myPlayerId, rules.dealKey(game)));
      }
      return;
    }

    // 3. I have it: say so.
    if (!game.hasKey[myTeam]) {
      untilDone(`have:${roundNumber}:${game.keyNo}:${myPlayerId}`, () => applyGame((g) => (
        g.clueGivers[myTeam] === myPlayerId ? rules.confirmKey(g, myTeam, game.keyNo) : { patch: {} }
      )));
    }
    // 2. The other clue-giver does not: hand them mine. Only once mine is the
    // confirmed one, so a key the room has moved past is never passed on.
    const them = rules.other(myTeam);
    const theirGiver = game.clueGivers[them];
    if (game.hasKey[myTeam] && !game.hasKey[them] && theirGiver) {
      untilDone(`copy:${roundNumber}:${game.keyNo}:${theirGiver}`, () => writeKey(theirGiver, key));
    }

    // My team's guess: whose character is it?
    const p = game.pending;
    if (game.phase === 'guess' && p && p.team === myTeam) {
      const owner = rules.ownerOf(key, p.cell);
      untilDone(`guess:${roundNumber}:${game.keyNo}:${p.seq}`, () => applyGame((g) => (
        g.pending?.seq === p.seq ? rules.resolveClaim(g, { cell: p.cell, owner, by: p.by }) : { patch: {} }
      )));
    }
  }, [roomCode, game, amGiver, myTeam, key, secret.loaded, state?.view, roundNumber, myPlayerId, untilDone, applyGame, retry]);

  // --- departures ------------------------------------------------------------
  //
  // useRoomCore has already moved the host's crown. What is left is the two
  // roles a game cannot do without: each team's clue-giver (the only device
  // that can answer its guesses) and at least one guesser. Any device may run
  // these; each is a transaction that re-checks inside, so racing devices
  // agree.
  useEffect(() => {
    if (!roomCode || !game || state?.view !== 'play' || game.phase === 'over') return;
    const { activeIds, departedIds } = roster;
    if (!activeIds.length) return;
    for (const team of rules.TEAMS) {
      const giver = game.clueGivers[team];
      if (giver && departedIds.includes(giver)) {
        untilDone(`migrate:${team}:${giver}:${game.log.length}`, () => applyGame((g) => (
          g.clueGivers[team] === giver ? rules.promoteGiver(g, team, activeIds) : { patch: {} }
        )));
      } else if (!rules.guessersLeft(game, team, activeIds).length) {
        untilDone(`forfeit:${team}:${activeIds.join(',')}`, () => applyGame((g) => (
          rules.guessersLeft(g, team, activeIds).length ? { patch: {} } : rules.forfeit(g, team)
        )));
      }
    }
  }, [roomCode, game, state?.view, roster, untilDone, applyGame, retry]);

  const byId = new Map(players.map((p) => [p.id, p]));
  // The table in team order, Red then Blue — the order the strips and results
  // seat them in, so a face sits in the same place on every screen.
  const seated = game
    ? [...game.teams.red, ...game.teams.blue].map((id) => byId.get(id)).filter(Boolean)
    : players;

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
    players,
    seatedPlayers: seated,
    lobby: state?.lobby ?? { teams: {}, givers: {} },
    settings: state?.settings ?? null,
    totalScores: state?.totalScores ?? {},
    game,
    myTeam,
    amGiver,
    key,
    activePlayers: core.activePlayers,
    activeIds: core.activeIds,
    departedIds: core.departedIds,
    playerStatuses: core.playerStatuses,
    alone: core.alone,
    dropping: core.dropping,
    graceMs: core.graceMs,
    startGame, chooseTeam, setGiver, giveClue, requestClaim, stop, finishGame, returnToLobby,
    guard: core.guard,
  };
}
