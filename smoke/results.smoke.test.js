import { describe, it, expect } from 'vitest';
import { ref, get, set, update, query, orderByKey, startAt, endAt } from 'firebase/database';
import { REPO, device, firebaseDevice, profile, until } from './harness';

// Saved games (src/shared/services/results.js) against the real rules: a table
// of devices all reporting one game saves it once, for everybody, and nobody
// else can read, write or change it.

const PERMISSION = /permission/i;
const refused = (p) => expect(p).rejects.toThrow(PERMISSION);

async function table(labels, names) {
  const devices = labels.map((l) => device(l, 'src/games/anipeek/hooks/usePeekRoom.js', 'usePeekRoom'));
  for (const d of devices) {
    await d.mount();
    // Straight after its own mount, so it is this device's copy of the module.
    d.results = await import(/* @vite-ignore */ `${REPO}/src/shared/services/results.js`);
  }
  let code;
  await devices[0].act(async (r) => { code = await r.createRoom(profile(names[0])); });
  for (let i = 1; i < devices.length; i++) await devices[i].act((r) => r.joinRoom(code, profile(names[i])));
  await until(() => devices.every((d) => d.r.players.length === devices.length), { what: 'everyone is seated' });
  return { devices, code };
}
const seats = ['ada', 'bo', 'cat'];
const line = { game: 'anipeek', title: 'AniPeek', results: [{ name: 'Ada', pts: 2 }, { name: 'Bo', pts: 1 }, { name: 'Cat', pts: 0 }] };
const outcome = { game: 'anipeek', table: seats.map((id) => ({ id, name: id })), winnerIds: ['ada'], places: { ada: 1, bo: 2, cat: 3 } };
// Everybody's final results at once, in ONE act: overlapping ones break React's queue.
async function finish(devices, code) {
  if (devices[0].r.view === 'lobby') {
    await devices[0].act((r) => r.setView('results')); // in a lobby the night's latch re-arms
    await until(() => devices.every((d) => d.r.view === 'results'), { what: 'the results reach everyone' });
  }
  await devices[0].act(() => Promise.all(devices.map(async (d) => {
    const id = await d.r.handoff.recordNight(line);
    await d.results.saveResult({ id, room: code, ...outcome });
  })));
}
const mine = async (d) => (await d.results.readResults()).results;

describe('saved games', () => {
  it('keeps one game for the whole table, however many devices report it', async () => {
    const { devices, code } = await table(['re-a', 're-b', 're-c'], ['Ada', 'Bo', 'Cat']);
    const [A, B, C] = devices;
    try {
      await finish(devices, code);
      await finish([B], code); // a refresh on the results
      const [game] = await mine(A);
      expect(game).toMatchObject({ game: 'anipeek', players: { [A.r.uid]: 1, [B.r.uid]: 2, [C.r.uid]: 3 } });
      for (const d of devices) expect(await mine(d)).toEqual([game]);

      // By month: a range of keys.
      const inRange = (from, to) => get(query(ref(A.db, `results/${A.r.uid}`), orderByKey(), startAt(String(from)), endAt(String(to))));
      expect((await inRange(game.at, game.at + 1)).size).toBe(1);
      expect((await inRange(game.at + 1, game.at + 9)).size).toBe(0);
      expect((await inRange(game.at - 9, game.at)).size).toBe(0);
    } finally {
      devices.forEach((d) => d.unmount());
    }
  });

  it('refuses outsiders, changes, and anything out of shape', async () => {
    const { devices, code } = await table(['rf-a', 'rf-b', 'rf-c'], ['Ada', 'Bo', 'Cat']);
    const [A, B, C] = devices;
    try {
      await finish(devices, code);
      const [game] = await mine(A);
      const [a, b, c] = devices.map((d) => d.r.uid);
      const out = firebaseDevice('rf-out');
      const outUid = await out.ensureSignedIn();
      await refused(get(ref(B.db, `results/${a}`)));
      await refused(get(ref(B.db, 'results')));
      await refused(set(ref(A.db, `results/${a}/${game.id}`), null));
      await refused(set(ref(A.db, `results/${a}/${game.id}/players/${a}`), 2));

      const at = game.at + 1;
      const record = { at, room: code, game: 'anipeek', players: { [a]: 1, [b]: 2 } };
      const save = (d, uids, over = {}, id = `${at}_${code}`) => update(ref(d.db), Object.fromEntries(
        uids.map((uid) => [`results/${uid}/${id}`, { ...record, ...over }]),
      ));
      await refused(save(out, [a, b]));
      await refused(save(out, [outUid], { players: { [outUid]: 1, [a]: 2 } }));
      await refused(save(C, [a, b])); // at the table, not in the game
      await refused(save(A, [a, c])); // Cat did not play it
      await refused(save(A, [a, b], { extra: 1 }));
      await refused(save(A, [a, b], {}, `${at + 1}_${code}`));
      await refused(save(A, [a, b], { at: 5 }, `5_${code}`));
      await refused(save(A, [a, outUid], { players: { [a]: 1, [outUid]: 2 } }));
      await save(A, [a, b]);
      expect(await mine(B)).toHaveLength(2);
      expect(await mine(C)).toHaveLength(1);

      // Deleting an account (account.js): the whole list goes, once the uid is
      // closed for good, and nothing can be saved under it again.
      const closed = (d, uid) => ref(d.db, `closed/${uid}`);
      await refused(set(ref(C.db, `results/${c}`), null));
      await refused(set(closed(A, c), true));
      await set(closed(C, c), true);
      await refused(set(closed(C, c), null));
      await set(ref(C.db, `results/${c}`), null);
      await refused(set(ref(C.db, `results/${c}/${game.id}`), {
        at: game.at, room: code, game: 'anipeek', players: { [a]: 2, [c]: 1 },
      }));
      expect(await mine(A)).toHaveLength(2);
    } finally {
      devices.forEach((d) => d.unmount());
    }
  });
});
