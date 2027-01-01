import { describe, it, expect, afterAll } from 'vitest';
import { ref, get } from 'firebase/database';
import { device, profile, seatTable, until, sleep, GRACE_WAIT, syncErrors } from './harness';
import { pickAll } from './anitagPick';

const HOOK = ['src/games/categories/hooks/useCategoriesRoom.js', 'useCategoriesRoom'];
const BASE = { rounds: 3, proposalCap: 10, categoryPool: 'characters', useCustom: true };

const all = [];
const mk = (n) => { const d = device(n, ...HOOK); all.push(d); return d; };
afterAll(() => all.forEach((d) => d.unmount()));
const denied = (p) => p.then(() => 'READ', (e) => String(e.message));

describe('AniTag online', () => {
  it('the table picks: every pick stays up, the target is refused, and the round plays', async () => {
    const devs = [mk('h'), mk('b'), mk('c'), mk('d')];
    const [A] = devs;
    await seatTable(devs, [profile('Ann'), profile('Ben'), profile('Cat'), profile('Dot')]);
    await A.act((r) => r.startGame({ ...BASE, categorySource: 'table' }));
    await until(() => devs.every((d) => d.r.game?.phase === 'picking'), { what: 'picking phase' });
    const code = A.r.roomCode;

    // The first target: everyone else sees the picks; the target sees nothing
    // and is refused the node by the rules, not by the screen.
    const target = devs.find((d) => d.r.iAmPickTarget);
    const others = devs.filter((d) => d !== target);
    expect(others.every((d) => d.r.pickTarget?.id === target.r.myPlayerId)).toBe(true);
    await others[0].act((r) => r.proposeCategory('glasses'));
    await until(() => others.every((d) => d.r.pickBoard.length === 1), { what: 'pick everywhere' });
    expect(target.r.pickBoard).toEqual([]);
    expect(await denied(get(ref(target.db, `rooms/${code}/assignments/${target.r.myPlayerId}`)))).toMatch(/permission/i);
    const pickOf = (d) => others[0].r.pickBoard.find((p) => p.by === d.r.myPlayerId);
    const votes = (d) => pickOf(d)?.approvedBy.length ?? 0;
    // Proposing is approving.
    expect(pickOf(others[0]).approvedBy).toEqual([others[0].r.myPlayerId]);
    await others[1].act((r) => r.approvePick(pickOf(others[0]).id));
    await until(() => votes(others[0]) === 2, { what: 'second approval' });

    // A second pick joins the first, whose approvals stand.
    await others[2].act((r) => r.proposeCategory('villain'));
    await until(() => others.every((d) => d.r.pickBoard.length === 2), { what: 'both picks everywhere' });
    expect(votes(others[0])).toBe(2);
    expect(votes(others[2])).toBe(1);
    expect(others[0].r.approvalsNeeded).toBe(3);
    // Still picking for the same player — nothing locks on a split vote.
    expect(others[0].r.pickTarget.id).toBe(target.r.myPlayerId);
    const villain = pickOf(others[2]).id;
    for (const d of [others[0], others[1]]) await d.act((r) => r.approvePick(villain));
    await until(() => devs.every((d) => d.r.pickTarget?.id !== target.r.myPlayerId), { what: 'first pick locked' });
    expect(A.r.game.picked[target.r.myPlayerId]).toBe(true);
    // The locked clause sits in the target's slot, readable by everyone else.
    const slot = await get(ref(others[0].db, `rooms/${code}/assignments/${target.r.myPlayerId}`));
    expect(slot.val()?.category).toBe('villain');

    await pickAll(devs, 0);
    await until(() => devs.every((d) => d.r.game?.phase === 'naming' && d.r.dealReady), { what: 'naming once every clause is picked' });
    const seat1 = devs.find((d) => d.r.iAmSeat);
    expect(seat1.r.seatCategory).toBeNull();
    for (const d of devs.filter((x) => x !== seat1)) expect(d.r.seatCategory?.label).toBeTruthy();

    // One judge, the next player round, as in the random game.
    await seat1.act((r) => r.propose('Naruto'));
    await until(() => devs.every((d) => d.r.game?.phase === 'judging'), { what: 'judging' });
    expect(devs.filter((d) => d.r.iMustRule)).toHaveLength(1);
    await devs.find((d) => d.r.iMustRule).act((r) => r.rule(false));
    await until(() => devs.every((d) => d.r.game?.phase === 'naming' && d.r.seatId !== seat1.r.myPlayerId), { what: 'seat moved after one name' });

    // The judge closes their tab before ruling: the role passes to the next
    // active player on the next render, with no write, and they rule instead.
    const seat2 = devs.find((d) => d.r.iAmSeat);
    await seat2.act((r) => r.propose('Goku'));
    await until(() => devs.every((d) => d.r.game?.phase === 'judging'), { what: 'judging 2' });
    let quitter = devs.find((d) => d.r.iMustRule);
    if (quitter.r.isHost) {
      // Keep the host so the round has someone to bank it; rule and use the
      // next name for the departure instead.
      await quitter.act((r) => r.rule(true));
      await until(() => devs.every((d) => d.r.game?.phase === 'naming'), { what: 'naming 3' });
      const seat = devs.find((d) => d.r.iAmSeat);
      await seat.act((r) => r.propose('Luffy'));
      await until(() => devs.every((d) => d.r.game?.phase === 'judging'), { what: 'judging 3' });
      quitter = devs.find((d) => d.r.iMustRule);
    }
    const left = devs.filter((d) => d !== quitter);
    await quitter.crash();
    await sleep(GRACE_WAIT);
    await until(() => left.some((d) => d.r.iMustRule), { what: 'a new judge derived', timeout: 15_000 });
    await left.find((d) => d.r.iMustRule).act((r) => r.rule(false));
    await until(() => left.every((d) => d.r.game?.phase === 'naming'), { what: 'settled by the new judge' });

    // The current seat closes their tab: the go must pass on.
    const seat3 = left.find((d) => d.r.iAmSeat);
    const rest = left.filter((d) => d !== seat3);
    const seat3Id = seat3.r.myPlayerId;
    await seat3.crash();
    await sleep(GRACE_WAIT);
    await until(() => rest.every((d) => d.r.seatId && d.r.seatId !== seat3Id), { what: 'departed seat skipped', timeout: 15_000 });
    expect(syncErrors(rest)).toEqual([]);
  });

  it('two players: a hint crosses devices, and a player who leaves mid-turn comes back to it', async () => {
    const devs = [mk('i'), mk('j')];
    const [A] = devs;
    await seatTable(devs, [profile('Ida'), profile('Jon')]);
    await A.act((r) => r.startGame({ ...BASE, hints: true, categorySource: 'random' }));
    await until(() => devs.every((d) => d.r.dealReady && d.r.game?.phase === 'naming'), { what: 'naming' });

    const seat = devs.find((d) => d.r.iAmSeat);
    const other = devs.find((d) => d !== seat);
    const seatId = seat.r.myPlayerId;
    await seat.act((r) => r.askHint());
    await until(() => other.r.iMustRule && other.r.pending?.kind === 'hint', { what: 'the other is asked' });
    await other.act((r) => r.giveHint('Levi'));
    await until(() => devs.every((d) => d.r.game.phase === 'naming' && d.r.trails[seatId]?.[0]?.kind === 'hint'), { what: 'hint landed' });
    expect(seat.r.iAmSeat).toBe(true);
    expect(seat.r.left).toBe(BASE.proposalCap - 2);

    // The one whose turn it is goes. Nothing is skipped, and the crown still moves.
    await seat.crash();
    await sleep(GRACE_WAIT);
    await until(() => other.r.alone && other.r.isHost, { what: 'the other is alone', timeout: 15_000 });
    await sleep(1000);
    expect(other.r.game.phase).toBe('naming');
    expect(other.r.seatId).toBe(seatId);
    await seat.revive();
    await until(() => !other.r.alone && seat.r.iAmSeat, { what: 'back to the same turn' });
    await seat.act((r) => r.propose('Naruto'));
    await until(() => other.r.iMustRule, { what: 'play goes on' });
    expect(syncErrors([other])).toEqual([]);
  });

  it('random: the seat never holds its own clause, everyone else does, and the host is dealt by someone else', async () => {
    const devs = [mk('h2'), mk('b2'), mk('c2')];
    const [A] = devs;
    await seatTable(devs, [profile('Eve'), profile('Fin'), profile('Gus')]);
    await A.act((r) => r.startGame({ ...BASE, categorySource: 'random' }));
    await until(() => devs.every((d) => d.r.view === 'round' && d.r.dealReady), { what: 'dealt and ready everywhere' });
    const seat = devs.find((d) => d.r.iAmSeat);
    expect(seat.r.seatCategory).toBeNull();
    for (const d of devs.filter((x) => x !== seat)) expect(d.r.seatCategory).toBeTruthy();
    const code = A.r.roomCode;
    for (const d of devs) {
      const own = await denied(get(ref(d.db, `rooms/${code}/assignments/${d.r.myPlayerId}`)));
      expect(own, `${d.label} reading own assignment`).toMatch(/permission/i);
    }
    // Every slot was dealt for this round, the host's included.
    const other = devs[1];
    const hostSlot = await get(ref(other.db, `rooms/${code}/assignments/eve`));
    expect(hostSlot.val()?.forRound).toMatch(/.:0$/);

    // A guess is voted on by everyone else: a 1–1 tie is a miss…
    await seat.act((r) => r.declare('wears glasses'));
    await until(() => devs.every((d) => d.r.game?.phase === 'judging'), { what: 'guess pending' });
    const voters = devs.filter((d) => d !== seat);
    await until(() => voters.every((d) => d.r.iMustRule), { what: 'every other player asked' });
    expect(seat.r.iMustRule).toBe(false);
    await voters[0].act((r) => r.rule(true));
    await voters[1].act((r) => r.rule(false));
    await until(() => devs.every((d) => d.r.game?.phase === 'naming'), { what: 'tied vote settled as a miss' });
    expect(A.r.game.results[seat.r.myPlayerId]).toBeUndefined();
    expect(A.r.game.trails[seat.r.myPlayerId]?.[0]?.kind).toBe('declaration');

    // …and a majority yes solves it.
    const seat2 = devs.find((d) => d.r.iAmSeat);
    await seat2.act((r) => r.declare('is a villain'));
    await until(() => devs.filter((d) => d !== seat2).every((d) => d.r.iMustRule), { what: 'second vote asked' });
    for (const d of devs.filter((x) => x !== seat2)) await d.act((r) => r.rule(true));
    await until(() => devs.every((d) => d.r.game?.phase === 'turnEnd'), { what: 'majority yes solved' });
    expect(A.r.game.results[seat2.r.myPlayerId]?.solved).toBe(true);
    expect(syncErrors(devs)).toEqual([]);
  });

  it('a one-round game goes straight to the final scores, even when its host leaves at the end', async () => {
    const devs = [mk('o1'), mk('o2'), mk('o3')];
    const [A] = devs;
    await seatTable(devs, [profile('Hal'), profile('Isa'), profile('Jed')]);
    await A.act((r) => r.startGame({ ...BASE, rounds: 1, categorySource: 'random' }));
    await until(() => devs.every((d) => d.r.view === 'round' && d.r.dealReady), { what: 'dealt' });

    // Everyone gives up in turn; the host walks out on the last answer.
    for (let i = 0; i < 3; i += 1) {
      await until(() => devs.filter((d) => d.r.iAmSeat && d.r.phase === 'naming').length === 1, { what: `seat ${i}` });
      await devs.find((d) => d.r.iAmSeat).act((r) => r.pass());
      await until(() => devs.every((d) => d.r.phase === 'turnEnd' && d.r.game.results?.[d.r.seatId]?.category), { what: `answer ${i}` });
      if (i < 2) await A.act((r) => r.nextTurn());
    }
    await A.crash();
    const rest = devs.slice(1);
    await until(() => rest.some((d) => d.r.isHost), { what: 'a new host', timeout: GRACE_WAIT + 15_000 });
    await rest.find((d) => d.r.isHost).act((r) => r.nextTurn());
    await until(() => rest.every((d) => d.r.view === 'results'), { what: 'final scores' });
    for (const d of rest) {
      expect(Object.keys(d.r.totalScores)).toHaveLength(3);
      expect(d.r.roundLog).toHaveLength(1);
      expect(d.r.explain.every((row) => row.category)).toBe(true);
    }
    expect(syncErrors(rest)).toEqual([]);
  });
});
