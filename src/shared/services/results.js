import { connect, isPermissionDenied } from './connection';
import { makeResult, normalizeResults } from '../utils/results';

// Saved games' network half (the design is in utils/results.js; the rules are
// database.rules.json's `results`). Loads nothing until it is called, and only
// an online room or a scoreboard calls it.

// The game this device last saw saved, for "Save this group?" (SaveGroup.jsx):
// the save lands after the results screen has mounted.
let last = null;
const listeners = new Set();
export function subscribeSaved(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export const lastSaved = () => last;

/**
 * Keeps a finished game for everyone who played, and resolves it as saved
 * (`{ id, ...record }`), or null. EVERY device at the table calls this with the
 * same `id`, so one closed tab loses nothing; the rules take the first and
 * refuse the rest, since a saved game is never written over.
 */
export async function saveResult({ id, room, ...outcome }) {
  const fb = await connect();
  const mine = fb.at(`results/${fb.uid}/${id}`);
  let record = (await fb.get(mine)).val(); // there already: another device, or a refresh
  if (!record) {
    const uids = (await fb.get(fb.at(`rooms/${room}/claims`))).val();
    const made = makeResult({ id, room, ...outcome, uids });
    if (!made || !(fb.uid in made.players)) return null;
    try {
      await fb.update(fb.at('/'), Object.fromEntries(
        Object.keys(made.players).map((uid) => [`results/${uid}/${id}`, made]),
      ));
      record = made;
    } catch (e) {
      if (!isPermissionDenied(e)) throw e;
      record = (await fb.get(mine)).val(); // another device got there first
    }
  }
  if (!record) return null;
  last = { id, ...record };
  for (const fn of listeners) fn();
  return last;
}

/** A results node by monthRange's `range`, or whole for null. */
export const rangeOf = (fb, path, range) => (range
  ? fb.query(fb.at(path), fb.orderByKey(), fb.startAt(String(range.from)), fb.endAt(String(range.to)))
  : fb.at(path));

export const ownResults = async (fb, range) => normalizeResults(
  (await fb.whenAuthed(() => fb.get(rangeOf(fb, `results/${fb.uid}`, range)))).val(),
);

/** This device's saved games, oldest first: `{ uid, results }`. */
export async function readResults(range = null) {
  const fb = await connect();
  return { uid: fb.uid, results: await ownResults(fb, range) };
}

/** Its latest `n`. */
export async function readLatest(n) {
  const fb = await connect();
  return normalizeResults((await fb.get(fb.query(fb.at(`results/${fb.uid}`), fb.orderByKey(), fb.limitToLast(n)))).val());
}
