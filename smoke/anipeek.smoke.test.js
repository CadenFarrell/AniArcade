import { describe, it, expect, afterAll } from 'vitest';
import { device, profile, seatTable, until, sleep, GRACE_WAIT, syncErrors } from './harness';
import { HINT_COST, STEAL_POINTS, TILES, missCost, pointsFor } from '../src/games/anipeek/rules';

const HOOK = ['src/games/anipeek/hooks/usePeekRoom.js', 'usePeekRoom'];
const BASE = { rounds: 4, answerStyle: 'choice', hints: true, sharedOnly: false };

// The harness's profiles carry no portraits, and AniPeek deals only
// characters that have one.
const pictured = (name) => {
  const p = profile(name);
  return {
    ...p,
    animeList: p.animeList.map((a) => ({
      ...a,
      studio: 'Smoke Studio',
      characters: a.characters.map((c) => ({ ...c, imageUrl: `https://s4.anilist.co/c/${c.id}.jpg` })),
    })),
  };
};

const all = [];
const mk = (n) => { const d = device(n, ...HOOK); all.push(d); return d; };
afterAll(() => all.forEach((d) => d.unmount()));

const same = (devs, f) => devs.every((d) => JSON.stringify(f(d.r)) === JSON.stringify(f(devs[0].r)));
const byId = (devs, id) => devs.find((d) => d.r.myPlayerId === id);
const card = (r) => r.deal.cards[r.game.cardIndex];

describe('AniPeek online', () => {
  it('plays a whole game on three devices, every move agreed', async () => {
    const devs = [mk('a'), mk('b'), mk('c')];
    const [A] = devs;
    await seatTable(devs, [pictured('Ann'), pictured('Ben'), pictured('Cat')]);
    await A.act((r) => r.startGame(BASE, null));
    await until(() => devs.every((d) => d.r.view === 'round' && d.r.game?.phase === 'bidding'), { what: 'dealt' });
    // Nothing secret in this game, but the deal must be the same everywhere.
    expect(same(devs, (r) => r.deal)).toBe(true);

    // Each round: the opener bids HINT_COST + 3, the next player undercuts by
    // one, the third passes, the opener passes — so whoever peeks can buy a hint
    // and a tile and still name them with budget to spare. Ann names hers
    // right; Ben and Cat miss, and whoever dropped out last steals it.
    const expected = { ann: 0, ben: 0, cat: 0 };
    for (let guard = 0; guard < 120; guard++) {
      const g = A.r.game;
      if (g.phase === 'finished' || A.r.view === 'results') break;
      if (g.phase === 'bidding') {
        const turn = byId(devs, g.turnId);
        const before = JSON.stringify([g.bid, g.passed]);
        if (!g.bid) await turn.act((r) => r.bid(null, HINT_COST + 3));
        else if (g.bid.n === HINT_COST + 3) await turn.act((r) => r.bid(null, HINT_COST + 2));
        else await turn.act((r) => r.pass());
        await until(() => devs.every((d) => JSON.stringify([d.r.game.bid, d.r.game.passed]) !== before || d.r.game.phase !== 'bidding'), { what: 'bid landed' });
      } else if (g.phase === 'peeking') {
        const bidder = byId(devs, g.bid.by);
        // A hint, then a tile, then name them with budget to spare.
        await bidder.act((r) => r.hint(null, 'studio'));
        await until(() => devs.every((d) => d.r.game.hintsTaken.includes('studio')), { what: 'hint bought' });
        // Any tile that did not start open.
        const tile = Array.from({ length: TILES }, (_, i) => i).find((i) => !card(A.r).open.includes(i));
        await bidder.act((r) => r.uncover(null, tile));
        await until(() => devs.every((d) => d.r.game.uncovered.includes(tile)), { what: 'tile open' });
        await bidder.act((r) => r.nameNow());
        await until(() => devs.every((d) => d.r.game.phase === 'answering'), { what: 'answering' });
      } else if (g.phase === 'answering') {
        const by = g.bid.by;
        const right = by === 'ann';
        const text = right ? card(A.r).name : 'definitely wrong';
        if (right) expected.ann += pointsFor(g.bid.n);
        else expected[by] -= missCost(A.r.deal.answerStyle);
        await byId(devs, by).act((r) => r.answer(null, text));
        const after = right ? 'revealed' : 'stealing';
        await until(() => devs.every((d) => d.r.game.phase === after), { what: after });
        expect(A.r.game.scores).toEqual(expected);
      } else if (g.phase === 'stealing') {
        expect(g.stealerId).not.toBe(g.bid.by);
        // Everybody tries; only the stealer's own phone may land one.
        for (const d of devs.filter((x) => x.r.myPlayerId !== g.stealerId)) await d.act((r) => r.steal(null, card(r).name));
        expect(A.r.game.phase).toBe('stealing');
        expected[g.stealerId] += STEAL_POINTS;
        await byId(devs, g.stealerId).act((r) => r.steal(null, card(r).name));
        await until(() => devs.every((d) => d.r.game.phase === 'revealed' && d.r.game.result.steal?.correct), { what: 'stolen' });
        expect(A.r.game.scores).toEqual(expected);
      } else if (g.phase === 'revealed') {
        // Everybody presses Next; only the host's may land.
        const round = g.round;
        for (const d of devs) await d.act((r) => r.next());
        await until(() => devs.every((d) => d.r.game.phase !== 'revealed'), { what: 'advanced' });
        if (A.r.game.phase === 'bidding') expect(A.r.game.round).toBe(round + 1);
      }
    }
    await until(() => devs.every((d) => d.r.view === 'results'), { what: 'results' });
    expect(same(devs, (r) => r.game.scores)).toBe(true);
    expect(A.r.game.scores).toEqual(expected);
    expect(syncErrors(devs)).toEqual([]);
  });

  it('passes for a bidder who closed their tab, so the bidding still closes', async () => {
    const devs = [mk('d'), mk('e'), mk('f')];
    const [A, B, C] = devs;
    await seatTable(devs, [pictured('Dan'), pictured('Eve'), pictured('Fay')]);
    await A.act((r) => r.startGame(BASE, null));
    await until(() => devs.every((d) => d.r.game?.phase === 'bidding'), { what: 'dealt' });

    await A.act((r) => r.bid(null, 8));
    await until(() => devs.every((d) => d.r.game.turnId === 'eve'), { what: "Eve's turn" });
    await B.crash();
    await sleep(GRACE_WAIT);
    await until(() => [A, C].every((d) => d.r.game.turnId === 'fay' && d.r.game.passed.eve), { what: 'Eve passed for', timeout: 15_000 });
    await C.act((r) => r.pass());
    await until(() => [A, C].every((d) => d.r.game.phase === 'peeking' && d.r.game.bid.by === 'dan'), { what: 'Dan peeks' });
    expect(syncErrors([A, C])).toEqual([]);
  });

  it('reveals with no steal when the stealer closes their tab', async () => {
    const devs = [mk('j'), mk('k'), mk('l')];
    const [A, B, C] = devs;
    await seatTable(devs, [pictured('Jo'), pictured('Kim'), pictured('Lee')]);
    await A.act((r) => r.startGame(BASE, null));
    await until(() => devs.every((d) => d.r.game?.phase === 'bidding'), { what: 'dealt' });

    // Nobody can go under 1, so the next seat gets the steal.
    await A.act((r) => r.bid(null, 1));
    await until(() => devs.every((d) => d.r.game.phase === 'peeking'), { what: 'Jo peeks' });
    await A.act((r) => r.answer(null, 'definitely wrong'));
    await until(() => devs.every((d) => d.r.game.phase === 'stealing' && d.r.game.stealerId === 'kim'), { what: "Kim's steal" });
    await B.crash();
    await sleep(GRACE_WAIT);
    await until(() => [A, C].every((d) => d.r.game.phase === 'revealed'), { what: 'revealed', timeout: 15_000 });
    expect(A.r.game.result).toMatchObject({ by: 'jo', correct: false, void: null, steal: null });
    expect(A.r.game.scores).toEqual({ jo: -missCost(BASE.answerStyle), kim: 0, lee: 0 });
    expect(syncErrors([A, C])).toEqual([]);
  });

  it('voids the round when the winning bidder leaves mid-peek', async () => {
    const devs = [mk('g'), mk('h'), mk('i')];
    const [A, B, C] = devs;
    await seatTable(devs, [pictured('Gus'), pictured('Hal'), pictured('Ivy')]);
    await A.act((r) => r.startGame(BASE, null));
    await until(() => devs.every((d) => d.r.game?.phase === 'bidding'), { what: 'dealt' });

    // Gus wins the bid with a 1 — nobody can go lower — and then vanishes.
    await A.act((r) => r.bid(null, 1));
    await until(() => devs.every((d) => d.r.game.phase === 'peeking'), { what: 'Gus peeks' });
    await A.crash();
    await sleep(GRACE_WAIT);
    await until(() => [B, C].every((d) => d.r.game.phase === 'revealed'), { what: 'voided', timeout: 15_000 });
    expect(B.r.game.result).toMatchObject({ by: 'gus', void: 'left', points: 0 });
    expect(B.r.game.scores).toEqual({ gus: 0, hal: 0, ivy: 0 });

    // The game goes on without him: round two opens with Hal.
    await until(() => B.r.isHost, { what: 'Hal is host' });
    await B.act((r) => r.next());
    await until(() => [B, C].every((d) => d.r.game.round === 1 && d.r.game.turnId === 'hal'), { what: 'round two' });
    expect(syncErrors([B, C])).toEqual([]);
  });
});
