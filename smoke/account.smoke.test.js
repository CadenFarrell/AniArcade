import { describe, it, expect } from 'vitest';
import { GoogleAuthProvider, linkWithCredential, reauthenticateWithCredential, signInWithCredential } from 'firebase/auth';
import { get, set, update } from 'firebase/database';
import { until } from './harness';
import { befriend, friendDevice } from './friendDevice';

// Google sign-in and the account's save (src/shared/services/account.js) against
// the real rules. The emulator takes made-up Google accounts, so only the pop-up
// itself is not covered: that needs a real browser and a real account.

// jsdom's AbortSignal is not the one Node's fetch accepts. No timeout here.
AbortSignal.timeout = () => undefined;

const PERMISSION = /permission/i;
const who = (name) => GoogleAuthProvider.credential(JSON.stringify({ sub: name, email: `${name}@example.com`, email_verified: true }));
const as = (name) => ({
  link: (_sdk, user) => linkWithCredential(user, who(name)),
  again: (_sdk, user) => reauthenticateWithCredential(user, who(name)),
  signIn: (_sdk, auth) => signInWithCredential(auth, who(name)),
});
const game = (at) => ({ at, game: 'aniname', won: true, place: 1, size: 2, with: ['Bo'], fp: `fp${at}` });
const kai = { kai: { id: 'kai', name: 'Kai', animeList: [], lastUsedAt: 1 } };
const seed = (games) => ({
  aniguess_profiles: kai, aniarcade_active_profile: 'kai', aniarcade_history: { kai: games.map(game) },
});
const enter = async (dev, name) => {
  await dev.account.prepareSignIn();
  return dev.account.signIn(as(name));
};
const times = (dev) => (dev.storage.getItem('aniarcade_history')?.kai ?? []).map((e) => e.at);
const saved = async (dev, name) => {
  await enter(dev, name);
  await dev.account.syncAccount();
  expect(dev.account.accountState().phase).toBe('saved');
};

describe('accounts', () => {
  it('keeps the uid and the friends on the first sign-in, and brings all of it to a second device', async () => {
    const [ada, bo] = [await friendDevice('acc-ada', seed([1, 2])), await friendDevice('acc-bo')];
    await befriend(bo, ada, ['Bo', 'Ada']);
    await saved(ada, 'ada');
    expect(ada.auth.currentUser.uid).toBe(ada.uid);
    expect(ada.auth.currentUser.isAnonymous).toBe(false);
    expect(ada.names()).toEqual(['Bo']);
    const { code } = ada.storage.getItem('aniarcade_friends');

    const phone = await friendDevice('acc-phone');
    expect(await enter(phone, 'ada')).toEqual({ done: true, reload: true });
    expect(phone.auth.currentUser.uid).toBe(ada.uid);
    expect(times(phone)).toEqual([1, 2]);
    expect(phone.storage.getItem('aniguess_profiles')).toEqual(kai);
    expect(phone.storage.getItem('aniarcade_friends')).toEqual({ code, uid: ada.uid, on: true });
    await until(() => phone.names().includes('Bo'), { what: 'the friends come too' });
  });

  it('asks before replacing a device’s own games, and changes nothing until told', async () => {
    const [cy, tab] = [await friendDevice('acc-cy', seed([1])), await friendDevice('acc-tab', seed([7]))];
    await saved(cy, 'cy');
    const answer = await enter(tab, 'cy');
    expect(answer.replaces).toBe(true);
    expect(times(tab)).toEqual([7]);
    expect(tab.auth.currentUser.uid).toBe(tab.uid);
    expect(tab.storage.getItem('aniarcade_account')).toBe(null);
    expect(await answer.go()).toEqual({ done: true, reload: true });
    expect(times(tab)).toEqual([1]);
  });

  it('keeps the games of two devices that both played offline', async () => {
    const one = await friendDevice('acc-one', seed([1]));
    await saved(one, 'di');
    const two = await friendDevice('acc-two');
    await enter(two, 'di');
    one.storage.setItem('aniarcade_history', { kai: [1, 2].map(game) });
    two.storage.setItem('aniarcade_history', { kai: [1, 3].map(game) });
    await one.account.syncAccount();
    // Refused, since One got there first, and it may not merge under a game.
    expect(await two.account.syncAccount()).toBe(false);
    expect(times(two)).toEqual([1, 3]);
    await two.account.retryAccount(); // merges and sends
    expect(times(two)).toEqual([1, 2, 3]);
    await one.account.retryAccount();
    expect(times(one)).toEqual([1, 2, 3]);
  });

  it('signs out to an empty device, with everything still in the account', async () => {
    const eli = await friendDevice('acc-eli', seed([1]));
    await saved(eli, 'eli');
    eli.storage.setItem('aniarcade_history', { kai: [1, 2].map(game) });
    expect(await eli.account.signOutHere()).toBe(true);
    expect(eli.storage.keys()).toEqual([]);
    await enter(eli, 'eli');
    expect(times(eli)).toEqual([1, 2]);
  });

  it('stays signed in, with nothing lost, when Firebase refuses to sign out', async () => {
    const ivy = await friendDevice('acc-ivy', seed([1]));
    await saved(ivy, 'ivy');
    // `signOut` is the auth object's own method underneath. Refused once, as busy storage does.
    const real = ivy.auth.signOut;
    ivy.auth.signOut = () => Promise.reject(Object.assign(new Error('busy'), { code: 'auth/internal-error' }));
    await expect(ivy.account.signOutHere()).rejects.toThrow('still signed in');
    ivy.auth.signOut = real;
    expect(ivy.account.accountState().account?.uid).toBe(ivy.uid);
    expect(times(ivy)).toEqual([1]);
    expect(await ivy.account.signOutHere()).toBe(true);
    expect(ivy.storage.keys()).toEqual([]);
  });

  it('lets nobody else in, and refuses a save out of order, out of shape or from no account', async () => {
    const [fay, eve] = [await friendDevice('acc-fay', seed([1])), await friendDevice('acc-eve')];
    await saved(fay, 'fay');
    const refused = (p) => expect(p).rejects.toThrow(PERMISSION);
    const mine = fay.at(`saves/${fay.uid}`);
    await refused(get(eve.at(`saves/${fay.uid}`)));
    await refused(set(eve.at(`saves/${fay.uid}`), null));
    await refused(update(eve.at(`saves/${eve.uid}`), { 'revs/history': 1, 'data/history': 'j:{}' }));
    const { history } = (await get(fay.at(`saves/${fay.uid}/revs`))).val();
    await refused(update(mine, { 'revs/history': history, 'data/history': 'j:{}' }));
    await refused(update(mine, { 'revs/history': history + 2, 'data/history': 'j:{}' }));
    await refused(update(mine, { 'data/history': 'j:{}' }));
    await refused(update(mine, { 'revs/other': 1, 'data/other': 'j:{}' }));
    await refused(update(mine, { extra: 1 }));
    await update(mine, { 'revs/history': history + 1, 'data/history': 'j:{}' });
  });

  it('deletes the account and what is online under it, and leaves the device its own', async () => {
    const [gus, hal] = [await friendDevice('acc-gus', seed([1])), await friendDevice('acc-hal')];
    await befriend(hal, gus, ['Hal', 'Gus']);
    const { code } = gus.storage.getItem('aniarcade_friends');
    await saved(gus, 'gus');
    const gid = await gus.groups.createGroup('Us', [{ uid: hal.uid, name: 'Hal' }], 'Gus');
    await until(() => hal.friends.friendsState().groupInvites.length === 1, { what: 'the invite arrives' });
    await hal.groups.joinGroup(hal.friends.friendsState().groupInvites[0], 'Hal');
    await gus.account.prepareSignIn();
    expect(await gus.account.deleteAccount(as('gus'))).toBe(true);

    await until(() => hal.names().length === 0, { what: 'Hal’s list empties' });
    expect((await get(hal.at(`friendCodes/${code}`))).exists()).toBe(false);
    const group = (await get(hal.at(`groups/${gid}`))).val();
    expect(group.maker).toBe(hal.uid);
    expect(Object.keys(group.members)).toEqual([hal.uid]);
    expect(times(gus)).toEqual([1]);
    expect(gus.storage.getItem('aniarcade_account')).toBe(null);
    // The same Google account is a new, empty one now.
    expect(await enter(gus, 'gus')).toEqual({ done: true });
    expect(gus.auth.currentUser.uid).not.toBe(gus.uid);
  });
});
