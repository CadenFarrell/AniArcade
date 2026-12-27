import { describe, expect, it } from 'vitest';
import * as rules from './rules';

const even = { red: ['a', 'c'], blue: ['b', 'd'] };
const uneven = { red: ['a', 'c', 'e'], blue: ['b', 'd'] };
const ALL = ['a', 'b', 'c', 'd', 'e'];
const CARD = { key: 'm:rasengan', kind: 'moves', name: 'Rasengan', detail: 'Naruto · Naruto', imageUrl: '' };
const apply = (g, { patch }) => ({ ...g, ...patch });
const refused = ({ patch }) => Object.keys(patch).length === 0;
const acting = (opts = {}, now = 1000) => {
  const g = rules.startGame({ teams: even, ...opts });
  return apply({ ...g, dealt: true }, rules.startActing({ ...g, dealt: true }, g.actor, now, 'moves'));
};
// One turn played to its reveal and on.
const play = (g, how, active = ALL) => {
  let s = apply({ ...g, dealt: true }, rules.startActing({ ...g, dealt: true }, g.actor, 0, 'moves'));
  s = apply(s, how === 'got' ? rules.markGot(s, 5000) : how === 'skip' ? rules.giveUp(s, s.actor) : rules.timeUp(s, s.deadlineAt + rules.GRACE_MS));
  s = apply(s, rules.publishReveal(s, s.turn, { ...CARD, key: `m:${s.turn}` }));
  return apply(s, rules.nextTurn(s, active));
};

describe('turns', () => {
  it('alternates the teams and gives both the same number, whatever their sizes', () => {
    let g = rules.startGame({ teams: uneven });
    expect(g.turns).toBe(6);
    const actors = [];
    while (g.phase !== 'finished') { actors.push(g.actor); g = play(g, 'time'); }
    expect(actors).toEqual(['a', 'b', 'c', 'd', 'e', 'b']);
    expect(rules.turnsFor(2, even)).toBe(8);
  });

  it('hands a departed player’s turn to the next teammate here', () => {
    expect(rules.actorAt(even, 0, ['b', 'c', 'd'])).toBe('c');
    expect(rules.actorAt(even, 0, ['b', 'd'])).toBeNull();
  });

  it('starts only for the actor, once the offer is out', () => {
    const g = rules.startGame({ teams: even });
    expect(refused(rules.startActing(g, 'a', 0, 'moves'))).toBe(true);
    const dealt = apply(g, rules.markDealt(g, 0));
    expect(refused(rules.startActing(dealt, 'b', 0, 'moves'))).toBe(true);
    expect(refused(rules.startActing(dealt, 'a', 0, 'nonsense'))).toBe(true);
    expect(rules.startActing(dealt, 'a', 10, 'shows').patch).toMatchObject({ phase: 'acting', kind: 'shows', deadlineAt: 90010 });
  });
});

describe('guessing', () => {
  it('takes guesses from the actor’s own team only', () => {
    const g = acting();
    expect(refused(rules.guess(g, 'a', 'x', { now: 2000 }))).toBe(true);
    expect(refused(rules.guess(g, 'b', 'x', { now: 2000 }))).toBe(true);
    const asked = apply(g, rules.guess(g, 'c', ' rasengan ', { now: 2000 }));
    expect(asked.guesses).toEqual([{ by: 'c', text: 'rasengan', at: 2000, n: 0, verdict: 'pending' }]);
    expect(refused(rules.guess(asked, 'c', 'again', { now: 2100 }))).toBe(true);
    expect(refused(rules.guess(g, 'c', 'x', { now: g.deadlineAt + rules.GRACE_MS + 1 }))).toBe(true);
  });

  it('scores one point for the first right guess and calls the rest late', () => {
    let g = acting({ teams: uneven });
    g = apply(g, rules.guess(g, 'c', 'no', { now: 2000 }));
    g = apply(g, rules.settleGuesses(g, (t) => t === 'yes'));
    expect(g.phase).toBe('acting');
    g = apply(g, rules.guess(g, 'c', 'yes', { now: 11000 }));
    g = apply(g, rules.guess(g, 'e', 'yes', { now: 12000 }));
    g = apply(g, rules.settleGuesses(g, (t) => t === 'yes'));
    expect(g.guesses.map((x) => x.verdict)).toEqual(['wrong', 'right', 'late']);
    expect(g).toMatchObject({ phase: 'revealed', got: { by: 'c', left: 80 }, teamScores: { red: 1, blue: 0 } });
  });

  it('credits "they got it" to the one teammate it can be, or nobody by name', () => {
    expect(rules.markGot(acting(), 2000).patch.got.by).toBe('c');
    expect(rules.markGot(acting({ teams: uneven }), 2000).patch.got.by).toBeNull();
    const g = acting();
    expect(refused(rules.markGot(g, g.deadlineAt + rules.GRACE_MS + 1))).toBe(true);
  });

  it('closes on the clock, but never over a guess still being checked', () => {
    let g = acting();
    expect(refused(rules.timeUp(g, g.deadlineAt))).toBe(true);
    const end = g.deadlineAt + rules.GRACE_MS;
    expect(rules.timeUp(g, end).patch).toEqual({ phase: 'revealed' });
    g = apply(g, rules.guess(g, 'c', 'x', { now: g.deadlineAt }));
    expect(refused(rules.timeUp(g, end))).toBe(true);
  });

  it('lets only the actor skip', () => {
    expect(refused(rules.giveUp(acting(), 'c'))).toBe(true);
    expect(rules.giveUp(acting(), 'a').patch).toEqual({ phase: 'revealed', gaveUp: true });
  });
});

describe('departures', () => {
  it('voids a turn whose actor, or whole audience, has gone', () => {
    const g = acting();
    expect(refused(rules.settleIfComplete(g, ['a', 'b', 'c', 'd']))).toBe(true);
    expect(refused(rules.settleIfComplete(g, ['a', 'c']))).toBe(true);
    expect(rules.settleIfComplete(g, ['b', 'c', 'd']).patch.void).toBe(true);
    expect(rules.settleIfComplete(g, ['a', 'b', 'd']).patch.void).toBe(true);
  });

  it('needs two a side to go on', () => {
    const g = rules.startGame({ teams: uneven });
    expect(rules.enoughPlayers(g, ['a', 'b', 'd', 'e'])).toBe(true);
    expect(rules.enoughPlayers(g, ['a', 'b', 'c', 'e'])).toBe(false);
  });
});

describe('the end', () => {
  it('names the winners, or both on a tie', () => {
    expect(rules.winningTeams({ red: 2, blue: 1 })).toEqual(['red']);
    expect(rules.winningTeams({ red: 0, blue: 1 })).toEqual(['blue']);
    expect(rules.winningTeams({ red: 1, blue: 1 })).toEqual(['red', 'blue']);
  });

  it('gives awards off the log', () => {
    let g = rules.startGame({ teams: even, laps: 2 });
    for (const how of ['got', 'time', 'got', 'skip', 'got', 'time', 'time', 'time']) g = play(g, how);
    const players = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id }));
    const titles = Object.fromEntries(rules.actAwards(g.log, players).map((a) => [a.title, a.player.id]));
    expect(titles).toMatchObject({ 'Oscar bait': 'a', 'Stunt double': 'a', 'Front row': 'c', Wooden: 'b', 'Stage fright': 'd' });
    expect(g.teamScores).toEqual({ red: 3, blue: 0 });
    expect(new Set(rules.usedKeys(g)).size).toBe(8);
  });
});

describe('award ties', () => {
  it('drops the fastest card when two actors tie on it', () => {
    const line = (actor) => ({ turn: 0, actor, card: CARD, got: { by: 'c', left: 50 }, wrong: {}, guessers: ['c'] });
    const players = ['a', 'b', 'c'].map((id) => ({ id, name: id }));
    expect(rules.actAwards([line('a'), line('b')], players).map((x) => x.title)).not.toContain('Say no more');
    expect(rules.actAwards([line('a')], players).map((x) => x.title)).toContain('Say no more');
  });
});

describe('repair', () => {
  it('survives what RTDB does to a game', () => {
    const g = play(rules.startGame({ teams: even, showsOff: ['x'] }), 'got');
    const strip = (v) => {
      if (v === null) return undefined;
      if (typeof v !== 'object') return v;
      const kept = Object.entries(v).map(([k, x]) => [k, strip(x)]).filter(([, x]) => x !== undefined);
      return kept.length ? Object.fromEntries(kept) : undefined;
    };
    expect(rules.normalizeGame(strip(g))).toEqual(g);
    expect(rules.normalizeGame(null)).toBeNull();
    expect(rules.normalizeGame({ kinds: ['junk'] }).kinds).toHaveLength(3);
  });

  it('never puts the card in the game before the turn is over', () => {
    const g = acting();
    expect(refused(rules.publishReveal(g, 0, CARD))).toBe(true);
    expect(JSON.stringify(g)).not.toContain('Rasengan');
  });
});
