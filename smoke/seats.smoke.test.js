import { describe, it, expect, afterAll } from 'vitest';
import { act } from '@testing-library/react';
import { get, ref, set } from 'firebase/database';
import { device, profile, seatTable, until, syncErrors } from './harness';

// Each player is written to a slot of their own in the room's list
// (useRoomCore's writeSeat), not as part of the whole list. What that puts at
// risk is two devices choosing one slot, so these all write at the same moment.
//
// Both homes of the list: AniGuess keeps it inside its session.
const all = [];
const GAMES = [
  ['players', 'src/games/categories/hooks/useCategoriesRoom.js', 'useCategoriesRoom', (r) => r.players],
  ['gameSession/players', 'src/games/aniguess/hooks/useRoom.js', 'useRoom', (r) => r.gameSession?.players],
];
afterAll(() => all.forEach((d) => d.unmount()));

const NAMES = ['Ann', 'Ben', 'Cy', 'Di'];

describe.each(GAMES)('seats at %s', (path, file, hook, list) => {
  const mk = (n) => { const d = device(n, file, hook); all.push(d); return d; };
  const ids = (d) => (list(d.r) ?? []).map((p) => p.id);
  const stored = async (d, code) => (await get(ref(d.db, `rooms/${code}/state/${path}`))).val();

  it('seats everybody who joins at the same moment, once each', async () => {
    const devs = NAMES.map((n) => mk(`${n}-same-${path}`));
    const [host, ...guests] = devs;
    for (const d of devs) await d.mount();
    let code;
    await host.act(async (r) => { code = await r.createRoom(profile('Ann')); });
    // The host's own list changes in the middle of it, and neither is lost.
    // One act around them all: a `d.act` each would overlap, and React then stops
    // rendering every hook mounted afterwards.
    await act(() => Promise.all([
      ...guests.map((d, i) => d.r.joinRoom(code, profile(NAMES[i + 1]))),
      host.r.updateMyProfile({ ...profile('Ann'), portraitKey: 'fresh' }),
    ]));
    await until(() => devs.every((d) => ids(d).length === 4), { what: 'four on every roster' });
    expect([...ids(host)].sort()).toEqual(['ann', 'ben', 'cy', 'di']);
    devs.forEach((d) => expect(ids(d)).toEqual(ids(host)));
    await until(() => devs.every((d) => list(d.r)[0].portraitKey === 'fresh'), { what: 'the host’s update' });

    // Somebody else's tap (a suggested next game) leaves every list alone, down to the object, and the
    // next real change to one still reaches everybody.
    const kept = devs.map((d) => list(d.r));
    await guests[0].act(() => set(ref(guests[0].db, `rooms/${code}/state/wishes/ben`), 'anirank'));
    await until(() => devs.every((d) => d.r.handoff.wishes.ben === 'anirank'), { what: 'the tap' });
    devs.forEach((d, i) => expect(list(d.r)).toBe(kept[i]));
    await guests[1].act((r) => r.updateMyProfile({ ...profile('Cy'), portraitKey: 'newer' }));
    await until(() => devs.every((d) => list(d.r).find((p) => p.id === 'cy').portraitKey === 'newer'), { what: 'the later update' });
    expect(syncErrors(devs)).toEqual([]);
  });

  it('gives a rejoin its own slot back, and seats people past a gap', async () => {
    const devs = NAMES.slice(0, 3).map((n) => mk(`${n}-gap-${path}`));
    const late = mk(`Di-gap-${path}`);
    const [host, , cy] = devs;
    const code = await seatTable(devs, NAMES.slice(0, 3).map((n) => profile(n)));

    // What a Start that shrinks the list under a join leaves behind.
    await set(ref(host.db, `rooms/${code}/state/${path}/1`), null);
    await until(() => ids(host).join() === 'ann,cy', { what: 'the gap closed on screen' });

    await cy.act((r) => r.joinRoom(code, { ...profile('Cy'), portraitKey: 'again' }));
    await late.mount();
    await late.act((r) => r.joinRoom(code, profile('Di')));
    await until(() => [host, cy, late].every((d) => ids(d).join() === 'ann,cy,di'), { what: 'three seated' });
    expect(list(host.r)[1].portraitKey).toBe('again');
    const raw = await stored(host, code);
    expect([raw[2]?.id, raw[3]?.id]).toEqual(['cy', 'di']);
  });
});
