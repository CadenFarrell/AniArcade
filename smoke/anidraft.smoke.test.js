import { describe, it, expect, afterAll } from 'vitest';
import { device, seatTable, until, sleep, GRACE_WAIT, syncErrors } from './harness';
import { boardSize, pickOrder, teamSlots } from '../src/games/anidraft/rules';
import { CALL_MS } from '../src/shared/utils/matchOpening';

const HOOK = ['src/games/anidraft/hooks/useDraftRoom.js', 'useDraftRoom'];

// Six shows of five main characters each, per player, named after them: three
// players' lists come to 90 characters, enough for every board of a two-round
// game with nothing dealt twice.
const lists = (name) => ({
  id: name.toLowerCase(),
  name,
  animeList: Array.from({ length: 6 }, (_, i) => ({
    id: `anilist_anime_${name}_${i}`,
    title: `${name} Show ${i}`,
    characters: Array.from({ length: 5 }, (__, j) => ({
      id: `anilist_char_${name}_${i}_${j}`,
      name: `${name} Hero ${i} ${j}`,
      role: 'Main',
      gender: 'Male',
      description: '',
      favourites: 100,
      genres: ['Action'],
    })),
  })),
});

const all = [];
const mk = (n) => { const d = device(n, ...HOOK); all.push(d); return d; };
afterAll(() => all.forEach((d) => d.unmount()));

const same = (devs, f) => devs.every((d) => JSON.stringify(f(d.r)) === JSON.stringify(f(devs[0].r)));
const byId = (devs, id) => devs.find((d) => d.r.myPlayerId === id);
const picksOf = (d) => d.r.game?.picks?.length ?? 0;

// The picker's phone takes the first free card into its first open slot,
// and every phone sees the pick land.
async function pickOnce(devs, live = devs, why = null) {
  const g = live[0].r.game;
  const n = g.picks.length;
  const picker = byId(live, pickOrder(g.order, g.round)[n]);
  const taken = new Set(g.picks.map((p) => p.card));
  const card = g.board.find((c) => !taken.has(c.key));
  const filled = new Set(g.picks.filter((p) => p.by === picker.r.myPlayerId).map((p) => p.slot));
  const slot = [0, 1, 2, 3, 4].find((i) => !filled.has(i));
  await picker.act((r) => r.pick(card.key, slot, why));
  // At least: a pick that hands the turn to a departed player is followed at
  // once by the pick made for them, so exactly n + 1 may never be seen.
  await until(() => live.every((d) => picksOf(d) >= n + 1 || d.r.game.phase !== 'draft'), { what: `pick ${n + 1}` });
}

describe('AniDraft online', () => {
  it('drafts, votes and reveals on three devices, then deals a fresh board', async () => {
    const devs = [mk('a'), mk('b'), mk('c')];
    await seatTable(devs, [lists('Ann'), lists('Ben'), lists('Cat')]);
    const pressed = Date.now();
    await devs[0].act((r) => r.startGame({ rounds: '2', pool: 'main', pickClock: 0 }));
    await until(() => devs.every((d) => d.r.view === 'round' && d.r.game?.phase === 'draft'), { what: 'dealt' });
    expect(devs[0].r.game.board).toHaveLength(boardSize(3));
    expect(same(devs, (r) => r.game.board)).toBe(true);
    // The first pick's clock counts from when the title card goes (matchOpening.js).
    expect(devs[0].r.game.pickAt - pressed).toBeGreaterThan(CALL_MS);

    // Only the host may reshuffle, and only before the first pick.
    const roles = devs[0].r.game.roles;
    await devs[1].act((r) => r.reshuffle());
    await sleep(300);
    expect(devs[0].r.game.roles).toEqual(roles);
    await devs[0].act((r) => r.reshuffle());
    await until(() => devs.every((d) => d.r.game.shuffles === 1), { what: 'reshuffled' });

    // Out of turn is refused: the second seat cannot take the first pick.
    const first = devs[0].r.game.order[0];
    const notFirst = devs.find((d) => d.r.myPlayerId !== first);
    await notFirst.act((r) => r.pick(devs[0].r.game.board[0].key, 0));
    await sleep(300);
    expect(picksOf(devs[0])).toBe(0);

    // The first pick carries a "why them?" line, which every phone reads
    // back off the room: on the pick, and on the team the ballot shows.
    await pickOnce(devs, devs, '  Trust   me  ');
    for (const d of devs) {
      expect(d.r.game.picks[0].why).toBe('Trust me');
      expect(teamSlots(d.r.game, first)[d.r.game.picks[0].slot].why).toBe('Trust me');
    }
    for (let i = 1; i < 15; i++) await pickOnce(devs);
    await until(() => devs.every((d) => d.r.game.phase === 'vote'), { what: 'vote open' });
    expect(devs[0].r.game.picks.filter((p) => p.why)).toHaveLength(1);

    // A ballot for your own team is refused; then everyone votes for the next seat.
    const order = devs[0].r.game.order;
    const me0 = byId(devs, order[0]);
    await me0.act((r) => r.vote(Array(5).fill(order[0])));
    await sleep(300);
    expect(devs[0].r.game.ballots).toEqual({});
    for (const [i, id] of order.entries()) {
      const target = order[(i + 1) % order.length];
      await byId(devs, id).act((r) => r.vote(Array(5).fill(target)));
    }
    await until(() => devs.every((d) => d.r.game.phase === 'reveal'), { what: 'vote closed' });
    // One vote each, every role a three-way tie: everyone scores every role.
    expect(devs[0].r.game.scores).toEqual(Object.fromEntries(order.map((id) => [id, 5])));

    // A guest's press does nothing; the host's, twice over, turns one role. Both
    // presses inside ONE act: two overlapping act() scopes hold React's updates.
    await devs[1].act((r) => r.revealNext(0));
    await sleep(300);
    expect(devs[0].r.game.shown).toBe(0);
    await devs[0].act(() => Promise.all([devs[0].r.revealNext(0), devs[0].r.revealNext(0)]));
    await until(() => devs.every((d) => d.r.game.shown === 1), { what: 'one role shown' });
    await sleep(300);
    expect(devs[0].r.game.shown).toBe(1);
    for (let i = 1; i < 5; i++) {
      await devs[0].act((r) => r.revealNext(i));
      await until(() => devs.every((d) => d.r.game.shown === i + 1), { what: `role ${i + 1}` });
    }

    const firstBoard = devs[0].r.game.board.map((c) => c.key);
    await devs[0].act(() => Promise.all([devs[0].r.next(), devs[1].r.next()]));
    await until(() => devs.every((d) => d.r.game.round === 1 && d.r.game.phase === 'draft'), { what: 'round two' });
    await sleep(300);
    expect(devs[0].r.game.round).toBe(1);
    expect(devs[0].r.game.board.some((c) => firstBoard.includes(c.key))).toBe(false);
    expect(same(devs, (r) => r.game.board)).toBe(true);
    expect(syncErrors(devs)).toEqual([]);
  });

  it('picks for a picker who closed their tab, and closes the vote without them', async () => {
    const devs = [mk('d'), mk('e'), mk('f'), mk('g')];
    await seatTable(devs, [lists('Dan'), lists('Eve'), lists('Fay'), lists('Gus')]);
    await devs[0].act((r) => r.startGame({ rounds: 1, pool: 'main', pickClock: 0 }));
    await until(() => devs.every((d) => d.r.game?.phase === 'draft'), { what: 'dealt' });

    const order = devs[0].r.game.order;
    const leaver = byId(devs, order[1]);
    const rest = devs.filter((d) => d !== leaver);
    // Read before the crash: a crashed device is unmounted and has no hook value.
    const goneId = leaver.r.myPlayerId;
    await pickOnce(devs);
    await leaver.crash();
    await sleep(GRACE_WAIT);
    // The leaver's pick is made for them once their grace runs out.
    await until(() => rest.every((d) => picksOf(d) >= 2), { what: 'auto-picked', timeout: 15_000 });
    expect(rest[0].r.game.picks[1]).toMatchObject({ by: goneId, auto: true });

    // The rest of the draft: the leaver's picks keep being made for them.
    while (rest[0].r.game.phase === 'draft') {
      const g = rest[0].r.game;
      const next = pickOrder(g.order, g.round)[g.picks.length];
      if (next === goneId) {
        const n = g.picks.length;
        await until(() => rest.every((d) => picksOf(d) > n || d.r.game.phase !== 'draft'), { what: 'auto-pick', timeout: 10_000 });
      } else {
        await pickOnce(devs, rest);
      }
    }
    await until(() => rest.every((d) => d.r.game.phase === 'vote'), { what: 'vote open' });

    // Everyone here votes; the leaver's ballot is not waited for, and their team is still votable.
    for (const d of rest) await d.act((r) => r.vote(Array(5).fill(goneId)));
    await until(() => rest.every((d) => d.r.game.phase === 'reveal'), { what: 'closed without the leaver' });
    expect(rest[0].r.game.scores[goneId]).toBe(5);
    expect(syncErrors(rest)).toEqual([]);
  });

  // The host's written roles ride in the game, because the next round is dealt
  // by whichever phone presses "Next round" — here a guest's, which never held
  // them. One role has no hint, which RTDB must not turn into a blank.
  it('deals the host’s written roles on every phone, a guest’s next round included', async () => {
    const devs = [mk('h'), mk('i'), mk('j')];
    await seatTable(devs, [lists('Hal'), lists('Ivy'), lists('Jo')]);
    const customRoles = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [
      `mine-r${i}`, i === 0 ? { name: `Role ${i}` } : { name: `Role ${i}`, hint: `Hint ${i}` },
    ]));
    await devs[0].act((r) => r.startGame({ rounds: 2, pool: 'main', pickClock: 0, roleDeck: 'mine', customRoles }));
    await until(() => devs.every((d) => d.r.game?.phase === 'draft'), { what: 'dealt' });
    for (const d of devs) {
      expect(d.r.game.roleDeck).toBe('mine');
      expect(d.r.game.customRoles).toEqual(customRoles);
      expect(d.r.game.roles.every((id) => id in customRoles)).toBe(true);
    }

    for (let i = 0; i < 15; i++) await pickOnce(devs);
    await until(() => devs.every((d) => d.r.game.phase === 'vote'), { what: 'vote open' });
    const order = devs[0].r.game.order;
    for (const [i, id] of order.entries()) await byId(devs, id).act((r) => r.vote(Array(5).fill(order[(i + 1) % order.length])));
    await until(() => devs.every((d) => d.r.game.phase === 'reveal'), { what: 'vote closed' });
    for (let i = 0; i < 5; i++) {
      await devs[0].act((r) => r.revealNext(i));
      await until(() => devs.every((d) => d.r.game.shown === i + 1), { what: `role ${i + 1}` });
    }

    await devs[0].act((r) => r.next());
    await until(() => devs.every((d) => d.r.game.round === 1 && d.r.game.phase === 'draft'), { what: 'round two' });
    for (const d of devs) expect(d.r.game.roles.every((id) => id in customRoles)).toBe(true);
    expect(same(devs, (r) => r.game.roles)).toBe(true);
    expect(syncErrors(devs)).toEqual([]);
  });

  // One vote, and a card nobody chose: the two settings' own writes.
  it('plays a best build with random characters', async () => {
    const devs = [mk('p'), mk('q'), mk('r')];
    await seatTable(devs, [lists('Pam'), lists('Quin'), lists('Rae')]);
    await devs[0].act((r) => r.startGame({ mode: 'build', dealFrom: 'random', theme: 'shuffle', rounds: 2, pool: 'main', pickClock: 0 }));
    await until(() => devs.every((d) => d.r.game?.phase === 'draft'), { what: 'dealt' });
    expect(devs[1].r.game.board).toHaveLength(15);

    // Only the host names the theme.
    const theme = devs[0].r.game.theme === 'heist' ? 'band' : 'heist';
    await devs[1].act((r) => r.reshuffle(theme));
    await sleep(300);
    expect(devs[0].r.game.theme).not.toBe(theme);
    await devs[0].act((r) => r.reshuffle(theme));
    await until(() => devs.every((d) => d.r.game.theme === theme), { what: 'the named theme' });

    // The picker cannot take a card that is not up yet.
    const { game } = devs[0].r;
    await byId(devs, game.order[0]).act((r) => r.pick(game.board[1].key, 0));
    await sleep(300);
    expect(picksOf(devs[0])).toBe(0);

    for (let i = 0; i < 15; i++) await pickOnce(devs);
    await until(() => devs.every((d) => d.r.game.phase === 'vote'), { what: 'vote open' });
    const [a, b, c] = game.order;
    for (const [id, to] of [[a, b], [b, c], [c, b]]) await byId(devs, id).act((r) => r.vote([to]));
    await until(() => devs.every((d) => d.r.game.phase === 'reveal'), { what: 'vote closed' });
    expect(devs[2].r.game.scores).toEqual({ [a]: 0, [b]: 1, [c]: 0 });
    await devs[0].act((r) => r.revealNext(0));
    await until(() => devs.every((d) => d.r.game.shown === 1), { what: 'the votes shown' });
    await devs[0].act((r) => r.next());
    await until(() => devs.every((d) => d.r.game.round === 1 && d.r.game.phase === 'draft'), { what: 'round two' });
    expect(devs[1].r.game.theme).not.toBe(theme);
    expect(syncErrors(devs)).toEqual([]);
  });
});
