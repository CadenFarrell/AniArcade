import { describe, expect, it } from 'vitest';
import { playersShort, playersWords } from './playerCounts';
import { games } from './registry';

// Every rules sheet's player line is built from the game's own limits, so a
// tile that agrees with it agrees with the rules.
describe('the player count on a hub tile', () => {
  it.each(games.map((g) => [g.title, g]))('%s matches its rules', async (_title, game) => {
    const { HOW_TO } = await game.howTo();
    expect(HOW_TO.players.startsWith(`${playersShort(game.players)} player`)).toBe(true);
  });

  it('says it in words too', () => {
    expect(playersWords({ min: 3, max: 8 })).toBe('3 to 8 players');
    expect(playersWords({ min: 2 })).toBe('2 or more players');
  });
});
