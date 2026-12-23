import { storage } from './storage';
import {
  CREWS_KEY, CREW_CODE_RE, OUTBOX_KEY, cleanCrewCode, cleanCrewName, crewLinesForGame, dropStale,
  generateCrewCode, normalizeCrew, normalizeCrews, normalizeOutbox, queueCrewLines,
} from '../utils/crew';

// The crew board's network half (the pure half and the design are in
// utils/crew.js; the rules in database.rules.json's `crews`).
//
// FIREBASE IS IMPORTED DYNAMICALLY, as in reports.js and for its reason: the
// hub calls into this file (the board, the outbox flush when the menu comes
// up) and a static import would put the SDK back into the hub's first paint.
// And for one more: useRecordResult calls `postCrewGame` from every game's
// results screen, including local games on a device with no crew, which must
// touch no network at all. Here nothing is imported until a crew exists.
//
// THE OUTBOX IS THE ONLY WAY A LINE IS SENT. A finished game's lines go into
// localStorage first and are sent from there, so a local game played with no
// signal (the service worker's whole point) is posted the next time the arcade
// is open with one. Each queued line carries its key in the crew, made when it
// was queued, so a resend is the same write: the rule refuses a line that
// exists, and a refusal drops the line, so a send whose answer was lost never
// counts twice and a line the rules will never take is never retried forever.

export function readCrews() {
  return normalizeCrews(storage.getItem(CREWS_KEY));
}

function saveCrews(crews) {
  storage.setItem(CREWS_KEY, normalizeCrews(crews));
}

function readOutbox() {
  return normalizeOutbox(storage.getItem(OUTBOX_KEY));
}

function saveOutbox(outbox) {
  if (outbox.length) storage.setItem(OUTBOX_KEY, outbox);
  else storage.removeItem(OUTBOX_KEY);
}

// useRoomCore's test, for the same answer: a refusal from the rules.
const isPermissionDenied = (e) => /permission/i.test(`${e?.code ?? ''} ${e?.message ?? ''}`);

// The connection, made once per page and shared: one sign-in check, not one
// per line sent. A failure is forgotten rather than kept, so the next try
// (signal back, the chunk loadable again) starts over.
let connection = null;
function connect() {
  connection ??= (async () => {
    const fb = await import('./firebase');
    if (!fb.firebaseEnabled) throw new Error('Crews need the online database, which this build does not have.');
    const uid = await fb.ensureSignedIn();
    const { ref, get, set, remove } = await import('firebase/database');
    const db = fb.getFirebaseDb();
    return { uid, at: (path) => ref(db, path), get, set, remove };
  })();
  connection.catch(() => { connection = null; });
  return connection;
}

function remember(crew) {
  saveCrews([...readCrews().filter((c) => c.code !== crew.code), crew]);
  return crew;
}

/**
 * Makes a crew and puts this device in it: `{ code, name }`. Three writes,
 * one after another, never one batch, because each rule reads the one before
 * it in the tree as it stood (the multi-path trap, online-rooms.md): the claim
 * on `createdAt`, then this device's membership, then the name.
 */
export async function createCrew(name) {
  const fb = await connect();
  const crewName = cleanCrewName(name) || 'Our crew';
  let code = null;
  for (let attempt = 0; attempt < 6 && !code; attempt++) {
    const candidate = generateCrewCode();
    try {
      // The rule takes a `createdAt` only where there is none, so a taken
      // code is a refusal, not an overwrite: no transaction (which would need
      // to READ a crew this device is not in, which the rules refuse).
      await fb.set(fb.at(`crews/${candidate}/createdAt`), Date.now());
      code = candidate;
    } catch (e) {
      if (!isPermissionDenied(e)) throw e;
    }
  }
  if (!code) throw new Error('Could not make a crew. Try again.');
  await fb.set(fb.at(`crews/${code}/members/${fb.uid}`), true);
  await fb.set(fb.at(`crews/${code}/name`), crewName);
  return remember({ code, name: crewName });
}

/** Puts this device in an existing crew: `{ code, name }`. Rejects with a sentence to show. */
export async function joinCrew(rawCode) {
  const code = cleanCrewCode(rawCode);
  if (!CREW_CODE_RE.test(code)) throw new Error('A crew code is five letters and numbers.');
  const fb = await connect();
  try {
    await fb.set(fb.at(`crews/${code}/members/${fb.uid}`), true);
  } catch (e) {
    // The membership rule wants the crew's `createdAt`: no crew, no join.
    if (isPermissionDenied(e)) throw new Error(`There is no crew ${code}. Check the code.`);
    throw e;
  }
  const name = (await fb.get(fb.at(`crews/${code}/name`))).val();
  return remember({ code, name: typeof name === 'string' && name ? name : code });
}

/**
 * Takes this device out of a crew. Its posted lines stay (leaving
 * is not an undo, and the rules let only a member undo), and its queued ones for that crew are dropped, since the
 * rules would refuse them now. Forgotten here even if the network write fails:
 * leaving is the player's call, and a stale membership only lets this device
 * read a board it no longer shows.
 */
export async function leaveCrew(code) {
  saveCrews(readCrews().filter((c) => c.code !== code));
  saveOutbox(readOutbox().filter((item) => item.code !== code));
  try {
    const fb = await connect();
    await fb.remove(fb.at(`crews/${code}/members/${fb.uid}`));
  } catch {
    // Offline or refused: the device has already stopped posting there.
  }
}

/** One crew, read once: `{ name, lines, uid }`, `uid` being this device's, which its own lines carry as `by`. The board refetches on open and on Refresh, never subscribes. */
export async function readCrew(code) {
  const fb = await connect();
  const crew = normalizeCrew((await fb.get(fb.at(`crews/${code}`))).val(), code);
  // A rename on another device, or a crew joined before names were read.
  const mine = readCrews();
  if (mine.some((c) => c.code === code && c.name !== crew.name)) {
    saveCrews(mine.map((c) => (c.code === code ? { ...c, name: crew.name } : c)));
  }
  return { ...crew, uid: fb.uid };
}

let flushing = null;

/**
 * Sends whatever is queued. One flush at a time (a second call shares the
 * first's promise). A line the server took, or refused, leaves the outbox;
 * anything else (no signal, the Firebase chunk not loading) stays for next
 * time. Offline it does nothing, since a Firebase write with no connection
 * neither resolves nor rejects until one comes back.
 */
export function flushCrewOutbox() {
  if (flushing) return flushing;
  if (!readOutbox().length || isOffline()) return Promise.resolve();
  flushing = (async () => {
    try {
      const fb = await connect();
      const pending = dropStale(readOutbox(), Date.now());
      const done = new Set();
      await Promise.all(pending.map(async (item) => {
        try {
          // `by` is what lets this device, and only it, undo the line. Added
          // here and not when it was queued: a device that has only ever
          // played offline has no uid yet.
          await fb.set(fb.at(`crews/${item.code}/lines/${item.key}`), { ...item.line, by: fb.uid });
          done.add(item.key);
        } catch (e) {
          if (isPermissionDenied(e)) done.add(item.key);
        }
      }));
      // Re-read: a game may have finished while these were in flight.
      saveOutbox(dropStale(readOutbox(), Date.now()).filter((item) => !done.has(item.key)));
    } catch {
      // No signal or no chunk: everything stays queued.
    } finally {
      flushing = null;
    }
  })();
  return flushing;
}

const isOffline = () => globalThis.navigator?.onLine === false;

/**
 * Takes a posted game back: deletes the lines at `refs` (`[{ code, key }]`),
 * within UNDO_MS of the game ending. Rejects with a sentence to show. It
 * touches the board only: play history, achievements and the game night keep
 * the game, which was still played.
 *
 * The outbox is emptied of them FIRST, or a later flush would post them again.
 * After that, a line may have been sent whatever the outbox said (a send whose
 * answer was lost stays queued), so each is deleted on the server too; one that
 * never got there is refused by the rule, which wants its `by`, and the read
 * after a refusal is what tells "not there" from "too late".
 */
export async function undoCrewLines(refs) {
  const keys = new Set(refs.map((r) => r.key));
  const outbox = readOutbox();
  const queued = outbox.filter((item) => keys.has(item.key)).length;
  saveOutbox(outbox.filter((item) => !keys.has(item.key)));
  if (isOffline()) {
    // Never sent, so there is nothing on the server to delete. Not while a
    // flush is in flight: the SDK holds that write and sends it on reconnect.
    if (queued === refs.length && !flushing) return;
    // Refused rather than tried: an offline delete neither resolves nor rejects.
    throw new Error('Connect to the internet to undo this.');
  }
  let late = false;
  try {
    // A line on its way must land before it can be deleted.
    await flushing;
    const fb = await connect();
    await Promise.all(refs.map(async ({ code, key }) => {
      const line = fb.at(`crews/${code}/lines/${key}`);
      try {
        await fb.remove(line);
      } catch (e) {
        if (!isPermissionDenied(e)) throw e;
        if ((await fb.get(line)).exists()) late = true;
      }
    }));
  } catch {
    throw new Error('Couldn’t undo that. Check your connection and try again.');
  }
  if (late) throw new Error('It’s too late to undo this game.');
}

// The last game this device posted, for the final results screen's crew line
// (Results.jsx's CrewLine): `{ at, crews: [name], lines: [{ name, pts }], refs, queued }`,
// `refs` being what its Undo hands undoCrewLines: the lines in every crew.
// Before it, posting was silent, and a crew board nobody sees move is easy to
// forget you are on. Kept in memory and nowhere else: the line is about THIS
// results screen, and the post happens in useRecordResult's effect, after the
// line has mounted, which is why it is a store the line subscribes to rather
// than a value it reads once (useAchievements' version counter, the same way).
//
// `queued` is navigator.onLine at posting time, the flush's own test for "do
// not even try". A connection that says online and is not still reads as sent;
// the outbox sends it later all the same, so the line is only ever early.
let lastPost = null;
const postListeners = new Set();

export function subscribeCrewPosts(fn) {
  postListeners.add(fn);
  return () => postListeners.delete(fn);
}

export const lastCrewPost = () => lastPost;

/**
 * A finished game, from useRecordResult: queues its lines for every crew this
 * device is in, then sends them. `forIds` are the players history just took a
 * line for. Does nothing, and loads nothing, on a device in no crew.
 */
export function postCrewGame({ game, table, winnerIds, places, forIds }) {
  const crews = readCrews();
  if (!crews.length || !forIds?.length) return;
  const at = Date.now();
  const lines = crewLinesForGame({ game, table, winnerIds, places, forIds, at });
  if (!lines.length) return;
  const outbox = queueCrewLines(readOutbox(), crews, lines);
  saveOutbox(outbox);
  lastPost = {
    at,
    crews: crews.map((c) => c.name),
    lines: lines.map(({ name, pts }) => ({ name, pts })),
    // The new lines are the outbox's last ones, one for each crew and person.
    refs: outbox.slice(-crews.length * lines.length).map(({ code, key }) => ({ code, key })),
    queued: isOffline(),
  };
  for (const fn of postListeners) fn();
  flushCrewOutbox();
}
