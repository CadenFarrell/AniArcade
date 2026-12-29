import { describe, expect, it } from 'vitest';
import { dealBoard, draftPool, firstDeal, reshuffleDeal, roundDeal } from './deal';
import { cardsNeeded } from './copy';
import { ROLE_DECK } from './roles';
import * as rules from './rules';

const show = (title, names, role = 'MAIN', pictured = true) => ({
  title,
  characters: names.map((name) => ({ name, role, imageUrl: pictured ? `https://x/${name}.jpg` : '' })),
});
const names = (prefix, n) => Array.from({ length: n }, (_, i) => `${prefix} ${i}`);

const players = [
  { id: 'a', animeList: [show('Naruto', ['Naruto Uzumaki', 'Sasuke Uchiha']), show('Big A', names('Alpha', 20))] },
  { id: 'b', animeList: [show('Naruto', ['Naruto Uzumaki', 'Sasuke Uchiha']), show('Big B', names('Beta', 20))] },
  { id: 'c', animeList: [show('Side', ['Extra Person'], 'SUPPORTING'), show('Big C', names('Gamma', 20))] },
];

describe('draftPool', () => {
  it('keeps main characters, or everyone when nobody is marked main', () => {
    expect(draftPool(players, 'main').map((c) => c.entry.name)).not.toContain('Extra Person');
    expect(draftPool(players, 'all').map((c) => c.entry.name)).toContain('Extra Person');
    const nobodyMain = [{ id: 'x', animeList: [show('Side', ['Extra Person'], 'SUPPORTING')] }];
    expect(draftPool(nobodyMain, 'main')).toHaveLength(1);
  });
});

describe('dealBoard', () => {
  it('deals distinct cards, as many as asked for', () => {
    const board = dealBoard(players, { size: 23 });
    expect(board).toHaveLength(23);
    expect(new Set(board.map((c) => c.key)).size).toBe(23);
    expect(board[0]).toMatchObject({ key: expect.any(String), name: expect.any(String), series: expect.any(String) });
  });

  it('favours characters more of the table holds', () => {
    // The one draw's rng swept evenly over [0, 1), not sampled: a sample of
    // Math.random once landed on the threshold and failed CI by luck. Swept,
    // the count IS the weight share, to within a grid step either side.
    const N = 1280;
    let shared = 0;
    for (let i = 0; i < N; i++) {
      const [first] = dealBoard(players, { size: 1 }, () => (i + 0.5) / N);
      if (first.name === 'Naruto Uzumaki' || first.name === 'Sasuke Uchiha') shared += 1;
    }
    // Two of 62 mains, held by two players each: weight 2 × 2 against the
    // rest's 1 × 2, so 8 of 128 — twice their 2-in-62 share unweighted.
    expect(Math.abs(shared - (N * 8) / 128)).toBeLessThanOrEqual(1);
    expect(shared).toBeGreaterThan((N * 2) / 62 + 10);
  });

  it('deals nothing used again until the lists run short, and never a drafted one', () => {
    const pool = draftPool(players).map((c) => c.entry.id);
    const used = pool.slice(0, 50);
    const board = dealBoard(players, { size: 12, used });
    expect(board.every((c) => !used.includes(c.key))).toBe(true);
    // 12 fresh are all that is left: the rest are topped up from the used, never the drafted.
    const drafted = pool.slice(0, 10);
    const topped = dealBoard(players, { size: 30, used, drafted });
    expect(topped).toHaveLength(30);
    expect(topped.some((c) => drafted.includes(c.key))).toBe(false);
  });
});

describe('a game’s deals', () => {
  it('feeds startGame and nextRound a board they accept', () => {
    const ids = players.map((p) => p.id);
    const deal = firstDeal(players);
    expect(deal.board).toHaveLength(rules.boardSize(3));
    expect(deal.roles).toHaveLength(rules.ROLES_PER_ROUND);
    const game = rules.startGame({ ids, rounds: 2, ...deal });
    expect(game.phase).toBe('draft');
    const next = roundDeal(players, game);
    expect(next.board.some((c) => game.used.includes(c.key))).toBe(false);
    expect(next.roles.some((r) => game.roles.includes(r))).toBe(false);
  });
});

describe('a list with exactly enough characters', () => {
  it('still fills every board of the game', () => {
    const need = cardsNeeded(3, 3);
    const keep = new Set(draftPool(players).slice(0, need).map((c) => c.entry.name));
    const small = players.map((p) => ({
      ...p, animeList: p.animeList.map((a) => ({ ...a, characters: a.characters.filter((c) => keep.has(c.name)) })),
    }));
    // Counted, not assumed: the pool folds names, so the ids kept are what is left.
    expect(draftPool(small)).toHaveLength(need);
    let game = rules.startGame({ ids: small.map((p) => p.id), rounds: 3, ...firstDeal(small) });
    for (let round = 0; round < 3; round++) {
      expect(game.phase).toBe('draft');
      expect(game.board).toHaveLength(rules.boardSize(3));
      while (game.phase === 'draft') {
        const by = rules.currentPicker(game);
        const taken = rules.takenBy(game);
        const card = game.board.find((c) => !taken.has(c.key));
        game = { ...game, ...rules.makePick(game, by, card.key, rules.openSlots(game, by)[0]).patch };
      }
      for (const id of game.order) {
        const other = game.order.find((o) => o !== id);
        game = { ...game, ...rules.castBallot(game, id, Array(rules.ROLES_PER_ROUND).fill(other)).patch };
      }
      game = { ...game, ...rules.closeVote(game).patch };
      while (game.shown < rules.ROLES_PER_ROUND) game = { ...game, ...rules.revealNext(game, game.shown).patch };
      game = { ...game, ...rules.nextRound(game, roundDeal(small, game)).patch };
    }
    expect(game.phase).toBe('finished');
  });
});

describe('the role deck', () => {
  const customRoles = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`mine-${i}`, { name: `Role ${i}` }]));
  const ids = players.map((p) => p.id);

  it('deals only written roles from "Only mine", in every round and on a reshuffle', () => {
    const deal = firstDeal(players, { roleDeck: 'mine', customRoles });
    expect(deal.roles.every((r) => r in customRoles)).toBe(true);
    const game = rules.startGame({ ids, rounds: 2, roleDeck: 'mine', customRoles, ...deal });
    expect(reshuffleDeal(game).roles.every((r) => r in customRoles)).toBe(true);
    expect(roundDeal(players, game).roles.every((r) => r in customRoles)).toBe(true);
  });

  it('deals only built-in roles from the built-in deck, whatever the game carries', () => {
    const deal = firstDeal(players, { roleDeck: 'builtin', customRoles });
    const builtIn = new Set(ROLE_DECK.map((r) => r.id));
    expect(deal.roles.every((r) => builtIn.has(r))).toBe(true);
  });
});

describe('a board and the last few games', () => {
  it('holds fewer of the characters dealt lately, and still fills', () => {
    const recent = new Set(draftPool(players).map((c) => c.entry.id).slice(0, 31));
    const share = (r) => {
      let n = 0;
      for (let i = 0; i < 200; i++) n += dealBoard(players, { size: 12, recent: r }).filter((c) => recent.has(c.key)).length;
      return n / 200;
    };
    expect(share(recent)).toBeLessThan(share(null) - 1);
    expect(dealBoard(players, { size: 40, recent })).toHaveLength(40);
  });
});
