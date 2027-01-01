import { afterAll, describe, expect, it } from 'vitest';
import { get, ref, set } from 'firebase/database';
import { device, profile, until } from './harness';

// What the rules refuse a hand-made request, whatever the app itself would ask
// (2027-01-01): hidden cards from outside the room or the wrong seat, and a seat
// in a game that has started.
const all = [];
const mk = (n) => {
  const d = device(`rules-${n}`, 'src/games/aniout/hooks/useOutRoom.js', 'useOutRoom');
  all.push(d);
  return d;
};
afterAll(() => all.forEach((d) => d.unmount()));

const NO = /permission/i;
const wrote = (d, path, value) => set(ref(d.db, path), value).then(() => 'OK', (e) => String(e.message));
const read = (d, path) => get(ref(d.db, path)).then((s) => s.val(), (e) => String(e.message));

describe('what a room’s rules refuse', () => {
  it('keeps hidden cards to the people they are for, and a started room shut', async () => {
    const A = await mk('a').mount();
    let code;
    await A.act(async (r) => { code = await r.createRoom(profile('Ada')); });
    const B = await mk('b').mount();
    await B.act((r) => r.joinRoom(code, profile('Bo')));
    await until(() => A.r.players.length === 2, { what: 'Bo joined' });
    const C = await mk('c').mount();
    const at = `rooms/${code}`;
    const cUid = C.r.uid;

    // Bo's hidden character: everyone at the table but Bo.
    expect(await wrote(A, `${at}/assignments/bo`, { x: 1 })).toBe('OK');
    expect(await read(A, `${at}/assignments/bo`)).toEqual({ x: 1 });
    expect(await read(B, `${at}/assignments/bo`)).toMatch(NO);
    expect(await read(C, `${at}/assignments/bo`)).toMatch(NO);
    expect(await wrote(C, `${at}/assignments/bo`, { x: 2 })).toMatch(NO);

    // Somebody else's seat.
    expect(await wrote(C, `${at}/memberUids/${cUid}`, 'bo')).toMatch(NO);

    // A seat named before its owner arrives opens nothing once they have it.
    expect(await wrote(C, `${at}/memberUids/${cUid}`, 'dee')).toBe('OK');
    const D = await mk('d').mount();
    await D.act((r) => r.joinRoom(code, profile('Dee')));
    await until(() => A.r.players.length === 3, { what: 'Dee joined' });
    expect(await wrote(A, `${at}/secrets/dee`, 'card')).toBe('OK');
    expect(await read(D, `${at}/secrets/dee`)).toBe('card');
    expect(await read(C, `${at}/secrets/dee`)).toMatch(NO);

    // Started: nobody new, while those in it can still come back.
    expect(await wrote(A, `${at}/open`, false)).toBe('OK');
    const E = await mk('e').mount();
    expect(await wrote(E, `${at}/memberUids/${E.r.uid}`, 'eve')).toMatch(NO);
    expect(await read(E, `${at}/state`)).toMatch(NO);
    expect(await wrote(B, `${at}/memberUids/${B.r.uid}`, 'bo')).toBe('OK');
  });
});
