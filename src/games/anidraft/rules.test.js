import { describe, expect, it } from 'vitest';
import * as rules from './rules';
import { themeOf } from './themes';
import { ROLE_DECK, dealRoles, deckIds, deckRoles, normalizeCustomRole, roleOf } from './roles';

const { ROLES_PER_ROUND } = rules;
const ids = ['a', 'b', 'c'];
const card = (i) => ({ key: `k${i}`, name: `Hero ${i}`, series: 'Show', imageUrl: '' });
const boardOf = (n, from = 0) => Array.from({ length: n }, (_, i) => card(from + i));
const ROLES = ['captain', 'rival', 'healer', 'comic', 'boss'];

const start = (over = {}) => rules.startGame({
  ids, rounds: 2, board: boardOf(rules.boardSize(ids.length)), roles: ROLES, ...over,
});
const apply = (g, { patch }) => ({ ...g, ...patch });

// Every pick of the round, each picker taking the first free card into their
// first open slot — the rules' own autoPick order, made as real picks.
function draftAll(game) {
  let g = game;
  while (g.phase === 'draft') {
    const by = rules.currentPicker(g);
    const taken = rules.takenBy(g);
    const next = g.board.find((c) => !taken.has(c.key));
    g = apply(g, rules.makePick(g, by, next.key, rules.openSlots(g, by)[0]));
  }
  return g;
}

describe('the snake', () => {
  it('runs forward then back, five laps, starting one seat on each round', () => {
    expect(rules.pickOrder(ids, 0).slice(0, 6)).toEqual(['a', 'b', 'c', 'c', 'b', 'a']);
    expect(rules.pickOrder(ids, 0)).toHaveLength(ids.length * ROLES_PER_ROUND);
    expect(rules.pickOrder(ids, 1).slice(0, 4)).toEqual(['b', 'c', 'a', 'a']);
  });

  it('deals a board half as big again as the picks', () => {
    expect(rules.boardSize(3)).toBe(18);
    expect(rules.boardSize(4)).toBe(24);
    expect(rules.boardSize(5)).toBe(30);
    expect(rules.boardSize(8)).toBe(48);
  });

  it('plays fewer rounds at a bigger table on Auto, and exactly the number anybody chose', () => {
    expect([3, 4, 5, 6, 7, 8].map((n) => rules.roundsFor('auto', n))).toEqual([3, 3, 2, 2, 1, 1]);
    expect(rules.roundsFor('5', 8)).toBe(5);
    // A game saved before Auto holds a plain number.
    expect(rules.roundsFor(3, 8)).toBe(3);
    expect(rules.roundsFor(undefined, 5)).toBe(2);
  });
});

describe('picking', () => {
  it('takes a free card into an open slot, only on your pick', () => {
    const g = start();
    expect(rules.makePick(g, 'b', 'k0', 0).patch).toEqual({});
    const after = apply(g, rules.makePick(g, 'a', 'k0', 2));
    expect(rules.teamSlots(after, 'a')[2].key).toBe('k0');
    expect(rules.currentPicker(after)).toBe('b');
    // The card is gone, and a filled slot is closed.
    expect(rules.makePick(after, 'b', 'k0', 0).patch).toEqual({});
    expect(rules.makePick(after, 'b', 'nope', 0).patch).toEqual({});
    expect(rules.openSlots(after, 'a')).toEqual([0, 1, 3, 4]);
  });

  it('opens the vote once every team is full', () => {
    const g = draftAll(start());
    expect(g.phase).toBe('vote');
    for (const id of ids) expect(rules.openSlots(g, id)).toEqual([]);
    expect(g.picks).toHaveLength(15);
  });

  it('reshuffles the roles only before the first pick', () => {
    const g = start();
    const other = ['mentor', 'spy', 'genius', 'cook', 'mascot'];
    expect(apply(g, rules.reshuffleRoles(g, other)).roles).toEqual(other);
    const picked = apply(g, rules.makePick(g, 'a', 'k0', 0));
    expect(rules.reshuffleRoles(picked, other).patch).toEqual({});
  });

  it('picks for a player only when they have gone or their clock ran out', () => {
    const g = start({ pickClock: 30, now: 1000 });
    expect(rules.autoPick(g, { now: 2000, activeIds: ids }).patch).toEqual({});
    // Their clock ran out.
    const late = apply(g, rules.autoPick(g, { now: 31_000, activeIds: ids, forPick: 0 }));
    expect(late.picks[0]).toMatchObject({ by: 'a', card: 'k0', slot: 0, auto: true });
    // The next picker has gone, clock or no clock; and a second device's
    // auto-pick for the same moment aborts.
    const gone = apply(late, rules.autoPick(late, { now: 31_001, activeIds: ['a', 'c'], forPick: 1 }));
    expect(gone.picks[1]).toMatchObject({ by: 'b', card: 'k1', auto: true });
    expect(rules.autoPick(gone, { now: 31_002, activeIds: ['a', 'c'], forPick: 1 }).patch).toEqual({});
  });
});

describe('the why line', () => {
  it('cleans a reason to one capped line, and stores none for a blank', () => {
    expect(rules.cleanWhy('  he   carried\nthe team  ')).toBe('he carried the team');
    expect(rules.cleanWhy('x'.repeat(rules.MAX_WHY + 20))).toHaveLength(rules.MAX_WHY);
    expect(rules.cleanWhy('   ')).toBeNull();
    expect(rules.cleanWhy(null)).toBeNull();
    const g = start();
    expect(rules.makePick(g, 'a', 'k0', 0, { why: '  ' }).patch.picks[0]).not.toHaveProperty('why');
  });

  it('rides the card onto the ballot and into the log, and never on an auto-pick', () => {
    let g = start();
    g = apply(g, rules.makePick(g, 'a', 'k0', 1, { why: 'Always shows up late' }));
    expect(rules.teamSlots(g, 'a')[1]).toMatchObject({ key: 'k0', why: 'Always shows up late' });
    // The board card itself is untouched.
    expect(g.board[0]).not.toHaveProperty('why');
    g = apply(g, rules.autoPick(g, { activeIds: ['a', 'c'] }));
    expect(g.picks[1]).not.toHaveProperty('why');
    g = draftAll(g);
    for (const id of ids) g = apply(g, rules.castBallot(g, id, ROLES.map((_, i) => ids[(ids.indexOf(id) + 1 + (i % 2)) % 3])));
    g = apply(g, rules.closeVote(g));
    expect(rules.lastEntry(g).teams.a[1]).toMatchObject({ key: 'k0', why: 'Always shows up late' });
  });

  it('survives normalizeGame, picks and log alike', () => {
    let g = start();
    g = apply(g, rules.makePick(g, 'a', 'k0', 0, { why: 'Main character energy' }));
    g = draftAll(g);
    for (const id of ids) g = apply(g, rules.castBallot(g, id, ROLES.map(() => ids[(ids.indexOf(id) + 1) % 3])));
    g = apply(g, rules.closeVote(g));
    const back = rules.normalizeGame(JSON.parse(JSON.stringify(g)));
    expect(back.picks[0].why).toBe('Main character energy');
    expect(back.picks[1]).not.toHaveProperty('why');
    expect(back.log[0].teams.a[0].why).toBe('Main character energy');
  });
});

describe('the vote', () => {
  const voted = (ballots) => {
    let g = draftAll(start());
    for (const [voter, choices] of Object.entries(ballots)) g = apply(g, rules.castBallot(g, voter, choices));
    return g;
  };

  it('refuses a vote for your own team, a short ballot and a second ballot', () => {
    const g = draftAll(start());
    expect(rules.castBallot(g, 'a', ['a', 'b', 'b', 'b', 'b']).patch).toEqual({});
    expect(rules.castBallot(g, 'a', ['b', 'b']).patch).toEqual({});
    const once = apply(g, rules.castBallot(g, 'a', ['b', 'b', 'c', 'c', 'b']));
    expect(rules.castBallot(once, 'a', ['c', 'c', 'c', 'c', 'c']).patch).toEqual({});
    expect(rules.pendingVoters(once)).toEqual(['b', 'c']);
  });

  it('scores each role to its most-voted team, every tied team included', () => {
    const g = voted({
      a: ['b', 'b', 'c', 'b', 'c'],
      b: ['c', 'a', 'a', 'a', 'c'],
      c: ['b', 'a', 'a', 'b', 'a'],
    });
    expect(rules.everyoneVoted(g)).toBe(true);
    const closed = apply(g, rules.closeVote(g));
    expect(closed.phase).toBe('reveal');
    // Role 0: b 2. Role 1: a 2. Role 2: a 2. Role 3: b 2. Role 4: c 2.
    expect(closed.scores).toEqual({ a: 2, b: 2, c: 1 });
    expect(closed.votesWon).toEqual({ a: 6, b: 5, c: 4 });
    const entry = rules.lastEntry(closed);
    expect(entry.tally[0]).toEqual({ a: 0, b: 2, c: 1 });
    expect(entry.teams.a).toHaveLength(ROLES_PER_ROUND);

    const tie = { a: 1, b: 1, c: 1 };
    expect(rules.winnersOf(tie, ids)).toEqual(ids);
    expect(rules.winnersOf({ a: 0, b: 0, c: 0 }, ids)).toEqual([]);
  });

  it('closes without a voter who left, counting only the ballots in', () => {
    const g = voted({ a: ['b', 'b', 'b', 'b', 'b'], b: ['a', 'a', 'a', 'a', 'a'] });
    expect(rules.closeVote(g).patch).toEqual({});
    const closed = apply(g, rules.closeVote(g, ['a', 'b']));
    expect(closed.scores).toEqual({ a: 5, b: 5, c: 0 });
  });
});

describe('the reveal and the next round', () => {
  const revealed = () => {
    let g = draftAll(start());
    g = apply(g, rules.castBallot(g, 'a', ['b', 'b', 'b', 'b', 'b']));
    g = apply(g, rules.castBallot(g, 'b', ['a', 'c', 'c', 'c', 'c']));
    g = apply(g, rules.castBallot(g, 'c', ['b', 'b', 'b', 'b', 'b']));
    return apply(g, rules.closeVote(g));
  };

  it('turns the roles over one at a time, and the scores follow them', () => {
    let g = revealed();
    expect(rules.revealedScores(g)).toEqual({ a: 0, b: 0, c: 0 });
    g = apply(g, rules.revealNext(g, 0));
    expect(rules.revealedScores(g)).toEqual({ a: 0, b: 1, c: 0 });
    // Two phones pressing at once turn over one role.
    expect(rules.revealNext(g, 0).patch).toEqual({});
    for (let i = 1; i < ROLES_PER_ROUND; i++) g = apply(g, rules.revealNext(g, i));
    expect(rules.revealDone(g)).toBe(true);
    expect(rules.revealedScores(g)).toEqual(g.scores);
  });

  it('opens a new round with a new board, then finishes after the last', () => {
    let g = revealed();
    for (let i = 0; i < ROLES_PER_ROUND; i++) g = apply(g, rules.revealNext(g, i));
    const board = boardOf(rules.boardSize(3), 100);
    g = apply(g, rules.nextRound(g, { board, roles: ROLES }));
    expect(g).toMatchObject({ round: 1, phase: 'draft', picks: [], ballots: {}, shown: 0 });
    expect(rules.currentPicker(g)).toBe('b');
    expect(g.used).toContain('k100');
    expect(rules.draftedKeys(g)).toContain('k0');

    g = draftAll(g);
    for (const v of ids) g = apply(g, rules.castBallot(g, v, Array(ROLES_PER_ROUND).fill(ids.find((x) => x !== v))));
    g = apply(g, rules.closeVote(g));
    for (let i = 0; i < ROLES_PER_ROUND; i++) g = apply(g, rules.revealNext(g, i));
    expect(apply(g, rules.nextRound(g, { board, roles: ROLES })).phase).toBe('finished');
  });

  it('ends early when the lists cannot fill a board', () => {
    let g = revealed();
    for (let i = 0; i < ROLES_PER_ROUND; i++) g = apply(g, rules.revealNext(g, i));
    expect(rules.nextRound(g, { board: boardOf(4), roles: ROLES }).patch).toEqual({ phase: 'finished' });
    expect(rules.startGame({ ids, board: boardOf(4), roles: ROLES }).phase).toBe('finished');
  });
});

describe('standings', () => {
  it('ranks by roles won, then votes, sharing a place only when both are level', () => {
    const players = ids.map((id) => ({ id, name: id }));
    const ranked = rules.standings(players, { scores: { a: 3, b: 3, c: 1 }, votesWon: { a: 7, b: 9, c: 9 } });
    expect(ranked.map((p) => [p.id, p.position])).toEqual([['b', 1], ['a', 2], ['c', 3]]);
    const level = rules.standings(players, { scores: { a: 2, b: 2, c: 2 }, votesWon: { a: 5, b: 5, c: 4 } });
    expect(level.map((p) => p.position)).toEqual([1, 1, 3]);
  });
});

describe('normalizeGame', () => {
  it('repairs what RTDB drops without moving anything to the wrong role', () => {
    let g = draftAll(start());
    for (const v of ids) g = apply(g, rules.castBallot(g, v, Array(ROLES_PER_ROUND).fill(ids.find((x) => x !== v))));
    g = apply(g, rules.closeVote(g));
    // RTDB's shapes: an empty object gone, a ballot as an index-keyed object,
    // the log's tally with an all-zero count dropped to nothing.
    const stored = JSON.parse(JSON.stringify(g));
    stored.ballots.a = { ...stored.ballots.a };
    delete stored.used;
    stored.log[0].tally = { 1: stored.log[0].tally[1] };
    const back = rules.normalizeGame(stored);
    expect(back.ballots.a).toEqual(g.ballots.a);
    expect(back.used).toEqual([]);
    expect(back.log[0].tally).toHaveLength(ROLES_PER_ROUND);
    expect(back.log[0].tally[0]).toEqual({ a: 0, b: 0, c: 0 });
    expect(back.log[0].tally[1]).toEqual(g.log[0].tally[1]);
    expect(rules.normalizeGame(null)).toBeNull();
  });
});

describe('the role deck', () => {
  it('has distinct ids and deals five different roles, avoiding the last deal when it can', () => {
    expect(new Set(ROLE_DECK.map((r) => r.id)).size).toBe(ROLE_DECK.length);
    const roles = dealRoles(ROLES_PER_ROUND);
    expect(new Set(roles).size).toBe(ROLES_PER_ROUND);
    const again = dealRoles(ROLES_PER_ROUND, Math.random, roles);
    expect(again.some((r) => roles.includes(r))).toBe(false);
  });

  it('tops a small deck up from the last deal instead of maybe dealing it again', () => {
    const seven = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7'];
    const first = ['r1', 'r2', 'r3', 'r4', 'r5'];
    const again = dealRoles(ROLES_PER_ROUND, Math.random, first, seven);
    expect(again).toHaveLength(ROLES_PER_ROUND);
    expect(new Set(again).size).toBe(ROLES_PER_ROUND);
    expect(again).toEqual(expect.arrayContaining(['r6', 'r7']));
  });
});

describe('written roles', () => {
  const own = [
    { id: 'mine-a', name: '  Karaoke   Partner ', hint: 'Knows every opening' },
    { name: 'Group Chat Admin' },
    { name: '   ' },
  ];

  it('cleans a draft, keeps an own id, mints one otherwise, and drops a nameless one', () => {
    expect(normalizeCustomRole(own[0])).toEqual({ id: 'mine-a', name: 'Karaoke Partner', hint: 'Knows every opening' });
    const minted = normalizeCustomRole(own[1]);
    expect(minted.id).toMatch(/^mine-[\w-]+$/);
    expect(minted).not.toHaveProperty('hint');
    expect(normalizeCustomRole(own[2])).toBeNull();
    // A built-in id cannot be borrowed: a written role is always `mine-`.
    expect(normalizeCustomRole({ id: 'captain', name: 'Mine now' }).id).toMatch(/^mine-/);
  });

  it('carries only the roles the chosen deck deals', () => {
    expect(deckRoles('builtin', own)).toEqual({});
    const mine = deckRoles('mine', own);
    expect(Object.keys(mine)).toHaveLength(2);
    expect(mine['mine-a']).toEqual({ name: 'Karaoke Partner', hint: 'Knows every opening' });
    expect(deckIds('mine', mine)).toEqual(Object.keys(mine));
    expect(deckIds('both', mine)).toHaveLength(ROLE_DECK.length + 2);
    expect(deckIds('builtin', mine)).toHaveLength(ROLE_DECK.length);
  });

  it('names a written role from the game, and an unknown id as a Wildcard', () => {
    const mine = { 'mine-a': { name: 'Karaoke Partner' } };
    expect(roleOf('mine-a', mine)).toEqual({ id: 'mine-a', name: 'Karaoke Partner', hint: '' });
    expect(roleOf('captain', mine).name).toBe('Captain');
    expect(roleOf('mine-gone', mine).name).toBe('Wildcard');
  });

  it('stores the deck on the game, and normalizeGame repairs what RTDB drops', () => {
    const customRoles = { 'mine-a': { name: 'Karaoke Partner', hint: 'Knows every opening' }, 'mine-b': { name: 'Admin' } };
    const g = start({ roleDeck: 'mine', customRoles });
    expect(g.roleDeck).toBe('mine');
    expect(g.customRoles).toEqual(customRoles);
    // An empty map is not stored at all, and a game from before written roles
    // has no deck: both read back as the built-in deck with nothing written.
    const { customRoles: _gone, roleDeck: _old, ...bare } = g;
    expect(rules.normalizeGame(bare)).toMatchObject({ roleDeck: 'builtin', customRoles: {} });
    // A role saved without a name is dropped; one missing its hint keeps the name.
    const damaged = { ...g, customRoles: { 'mine-a': { hint: 'no name' }, 'mine-b': { name: 'Admin' } } };
    expect(rules.normalizeGame(damaged).customRoles).toEqual({ 'mine-b': { name: 'Admin' } });
  });
});

describe('draftAwards', () => {
  const players = ids.map((id) => ({ id, name: id.toUpperCase() }));
  const titles = (log) => Object.fromEntries(rules.draftAwards(log, players).map((x) => [x.title, [x.player.id, x.detail]]));
  const slot = (i, extra = {}) => ({ ...card(i), ...extra });
  const tally = (...rows) => rows.map(([a, b, c]) => ({ a, b, c }));
  const role = (id) => ROLE_DECK.find((r) => r.id === id).name;

  it('stamps each logged card with its pick number, and auto on a clock pick', () => {
    let g = start();
    g = apply(g, rules.makePick(g, 'a', 'k0', 0));
    g = apply(g, rules.autoPick(g, { activeIds: ['a', 'c'] }));
    g = draftAll(g);
    for (const id of ids) g = apply(g, rules.castBallot(g, id, ROLES.map(() => ids[(ids.indexOf(id) + 1) % 3])));
    g = apply(g, rules.closeVote(g));
    const entry = rules.normalizeGame(JSON.parse(JSON.stringify(g))).log[0];
    expect(entry.teams.a[0]).toMatchObject({ key: 'k0', pick: 1 });
    expect(entry.teams.a[0]).not.toHaveProperty('auto');
    expect(entry.teams[g.picks[1].by][g.picks[1].slot]).toMatchObject({ pick: 2, auto: true });
  });

  it('names the dynasty, the silver tongue and the steal, from the tallies alone', () => {
    const log = [{
      round: 0,
      roles: ROLES,
      teams: {
        a: [slot(0, { pick: 1, why: 'Main character energy' }), slot(1, { pick: 6 }), slot(2, { pick: 7 }), slot(3, { pick: 12 }), slot(4, { pick: 13 })],
        b: [slot(5, { pick: 2 }), slot(6, { pick: 5 }), slot(7, { pick: 8 }), slot(8, { pick: 11 }), slot(9, { pick: 14, auto: true })],
        c: [slot(10, { pick: 3 }), slot(11, { pick: 4, auto: true }), slot(12, { pick: 9 }), slot(13, { pick: 10 }), slot(14, { pick: 15 })],
      },
      tally: tally([2, 0, 1], [0, 2, 1], [1, 2, 0], [1, 2, 0], [0, 2, 1]),
    }];
    const t = titles(log);
    // Two votes are all a table of three can give, and are not a feat.
    expect(t).not.toHaveProperty('Unanimous');
    expect(t.Dynasty).toEqual(['b', 'Won 4 of 5 roles in round 1']);
    expect(t['Silver tongue']).toEqual(['a', `Won ${role('captain')} with “Main character energy”`]);
    expect(t['Steal of the draft']).toEqual(['b', `Pick 14, Hero 9, won ${role('boss')}`]);
    expect(t['First-round bust']).toEqual(['b', 'Hero 5 at pick 2 got no votes']);
    expect(t.Bridesmaid).toEqual(['c', 'Lost 3 roles by a single vote']);
  });

  it('names the people’s champ unless it was a clean sweep', () => {
    const log = [{
      round: 0,
      roles: ROLES,
      teams: Object.fromEntries(['a', 'b', 'c', 'd'].map((id, n) => [id, ROLES.map((_, i) => slot(10 * n + i))])),
      // Four voters: two of the three who could pick Hero 0 did.
      tally: ROLES.map((_, i) => (i === 0 ? { a: 2, b: 1, c: 1, d: 0 } : { a: 1, b: 1, c: 1, d: 1 })),
    }];
    const t = titles(log);
    expect(t['People’s champ']).toEqual(['a', `Hero 0 drew 2 votes as ${role('captain')}`]);
    expect(t).not.toHaveProperty('Unanimous');
  });

  // The winner's own vote always lands on somebody else, and used to rule the
  // award out of every full table's game.
  it('is unanimous when everyone but the drafter agrees, and not when one of them dissents', () => {
    const four = ['a', 'b', 'c', 'd'];
    const play = (ballots, active = null) => {
      let g = start({ ids: four, rounds: 1, board: boardOf(rules.boardSize(4)) });
      g = draftAll(g);
      for (const [id, first] of Object.entries(ballots)) {
        // Split everywhere but the first role, so only it can be swept.
        const next = four[(four.indexOf(id) + 1) % 4];
        g = apply(g, rules.castBallot(g, id, [first, next, next, next, next]));
      }
      g = apply(g, rules.closeVote(g, active));
      return titles(rules.normalizeGame(JSON.parse(JSON.stringify(g))).log).Unanimous;
    };
    expect(play({ a: 'b', b: 'a', c: 'a', d: 'a' })).toEqual(['a', `Everyone else voted for Hero 0 as ${role('captain')}`]);
    expect(play({ a: 'b', b: 'a', c: 'a', d: 'b' })).toBeUndefined();
    // The drafter left before voting: one vote against them is a real one.
    expect(play({ b: 'a', c: 'a', d: 'b' }, ['b', 'c', 'd'])).toBeUndefined();
    expect(play({ b: 'a', c: 'a', d: 'a' }, ['b', 'c', 'd'])?.[0]).toBe('a');
  });

  it('roasts the benchwarmer, the hot take and the autopilot', () => {
    const zero = { a: 0, b: 0, c: 0 };
    const log = [0, 1].map((round) => ({
      round,
      roles: ROLES,
      teams: {
        a: ROLES.map((_, i) => slot(i, { pick: i + 1, ...(i < 1 ? { auto: true } : {}), ...(i === 2 ? { why: 'Trust me' } : {}) })),
        b: ROLES.map((_, i) => slot(10 + i)),
        c: ROLES.map((_, i) => slot(20 + i)),
      },
      tally: ROLES.map(() => ({ ...zero, b: 1, c: 1 })),
    }));
    const t = titles(log);
    expect(t.Benchwarmer).toEqual(['a', 'Not one vote, 2 rounds']);
    expect(t['Hot take']).toEqual(['a', '“Trust me” got no votes for Hero 2']);
    expect(t.Autopilot).toEqual(['a', 'The clock picked for them 2 times']);
  });
});

describe('random characters', () => {
  const random = (over = {}) => start({ dealFrom: 'random', board: boardOf(rules.picksPerRound(3)), ...over });

  it('deals one card a pick, and takes no other', () => {
    expect(rules.boardSize(3, 'random')).toBe(15);
    const g = random();
    expect(rules.dealtCard(g).key).toBe('k0');
    // A card still to come, named by a phone that read the room.
    expect(rules.makePick(g, 'a', 'k1', 0).patch).toEqual({});
    const after = apply(g, rules.makePick(g, 'a', 'k0', 3));
    expect(rules.teamSlots(after, 'a')[3].key).toBe('k0');
    expect(rules.dealtCard(after).key).toBe('k1');
  });

  it('fills every team, by hand or by the clock', () => {
    expect(draftAll(random()).phase).toBe('vote');
    const g = random();
    const auto = apply(g, rules.autoPick(g, { activeIds: ['b', 'c'], forPick: 0 }));
    expect(auto.picks[0]).toMatchObject({ card: 'k0', slot: 0, auto: true });
    expect(rules.dealtCard(auto).key).toBe('k1');
  });

  it('has no card up once there is a board, or no draft', () => {
    expect(rules.dealtCard(start())).toBe(null);
    expect(rules.dealtCard(draftAll(random()))).toBe(null);
  });
});

describe('best build', () => {
  const PARTS = themeOf('fight').parts.map((p) => p.id);
  const build = (over = {}) => start({ mode: 'build', theme: 'fight', roles: PARTS, ...over });
  const vote = (g, choices) => Object.entries(choices).reduce((acc, [id, to]) => apply(acc, rules.castBallot(acc, id, [to])), g);

  it.each(['board', 'random'])('is one vote, one point and one reveal step (%s)', (dealFrom) => {
    let g = draftAll(build({ dealFrom, board: boardOf(rules.boardSize(3, dealFrom)) }));
    // Five votes are a team's ballot, and your own build is never on yours.
    expect(rules.castBallot(g, 'a', Array(5).fill('b')).patch).toEqual({});
    expect(rules.castBallot(g, 'a', ['a']).patch).toEqual({});
    g = vote(g, { a: 'b', b: 'c', c: 'b' });
    g = apply(g, rules.closeVote(g));
    expect(g.scores).toEqual({ a: 0, b: 1, c: 0 });
    expect(g.votesWon).toEqual({ a: 0, b: 2, c: 1 });
    expect(rules.revealedScores(g)).toEqual({ a: 0, b: 0, c: 0 });
    expect(rules.revealDone(g)).toBe(false);
    g = apply(g, rules.revealNext(g, 0));
    expect(rules.revealDone(g)).toBe(true);
    expect(rules.revealedScores(g).b).toBe(1);
    expect(rules.revealNext(g, 1).patch).toEqual({});
    // Through the database and back, the log's one count included.
    expect(rules.normalizeGame(JSON.parse(JSON.stringify(g)))).toEqual(g);
    const next = apply(g, rules.nextRound(g, { board: boardOf(rules.boardSize(3, dealFrom), 50), roles: themeOf('heist').parts.map((p) => p.id), theme: 'heist' }));
    expect(next).toMatchObject({ round: 1, theme: 'heist', phase: 'draft' });
  });

  it('scores everyone in a tie', () => {
    let g = vote(draftAll(build()), { a: 'b', b: 'c', c: 'a' });
    g = apply(g, rules.closeVote(g));
    expect(g.scores).toEqual({ a: 1, b: 1, c: 1 });
  });

  it('changes theme only before the first pick, and only to a real one', () => {
    const g = build();
    const heist = themeOf('heist').parts.map((p) => p.id);
    expect(rules.reshuffleRoles(g, heist, 'heist').patch).toMatchObject({ theme: 'heist', roles: heist });
    expect(rules.reshuffleRoles(g, heist, 'nope').patch).toEqual({});
    const picked = apply(g, rules.makePick(g, 'a', 'k0', 0));
    expect(rules.reshuffleRoles(picked, heist, 'heist').patch).toEqual({});
  });

  it('carries no written roles, and hands out awards that fit one vote', () => {
    expect(build({ roleDeck: 'mine', customRoles: { 'mine-a': { name: 'X' } } }).customRoles).toEqual({});
    let g = vote(draftAll(build()), { a: 'b', b: 'c', c: 'b' });
    g = apply(g, rules.closeVote(g));
    const players = ids.map((id) => ({ id, name: id }));
    const titles = rules.draftAwards(g.log, players).map((a) => a.title);
    expect(titles.sort()).toEqual(['Benchwarmer', 'People’s champ']);
  });
});

it('reads a game from before these settings as a team off one board', () => {
  const { mode: _m, dealFrom: _d, themePick: _p, theme: _t, ...old } = start();
  expect(rules.normalizeGame(old)).toMatchObject({ mode: 'roles', dealFrom: 'board', themePick: 'shuffle', theme: null });
});
