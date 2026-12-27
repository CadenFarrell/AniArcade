// AniTurf: two teams each find their own characters on one board of 25. Each
// clue-giver sees the key behind a handoff (locally) or on their own phone
// (online) and gives one-word clues; their teammates pick and guess.
//
// What the bot has to get right that the generic fallback would not:
//   - a character is picked, THEN guessed — pressing random buttons would pick
//     and un-pick forever;
//   - a clue that is part of a board name is refused (Give the clue stays
//     disabled), so a refused word is replaced rather than retried.
// The bots guess at random, which is good: it hits nobody's characters, the
// other team's and the extra guess as often as clean runs.
import { makeStrategy } from './base.js';
import { find, findAll, click, fill, has } from '../core/generic.js';

const WORDS = ['ninja', 'ramen', 'rival', 'mecha', 'ghost', 'idol', 'ocean', 'storm', 'crown', 'magic', 'robot', 'blade'];

export default makeStrategy({
  players: [4, 6],
  onlinePlayers: [4, 4],
  axes: {
    toFind: [5, 7, 8, 9],
    rivals: [0, 1, 2, 3],
    sharedOnly: [false, true],
  },
  // A small shared list cannot fill 25 squares; the warning says what to do.
  fixBlocked(snap) {
    const shared = find(snap, /shared characters only/i, { role: 'checkbox' });
    if (shared?.checked && has(snap, /turn off “shared characters only”/i)) return click(shared, 'turn off shared-only');
    return null;
  },
  onBlocked: () => ({ expected: true }),

  act(snap, ctx) {
    const { rng } = ctx;

    const show = find(snap, /show me$/i);
    if (show) return click(show, 'the clue-giver looks at the key');

    const clue = find(snap, /^clue$/i, { role: 'textbox' });
    if (clue) {
      const give = find(snap, /^give the clue$/i);
      if (clue.value && give) return click(give, 'give the clue');
      // Empty, or refused (Give the clue disabled): a new word.
      return fill(clue, `${rng.pick(WORDS)}${rng.int(1, 99)}`, 'write a clue');
    }

    const guess = find(snap, /^Guess /);
    if (guess) return click(guess, 'guess the character');
    const picks = findAll(snap, /^Pick /);
    const end = find(snap, /^end turn$/i);
    if (picks.length) {
      if (end && rng.chance(0.15)) return click(end, 'stop while ahead');
      return click(rng.pick(picks), 'pick a character');
    }

    const results = find(snap, /^see results$/i);
    if (results) return click(results, 'see results');
    return null;
  },
});
