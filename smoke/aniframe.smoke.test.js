import { describe, it, expect, afterAll } from 'vitest';
import { device, profile, seatTable, until, sleep, GRACE_WAIT, syncErrors } from './harness';

// AniFrame's room is the shared "name the show" room (useShowGuessRoom) with
// AniFrame's deal. What is AniFrame's to prove here: the dealt frames reach
// every device whole (the crop's focal point included, so every phone zooms
// on the same spot), and the window — which drives the zoom — opens at the
// shared start, because the lobby always starts a timed game.
const HOOK = ['src/games/aniframe/hooks/useAniFrameRoom.js', 'useAniFrameRoom'];
const FRAMES = ['Smoke Show A', 'Smoke Show B', 'Smoke Show C'].map((t, i) => ({
  id: `${i + 1}:0`, slug: t.toLowerCase(), animeTitle: t, displayTitle: t,
  stillUrl: `https://example.invalid/${i}.jpg`, episode: { n: i + 1, title: `Episode title ${i}` },
  focus: { x: 0.3, y: 0.6 }, coverImageUrl: null, year: 2001, owners: [], lookalikes: [], season: 2,
}));
// The real deal reads the stills pack; the room logic is what's under test.
const mocks = {
  'src/games/aniframe/services/dealFrames.js': () => ({
    dealFrames: () => Promise.resolve({ round: FRAMES, suggestions: [], message: null }),
  }),
};
const BASE = {
  mode: 'race', roundSize: 3, guessSeconds: 20, answerSeconds: 10, startingLives: 3, pool: 'popular',
  sharedOnly: true, popularity: 'any', yearFrom: 1960, yearTo: 2100, seasonMode: 'off', showsOff: [],
  timed: true,
};

const all = [];
const mk = (n) => { const d = device(n, ...HOOK, { extraMocks: mocks }); all.push(d); return d; };
afterAll(() => all.forEach((d) => d.unmount()));
const q = (r) => r.round?.[r.game?.index ?? 0];

async function uncover(devs) {
  for (const d of devs) await d.act((r) => r.markReady());
  await until(() => devs.every((d) => d.r.allReady), { what: 'all ready' });
  await devs[0].act((r) => r.setClipStart());
  await until(() => devs.every((d) => d.r.game?.windowStartAt != null), { what: 'window open' });
}

describe('AniFrame online', () => {
  it('race: every phone gets the same frames and crop, and the window opens at the shared start', async () => {
    const devs = [mk('h'), mk('b'), mk('c')];
    const [A, B] = devs;
    await seatTable(devs, [profile('Ann'), profile('Ben'), profile('Cat')]);
    await A.act((r) => r.startGame(BASE));
    await until(() => devs.every((d) => d.r.view === 'round' && d.r.round?.length === 3), { what: 'round dealt' });
    for (const d of devs) {
      expect(q(d.r).focus).toEqual({ x: 0.3, y: 0.6 });
      expect(q(d.r).episode).toEqual({ n: 1, title: 'Episode title 0' });
    }

    await uncover(devs);
    const g = A.r.game;
    expect(g.windowStartAt).toBe(g.clipStartAt);
    expect(g.windowMs).toBe(20_000);
    expect(g.deadlineAt).toBe(g.clipStartAt + 20_000);

    // Wait out the countdown, as a phone does before its frame uncovers.
    await sleep(Math.max(0, g.clipStartAt - (Date.now() + B.r.serverOffset)) + 200);
    await B.act((r) => r.buzz());
    await until(() => devs.every((d) => d.r.game.phase === 'buzzed'), { what: 'buzzed' });
    // The buzz pauses the window, and with it the zoom (rules.windowFraction).
    expect(A.r.game.pausedRemainingMs).toBeGreaterThan(0);
    await B.act((r) => r.resolveBuzz(q(r), 'smoke show a'));
    await until(() => devs.every((d) => d.r.game.phase === 'revealed'), { what: 'revealed' });
    expect(A.r.game.scores[B.r.myPlayerId]).toBeGreaterThan(1);
    expect(syncErrors(devs)).toEqual([]);
  });

  it('everyone guesses: the frame reveals once everyone still here answers, after a departure', async () => {
    const devs = [mk('h2'), mk('b2'), mk('c2')];
    const [A, B, C] = devs;
    await seatTable(devs, [profile('Dan'), profile('Eve'), profile('Fay')]);
    await A.act((r) => r.startGame({ ...BASE, mode: 'simultaneous' }));
    await until(() => devs.every((d) => d.r.view === 'round'), { what: 'round' });
    await uncover(devs);
    await C.crash();
    for (const d of [A, B]) await d.act((r) => r.submitAnswer(q(r), 'Smoke Show A'));
    await sleep(GRACE_WAIT);
    await until(() => [A, B].every((d) => d.r.game.phase === 'revealed'), { what: 'revealed without Fay', timeout: 15_000 });
    expect(Object.keys(A.r.game.log[0].got).length).toBe(2);
    await A.act((r) => r.advance());
    await until(() => [A, B].every((d) => d.r.game.index === 1 && d.r.game.windowStartAt == null), { what: 'frame 2, window closed' });
    expect(syncErrors([A, B])).toEqual([]);
  });

  it('season required: the setting reaches every phone, and the right show with the wrong season misses', async () => {
    const devs = [mk('h3'), mk('b3')];
    const [A, B] = devs;
    await seatTable(devs, [profile('Gus'), profile('Hal')]);
    await A.act((r) => r.startGame({ ...BASE, mode: 'simultaneous', seasonMode: 'required' }));
    await until(() => devs.every((d) => d.r.view === 'round' && d.r.game?.seasonMode === 'required'), { what: 'round' });
    await uncover(devs);
    await A.act((r) => r.submitAnswer(q(r), 'Smoke Show A', 2));
    await B.act((r) => r.submitAnswer(q(r), 'Smoke Show A', 1));
    await until(() => devs.every((d) => d.r.game.phase === 'revealed'), { what: 'revealed' });
    const { answers } = B.r.game;
    expect(answers[A.r.myPlayerId]).toMatchObject({ correct: true, season: 2 });
    expect(answers[B.r.myPlayerId]).toMatchObject({ correct: false, season: 1, wrongSeason: true });
    // A pass carries no season, and the database refuses `undefined`.
    expect(syncErrors(devs)).toEqual([]);
  });
});
