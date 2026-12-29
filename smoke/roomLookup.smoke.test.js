import { afterAll, describe, expect, it } from 'vitest';
import { get, ref, set } from 'firebase/database';
import { REPO, device, profile, until } from './harness';

// "Join a room" on the menu (src/shared/services/roomLookup.js) against the
// real rules: createRoom labels the room with its game, a device outside the
// room may read that label and nothing may change it.
//
// The hub hands a game its id through the invite context, which the harness
// mounts no hook inside, so the context's hook is stood in for.
const context = () => ({ InviteContext: null, useInvite: () => ({ gameId: 'aniout' }) });
const all = [];
const mk = (n) => {
  const d = device(`look-${n}`, 'src/games/aniout/hooks/useOutRoom.js', 'useOutRoom', {
    extraMocks: { 'src/shared/context/inviteContext.js': context },
  });
  all.push(d);
  return d;
};
afterAll(() => all.forEach((d) => d.unmount()));

const tried = (d, path, value) => set(ref(d.db, path), value).then(() => 'OK', (e) => String(e.message));

describe('finding a room by its code', () => {
  it('labels a new room, and lets an outsider read the label but not write it', async () => {
    const A = await mk('a').mount();
    let code;
    await A.act(async (r) => { code = await r.createRoom(profile('Ada')); });
    const B = await mk('b').mount();
    // Imported after B mounted, so it runs on B's sign-in and connection.
    const { findRoom } = await import(/* @vite-ignore */ `${REPO}/src/shared/services/roomLookup.js`);
    expect(await findRoom(code.toLowerCase(), ['aniout'])).toEqual({ gameId: 'aniout', code });
    await expect(findRoom(code, ['anitune'])).rejects.toThrow(/invite link/);

    expect(await tried(B, `rooms/${code}/game`, 'anitune')).toMatch(/permission/i);
    // Written once: not even the host may change it.
    expect(await tried(A, `rooms/${code}/game`, 'anitune')).toMatch(/permission/i);
    expect((await get(ref(B.db, `rooms/${code}/game`))).val()).toBe('aniout');

    await B.act((r) => r.joinRoom(code, profile('Bo')));
    await until(() => A.r.players.length === 2, { what: 'Bo joined' });
  });

  it("refuses another game's room and leaves no trace in it", async () => {
    const A = await mk('host').mount();
    let code;
    await A.act(async (r) => { code = await r.createRoom(profile('Ada')); });
    const B = device('look-tune', 'src/games/anitune/hooks/useAniTuneRoom.js', 'useAniTuneRoom', {
      extraMocks: { 'src/shared/context/inviteContext.js': () => ({ InviteContext: null, useInvite: () => ({ gameId: 'anitune' }) }) },
    });
    all.push(B);
    await B.mount();
    let error = null;
    await B.act(async (r) => { error = await r.joinRoom(code, profile('Bo')).then(() => null, (e) => e); });
    expect(error?.gameId).toBe('aniout');
    expect(B.r.roomCode).toBeNull();
    // Not a member, so the same player can still join from the right game.
    expect((await get(ref(B.db, `rooms/${code}/claims/bo`))).val()).toBeNull();
    expect(A.r.players.map((p) => p.id)).toEqual(['ada']);
  });
});
