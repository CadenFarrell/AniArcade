import { describe, it, expect, vi } from 'vitest';
import { get, set, update, remove, serverTimestamp } from 'firebase/database';
import { until } from './harness';
import { befriend, friendDevice } from './friendDevice';

// Groups (src/shared/services/groups.js) against the real rules: in only by
// accepting, a board of the games everybody played, who may do what to whom,
// and copies of games that must match the real ones.

const PERMISSION = /permission/i;
const refused = (p) => expect(p).rejects.toThrow(PERMISSION);
const groupOf = (d) => d.friends.friendsState().groups[0] ?? null;
const invitesOf = (d) => d.friends.friendsState().groupInvites;
const person = (d, name, over = {}) => ({ uid: d.uid, name, ...over });

// A room with these devices in it, by the rules' own path.
async function roomOf(devices, code) {
  await set(devices[0].at(`rooms/${code}/createdAt`), Date.now());
  for (const [i, d] of devices.entries()) await set(d.at(`rooms/${code}/memberUids/${d.uid}`), `p${i}`);
  let at = Date.now() - 60_000;
  // Saves a finished game, best first, and gives its id.
  return async (...table) => {
    at += 1;
    const record = { at, room: code, game: 'aniname', players: Object.fromEntries(table.map((d, i) => [d.uid, i + 1])) };
    const id = `${at}_${code}`;
    await update(table[0].at('/'), Object.fromEntries(table.map((d) => [`results/${d.uid}/${id}`, record])));
    return id;
  };
}
const board = async (d) => (await d.groups.readGroupGames(groupOf(d), null)).map((g) => g.id);

describe('groups', () => {
  it('counts the games everybody played, through joining, adding, removing and leaving', async () => {
    const [ada, bo, cy, dee] = [await friendDevice('gr-ada'), await friendDevice('gr-bo'), await friendDevice('gr-cy'), await friendDevice('gr-dee')];
    await befriend(ada, bo, ['Ada', 'Bo']);
    await befriend(ada, cy, ['Ada', 'Cy']);
    await befriend(bo, dee, ['Bo', 'Dee']);
    const play = await roomOf([ada, bo, cy, dee], 'HJKMN');
    const before = await play(ada, bo, cy); // before there was a group

    await ada.groups.createGroup('Us', [person(bo, 'Bo'), person(cy, 'Cy')], 'Ada');
    // Ada's own group reaches her by a listener too, and can land after the invites.
    await until(() => groupOf(ada) && invitesOf(bo).length === 1 && invitesOf(cy).length === 1, { what: 'Ada has the group and both are asked' });
    expect(groupOf(bo)).toBeNull();
    await refused(get(bo.at(`groups/${groupOf(ada).id}`)));
    await bo.groups.joinGroup(invitesOf(bo)[0], 'Bo');
    await cy.groups.joinGroup(invitesOf(cy)[0], 'Cy');
    await until(() => [ada, bo, cy].every((d) => groupOf(d)?.members.length === 3), { what: 'all three are in' });
    expect(invitesOf(bo)).toEqual([]);

    await play(ada, bo); // without Cy: not the group's
    const extra = await play(dee, cy, bo, ada); // with somebody extra: it is
    expect(await board(cy)).toEqual([before, extra]);

    // Anyone renames, and adds their own friends. Older games go on counting without them.
    await bo.groups.renameGroup(groupOf(bo), 'Us four');
    await bo.groups.addToGroup(groupOf(bo), person(dee, 'Dee'), 'Bo');
    await until(() => invitesOf(dee).length === 1, { what: 'Dee is asked' });
    await dee.groups.joinGroup(invitesOf(dee)[0], 'Dee');
    await until(() => groupOf(dee)?.members.length === 4 && groupOf(ada)?.name === 'Us four', { what: 'Dee is in' });
    expect(await board(dee)).toEqual([before, extra]); // the first is not one Dee played

    // Only the maker removes, and the games stay.
    await expect(cy.groups.removeFromGroup(groupOf(cy), dee.uid)).rejects.toThrow(/Only the person who made/);
    await ada.groups.removeFromGroup(groupOf(ada), cy.uid);
    await until(() => groupOf(cy) === null && groupOf(ada).members.length === 3, { what: 'Cy is out' });
    await refused(get(cy.at(`groupResults/${groupOf(ada).id}`)));
    expect(await board(ada)).toEqual([before, extra]);

    // A maker who leaves hands over, and the last one out takes it all away.
    const { id } = groupOf(ada);
    await ada.groups.leaveGroup(groupOf(ada));
    await until(() => groupOf(ada) === null && groupOf(bo).maker === bo.uid && groupOf(bo).members.length === 2, { what: 'Bo takes over' });
    await dee.groups.leaveGroup(groupOf(dee));
    await until(() => groupOf(bo).members.length === 1, { what: 'Bo is alone' });
    await bo.groups.leaveGroup(groupOf(bo));
    await until(() => groupOf(bo) === null, { what: 'the group is gone' });
    expect((await get(bo.at(`playerGroups/${bo.uid}`))).exists()).toBe(false);
    await refused(get(bo.at(`groups/${id}`)));
  });

  it('asks a table that has played together, friends or not, and takes no for an answer', async () => {
    const [eve, fin, gus] = [await friendDevice('gr-eve'), await friendDevice('gr-fin'), await friendDevice('gr-gus')];
    // As on a results screen, which holds the watch: none of them has a friend.
    [eve, fin, gus].forEach((d) => d.friends.holdFriends());
    const play = await roomOf([eve, fin, gus], 'PQRST');
    const game = await play(eve, fin, gus);
    await until(() => [eve, fin, gus].every((d) => d.friends.friendsState().phase === 'ready'), { what: 'all are watching' });
    await expect(eve.groups.createGroup('Us', [person(fin, 'Fin')], 'Eve')).rejects.toThrow(/Couldn’t make/);
    await eve.groups.createGroup('Us', [person(fin, 'Fin', { game }), person(gus, 'Gus', { game })], 'Eve');
    await until(() => invitesOf(fin).length === 1 && invitesOf(gus).length === 1, { what: 'both are asked' });
    await gus.groups.cancelGroupInvite(invitesOf(gus)[0].id);
    await fin.groups.joinGroup(invitesOf(fin)[0], 'Fin');
    await until(() => groupOf(eve)?.members.length === 2 && groupOf(eve).invited.length === 0, { what: 'Fin is in, Gus is not' });

    // Groupmates may be called into a room without being friends; a stranger may not.
    await set(eve.at('rooms/PQRST/open'), true);
    eve.friends.setMyRoom({ game: 'aniname', room: 'PQRST', joinable: true });
    await expect(eve.friends.inviteToRoom(person(gus, 'Gus'), 'Eve', groupOf(eve).id)).rejects.toThrow(/Couldn’t invite/);
    await expect(eve.friends.inviteToRoom(person(fin, 'Fin'), 'Eve')).rejects.toThrow(/Couldn’t invite/);
    await eve.friends.inviteToRoom(person(fin, 'Fin'), 'Eve', groupOf(eve).id);
    await until(() => fin.friends.friendsState().invites.length === 1, { what: 'the invite arrives' });
    await refused(get(eve.at(`status/${fin.uid}`))); // and is still not told when Fin is online
  });

  it('refuses outsiders, made-up games and anything out of shape', async () => {
    const [hal, ivy, jo] = [await friendDevice('gr-hal'), await friendDevice('gr-ivy'), await friendDevice('gr-jo')];
    await befriend(hal, ivy, ['Hal', 'Ivy']);
    const play = await roomOf([hal, ivy, jo], 'UVWXY');
    const game = await play(hal, ivy);
    await hal.groups.createGroup('Pair', [person(ivy, 'Ivy')], 'Hal');
    await until(() => invitesOf(ivy).length === 1, { what: 'Ivy is asked' });
    const { id } = invitesOf(ivy)[0];
    const member = (over = {}) => ({ name: 'X', from: serverTimestamp(), at: serverTimestamp(), ...over });

    await get(jo.at('friendCodes/AAAAA')); // signed in: a refusal below is a real one
    await refused(get(jo.at(`groups/${id}`)));
    await refused(get(jo.at('groups')));
    await refused(get(jo.at(`groupResults/${id}`)));
    await refused(set(jo.at(`groups/${id}/members/${jo.uid}`), member()));
    await refused(set(jo.at(`groups/${id}/maker`), jo.uid));
    await refused(set(jo.at(`groups/${id}/name`), 'Mine'));
    await refused(remove(jo.at(`groups/${id}`)));
    await refused(set(jo.at(`groupInvites/${ivy.uid}/${id}`), { group: 'X', byName: 'X', by: jo.uid, at: serverTimestamp() }));

    // The maker cannot put somebody in, only ask; nor ask a stranger.
    await refused(set(hal.at(`groups/${id}/members/${ivy.uid}`), member()));
    await refused(set(hal.at(`groups/${id}/invited/${jo.uid}`), { name: 'Jo', from: serverTimestamp(), by: hal.uid }));
    await refused(set(hal.at(`groups/${id}/name`), 'x'.repeat(31)));
    await refused(set(hal.at(`groups/${id}/extra`), 1));
    await refused(set(ivy.at(`groups/${id}/members/${ivy.uid}`), member({ from: 5 })));

    await ivy.groups.joinGroup(invitesOf(ivy)[0], 'Ivy');
    await until(() => groupOf(hal)?.members.length === 2, { what: 'Ivy is in' });
    await refused(set(ivy.at(`groups/${id}/maker`), ivy.uid));
    await refused(remove(ivy.at(`groups/${id}/members/${hal.uid}`)));
    await refused(remove(hal.at(`groups/${id}/members/${hal.uid}`))); // a maker hands over first
    await refused(remove(ivy.at(`groups/${id}`)));

    // A copy has to be the game.
    await vi.waitFor(async () => expect(await board(hal)).toEqual([game]), 10_000);
    await refused(remove(hal.at(`groupResults/${id}/${game}`)));
    const second = await play(hal, ivy);
    const real = (await get(hal.at(`results/${hal.uid}/${second}`))).val();
    const copy = (d, over, key = second) => set(d.at(`groupResults/${id}/${key}`), { ...real, ...over });
    await refused(copy(hal, { players: { [hal.uid]: 1, [ivy.uid]: 1 } }));
    await refused(copy(hal, { players: { ...real.players, [jo.uid]: 3 } }));
    await refused(copy(hal, { game: 'anitag' }));
    await refused(copy(hal, { extra: 1 }));
    await refused(copy(hal, {}, `${real.at + 5}_UVWXY`));
    await refused(copy(jo, {}));
    await copy(ivy, {});
    await refused(copy(hal, {}));
  });
});
