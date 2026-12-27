import { describe, it, expect, vi, afterAll } from 'vitest';
import { ref, get } from 'firebase/database';
import { device, profile, seatTable, until, sleep, GRACE_WAIT, syncErrors } from './harness';
import * as rules from '../src/games/aniturf/rules.js';

const HOOK = ['src/games/aniturf/hooks/useAniTurfRoom.js', 'useAniTurfRoom'];

const all = [];
const mk = (n) => { const d = device(n, ...HOOK); all.push(d); return d; };
afterAll(() => all.forEach((d) => d.unmount()));

const giverOf = (devs, team) => devs.find((d) => d.r.amGiver && d.r.myTeam === team);
const guesserOf = (devs, team) => devs.find((d) => !d.r.amGiver && d.r.myTeam === team);
const game = (devs) => devs[0].r.game;
const CELLS = [...Array(rules.CELLS).keys()];
// An unguessed character of `owner`'s (null: nobody's). The test may read the
// key; only the two clue-givers' devices can.
const cellOf = (devs, key, owner) => CELLS.find((i) => rules.canClaim(game(devs), i) && rules.ownerOf(key, i) === owner);

// One guess, start to finish: ask, then wait for the clue-giver's device to
// answer it and the room to see the result.
async function guess(devs, team, cell) {
  const before = game(devs).log.length;
  await guesserOf(devs, team).act((r) => r.requestClaim(cell));
  await until(() => devs.every((d) => d.r.game.log.length > before && !d.r.game.pending), { what: `guess on ${cell} resolved` });
  return game(devs).log.at(-1);
}

async function clue(devs, number = 1) {
  await until(() => devs.every((d) => d.r.game.phase === 'clue'), { what: 'next clue' });
  const team = game(devs).turn;
  const n = Math.min(number, rules.clueLimit(game(devs), team));
  await giverOf(devs, team).act((r) => r.giveClue(`zeta${game(devs).log.length}`, n));
  await until(() => devs.every((d) => d.r.game.phase === 'guess'), { what: 'guessing open' });
  return team;
}

async function start(devs, toFind) {
  await devs[0].act((r) => r.startGame({ sharedOnly: false, toFind, rivals: 2 }));
  await until(() => devs.every((d) => d.r.view === 'play' && d.r.game?.phase === 'clue'), { what: 'first clue' });
  return giverOf(devs, 'red').r.key;
}

describe('AniTurf online', () => {
  it('only the clue-givers hold the key; every kind of guess resolves; a win banks', async () => {
    const devs = [mk('h'), mk('b'), mk('c'), mk('d')];
    await seatTable(devs, [profile('Ann'), profile('Ben'), profile('Cat'), profile('Dot')]);
    const key = await start(devs, 6);
    const { targets, startTeam } = game(devs);
    expect(targets[startTeam]).toBe(6);
    expect(targets[rules.other(startTeam)]).toBe(5);
    for (const t of rules.TEAMS) expect(key[t]).toHaveLength(targets[t]);
    expect(key.rival).toHaveLength(2);

    // Both clue-givers have the same key, and nobody else can read either copy.
    expect(giverOf(devs, 'blue').r.key).toEqual(key);
    for (const giver of [giverOf(devs, 'red'), giverOf(devs, 'blue')]) {
      for (const d of devs.filter((x) => x !== giver)) {
        const peek = await get(ref(d.db, `rooms/${devs[0].r.roomCode}/secrets/${giver.r.myPlayerId}`))
          .then(() => 'READ', (e) => String(e.message));
        expect(peek, `${d.label} reading ${giver.label}'s key`).toMatch(/permission/i);
      }
    }
    expect(guesserOf(devs, 'red').r.key).toBe(null);
    expect(game(devs).reveal).toBe(null);

    // Right twice on a clue for one: the second is the extra guess, and ends it.
    let team = await clue(devs, 1);
    expect(game(devs).claimsLeft).toBe(2);
    expect((await guess(devs, team, cellOf(devs, key, team))).kind).toBe('claim');
    expect(game(devs).turn).toBe(team);
    expect(await guess(devs, team, cellOf(devs, key, team))).toMatchObject({ kind: 'claim', extra: true });
    expect(game(devs).turn).toBe(rules.other(team));

    // Nobody's: the turn ends.
    team = await clue(devs, 3);
    const nobody = cellOf(devs, key, null);
    expect((await guess(devs, team, nobody)).kind).toBe('miss');
    expect(game(devs).marks[nobody]).toBe('miss');
    expect(game(devs).turn).toBe(rules.other(team));

    // The other team's: found for them, and the turn ends.
    team = await clue(devs, 3);
    const them = rules.other(team);
    const left = rules.remaining(game(devs), them);
    expect((await guess(devs, team, cellOf(devs, key, them))).kind).toBe('other');
    expect(rules.remaining(game(devs), them)).toBe(left - 1);
    expect(game(devs).turn).toBe(them);

    // A rival: counts for whoever finds it, and the turn goes on.
    team = await clue(devs, 1);
    const mine = rules.remaining(game(devs), team);
    const theirs = rules.remaining(game(devs), rules.other(team));
    expect(await guess(devs, team, cellOf(devs, key, 'rival'))).toMatchObject({ kind: 'claim', rival: true });
    expect(rules.remaining(game(devs), team)).toBe(mine - 1);
    expect(rules.remaining(game(devs), rules.other(team))).toBe(theirs);
    expect(rules.rivalsLeft(game(devs))).toBe(1);
    expect(game(devs).turn).toBe(team);
    await guess(devs, team, cellOf(devs, key, null));

    // Then the team on turn finds everything it has left, stopping never.
    for (let turn = 0; turn < 20 && game(devs).phase !== 'over'; turn++) {
      team = await clue(devs, 9);
      while (game(devs).phase === 'guess' && game(devs).turn === team) {
        await guess(devs, team, cellOf(devs, key, team));
      }
    }
    await until(() => devs.every((d) => d.r.game.phase === 'over'), { what: 'game over' });
    await until(() => devs.every((d) => d.r.game.reveal), { what: 'key revealed' });
    expect(guesserOf(devs, 'red').r.game.reveal).toEqual(key);
    const g = game(devs);
    expect(g.winBy).toBe('found');

    await devs[0].act((r) => r.finishGame());
    await until(() => devs.every((d) => d.r.view === 'results'), { what: 'results' });
    for (const id of g.teams[g.winner]) expect(devs[0].r.totalScores[id]).toBe(1);
    expect(syncErrors(devs)).toEqual([]);

    // Back to the lobby: same sides, the crown moved on (a team of two swaps).
    await devs[0].act((r) => r.returnToLobby());
    await until(() => devs.every((d) => d.r.view === 'lobby'), { what: 'lobby again' });
    expect(devs[0].r.lobby.givers.red).not.toBe(g.clueGivers.red);
  });

  it('a clue-giver who leaves is replaced with the same key; a team with no guesser forfeits', async () => {
    const devs = [mk('h2'), mk('b2'), mk('c2'), mk('d2'), mk('e2')];
    await seatTable(devs, [profile('Eve'), profile('Fin'), profile('Gus'), profile('Hal'), profile('Ivy')]);
    // Seats alternate, so Red is Eve, Gus, Ivy and Blue is Fin, Hal.
    const key = await start(devs, 8);
    expect(game(devs).teams.red).toHaveLength(3);

    const { keyNo } = game(devs);

    // The red clue-giver closes the tab.
    const oldGiver = giverOf(devs, 'red');
    const live = devs.filter((d) => d !== oldGiver);
    const oldId = oldGiver.r.myPlayerId; // a crashed device has no hook left to ask
    await oldGiver.crash();
    await sleep(GRACE_WAIT);
    await until(() => live.every((d) => d.r.game.clueGivers.red !== oldId), { what: 'crown moved', timeout: 30_000 });
    await until(() => Boolean(giverOf(live, 'red')?.r.key), { what: 'heir handed the key' });
    expect(giverOf(live, 'red').r.key).toEqual(key);
    expect(game(live).keyNo).toBe(keyNo);
    expect(game(live).log.at(-1)).toMatchObject({ kind: 'migrate', team: 'red', from: oldId });

    // And the heir's phone answers guesses with it.
    let team = await clue(live, 1);
    if (team !== 'red') {
      await guess(live, team, cellOf(live, key, null));
      team = await clue(live, 1);
    }
    expect(team).toBe('red');
    expect((await guess(live, 'red', cellOf(live, key, 'red'))).kind).toBe('claim');

    // A Blue player leaves: Blue has a clue-giver and nobody to guess.
    const blueGuesser = guesserOf(live, 'blue');
    await blueGuesser.crash();
    const rest = live.filter((d) => d !== blueGuesser);
    await sleep(GRACE_WAIT);
    await until(() => rest.every((d) => d.r.game.phase === 'over'), { what: 'forfeit', timeout: 30_000 });
    expect(game(rest)).toMatchObject({ winner: 'red', winBy: 'forfeit', loser: 'blue' });
    expect(syncErrors(rest)).toEqual([]);
  });

  it('a Start pressed twice still deals one game everybody can play', async () => {
    const devs = ['h4', 'b4', 'c4', 'd4'].map(mk);
    await seatTable(devs, ['Pam', 'Quin', 'Rae', 'Sol'].map((n) => profile(n)));
    // Not through act(), which would hold every screen update until both
    // presses were done and so never let the first deal get under way. The late
    // gaps are a press from a screen that had not caught up yet.
    for (const gap of [0, 30, 80, 150]) {
      const press = devs[0].r.startGame;
      const opts = { sharedOnly: false, toFind: 8, rivals: 2 };
      await Promise.all([press(opts), sleep(gap).then(() => press(opts))]);
      await until(() => devs.every((d) => d.r.view === 'play' && d.r.game?.phase === 'clue'), { what: `clues open, presses ${gap}ms apart` });
      await until(() => giverOf(devs, 'red')?.r.key && giverOf(devs, 'blue')?.r.key, { what: 'both keys' });
      const key = giverOf(devs, 'red').r.key;
      expect(giverOf(devs, 'blue').r.key).toEqual(key);
      for (const t of rules.TEAMS) expect(key[t]).toHaveLength(game(devs).targets[t]);
      await devs[0].act((r) => r.returnToLobby());
      await until(() => devs.every((d) => d.r.view === 'lobby'), { what: 'lobby' });
    }
    expect(syncErrors(devs)).toEqual([]);
  });

  // What froze rooms on "Dealing the board…": Firebase can end a transaction
  // uncommitted and without an error when another write replaces what it was
  // changing. Timing that is luck, so here each device simply loses its first two.
  it('a game write that quietly comes to nothing is tried again', async () => {
    const actual = await vi.importActual('firebase/database');
    const lost = new Map();
    vi.doMock('firebase/database', () => ({
      ...actual,
      runTransaction: (at, ...rest) => {
        const who = at._repo; // one connection per device
        const n = lost.get(who) ?? 0;
        if (!at.toString().endsWith('/state/game') || n >= 2) return actual.runTransaction(at, ...rest);
        lost.set(who, n + 1);
        return Promise.resolve({ committed: false, snapshot: null });
      },
    }));
    try {
      const devs = ['h5', 'b5', 'c5', 'd5'].map(mk);
      await seatTable(devs, ['Una', 'Vic', 'Wes', 'Xan'].map((n) => profile(n)));
      await devs[0].act((r) => r.startGame({ sharedOnly: false, toFind: 8, rivals: 2 }));
      await until(() => devs.every((d) => d.r.game?.phase === 'clue'), { timeout: 10_000, what: 'clues open' });
      // Both clue-givers', so the drop really happened.
      expect([...lost.values()]).toEqual([2, 2]);
    } finally {
      vi.doUnmock('firebase/database');
    }
  });

  it('both clue-givers leaving gets a new key that agrees with the board', async () => {
    const devs = ['h3', 'b3', 'c3', 'd3', 'e3', 'f3'].map(mk);
    await seatTable(devs, ['Jon', 'Kay', 'Lee', 'Mia', 'Ned', 'Oda'].map((n) => profile(n)));
    const key = await start(devs, 8);
    const team = await clue(devs, 1);
    const found = cellOf(devs, key, team);
    await guess(devs, team, found);
    const nobody = cellOf(devs, key, null);
    await guess(devs, team, nobody);

    const { keyNo } = game(devs);
    const gone = [giverOf(devs, 'red'), giverOf(devs, 'blue')];
    const live = devs.filter((d) => !gone.includes(d));
    for (const d of gone) await d.crash();
    await sleep(GRACE_WAIT);
    await until(() => live.every((d) => d.r.game.hasKey.red && d.r.game.hasKey.blue && d.r.game.keyNo > keyNo), { what: 'new key held by both', timeout: 30_000 });
    const next = giverOf(live, 'red').r.key;
    expect(giverOf(live, 'blue').r.key).toEqual(next);
    expect(rules.ownerOf(next, found)).toBe(team);
    expect(rules.ownerOf(next, nobody)).toBe(null);
    for (const t of rules.TEAMS) expect(next[t]).toHaveLength(game(live).targets[t]);
    expect(syncErrors(live)).toEqual([]);
  });
});
