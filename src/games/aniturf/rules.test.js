import { describe, expect, it } from 'vitest';
import * as rules from './rules';

const { CELLS, TEAMS } = rules;

// A seeded generator, so a failing deal is a replayable one.
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const board = Array.from({ length: CELLS }, (_, i) => ({ id: `c${i}`, name: `Char ${i}`, series: 'Show' }));

function fresh(overrides = {}) {
  return {
    ...rules.startGame({
      board,
      teams: { red: ['r1', 'r2', 'r3'], blue: ['b1', 'b2'] },
      clueGivers: { red: 'r1', blue: 'b1' },
      startTeam: 'red',
    }),
    ...overrides,
  };
}
const ready = (g = fresh()) => TEAMS.reduce((acc, t) => ({ ...acc, ...rules.confirmKey(acc, t, acc.keyNo).patch }), g);
const clued = (number = 2, g = ready()) => ({ ...g, ...rules.giveClue(g, g.turn, 'ninja', number, 'r1').patch });
const claim = (g, cell, owner, by = null) => ({ ...g, ...rules.resolveClaim(g, { cell, owner, by }).patch });
const all = [...Array(CELLS).keys()];

describe('the key', () => {
  it('gives the first team one more to find, inside the setting’s range', () => {
    expect(rules.targetsFor(8, 'red')).toEqual({ red: 8, blue: 7 });
    expect(rules.targetsFor(5, 'blue')).toEqual({ blue: 5, red: 4 });
    expect(rules.targetsFor(99, 'red').red).toBe(rules.MAX_FIND);
    expect(rules.targetsFor(undefined, 'red').red).toBe(rules.DEFAULT_FIND);
  });

  it('deals each team its own characters, never sharing one, the same for one seed', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const g = fresh({ targets: rules.targetsFor(5 + (seed % 5), seed % 2 ? 'red' : 'blue') });
      const key = rules.dealKey(g, seeded(seed));
      for (const t of TEAMS) expect(key[t]).toHaveLength(g.targets[t]);
      expect(key.rival).toHaveLength(2);
      expect(new Set([...key.red, ...key.blue, ...key.rival]).size).toBe(key.red.length + key.blue.length + 2);
      expect(rules.dealKey(g, seeded(seed))).toEqual(key);
    }
  });

  it('rebuilds a key that agrees with the board, even with every spare character guessed', () => {
    for (let seed = 1; seed <= 100; seed++) {
      const rng = seeded(seed);
      const g = fresh();
      const old = rules.dealKey(g, rng);
      // One rival taken by Blue, the other still out there.
      const taken = old.rival[0];
      const log = [{ kind: 'claim', team: 'blue', cell: taken, rival: true }];
      const marks = all.map((i) => {
        const owner = rules.ownerOf(old, i);
        if (owner === 'rival') return i === taken ? 'blue' : null;
        return owner ? (rng() < 0.4 ? owner : null) : 'miss';
      });
      const key = rules.dealKey({ ...g, marks, log }, rng);
      expect(key.rival).toHaveLength(2);
      for (const i of all) {
        if (marks[i] === 'miss') expect(rules.ownerOf(key, i)).toBe(null);
        else if (marks[i]) expect(rules.ownerOf(key, i)).toBe(i === taken ? 'rival' : marks[i]);
      }
      for (const t of TEAMS) expect(key[t]).toHaveLength(g.targets[t]);
    }
  });

  it('opens clues only once both clue-givers have the current key', () => {
    let g = fresh();
    expect(rules.dealingTeam(g)).toBe('red');
    expect(rules.confirmKey(g, 'red', 99).patch).toEqual({});
    g = { ...g, ...rules.confirmKey(g, 'red', 1).patch };
    expect(g.phase).toBe('deal');
    expect(rules.dealingTeam(g)).toBe(null);
    g = { ...g, ...rules.confirmKey(g, 'blue', 1).patch };
    expect(g.phase).toBe('clue');
  });
});

describe('validClue', () => {
  const cast = [{ name: 'Levi Ackerman' }, { name: 'Ōtsutsuki Kaguya' }];
  it('takes one word that is not a name on the board', () => {
    expect(rules.validClue('Titan', cast).ok).toBe(true);
    expect(rules.validClue('  ninja ', cast).ok).toBe(true);
  });
  it('refuses blanks, phrases and board names (folded)', () => {
    expect(rules.validClue('', cast).ok).toBe(false);
    expect(rules.validClue('big sword', cast).reason).toMatch(/one word/i);
    expect(rules.validClue('levi', cast).reason).toMatch(/Levi Ackerman/);
    expect(rules.validClue('otsutsuki', cast).ok).toBe(false);
    expect(rules.validClue('LeviAckerman', cast).ok).toBe(false);
    expect(rules.validClue('x'.repeat(30), cast).ok).toBe(false);
  });
});

describe('a turn', () => {
  it('takes a clue from the team on turn, for no more than it has left', () => {
    const g = ready();
    expect(rules.giveClue(g, 'blue', 'ninja', 1).patch).toEqual({});
    expect(rules.giveClue(g, 'red', 'ninja', 0).patch).toEqual({});
    expect(rules.giveClue(g, 'red', 'ninja', 9).patch).toEqual({});
    expect(rules.giveClue(g, 'red', 'ninja', 8).patch).toMatchObject({ phase: 'guess', claimsLeft: 9 });
  });

  it('allows the clue’s number plus one, and marks the extra guess', () => {
    let g = clued(2);
    expect(g.claimsLeft).toBe(3);
    g = claim(g, 0, 'red');
    expect(rules.onExtraGuess(g)).toBe(false);
    g = claim(g, 1, 'red');
    expect(rules.onExtraGuess(g)).toBe(true);
    expect(g).toMatchObject({ phase: 'guess', turn: 'red', claimsLeft: 1 });
    g = claim(g, 2, 'red');
    expect(g).toMatchObject({ phase: 'clue', turn: 'blue', clue: null });
    expect(g.log.filter((e) => e.extra)).toHaveLength(1);
    expect(rules.remaining(g, 'red')).toBe(5);
  });

  it('ends the turn on nobody’s character', () => {
    const g = claim(clued(3), 4, null);
    expect(g).toMatchObject({ phase: 'clue', turn: 'blue' });
    expect(g.marks[4]).toBe('miss');
  });

  it('gives the other team its character and ends the turn', () => {
    const g = claim(clued(3), 4, 'blue');
    expect(g).toMatchObject({ phase: 'clue', turn: 'blue' });
    expect(g.marks[4]).toBe('blue');
    expect(rules.remaining(g, 'blue')).toBe(6);
    expect(g.log.at(-1).kind).toBe('other');
  });

  it('counts a rival for the team that finds it, and plays on', () => {
    const g = claim(clued(3), 4, 'rival');
    expect(g).toMatchObject({ phase: 'guess', turn: 'red', claimsLeft: 3 });
    expect(g.marks[4]).toBe('red');
    expect(rules.remaining(g, 'red')).toBe(7);
    expect(rules.remaining(g, 'blue')).toBe(7);
    expect(rules.rivalsFound(g)).toEqual([4]);
    expect(rules.rivalsLeft(g)).toBe(1);
  });

  it('refuses a character already guessed', () => {
    const g = claim(clued(3), 4, 'red');
    expect(rules.resolveClaim(g, { cell: 4, owner: 'red' }).outcome).toBe(null);
  });

  it('lets the team stop only after a guess, and knows a stop short of the number', () => {
    let g = clued(2);
    expect(rules.canStop(g, 'red')).toBe(false);
    expect(rules.stopGuessing(g, 'red').patch).toEqual({});
    g = claim(g, 0, 'red');
    expect(rules.stopGuessing(g, 'red', 'r2').patch.log.at(-1)).toEqual({ kind: 'stop', team: 'red', by: 'r2', short: true });
    g = claim(g, 1, 'red');
    const { patch } = rules.stopGuessing(g, 'red', 'r2');
    expect(patch).toMatchObject({ phase: 'clue', turn: 'blue' });
    expect(patch.log.at(-1)).toEqual({ kind: 'stop', team: 'red', by: 'r2' });
  });
});

describe('winning', () => {
  const nearly = (team) => ready(fresh({ marks: all.map((i) => (i < fresh().targets[team] - 1 ? team : null)) }));

  it('is finding your last character', () => {
    expect(claim(clued(1, nearly('red')), 20, 'red')).toMatchObject({ phase: 'over', winner: 'red', loser: 'blue', winBy: 'found' });
  });

  it('can be a rival, with one of your own still out there', () => {
    expect(claim(clued(1, nearly('red')), 20, 'rival')).toMatchObject({ phase: 'over', winner: 'red', winBy: 'found' });
  });

  it('can be handed over by the other team', () => {
    expect(claim(clued(1, nearly('blue')), 20, 'blue')).toMatchObject({ phase: 'over', winner: 'blue', loser: 'red', winBy: 'gift' });
  });

  it('banks a win for every player on the winning team', () => {
    expect(rules.applyWin({ r1: 1 }, { winner: 'red', teams: fresh().teams })).toEqual({ r1: 2, r2: 1, r3: 1 });
  });

  it('publishes the key only once the game is over, and only once', () => {
    const key = { red: [1], blue: [2], rival: [3] };
    expect(rules.publishKey(ready(), key).patch).toEqual({});
    expect(rules.publishKey(fresh({ phase: 'over' }), key).patch).toEqual({ reveal: key });
    expect(rules.publishKey(fresh({ phase: 'over', reveal: key }), key).patch).toEqual({});
  });
});

describe('asking online', () => {
  it('queues one guess at a time, from a guesser on turn', () => {
    const g = clued(2);
    expect(rules.requestClaim(g, 'blue', 3, 'b2').patch).toEqual({});
    expect(rules.requestClaim(g, 'red', 3, 'r1').patch).toEqual({});
    const { patch } = rules.requestClaim(g, 'red', 3, 'r2');
    expect(patch.pending).toEqual({ cell: 3, team: 'red', by: 'r2', seq: 1 });
    const asked = { ...g, ...patch };
    expect(rules.requestClaim(asked, 'red', 4, 'r3').patch).toEqual({});
    expect(rules.canStop({ ...asked, claimsMade: 1 }, 'red')).toBe(false);
    expect(claim(asked, 3, 'red').pending).toBe(null);
  });
});

describe('teams', () => {
  it('alternates seats and needs two a side', () => {
    const teams = rules.assignTeams(['a', 'b', 'c', 'd', 'e']);
    expect(teams).toEqual({ red: ['a', 'c', 'e'], blue: ['b', 'd'] });
    expect(rules.teamsReady(teams).ok).toBe(true);
    expect(rules.teamsReady({ red: ['a', 'b', 'c'], blue: ['d'] }).reason).toMatch(/Blue needs 2/);
  });

  it('splits unchosen players evenly and honours a choice', () => {
    expect(rules.splitTeams(['a', 'b', 'c', 'd'])).toEqual({ red: ['a', 'c'], blue: ['b', 'd'] });
    expect(rules.splitTeams(['a', 'b', 'c', 'd'], { a: 'blue' })).toEqual({ red: ['b', 'c'], blue: ['a', 'd'] });
    expect(rules.splitTeams(['a', 'b', 'c'], { c: 'red' }).red).toContain('c');
  });

  it('keeps a chosen clue-giver only while they are on the team', () => {
    const teams = { red: ['a', 'c'], blue: ['b', 'd'] };
    expect(rules.resolveGivers(teams, { red: 'c', blue: 'a' })).toEqual({ red: 'c', blue: 'b' });
  });

  it('rotates the clue-giver round each team', () => {
    const teams = { red: ['a', 'c', 'e'], blue: ['b', 'd'] };
    expect(rules.rotateGivers(teams, { red: 'e', blue: 'b' })).toEqual({ red: 'a', blue: 'd' });
  });
});

describe('promoteGiver', () => {
  const g = ready();

  it('hands the role on and keeps the key while the other clue-giver has it', () => {
    const { patch } = rules.promoteGiver(g, 'red', ['r2', 'r3', 'b1', 'b2']);
    expect(patch.clueGivers.red).toBe('r2');
    expect(patch.hasKey).toEqual({ red: false, blue: true });
    expect(patch.keyNo).toBeUndefined();
    expect(patch.log.at(-1)).toMatchObject({ kind: 'migrate', from: 'r1', to: 'r2' });
  });

  it('asks for a new key when neither clue-giver has one', () => {
    const { patch } = rules.promoteGiver({ ...g, hasKey: { red: true, blue: false } }, 'red', ['r2', 'r3', 'b1', 'b2']);
    expect(patch.keyNo).toBe(2);
    expect(rules.dealingTeam({ ...g, ...patch })).toBe('red');
  });

  it('forfeits a team that would be left with nobody to guess', () => {
    expect(rules.promoteGiver(g, 'red', ['r2', 'b1', 'b2']).patch).toMatchObject({ phase: 'over', winner: 'blue', winBy: 'forfeit' });
  });

  it('never lets a clue-giver who came back guess, but gives them the job again first', () => {
    const after = { ...g, ...rules.promoteGiver(g, 'red', ['r2', 'r3', 'b1', 'b2']).patch };
    expect(rules.hasSeenKey(after, 'r1')).toBe(true);
    expect(rules.guessersLeft(after, 'red', ['r1', 'r2', 'r3'])).toEqual(['r3']);
    expect(rules.requestClaim(clued(1, after), 'red', 3, 'r1').patch).toEqual({});
    expect(rules.promoteGiver(after, 'red', ['r1', 'r3', 'b1', 'b2']).patch.clueGivers.red).toBe('r1');
    // Only somebody who knows the key would be left to guess.
    expect(rules.promoteGiver(after, 'red', ['r1', 'b1', 'b2']).patch.winBy).toBe('forfeit');
  });
});

describe('normalizeGame', () => {
  it('rebuilds what RTDB dropped', () => {
    const g = rules.normalizeGame({ targets: { red: 8, blue: 7 }, board: { 0: board[0] }, teams: { red: ['a'] }, marks: { 3: 'red', 7: 'miss' } });
    expect(g.marks).toHaveLength(CELLS);
    expect([g.marks[3], g.marks[7], g.marks[0]]).toEqual(['red', 'miss', null]);
    expect(g.teams.blue).toEqual([]);
    expect(g.hasKey).toEqual({ red: false, blue: false });
    expect(g.log).toEqual([]);
    expect(g.pending).toBe(null);
    expect(g.reveal).toBe(null);
  });

  it('reads a sparse marks array without skipping holes', () => {
    const sparse = [];
    sparse[24] = 'blue';
    sparse[0] = 'red';
    const g = rules.normalizeGame({ targets: { red: 8, blue: 7 }, marks: sparse });
    expect([g.marks[0], g.marks[24], g.marks[12]]).toEqual(['red', 'blue', null]);
  });

  it('drops a game left over from the old route rules', () => {
    expect(rules.normalizeGame({ board, phase: 'plant', planted: { red: true } })).toBe(null);
  });
});

describe('turfAwards', () => {
  const players = ['r1', 'r2', 'b1', 'b2'].map((id) => ({ id, name: id }));
  const base = { ...fresh(), board: all.map((i) => ({ name: `C${i}` })) };
  const titles = (game) => Object.fromEntries(rules.turfAwards({ ...base, ...game }, players).map((a) => [a.title, [a.player.id, a.detail]]));
  const clue = (team, word, number, by) => ({ kind: 'clue', team, word, number, by });
  const act = (kind, team, cell, by = null, more = {}) => ({ kind, team, cell, by, ...more });

  it('names the good and the bad online, by who tapped', () => {
    const log = [
      clue('red', 'Ninja', 2, 'r1'), act('claim', 'red', 0, 'r2'), act('claim', 'red', 5, 'r2'), act('claim', 'red', 10, 'r2', { extra: true }),
      clue('blue', 'Sword', 2, 'b1'), act('other', 'blue', 3, 'b2'),
      clue('red', 'Isekai', 1, 'r1'), act('claim', 'red', 20, 'r2'),
    ];
    const t = titles({ log, winBy: 'found', winner: 'red', loser: 'blue', marks: all.map((i) => (i < 6 ? 'blue' : null)) });
    expect(t['Finishing move']).toEqual(['r2', 'Found C20, the last character their team needed']);
    expect(t['Best clue']).toEqual(['r1', '“Ninja · 2” found 3 characters']);
    expect(t['Bonus round']).toEqual(['r2', 'Found C10 with the extra guess']);
    expect(t.Unstoppable).toEqual(['r2', 'Guessed 4 right in a row']);
    expect(t.Speedrun).toEqual(['r1', 'Won in 2 clues']);
    expect(t.Overpromised).toEqual(['b1', '“Sword · 2” found nothing']);
    expect(t['Double agent']).toEqual(['b2', 'Found C3 for the other team']);
    expect(t['So close']).toEqual(['b1', 'Their team lost with one character left to find']);
  });

  it('falls back to the clue-giver on a shared device, and counts no unattributed stop', () => {
    const stop = { kind: 'stop', team: 'blue', by: null, short: true };
    const log = [
      clue('blue', 'Robot', 2, 'b1'), act('claim', 'blue', 1), stop, clue('blue', 'Space', 1, 'b1'), act('claim', 'blue', 2), stop,
      clue('blue', 'Mecha', 1, 'b1'), act('miss', 'blue', 6), clue('blue', 'Idol', 1, 'b1'), act('miss', 'blue', 7),
      clue('red', 'Ninja', 1, 'r1'), act('claim', 'red', 4),
    ];
    const t = titles({ log, winBy: 'found', winner: 'red', loser: 'blue' });
    expect(t['Wild goose chase']).toEqual(['b1', 'Their team guessed 2 characters who were on nobody’s team']);
    expect(t['Finishing move']).toEqual(['r1', 'Their clue “Ninja · 1” found the last character']);
    expect(t['Played it safe']).toBeUndefined();
  });

  it('roasts the early stopper, and gives no finishing move for a gift', () => {
    const stop = { kind: 'stop', team: 'blue', by: 'b2', short: true };
    const log = [
      clue('blue', 'Robot', 2, 'b1'), act('claim', 'blue', 1, 'b2'), stop,
      clue('blue', 'Space', 2, 'b1'), act('claim', 'blue', 2, 'b2'), stop,
      clue('red', 'Ninja', 1, 'r1'), act('other', 'red', 4, 'r2'),
    ];
    const t = titles({ log, winBy: 'gift', winner: 'blue', loser: 'red' });
    expect(t['Played it safe']).toEqual(['b2', 'Stopped early 2 times']);
    expect(t['Finishing move']).toBeUndefined();
  });
});
