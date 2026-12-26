import { connect, isPermissionDenied } from './connection';
import { makeResult, normalizeResults } from '../utils/results';

// Saved games' network half (the design is in utils/results.js; the rules are
// database.rules.json's `results`). Loads nothing until it is called, and only
// an online room or a scoreboard calls it.

/**
 * Keeps a finished game for everyone who played. EVERY device at the table
 * calls this with the same `id`, so one closed tab loses nothing; the rules take
 * the first and refuse the rest, since a saved game is never written over.
 */
export async function saveResult({ id, room, ...outcome }) {
  const fb = await connect();
  const mine = fb.at(`results/${fb.uid}/${id}`);
  if ((await fb.get(mine)).exists()) return; // saved already, or a refresh
  const uids = (await fb.get(fb.at(`rooms/${room}/claims`))).val();
  const record = makeResult({ id, room, ...outcome, uids });
  if (!record || !(fb.uid in record.players)) return;
  try {
    await fb.update(fb.at('/'), Object.fromEntries(
      Object.keys(record.players).map((uid) => [`results/${uid}/${id}`, record]),
    ));
  } catch (e) {
    if (!isPermissionDenied(e)) throw e; // refused: another device got there first
  }
}

/** This device's saved games, oldest first: `{ uid, results }`. `range` is monthRange's, or null for all time. */
export async function readResults(range = null) {
  const fb = await connect();
  const mine = fb.at(`results/${fb.uid}`);
  const asked = range
    ? fb.query(mine, fb.orderByKey(), fb.startAt(String(range.from)), fb.endAt(String(range.to)))
    : mine;
  return { uid: fb.uid, results: normalizeResults((await fb.whenAuthed(() => fb.get(asked))).val()) };
}
