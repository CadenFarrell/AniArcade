import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onValue, ref, runTransaction, set } from 'firebase/database';
import { getFirebaseDb } from '../../../shared/services/firebase';
import { useRoomCore } from '../../../shared/hooks/useRoomCore';
import { useDeadline } from '../../../shared/hooks/useDeadline';
import { readRecentDeals, rememberDealt } from '../../../shared/utils/recentDeals';
import { TEAMS, splitTeams } from '../../../shared/utils/teams';
import { guessIndex, isRightGuess, offerCards } from '../deal';
import { kindsOf } from '../prefs';
import * as rules from '../rules';

// Per-game, so a saved AniAct room cannot clobber another game's.
const ROOM_KEY = 'aniact_online_room';

const initialState = (localProfile) => ({
  view: 'lobby',
  hostId: localProfile.id,
  game: null,
  // Stamps every offer dealt into secrets/, so last game's — never cleared —
  // cannot pass for this game's.
  gameNo: 0,
  // The lobby's team choices (`teams/{playerId}` → 'red' | 'blue').
  lobby: { teams: {} },
  players: [localProfile],
});

// Named fields only, for the reason rules.normalizeGame gives. The roster's
// lists are repaired too: RTDB drops a player's empty animeList, and the
// offer and the judge's index are built from those copies.
const normalizeState = (val) => ({
  view: val.view,
  hostId: val.hostId ?? null,
  presence: val.presence ?? {},
  gameNo: val.gameNo ?? 0,
  lobby: { teams: val.lobby?.teams ?? {} },
  players: (val.players ?? []).map((p) => ({
    ...p,
    animeList: (p.animeList ?? []).map((a) => ({ ...a, characters: a.characters ?? [] })),
  })),
  game: rules.normalizeGame(val.game),
});

const choiceList = (raw) => rules.listOf(raw).map(rules.normalizeCard).filter(Boolean);

/**
 * The Firebase twin of useActRound.
 *
 * **The offer and the pick are the one secret, and only the actor may hold
 * them**, so they go in `secrets/{actorId}` (owner-read), dealt by the actor's
 * OWN device: no other phone, the host's included, ever draws or holds them
 * (AniSketch's rule). Each offer is stamped with the game, the turn and the
 * deal number and shows only when all three match.
 *
 * The cost is that only the actor's device can answer for the card: it judges
 * every typed guess (settleGuesses), publishes what it was once the turn is
 * over, and a turn whose actor leaves is void.
 *
 * Every handler acts as THIS device's seat.
 */
export function useActRoom() {
  const core = useRoomCore({
    storageKey: ROOM_KEY,
    playersPath: 'players',
    initialState,
    normalizeState,
  });
  const {
    roomCode, myPlayerId: me, state, isHost, players,
    patchState, bestEffort, once, setSyncError, roster, rosterRef, serverOffsetRef,
  } = core;

  const game = state?.game ?? null;
  const gameNo = state?.gameNo ?? 0;
  const now = useCallback(() => Date.now() + serverOffsetRef.current, [serverOffsetRef]);
  const turn = game?.turn ?? 0;
  const amActor = Boolean(game && game.actor === me);

  const order = game?.order;
  const seated = useMemo(
    () => (order ? (players ?? []).filter((p) => order.includes(p.id)) : []),
    [players, order],
  );
  // Only the actor's phone judges, so only it folds every list.
  const index = useMemo(() => (amActor ? guessIndex(seated) : null), [amActor, seated]);

  // --- my offer ----------------------------------------------------------------
  //
  // secrets/ is a sibling of state/, so useRoomCore's subscription never sees
  // it. `loaded` matters because the actor's device WRITES when it finds no
  // offer, and acting on the empty value before the first snapshot would deal
  // over the real one on every refresh.
  const [secret, setSecret] = useState({ loaded: false, value: null });
  useEffect(() => {
    if (!roomCode || !me) return undefined;
    const unsub = onValue(
      ref(getFirebaseDb(), `rooms/${roomCode}/secrets/${me}`),
      (snap) => setSecret({ loaded: true, value: snap.val() ?? null }),
      () => setSecret({ loaded: true, value: null }),
    );
    return () => { unsub(); setSecret({ loaded: false, value: null }); };
  }, [roomCode, me]);

  const raw = secret.value;
  const mine = Boolean(amActor && raw && raw.forGame === gameNo && raw.forTurn === turn && raw.deal === game.deal);
  const choices = useMemo(() => (mine ? choiceList(raw.choices) : []), [mine, raw]);
  const card = useMemo(() => (mine ? choices.find((c) => c.key === raw.pick) ?? null : null), [mine, choices, raw]);

  // Transaction callbacks must not close over a stale render's card or lists.
  const cardRef = useRef(card);
  const indexRef = useRef(index);
  useEffect(() => { cardRef.current = card; indexRef.current = index; }, [card, index]);

  // --- writes --------------------------------------------------------------------

  // Every move is one transaction on state/game, normalized inside the
  // callback (it sees the raw stored value). An empty patch aborts. Returns
  // false on a failed write so a `once` re-arms.
  const applyGame = useCallback((fn) => runTransaction(ref(getFirebaseDb(), `rooms/${roomCode}/state/game`), (stored) => {
    const g = rules.normalizeGame(stored);
    if (!g) return undefined;
    const { patch } = fn(g);
    if (!patch || Object.keys(patch).length === 0) return undefined;
    return { ...g, ...patch };
  }).catch((e) => {
    setSyncError(e?.message || 'Couldn’t reach the room. Check your connection.');
    return false;
  }), [roomCode, setSyncError]);

  const chooseTeam = useCallback((playerId, team) => (
    patchState({ [`lobby/teams/${playerId}`]: team })
  ), [patchState]);

  // The host seats the players actually here, in join order. The first offer
  // is the first actor's device's to deal (below).
  const chosen = state?.lobby?.teams;
  const startGame = useCallback(async (settings) => {
    if (!isHost) return;
    const teams = splitTeams(rosterRef.current.active.map((p) => p.id), chosen);
    await bestEffort(set(ref(getFirebaseDb(), `rooms/${roomCode}/open`), false));
    await patchState({
      gameNo: gameNo + 1,
      game: rules.startGame({ teams, ...settings, kinds: kindsOf(settings) }),
      view: 'round',
    });
  }, [isHost, rosterRef, chosen, roomCode, gameNo, patchState, bestEffort]);

  // Back to the lobby with the same sides, and the room open again.
  const returnToLobby = useCallback(async () => {
    await bestEffort(set(ref(getFirebaseDb(), `rooms/${roomCode}/open`), true));
    const patch = { view: 'lobby', game: null };
    for (const team of TEAMS) for (const id of game?.teams?.[team] ?? []) patch[`lobby/teams/${id}`] = team;
    return patchState(patch);
  }, [roomCode, game, patchState, bestEffort]);

  /** The actor picks one, into their own secret. The clock waits for `start`. */
  const choose = useCallback(async (key) => {
    if (!mine || game?.phase !== 'choosing' || !choices.some((c) => c.key === key)) return;
    await set(ref(getFirebaseDb(), `rooms/${roomCode}/secrets/${me}/pick`), key)
      .catch((e) => setSyncError(e?.message || 'Couldn’t save your pick. Check your connection.'));
  }, [mine, game?.phase, choices, roomCode, me, setSyncError]);

  const start = useCallback(() => {
    const kind = cardRef.current?.kind;
    return applyGame((g) => rules.startActing(g, me, now(), kind));
  }, [applyGame, me, now]);

  const guess = useCallback((text) => applyGame((g) => rules.guess(g, me, text, { now: now() })), [applyGame, me, now]);
  // Said out loud: the actor's to press, since only they know it was right.
  const got = useCallback(() => applyGame((g) => (g.actor === me ? rules.markGot(g, now()) : { patch: {} })), [applyGame, me, now]);
  const giveUp = useCallback(() => applyGame((g) => rules.giveUp(g, me)), [applyGame, me]);
  // The host's to press (HostNext); a second press's transaction aborts.
  const next = useCallback(() => (isHost
    ? applyGame((g) => rules.nextTurn(g, rosterRef.current.activeIds))
    : Promise.resolve()), [isHost, applyGame, rosterRef]);

  // --- the clock -----------------------------------------------------------------
  //
  // The screen's bar drains to the deadline; the turn closes GRACE_MS after
  // it, so this one re-renders the hook when THAT passes.
  const acting = game?.phase === 'acting';
  const clock = useDeadline(acting ? game.deadlineAt : null, { offsetMs: core.serverOffset, windowMs: game?.actMs });
  const closing = useDeadline(acting ? game.deadlineAt + rules.GRACE_MS : null, { offsetMs: core.serverOffset });

  // --- my actor duties -----------------------------------------------------------
  //
  // Each a one-shot keyed on what it is once PER — the game, the turn and the
  // deal; the guesses waiting — since the view stays 'round' all game and
  // useRoomCore only re-arms one-shots on a view change.
  const active = roster.activeIds;
  const pendingKey = game ? game.guesses.filter((g) => g.verdict === 'pending').map((g) => g.n).join(',') : '';
  useEffect(() => {
    if (!roomCode || !game || state?.view !== 'round' || !amActor) return;

    // Deal: draw my choices, write them into my own node, then say so.
    if (game.phase === 'choosing' && !game.dealt) {
      if (!secret.loaded) return;
      if (mine) {
        // Dealt already (a refresh between the write and markDealt).
        once(`dealt:${gameNo}:${turn}:${game.deal}`, () => applyGame((g) => rules.markDealt(g, game.deal)));
        return;
      }
      once(`deal:${gameNo}:${turn}:${game.deal}`, async () => {
        const offer = offerCards(seated, me, rules.guessersOf(game), {
          count: game.choices,
          used: rules.usedKeys(game),
          kinds: game.kinds,
          showsOff: game.showsOff,
          recent: readRecentDeals('aniact'),
        });
        if (!offer.length) return applyGame((g) => rules.endGame(g));
        const node = { forGame: gameNo, forTurn: turn, deal: game.deal, choices: offer, pick: null };
        const stored = await set(ref(getFirebaseDb(), `rooms/${roomCode}/secrets/${me}`), node).then(() => true).catch((e) => {
          setSyncError(e?.message || 'Couldn’t deal your cards. Check your connection.');
          return false;
        });
        if (!stored) return false;
        rememberDealt('aniact', offer.map((c) => c.key));
        return applyGame((g) => rules.markDealt(g, node.deal));
      });
      return;
    }

    // Judge what is waiting, against my card.
    if (game.phase === 'acting' && card && pendingKey) {
      once(`judge:${gameNo}:${turn}:${pendingKey}`, () => applyGame((g) => rules.settleGuesses(
        g,
        (text) => isRightGuess(indexRef.current, cardRef.current, text),
      )));
    }

    // The turn is over: only my phone can say what it was.
    if (game.phase === 'revealed' && !game.reveal && !game.void && card) {
      once(`reveal:${gameNo}:${turn}`, () => applyGame((g) => rules.publishReveal(g, turn, cardRef.current)));
    }
  }, [roomCode, game, state?.view, amActor, secret.loaded, mine, card, gameNo, turn, pendingKey, seated, me,
    once, applyGame, setSyncError]);

  // --- the table's duties ----------------------------------------------------------
  //
  // Any device may run these; each is a transaction that re-checks inside.
  useEffect(() => {
    if (!roomCode || !state || !game || state.view !== 'round') return;
    if (game.phase === 'finished') {
      once('finished-results', () => patchState({ view: 'results' }));
      return;
    }
    if (!rules.enoughPlayers(game, active)) {
      once(`end:${active.join(',')}`, () => applyGame((g) => (
        rules.enoughPlayers(g, rosterRef.current.activeIds) ? { patch: {} } : rules.endGame(g))));
      return;
    }
    const { patch } = rules.settleIfComplete(game, active);
    if (Object.keys(patch).length) {
      once(`settle:${gameNo}:${turn}:${active.join(',')}`, () =>
        applyGame((g) => rules.settleIfComplete(g, rosterRef.current.activeIds)));
      return;
    }
    if (game.phase === 'acting' && closing.expired) {
      once(`time:${gameNo}:${turn}:${pendingKey}`, () => applyGame((g) => rules.timeUp(g, now())));
    }
  }, [roomCode, state, game, active, gameNo, turn, pendingKey, closing.expired, once, applyGame, patchState, rosterRef, now]);

  // Seat order is Red then Blue, so a face keeps its place all game.
  const byId = new Map((players ?? []).map((p) => [p.id, p]));
  const seatedPlayers = game ? game.order.map((id) => byId.get(id)).filter(Boolean) : players;

  // The way out of a game everybody else has left (AloneScreen).
  const seeScores = useCallback(() => applyGame((g) => rules.endGame(g)), [applyGame]);

  return {
    ...core,
    seeScores,
    view: state?.view,
    lobby: state?.lobby ?? { teams: {} },
    game,
    gameNo,
    seatedPlayers,
    amActor,
    choices,
    card,
    clock,
    chooseTeam, startGame, returnToLobby,
    choose, start, guess, got, giveUp, next,
  };
}
