import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  ref, onValue, update, get, set, remove, runTransaction, query, orderByKey, endAt, limitToFirst,
} from 'firebase/database';
import { databaseUrl, getFirebaseAuth, getFirebaseDb, ensureSignedIn } from '../services/firebase';
import { whenAuthed } from '../services/whenAuthed';
import { storage } from '../services/storage';
import { isPermissionDenied, provideFirebase } from '../services/connection';
import { setMyRoom } from '../services/friends';
import { loadNames, readNameStyle, setRoomNameStyle } from '../services/nameStyle';
import { cleanNameStyle, inNameStyle } from '../utils/dubNames';
import '../utils/dubNameTable';
import { usePresence } from './usePresence';
import { useInvite } from '../context/inviteContext';
import { GRACE_MS, rosterSnapshot, holdRoster, nextHostId, isLastToLeave } from '../utils/presence';
import { normalizeNext, normalizeWishes } from '../utils/handoff';
import { normalizeReady } from '../utils/ready';
import { LOBBY_VIEWS, addNightLine, carriedNight, countedGameId, nightLatchStale, normalizeNight } from '../utils/night';
import { resultId } from '../utils/results';
import { createStateReader, readPath, seatFor } from '../utils/seats';

// Friends and saved results use this connection rather than opening their own.
provideFirebase({
  getFirebaseDb: () => getFirebaseDb(), ensureSignedIn: () => ensureSignedIn(), whenAuthed: (call) => whenAuthed(call),
  getFirebaseAuth: () => getFirebaseAuth(), databaseUrl: (...args) => databaseUrl(...args),
});

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no ambiguous 0/O/1/I
const NO_WISHES = {};
const NO_READY = {};
const EMPTY_PLAYERS = []; // stable identity so the roster memo doesn't churn

function generateRoomCode() {
  let code = '';
  for (let i = 0; i < 5; i++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return code;
}

// What a room's name style needs, or no seat at all: a list put in with the
// wrong names would hold characters the rest of the table has under others.
const namesFor = (style) => loadNames(style).catch(() => {
  throw new Error('Couldn’t reach the room. Check your connection.');
});

// How long a room may sit before anyone may delete it. Mirrors the 86400000 in
// database.rules.json — the rules are what enforce it; this only aims the query.
export const ROOM_TTL_MS = 24 * 60 * 60 * 1000;
// The sweep asks for rooms a little older than the rules demand, so a device
// whose server-offset reading is a few seconds out cannot ask for one the rules
// still count as fresh — a query reaching past the gate is refused outright.
const SWEEP_MARGIN_MS = 5 * 60 * 1000;
const SWEEP_BATCH = 20;

// Rooms are deleted two ways, and neither needs a server of our own (the
// project stays on the free tier, so no Cloud Functions):
//
// - The last player to press Leave deletes the room on their way out
//   (leaveRoom, below).
// - Every other room — a tab closed mid-game, a table that wandered off — is
//   swept by the next device to create a room anywhere, once it is a day old.
//   Nothing can list rooms/ (a read there would cascade into every room's
//   secrets/), so createRoom also writes an index entry, and the index's rules
//   allow exactly one query: entries older than a day. Live codes stay
//   unlistable.
//
// The index entry is `roomIndex/{createdAt}_{code} → code`, keyed by the time
// as a 13-digit string, and that shape is forced. The obvious one —
// `roomIndex/{code} → createdAt`, queried orderByValue().endAt(cutoff) — cannot
// be gated: measured on the emulator, a rule comparing `query.endAt` (or
// `startAt`) to any NUMBER is refused, `query.endAt > 0` included. Compared as
// STRINGS it works, and equal-length digit strings sort the way the numbers do
// (until the year 2286), so the key carries the time and the query orders by
// key. The rules also check the key against rooms/{code}/createdAt, so nobody
// can file a live room as a stale one to get it swept.
//
// Each room used to live forever, holding a full copy of every player's
// profile, lists and all; on the free tier's 1 GB that only ever grew.
const indexKey = (createdAt, code) => `${createdAt}_${code}`;

async function deleteRoom(db, code, key = null) {
  // The leaver does not know when its room was made; anyone signed in may read
  // that, and the index entry is named by it.
  const entry = key ?? indexKey((await get(ref(db, `rooms/${code}/createdAt`))).val(), code);
  // The room first: the index entry's delete rule asks that the room be gone.
  await remove(ref(db, `rooms/${code}`));
  await remove(ref(db, `roomIndex/${entry}`));
}

async function sweepStaleRooms(db, serverNow) {
  const cutoff = String(serverNow - ROOM_TTL_MS - SWEEP_MARGIN_MS);
  const snap = await get(query(ref(db, 'roomIndex'), orderByKey(), endAt(cutoff), limitToFirst(SWEEP_BATCH)));
  const entries = Object.entries(snap.val() ?? {});
  // One at a time, and each on its own: a room someone else swept a moment ago
  // fails its delete, which must not stop the rest.
  for (const [key, code] of entries) {
    try { await deleteRoom(db, code, key); } catch { /* raced, or already gone */ }
  }
  return entries.length;
}

// How long a device that lost a round's banking claim waits for the winner to
// move the room on (see viewLeft).
const BANK_PATIENCE_MS = 4000;

// Each miss means somebody else took the slot first, so this many is a table of
// people all joining in the same second and then some.
const SEAT_TRIES = 12;

// Puts one player in the room's list by writing THEIR slot and nothing else.
// Both writers used to run a transaction on the whole list, which sent every
// player's anime list to every device again on each join.
//
// Only call it while something is listening to the room's `state`: the reads
// below are then answered from this device's own copy, and download nothing.
//
// The slot is chosen outside the transaction, so the transaction checks it is
// still the right one: empty for a newcomer, still theirs for somebody seated.
// Anything else (another join, AniGuess's Start replacing the list) writes
// nothing and chooses again. `append: false` leaves an unseated player out.
async function writeSeat(db, listPath, player, { append = true } = {}) {
  for (let i = 0; i < SEAT_TRIES; i++) {
    const { slot, seated } = seatFor((await get(ref(db, listPath))).val(), player.id);
    if (!seated && !append) return;
    const { committed } = await runTransaction(ref(db, `${listPath}/${slot}`), (current) => {
      if (seated ? current?.id !== player.id : current && current.id !== player.id) return undefined;
      return player;
    });
    if (committed) return;
  }
  throw new Error('Couldn’t get a seat in the room. Please try again.');
}

// One listener on a room's `state`, resolved with the first value. Held through
// a join so that everything it reads, and the hook's own subscription after it,
// share a single download of the room.
function holdState(db, code) {
  let stop = () => {};
  const first = new Promise((resolve, reject) => {
    stop = onValue(ref(db, `rooms/${code}/state`), resolve, reject);
  });
  return { first, stop: () => stop() };
}

// Everything every online game needs from a room and nothing any one game needs
// alone: claiming a code, the membership/claims dance, the state subscription,
// who is still connected, and the one-shot helper the departure-reconciliation
// effects are built on. Both AniGuess and AniTune grew their own copy of this
// first; the copies had drifted (AniTune's host migration was the weaker of the
// two) which is exactly the failure mode this prevents.
//
// What stays in the game's own hook: its rules bindings, and its
// departure-reconciliation effect — noticing *that* someone left is generic,
// deciding what their absence broke is not.
//
// Options:
//   storageKey    per-game localStorage key. Per-game so two games' saved rooms
//                 can't clobber each other.
//   playersPath   where the roster lives under state/. AniGuess keeps it at
//                 'gameSession/players', AniTune at 'players'; both the join
//                 write and the roster read follow this.
//   initialState  (hostProfile) => the state/ subtree a new room starts with.
//   normalizeState (raw) => repaired state. Realtime Database does not store
//                 empty objects/arrays, so a {} or [] write simply doesn't
//                 exist on read-back. This runs at the single point state
//                 enters the hook, so nothing downstream — least of all
//                 rules.js, which calls .includes/.every unguarded — ever sees
//                 undefined where it expects a collection.
//   onExitRoom    optional: clear game-local state that isn't derived from the
//                 room (AniTune's in-progress "finding songs" flags).
export function useRoomCore({
  storageKey,
  playersPath = 'players',
  initialState,
  normalizeState,
  onExitRoom,
}) {
  const [uid, setUid] = useState(null);
  const [roomCode, setRoomCode] = useState(null);
  const [myPlayerId, setMyPlayerId] = useState(null);
  const [state, setState] = useState(null); // normalized /rooms/{code}/state subtree
  const [serverOffset, setServerOffset] = useState(0); // Firebase server clock skew, ms
  const [error, setError] = useState(''); // fatal: can't reach Firebase / room gone
  const [syncError, setSyncError] = useState(''); // transient: a write failed
  // The host's pick of the next game, read off the raw snapshot (see
  // shared/utils/handoff.js), or null.
  const [next, setNext] = useState(null);
  // How this room reads characters' names (utils/dubNames.js): the host's
  // choice, stamped at `state/names` when the room is made. Every list is put
  // into it on the way in, because games tell characters apart by name, and a
  // table with Ash on one list and Satoshi on another would hold him twice.
  const namesRef = useRef('english');
  // The table's running score across the games it has played together
  // (shared/utils/night.js), read the same way and for the same reason.
  const [night, setNight] = useState(null);
  // Whoever here is saving this table as a group (SaveGroup.jsx), so that one
  // person does and not all of them: { game: the saved game's id, by, byName }.
  const [groupOffer, setGroupOffer] = useState(null);
  // Which game each player would like next, { [playerId]: gameId }.
  const [wishes, setWishes] = useState(NO_WISHES);
  // Who has finished reading the screen the table is on (shared/utils/ready.js).
  const [ready, setReady] = useState(NO_READY);
  // The host's lobby settings as one JSON string (hooks/useLobbySettings.js),
  // read off the raw snapshot too, or null before a host has shared any.
  const [lobbyJson, setLobbyJson] = useState(null);

  // A handoff into this game (shared/utils/handoff.js), as it stood when this
  // hook mounted. It beats a saved room: a device that once closed a tab in
  // this game's room would otherwise be restored into that stale room instead
  // of the table it is following.
  const invite = useInvite();
  const handoffRef = useRef(invite?.handoff ?? null);
  // The open game's own id, for the label createRoom puts on a room.
  const gameIdRef = useRef(invite?.gameId ?? null);

  // Held in refs so exitRoom and the subscription keep a stable identity — a
  // caller passing an inline arrow would otherwise re-subscribe every render.
  const normalizeRef = useRef(normalizeState);
  useEffect(() => { normalizeRef.current = normalizeState; }, [normalizeState]);
  const onExitRef = useRef(onExitRoom);
  useEffect(() => { onExitRef.current = onExitRoom; }, [onExitRoom]);

  // Effects that schedule against server time read the offset through a ref so
  // they don't re-run every time it drifts by a millisecond.
  const serverOffsetRef = useRef(0);
  useEffect(() => { serverOffsetRef.current = serverOffset; }, [serverOffset]);

  const forgetSavedRoom = useCallback(() => storage.removeItem(storageKey), [storageKey]);

  const exitRoom = useCallback(() => {
    forgetSavedRoom();
    setRoomCode(null);
    setMyPlayerId(null);
    setState(null);
    setNext(null);
    setNight(null);
    setGroupOffer(null);
    setWishes(NO_WISHES);
    setReady(NO_READY);
    setLobbyJson(null);
    setRoomNameStyle(null);
    onExitRef.current?.();
  }, [forgetSavedRoom]);

  // The listener a join holds until the subscription below takes over. A hook
  // that unmounts mid-join must drop it, or the page downloads that room's
  // every change until it closes.
  const holdRef = useRef(null);
  const mountedRef = useRef(false);
  const releaseHold = useCallback(() => {
    holdRef.current?.stop();
    holdRef.current = null;
  }, []);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; releaseHold(); setRoomNameStyle(null); };
  }, [releaseHold]);

  // Sign in, then restore a saved room if there is one.
  const restoredRef = useRef(false);
  useEffect(() => {
    ensureSignedIn()
      .then((u) => {
        setUid(u);
        if (restoredRef.current) return;
        restoredRef.current = true;
        if (handoffRef.current) {
          forgetSavedRoom();
          return;
        }
        const saved = storage.getItem(storageKey);
        if (saved?.roomCode && saved?.playerId) {
          setRoomCode(saved.roomCode);
          setMyPlayerId(saved.playerId);
        }
      })
      .catch((e) => setError(e.message));
  }, [storageKey, forgetSavedRoom]);

  // Presence timestamps are stamped with the server's clock, so any window
  // measured against them has to use the server's clock too.
  //
  // Waits for the uid because this is the first thing to touch the database, and
  // so what opens its connection: opened mid-sign-in, the connection can end up
  // signed out for good (whenAuthed says how).
  useEffect(() => {
    if (!uid) return undefined;
    const db = getFirebaseDb();
    const unsub = onValue(ref(db, '.info/serverTimeOffset'), (snap) => {
      setServerOffset(snap.val() || 0);
    });
    return () => unsub();
  }, [uid]);

  useEffect(() => {
    if (!roomCode) return;
    const db = getFirebaseDb();
    const stateRef = ref(db, `rooms/${roomCode}/state`);
    const reader = createStateReader(playersPath);
    let latest = null;
    let stopped = false;
    const show = () => {
      if (!latest.exists()) {
        // The room was deleted (or a saved code went stale) — don't strand
        // the player on a loading screen.
        exitRoom();
        setError('That room no longer exists. Create or join another one.');
        return;
      }
      const { val, state: read } = reader.read(latest, normalizeRef.current);
      setState(read);
      namesRef.current = cleanNameStyle(val.names);
      setRoomNameStyle(namesRef.current);
      setNext(normalizeNext(val.next));
      setNight(normalizeNight(val.night));
      setGroupOffer(typeof val.groupOffer?.game === 'string' ? val.groupOffer : null);
      setWishes(normalizeWishes(val.wishes));
      setReady(normalizeReady(val.ready));
      setLobbyJson(typeof val.lobbySettings === 'string' ? val.lobbySettings : null);
    };
    const unsubscribe = onValue(
      stateRef,
      (snap) => { latest = snap; show(); },
      () => {
        // Permission denied — usually a saved room this device's uid no longer
        // has membership in (browser storage cleared, different profile).
        exitRoom();
        setError('Lost access to that room. Rejoin with the room code.');
      }
    );
    // Says when somebody's list really changed; until then the reader keeps the
    // ones it has. Attached SECOND, so it is answered from the subscription
    // above: first, it would download every list a second time.
    //
    // The SDK tells the deeper listener first, so the read above normally finds
    // the lists already marked. The microtask is for the day it does not: a
    // change nobody re-read would leave this device on an old list.
    let primed = false;
    const unsubscribeSeats = onValue(ref(db, `rooms/${roomCode}/state/${playersPath}`), () => {
      // The first call is the list as it stands, which `show` reads for itself.
      if (!primed) { primed = true; return; }
      reader.seatsChanged();
      queueMicrotask(() => { if (!stopped && latest && reader.isStale()) show(); });
    }, () => { /* the subscription above reports a lost room */ });
    // This subscription has the room now, so the join's own can go.
    releaseHold();
    return () => { stopped = true; unsubscribeSeats(); unsubscribe(); };
  }, [roomCode, exitRoom, playersPath, releaseHold]);

  // --- Who is still here -----------------------------------------------------

  // Publishes this device's presence and, crucially, arranges for Firebase to
  // mark it offline server-side when the tab closes or the network drops. Every
  // readiness gate in every game counts the roster, so a player who vanishes
  // stops the room dead unless the gates can see they've gone.
  const markLeft = usePresence(
    roomCode && myPlayerId ? `rooms/${roomCode}/state/presence/${myPlayerId}` : null
  );

  // This device is here, whatever the room says. Someone back from a closed tab
  // reads the room before their own "online" lands in it, still marked gone, and
  // with one other player there `alone` is already false: their own phone skipped
  // their own turn (2026-12-29). Only a deliberate Leave is believed.
  const rawPresence = state?.presence ?? null;
  const presence = useMemo(() => {
    const mine = rawPresence?.[myPlayerId];
    return mine && !mine.online && !mine.left ? { ...rawPresence, [myPlayerId]: { online: true } } : rawPresence;
  }, [rawPresence, myPlayerId]);
  const players = readPath(state, playersPath) ?? EMPTY_PLAYERS;

  const [now, setNow] = useState(() => Date.now());
  const roster = useMemo(
    () => rosterSnapshot(players, presence ?? {}, now + serverOffset),
    [players, presence, now, serverOffset]
  );
  const rosterRef = useRef(roster);
  useEffect(() => { rosterRef.current = roster; }, [roster]);

  // Everybody else has gone, in the middle of a game. RoomShell says so and
  // waits (AloneScreen), and until somebody returns the games are handed the
  // roster as it was (holdRoster), so none of them skips a turn or ends itself.
  // Never in a lobby, where the Start gates need the real count. Everything in
  // THIS hook keeps the real roster: the crown must still move to whoever is
  // here, or the last player could not press the buttons on that screen.
  const alone = Boolean(state?.view) && !LOBBY_VIEWS.includes(state.view)
    && players.length > 1 && myPlayerId != null
    && roster.activeIds.every((id) => id === myPlayerId);
  const gameRoster = useMemo(
    () => (alone ? holdRoster(roster, players, presence, myPlayerId) : roster),
    [alone, roster, players, presence, myPlayerId]
  );
  // The same array until somebody comes, goes or changes their list. The roster
  // is rebuilt whenever anything in the room moves (`presence` is a new object in
  // every snapshot), and every lobby counts its whole pool from this.
  const activeKey = JSON.stringify(gameRoster.activeIds);
  const activePlayers = useMemo(() => {
    const here = new Set(JSON.parse(activeKey));
    return players.filter((p) => here.has(p.id));
  }, [players, activeKey]);
  const gameRosterRef = useRef(gameRoster);
  useEffect(() => { gameRosterRef.current = gameRoster; }, [gameRoster]);

  // A grace window expires without any database write, so it needs a clock —
  // but only while someone is mid-drop, so an idle room isn't re-rendering once
  // a second for the whole game. The stored `now` may be stale when the timer
  // starts, which only ever makes a player look *less* gone than they are; the
  // first tick corrects it, and graceRemainingMs clamps the countdown meanwhile.
  const someoneDropping = roster.dropping.length > 0;
  useEffect(() => {
    if (!someoneDropping) return undefined;
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 1000);
    // Hidden tabs have their timers throttled hard (Chrome drops to roughly one
    // wake-up a minute after a few minutes backgrounded), so someone coming back
    // from another app would otherwise stare at a frozen countdown until the
    // next throttled tick. Re-read the clock the instant they return.
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [someoneDropping]);

  // --- Who is in charge ------------------------------------------------------
  //
  // The host owns the settings, the Start button, and the round-end decision.
  //
  // Rooms created before the host role existed carry no hostId, and without a
  // fallback their lobby would be unstartable by anyone, forever. Fall back to
  // players[0] — the creator, since joinRoom only ever appends. Deliberately
  // *not* derived from the roster: presence status is time-based, so two
  // devices a few hundred ms apart could disagree about who the heir is and
  // both render a Start button. players[0] is a pure function of shared state,
  // so it cannot diverge. The migration effect below backfills a real hostId,
  // which is what makes the crown sticky once it has moved.
  const hostId = state?.hostId ?? players[0]?.id ?? null;
  const isHost = myPlayerId != null && hostId === myPlayerId;
  // Lobbies and round-end screens name the host, so resolve it once here
  // instead of repeating the lookup in each component.
  const hostName = players.find((p) => p.id === hostId)?.name ?? '';

  // --- Writes ----------------------------------------------------------------

  // Every mutation funnels through here so a rejected/offline write surfaces in
  // the UI instead of becoming a silent unhandled rejection.
  const guard = useCallback((promise) => {
    return Promise.resolve(promise).catch((e) => {
      setSyncError(e?.message || 'Couldn’t reach the room. Check your connection.');
    });
  }, []);

  const dismissSyncError = useCallback(() => setSyncError(''), []);
  const dismissError = useCallback(() => setError(''), []);

  // The `open` flag and the pre-join `claims` read both depend on rules added
  // in database.rules.json after the first release. Until those are deployed
  // the paths are denied, so treat a failure as "unknown" and fall back to the
  // older, more permissive behaviour instead of blocking play outright.
  const bestEffort = useCallback(async (promise, fallback = undefined) => {
    try {
      return await promise;
    } catch {
      return fallback;
    }
  }, []);

  const rememberRoom = useCallback((code, playerId) => {
    storage.setItem(storageKey, { roomCode: code, playerId });
  }, [storageKey]);

  const initialStateRef = useRef(initialState);
  useEffect(() => { initialStateRef.current = initialState; }, [initialState]);

  const createRoom = useCallback(async (localProfile) => {
    // Both entry points may be clicked before anonymous sign-in has resolved;
    // without this the writes below would build a `.../memberUids/null` path.
    const myUid = uid ?? await ensureSignedIn();
    if (myUid !== uid) setUid(myUid);
    // Before anything is written, so a failed download leaves no half-made room.
    const names = readNameStyle();
    await namesFor(names);

    const db = getFirebaseDb();
    let code = null;
    let createdAt = null;
    for (let attempt = 0; attempt < 6 && !code; attempt++) {
      const candidate = generateRoomCode();
      // Server time, because the rules age a room against the server's `now`:
      // a phone whose clock runs a day fast would otherwise mint rooms the sweep
      // is allowed to take at once.
      const stamp = Date.now() + serverOffsetRef.current;
      // The first thing a fresh device does on the database, so it can meet
      // the sign-in race (whenAuthed). A refused transaction wrote nothing,
      // so trying the same candidate again is safe.
      const result = await whenAuthed(() => runTransaction(ref(db, `rooms/${candidate}/createdAt`), (current) => {
        if (current !== null) return; // abort — code already taken
        return stamp;
      }));
      if (result.committed) {
        code = candidate;
        createdAt = result.snapshot.val();
      }
    }
    if (!code) throw new Error('Couldn’t create a room. Please try again.');
    // Its own write after the claim, never in one batch with it: the index
    // rule checks the key against rooms/{code}/createdAt, and a batch is
    // judged against the tree as it stood before the batch.
    await bestEffort(set(ref(db, `roomIndex/${indexKey(createdAt, code)}`), code));

    // Firebase evaluates each path's rule in a multi-location update() against
    // the pre-update tree, not the merged result — so writing memberUids and
    // claims/state (whose rules depend on memberUids already existing) in one
    // batch fails. Write memberUids first and await it so the dependent
    // writes see it as already-committed.
    const playerId = localProfile.id;
    await update(ref(db), { [`rooms/${code}/memberUids/${myUid}`]: playerId });
    await update(ref(db), {
      [`rooms/${code}/claims/${playerId}`]: myUid,
      // The creator is the host: the only player who picks the settings, starts
      // the game, and decides at round end whether to keep playing. Stored in
      // shared state rather than derived per-device so everyone defers to the
      // same person — and stored as the *profile* id, because that is what
      // presence, claims and the turn rotation are all keyed by. The Firebase
      // uid never appears inside state/.
      [`rooms/${code}/state`]: { ...initialStateRef.current(inNameStyle(localProfile, names)), names },
    });
    await bestEffort(set(ref(db, `rooms/${code}/open`), true));
    // Which game this is, so the Friends page's "Join a room" can open the right one
    // from the code alone (services/roomLookup.js). Beside state/, because
    // whoever is typing the code is not a member yet and cannot read that.
    if (gameIdRef.current) await bestEffort(set(ref(db, `rooms/${code}/game`), gameIdRef.current));
    rememberRoom(code, playerId);
    setRoomCode(code);
    setMyPlayerId(playerId);
    // Not awaited: tidying up other people's dead rooms must never hold up
    // this one opening.
    sweepStaleRooms(db, Date.now() + serverOffsetRef.current).catch(() => {});
    return code;
  }, [uid, rememberRoom, bestEffort]);

  // The sign-in race is waited out at the first read (whenAuthed); it used to
  // be one retry of the whole join on a fresh token, which the smoke runs on
  // GitHub showed could fire before the connection had re-authenticated.
  const joinRoom = useCallback(async (rawCode, localProfile) => {
    const myUid = uid ?? await ensureSignedIn();
    if (myUid !== uid) setUid(myUid);

    const db = getFirebaseDb();
    const code = rawCode.trim().toUpperCase();
    if (!/^[A-Z0-9]{5}$/.test(code)) throw new Error('Room codes are 5 letters and numbers.');
    // A fresh device's first read: see whenAuthed. Once it is through, the
    // connection is authenticated, so a refusal further down is a real one.
    const createdSnap = await whenAuthed(() => get(ref(db, `rooms/${code}/createdAt`)));
    if (!createdSnap.exists()) throw new Error(`Room "${code}" not found.`);

    // Codes are app-wide, so this may be another game's room. Joined from here it
    // would seat this player at a table whose screens this game does not have:
    // they sat on "Loading…" while that lobby counted them in (Caden, 2026-12-29).
    // `gameId` lets RoomSetup open the right game. A room with no label is let
    // through: its app is from before rooms had one.
    const label = gameIdRef.current
      ? (await bestEffort(get(ref(db, `rooms/${code}/game`))))?.val() ?? null
      : null;
    if (label && label !== gameIdRef.current) {
      throw Object.assign(
        new Error(`Room "${code}" is playing a different game. Open that game and type the code there.`),
        { gameId: label },
      );
    }

    const playerId = localProfile.id;

    // Player ids are derived from the name, so two different people using the
    // same name would silently share one slot. Check the claim BEFORE writing
    // memberUids — that mapping is write-once, so a wrong guess here would
    // lock this device out of the room for good.
    const claimSnap = await bestEffort(get(ref(db, `rooms/${code}/claims/${playerId}`)));
    const claimedBy = claimSnap?.val() ?? null;
    const isRejoin = claimedBy === myUid;
    if (claimedBy && !isRejoin) {
      throw new Error(`"${localProfile.name}" is already playing in that room from another device. Use a different name.`);
    }

    // Late joins would leave the newcomer out of whatever the round already
    // dealt, so only let existing players back in once it has started.
    const openSnap = await bestEffort(get(ref(db, `rooms/${code}/open`)));
    const started = () => new Error(`Room "${code}" has already started its game.`);
    if (openSnap?.val() === false && !isRejoin) throw started();

    // The rules ask the same two questions again, so only somebody who got in
    // between is refused here: a Start, or the same name from another device.
    try {
      await update(ref(db), { [`rooms/${code}/memberUids/${myUid}`]: playerId });
    } catch (e) {
      if (!isPermissionDenied(e)) throw e;
      const openNow = await bestEffort(get(ref(db, `rooms/${code}/open`)));
      throw openNow?.val() === false ? started() : e;
    }
    if (!isRejoin) await update(ref(db), { [`rooms/${code}/claims/${playerId}`]: myUid });

    // Readable only now: state/ is for members.
    releaseHold();
    const hold = holdState(db, code);
    holdRef.current = hold;
    try {
      // In the room's names. A room that cannot say reads as English, like one
      // from before the setting.
      const names = (await hold.first).child('names').val();
      await namesFor(names);
      // Rejoining refreshes the stored profile, picking up any characters
      // imported since.
      await writeSeat(db, `rooms/${code}/state/${playersPath}`, inNameStyle(localProfile, names));
    } catch (e) {
      hold.stop();
      throw e;
    }
    if (!mountedRef.current) hold.stop();

    rememberRoom(code, playerId);
    setRoomCode(code);
    setMyPlayerId(playerId);
  }, [uid, rememberRoom, bestEffort, playersPath, releaseHold]);

  // Tell the room on the way out — but never let a slow network trap someone in
  // a room they've asked to leave, so the local exit doesn't wait on the write.
  //
  // The last one out deletes the room — after the presence write, so nothing is
  // still writing into it, and after exitRoom, so this device's own
  // subscription is already gone and doesn't report the deletion as "That room
  // no longer exists". "Last" counts only players who pressed Leave
  // (isLastToLeave): a crashed one may still refresh back in.
  //
  // Except a lobby the table is moving on from ("Change game"): the host can
  // switch before their friends have arrived, and is then the last one here.
  // Deleting it would strand them on a code that no longer exists. Kept, a late
  // arrival joins it, reads `next` and follows on; the day-old sweep takes it.
  const nextRef = useRef(next);
  useEffect(() => { nextRef.current = next; }, [next]);
  const viewRef = useRef(null);
  useEffect(() => { viewRef.current = state?.view ?? null; }, [state?.view]);
  const leaveRoom = useCallback(() => {
    const code = roomCode;
    const movingOn = nextRef.current != null && LOBBY_VIEWS.includes(viewRef.current);
    const last = code != null && myPlayerId != null && !movingOn
      && isLastToLeave(rosterRef.current.statuses, myPlayerId);
    const written = markLeft();
    exitRoom();
    if (!last) return written;
    return written.then(() => deleteRoom(getFirebaseDb(), code)).catch(() => {});
  }, [roomCode, myPlayerId, markLeft, exitRoom]);

  // Republishes this device's profile into the room — used when a player
  // imports their AniList from the lobby after already joining. Writes only its
  // own seat, so it can't clobber someone else joining at the same moment. `seat`
  // puts back a player the roster lost: AniGuess's Start replaces its list with
  // whoever it dealt in, which drops somebody who joined that instant.
  const updateMyProfile = useCallback((profile, { seat = false } = {}) => (
    guard(namesFor(namesRef.current).then(() => writeSeat(
      getFirebaseDb(),
      `rooms/${roomCode}/state/${playersPath}`,
      inNameStyle(profile, namesRef.current),
      { append: seat },
    )))
  ), [roomCode, guard, playersPath]);

  const patchState = useCallback((patch) => {
    if (!roomCode) return Promise.resolve();
    const db = getFirebaseDb();
    const updates = {};
    for (const [key, value] of Object.entries(patch)) {
      updates[`rooms/${roomCode}/state/${key}`] = value;
    }
    return guard(update(ref(db), updates));
  }, [roomCode, guard]);

  const setView = useCallback((view) => patchState({ view }), [patchState]);

  // Quiet on failure: a guest's lobby then keeps the last ones, which is not
  // worth a "could not sync" banner.
  const shareLobbySettings = useCallback((json) => {
    if (!roomCode) return Promise.resolve();
    return set(ref(getFirebaseDb(), `rooms/${roomCode}/state/lobbySettings`), json).catch(() => {});
  }, [roomCode]);
  const lobbySettings = useMemo(
    () => ({ value: lobbyJson, share: shareLobbySettings }),
    [lobbyJson, shareLobbySettings],
  );

  // For the end of a round, where every device races for one banking claim and
  // the winner writes the totals and then the view. A device that LOST the claim
  // must not write the view itself: its write can overtake the winner's totals,
  // and the whole room lands on a results screen with the points missing (the
  // smoke suite's "expected {} to equal { tam: 2 }"). It waits here instead.
  //
  // Resolves true once the room has left `from`, or false after
  // BANK_PATIENCE_MS: the winner closed their tab between the two writes, and
  // the caller moves the room on so the table is not stuck there.
  const viewLeft = useCallback((from) => new Promise((resolve) => {
    let unsub = null;
    let timer = null;
    let settled = false;
    const finish = (moved) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      unsub?.();
      resolve(moved);
    };
    timer = setTimeout(() => finish(false), BANK_PATIENCE_MS);
    unsub = onValue(
      ref(getFirebaseDb(), `rooms/${roomCode}/state/view`),
      (snap) => { if (snap.val() !== from) finish(true); },
      () => finish(true), // no longer a member: nothing left to move
    );
    // The first value can come from cache, before onValue has returned.
    if (settled) unsub();
  }), [roomCode]);

  // --- Next game, same table (shared/utils/handoff.js) -----------------------
  //
  // `start` is the host's pick, written into THIS room before they leave it.
  // `announce` and `cancel` are called from the NEW game's hook, on the room
  // the table came from: by then this device has left that room, and still
  // passes its rules, since leaving never removes memberUids. All three throw
  // rather than going through guard(): each caller has to know whether the
  // write landed before it moves anyone anywhere.
  const startNext = useCallback(async (gameId) => {
    if (!roomCode || !myPlayerId) throw new Error('Not in a room.');
    const byName = readPath(state, playersPath)?.find((p) => p.id === myPlayerId)?.name ?? '';
    await set(ref(getFirebaseDb(), `rooms/${roomCode}/state/next`), { gameId, by: myPlayerId, byName });
  }, [roomCode, myPlayerId, state, playersPath]);
  const announceNext = useCallback((fromCode, code) => (
    set(ref(getFirebaseDb(), `rooms/${fromCode}/state/next/code`), code)
  ), []);
  const cancelNext = useCallback((fromCode) => (
    remove(ref(getFirebaseDb(), `rooms/${fromCode}/state/next`))
  ), []);

  // "I'd play this next", from anyone at the table: a suggestion the host sees
  // beside the game, never a pick. Null takes it back.
  const wish = useCallback((gameId) => {
    if (!roomCode || !myPlayerId) return Promise.resolve();
    return guard(set(ref(getFirebaseDb(), `rooms/${roomCode}/state/wishes/${myPlayerId}`), gameId));
  }, [roomCode, myPlayerId, guard]);
  const clearWishes = useCallback(() => {
    if (!roomCode) return Promise.resolve();
    return set(ref(getFirebaseDb(), `rooms/${roomCode}/state/wishes`), null).catch(() => {});
  }, [roomCode]);

  // "Ready" between rounds, from anyone but the host (HostNext.jsx).
  const markReady = useCallback((key) => {
    if (!roomCode || !myPlayerId) return Promise.resolve();
    return guard(set(ref(getFirebaseDb(), `rooms/${roomCode}/state/ready/${myPlayerId}`), String(key)));
  }, [roomCode, myPlayerId, guard]);

  // --- Game night (shared/utils/night.js) -------------------------------------
  //
  // The night rides on `handoff` because every game's room hook already passes
  // that object through, so no hook had to learn it. `record` is called by
  // every device's final results screen (useRecordResult, through RoomShell):
  // the transaction is what makes fourteen games, any number of phones and a
  // refresh add exactly one line. `carry` is the host's, from the NEW game's
  // hook like `announce`: it copies the night out of the room the table is
  // leaving, which this device may still read (leaving keeps memberUids) and
  // which the followers are holding open.
  const recordNight = useCallback((line) => {
    if (!roomCode) return Promise.resolve(null);
    const id = resultId(Date.now() + serverOffsetRef.current, roomCode);
    return runTransaction(
      ref(getFirebaseDb(), `rooms/${roomCode}/state/night`),
      (cur) => addNightLine(cur, { ...line, id }),
      // The winner's id, for the loser of the race too: see results.js.
    ).then(({ snapshot }) => countedGameId(snapshot.val()));
  }, [roomCode]);
  const endNight = useCallback(async () => {
    if (!roomCode || !myPlayerId) throw new Error('Not in a room.');
    const byName = readPath(state, playersPath)?.find((p) => p.id === myPlayerId)?.name ?? '';
    await set(ref(getFirebaseDb(), `rooms/${roomCode}/state/night/ended`), { by: myPlayerId, byName });
  }, [roomCode, myPlayerId, state, playersPath]);
  const resumeNight = useCallback(async () => {
    if (!roomCode) throw new Error('Not in a room.');
    await remove(ref(getFirebaseDb(), `rooms/${roomCode}/state/night/ended`));
  }, [roomCode]);
  const carryNight = useCallback(async (fromCode, code) => {
    const db = getFirebaseDb();
    const carried = carriedNight((await get(ref(db, `rooms/${fromCode}/state/night`))).val());
    if (carried) await set(ref(db, `rooms/${code}/state/night`), carried);
  }, []);

  // Resolves whether this device is the one to make the group. `false` gives a
  // claim back, for a group that could not be made.
  const claimGroup = useCallback(async (game, claim = true) => {
    if (!roomCode || !myPlayerId) return false;
    const byName = readPath(state, playersPath)?.find((p) => p.id === myPlayerId)?.name ?? '';
    const { committed } = await runTransaction(ref(getFirebaseDb(), `rooms/${roomCode}/state/groupOffer`), (cur) => {
      if (cur?.game === game && cur.by !== myPlayerId) return undefined;
      return claim ? { game, by: myPlayerId, byName } : null;
    });
    return committed;
  }, [roomCode, myPlayerId, state, playersPath]);

  const handoff = useMemo(() => ({
    next, start: startNext, announce: announceNext, cancel: cancelNext,
    wishes, wish, clearWishes, groupOffer, claimGroup,
    ready, markReady,
    night, recordNight, endNight, resumeNight, carry: carryNight,
    // For AddFriends.jsx: a real room, whose players' uids can be looked up.
    uid,
  }), [uid, next, startNext, announceNext, cancelNext, wishes, wish, clearWishes, groupOffer, claimGroup, ready, markReady, night, recordNight, endNight, resumeNight, carryNight]);

  // --- Departure reconciliation ----------------------------------------------
  //
  // The shared half. Effects that notice a player is gone and unstick whatever
  // they were blocking are per-game (only the game knows what an absence
  // broke), but they all need this one-shot and they all need the crown to
  // move first. Any device may run them: the state each one writes is derived
  // from shared state plus the shared roster, so two devices racing compute the
  // identical patch. The one-shot keys stop a single device retrying every
  // render, and re-arm when the roster or the phase moves on.
  const reconciledRef = useRef({});
  const once = useCallback((key, run) => {
    if (reconciledRef.current[key]) return;
    reconciledRef.current[key] = true;
    // A dropped connection is exactly when these run, so a failed write has to
    // re-arm rather than latch — otherwise one unlucky moment leaves the room
    // wedged with no second attempt. Returning false asks for the same.
    Promise.resolve()
      .then(run)
      .then((ok) => { if (ok === false) delete reconciledRef.current[key]; })
      .catch(() => { delete reconciledRef.current[key]; });
  }, []);

  // Every guard is scoped to one phase, so a phase change re-arms them all.
  // Without this a one-shot that has already fired stays latched for the life
  // of the room — and the next time the room genuinely needed it, nothing would
  // happen. The host-migration key below is the one exception: it encodes the
  // outgoing host instead, because a lobby can need to migrate twice without
  // the view ever changing.
  useEffect(() => { reconciledRef.current = {}; }, [roomCode, state?.view]);

  // Game night's latch (shared/utils/night.js): once the ROOM is back in its
  // lobby, the next results screen is a new game, identical outcome or not.
  // Every device may write this; it is the same delete from each.
  useEffect(() => {
    if (!roomCode || !state || !nightLatchStale(night, state.view)) return;
    once('night:latch', () => remove(ref(getFirebaseDb(), `rooms/${roomCode}/state/night/counted`)));
  }, [roomCode, state, night, once]);

  // Last game's "Ready"s, once the room is back in its lobby: a rematch counts
  // its rounds from the start again, so its first keys would match them.
  const anyReady = Object.keys(ready).length > 0;
  useEffect(() => {
    if (!roomCode || !anyReady || !LOBBY_VIEWS.includes(state?.view)) return;
    once('ready:clear', () => remove(ref(getFirebaseDb(), `rooms/${roomCode}/state/ready`)));
  }, [roomCode, anyReady, state?.view, once]);

  // Friends see which room this device is in, and may join while it is a lobby
  // (services/friends.js, which sends nothing on a device with no friends). A
  // room gone, or a hook unmounted by a trip to the menu, is "Online" again.
  const lobbyOpen = LOBBY_VIEWS.includes(state?.view);
  const inRoom = roomCode != null && state != null;
  const leaveRef = useRef(leaveRoom);
  useEffect(() => { leaveRef.current = leaveRoom; }, [leaveRoom]);
  useEffect(() => {
    if (!inRoom || !gameIdRef.current) return undefined;
    // The way out goes along for a friend's invite, accepted from in here.
    setMyRoom({ game: gameIdRef.current, room: roomCode, joinable: lobbyOpen }, () => leaveRef.current());
    return () => setMyRoom(null);
  }, [inRoom, roomCode, lobbyOpen]);

  // The crown has to move before anything else: the host is the only one who
  // can start the game or move past a round end, so a room whose host has gone
  // is wedged until it does. Deliberately its own effect with no phase filter —
  // the lobby needs this most of all, being the one phase a room can sit in
  // indefinitely.
  //
  // Compares the *stored* hostId, never the derived one: in a legacy room the
  // derived value is players[0], and a transaction testing against that would
  // abort forever against the null actually in the tree.
  useEffect(() => {
    if (!roomCode || !state || !myPlayerId) return;
    const storedHostId = state.hostId ?? null;
    const needsHost = storedHostId === null
      // No crown was ever written (the room predates the host role). Claim one,
      // or its lobby stays unstartable for everyone.
      ? players.length > 0
      // Only migrate a host who is genuinely in the roster and genuinely gone.
      // activeIds still counts a player mid-drop, so this waits out the grace
      // window rather than moving the crown over a wifi blip.
      : players.some((p) => p.id === storedHostId) && !roster.activeIds.includes(storedHostId);
    if (!needsHost) return;

    const heir = nextHostId(players, roster.statuses);
    if (!heir || heir === storedHostId) return;
    // Keyed on the outgoing host so a second departure re-arms it — the
    // one-shot reset above is keyed on `view`, which never changes while a room
    // sits in the lobby. Every device races here; the compare-and-set picks
    // exactly one winner, so a slower device can't clobber a crown that has
    // already legitimately moved on.
    once(`host:${storedHostId ?? 'unset'}`, () => {
      const db = getFirebaseDb();
      return runTransaction(ref(db, `rooms/${roomCode}/state/hostId`), (cur) =>
        ((cur ?? null) === storedHostId ? heir : undefined)
      ).catch(() => {});
    });
  }, [roomCode, state, myPlayerId, players, roster, once]);

  return {
    uid, roomCode, myPlayerId, state, serverOffset, serverOffsetRef,
    // setSyncError for the rare caller that needs to report a failure *and*
    // return a value (guard() swallows the result); dismissSyncError for the UI.
    error, syncError, setSyncError, dismissError, dismissSyncError,
    createRoom, joinRoom, leaveRoom, exitRoom, updateMyProfile,
    patchState, setView, viewLeft, guard, bestEffort, once,
    handoff, lobbySettings,
    view: state?.view,
    hostId, isHost, hostName,
    players,
    // The roster minus anyone who left or timed out. Components should count
    // these, not `players`, for anything the room has to wait on.
    // While `alone`, all of these still hold the last player to leave.
    activePlayers,
    activeIds: gameRoster.activeIds,
    departedIds: gameRoster.departedIds,
    alone,
    playerStatuses: roster.statuses,
    dropping: roster.dropping,
    roster: gameRoster, rosterRef: gameRosterRef,
    graceMs: GRACE_MS,
  };
}
