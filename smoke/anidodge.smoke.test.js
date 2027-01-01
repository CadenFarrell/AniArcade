import { describe, it, expect, afterAll } from 'vitest';
import { device, seatTable, until, sleep, GRACE_WAIT, syncErrors } from './harness';
import { answersFor } from '../src/games/anidodge/answers';
import { CALL_MS } from '../src/shared/utils/matchOpening';

const HOOK = ['src/games/anidodge/hooks/useDodgeRoom.js', 'useDodgeRoom'];

// Twelve shows of eight named characters across two genres, two decades and
// four studios: enough rungs for a ladder with no pack (the hook is mounted
// with none), and every answer a scenario types is read off the room's own
// index, so it fits whatever rung was dealt.
const STUDIOS = ['Studio Kappa', 'Studio Lambda', 'Studio Mu', 'Studio Nu'];
const lists = (name) => ({
  id: name.toLowerCase(),
  name,
  animeList: Array.from({ length: 12 }, (_, i) => ({
    id: `anilist_anime_${4000 + i}`,
    title: `Dodge Show ${i}`,
    studio: STUDIOS[i % 4],
    seasonYear: 2005 + i,
    format: 'TV',
    source: 'MANGA',
    characters: Array.from({ length: 8 }, (__, j) => ({
      id: `anilist_char_${i}_${j}`,
      name: `Dodger ${i} ${j}`,
      role: j < 4 ? 'Main' : 'Supporting',
      gender: j % 2 ? 'Male' : 'Female',
      description: '',
      favourites: 100,
      genres: [i % 2 ? 'Action' : 'Drama'],
    })),
  })),
});

const all = [];
const mk = (n) => { const d = device(n, ...HOOK); all.push(d); return d; };
afterAll(() => all.forEach((d) => d.unmount()));

const same = (devs, f) => devs.every((d) => JSON.stringify(f(d.r)) === JSON.stringify(f(devs[0].r)));
const byId = (devs, id) => devs.find((d) => d.r.myPlayerId === id);
// Answers that fit this round's rung and nobody has spent yet.
function fresh(r) {
  const used = new Set(Object.values(r.game.spent).flat().map((s) => s.key));
  return [...answersFor(r.index, r.game.rung)].filter(([key]) => !used.has(key)).map(([, label]) => label);
}

describe('AniDodge online', () => {
  it('plays a whole game on three devices: secret answers, a catch, the table’s ruling, last one standing', async () => {
    const devs = [mk('a'), mk('b'), mk('c')];
    const [A, B, C] = devs;
    await seatTable(devs, [lists('Ann'), lists('Ben'), lists('Cat')]);
    const pressed = Date.now();
    await A.act((r) => r.startGame({ prompts: 'ladder', lives: 2, seconds: 60, showsOff: [] }, 'ann'));
    await until(() => devs.every((d) => d.r.view === 'round' && d.r.game?.phase === 'answer'), { what: 'dealt' });
    expect(same(devs, (r) => r.game.rung)).toBe(true);
    expect(A.r.game.judgeId).toBe('ann');
    // The first clock starts as the title card goes (matchOpening.js).
    expect(A.r.game.deadlineAt - pressed).toBeGreaterThan(60_000 + CALL_MS);

    for (let round = 0; round < 2; round++) {
      const [hit, miss] = fresh(A.r);
      // Ann judges; Ben says what she says; Cat says something the arcade
      // does not know in round one (the table rules on it), a fitting
      // different answer in round two.
      let why;
      await A.act(async (r) => { why = await r.lock(null, hit); });
      expect(why).toBeNull();
      await until(() => devs.every((d) => d.r.game.submitted.ann), { what: 'judge in' });
      // Locked, not shown: nothing of the answer is in the room's state yet.
      expect(B.r.game.answers.ann).toBeUndefined();
      await B.act((r) => r.lock(null, hit));
      await C.act((r) => r.lock(null, round === 0 ? 'Quux Unheard Of' : miss));

      if (round === 0) {
        await until(() => devs.every((d) => d.r.game.phase === 'review'), { what: 'review' });
        expect(A.r.game.answers.cat.verdict).toBe('pending');
        // Cat may not vote on her own answer; Ann and Ben both say yes.
        await C.act((r) => r.rule(null, 'cat', true));
        expect(A.r.game.phase).toBe('review');
        await A.act((r) => r.rule(null, 'cat', true));
        await B.act((r) => r.rule(null, 'cat', true));
      }
      await until(() => devs.every((d) => d.r.game.phase === 'outcome'), { what: `round ${round + 1} outcome` });
      expect(same(devs, (r) => r.game.answers)).toBe(true);
      expect(A.r.game.result.lost).toEqual({ ben: 'caught' });
      expect(A.r.game.lives).toEqual({ ben: 1 - round, cat: 2 });
      if (round === 0) {
        for (const d of devs) await d.act((r) => r.next());
        await until(() => devs.every((d) => d.r.game.round === 1 && d.r.game.phase === 'answer'), { what: 'round 2' });
      }
    }
    expect(A.r.game.result.over).toBe(true);
    await A.act((r) => r.next());
    await until(() => devs.every((d) => d.r.view === 'results'), { what: 'results' });
    expect(same(devs, (r) => r.game.lives)).toBe(true);
    expect(syncErrors(devs)).toEqual([]);
  });

  it('closes the round when the clock runs out: a blank costs a life', async () => {
    const devs = [mk('d'), mk('e'), mk('f')];
    const [D] = devs;
    await seatTable(devs, [lists('Dan'), lists('Eve'), lists('Fay')]);
    await D.act((r) => r.startGame({ prompts: 'ladder', lives: 3, seconds: 15, showsOff: [] }, 'dan'));
    await until(() => devs.every((d) => d.r.game?.phase === 'answer'), { what: 'dealt' });
    const [answer] = fresh(D.r);
    await D.act((r) => r.lock(null, answer));
    // Eve and Fay type nothing: 15s, then the grace, then any device closes it.
    await until(() => devs.every((d) => d.r.game.phase === 'outcome'), { what: 'timed out', timeout: 40_000 });
    expect(D.r.game.result.lost).toEqual({ eve: 'blank', fay: 'blank' });
    expect(D.r.game.lives).toEqual({ eve: 2, fay: 2 });
    expect(syncErrors(devs)).toEqual([]);
  });

  it('ends the game when the judge closes their tab', async () => {
    const devs = [mk('g'), mk('h'), mk('i')];
    const [G, H, I] = devs;
    await seatTable(devs, [lists('Gus'), lists('Hal'), lists('Ivy')]);
    await G.act((r) => r.startGame({ prompts: 'ladder', lives: 3, seconds: 60, showsOff: [] }, 'hal'));
    await until(() => devs.every((d) => d.r.game?.phase === 'answer'), { what: 'dealt' });
    const judge = byId(devs, 'hal');
    expect(judge).toBe(H);
    await H.crash();
    await sleep(GRACE_WAIT);
    await until(() => [G, I].every((d) => d.r.view === 'results'), { what: 'ended', timeout: 15_000 });
    expect(G.r.game.phase).toBe('finished');
    // Nobody lost a life: the two dodgers share the win.
    expect(G.r.game.lives).toEqual({ gus: 3, ivy: 3 });
    expect(syncErrors([G, I])).toEqual([]);
  });

  it('takes turns to judge: each phone deals in its turn, points add up, and everyone is ranked', async () => {
    const devs = [mk('j'), mk('k'), mk('l')];
    const [J] = devs;
    await seatTable(devs, [lists('Jan'), lists('Kit'), lists('Lou')]);
    await J.act((r) => r.startGame({ prompts: 'ladder', judging: 'turns', judgeTurns: 1, seconds: 60, showsOff: [] }, 'kit'));
    const order = ['kit', 'lou', 'jan'];
    for (let round = 0; round < 3; round++) {
      await until(() => devs.every((d) => d.r.game?.round === round && d.r.game.phase === 'answer'), { what: `round ${round + 1} dealt` });
      expect(J.r.game.judgeId).toBe(order[round]);
      const [hit, miss] = fresh(J.r);
      const judge = byId(devs, order[round]);
      const [caught, safe] = devs.filter((d) => d !== judge);
      await judge.act((r) => r.lock(null, hit));
      await until(() => devs.every((d) => d.r.game.submitted[order[round]]), { what: 'judge in' });
      expect(caught.r.game.answers[order[round]]).toBeUndefined();
      await caught.act((r) => r.lock(null, hit));
      await safe.act((r) => r.lock(null, miss));
      await until(() => devs.every((d) => d.r.game.phase === 'outcome'), { what: `round ${round + 1} outcome` });
      expect(J.r.game.result.lost).toEqual({ [caught.r.myPlayerId]: 'caught' });
      await J.act((r) => r.next());
    }
    await until(() => devs.every((d) => d.r.view === 'results'), { what: 'results' });
    // One to the judge and one to the dodger who got through, each round.
    expect(Object.values(J.r.game.scores).reduce((a, b) => a + b, 0)).toBe(6);
    expect(same(devs, (r) => r.game.scores)).toBe(true);
    expect(syncErrors(devs)).toEqual([]);
  });

  it('skips the turn of a judge who closes their tab, and plays on', async () => {
    const devs = [mk('m'), mk('n'), mk('o'), mk('p')];
    const [M, N, O, P] = devs;
    await seatTable(devs, [lists('Mia'), lists('Ned'), lists('Oz'), lists('Pam')]);
    await M.act((r) => r.startGame({ prompts: 'ladder', judging: 'turns', judgeTurns: 1, seconds: 60, showsOff: [] }, 'ned'));
    await until(() => devs.every((d) => d.r.game?.phase === 'answer'), { what: 'dealt' });
    await N.crash();
    await sleep(GRACE_WAIT);
    const left = [M, O, P];
    await until(() => left.every((d) => d.r.game.round === 1 && d.r.game.phase === 'answer'), { what: 'next judge dealt', timeout: 15_000 });
    expect(M.r.game.judgeId).toBe('oz');
    expect(M.r.game.scores).toEqual({ mia: 0, ned: 0, oz: 0, pam: 0 });
    expect(M.r.view).toBe('round');
    expect(syncErrors(left)).toEqual([]);
  });
});
