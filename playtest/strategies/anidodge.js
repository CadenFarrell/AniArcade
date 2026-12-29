// AniDodge: one judge, a narrowing prompt, and everyone types one answer in
// secret; a dodger who says what the judge says (or something that doesn't
// fit, nothing, or a repeat) loses a life.
//
// What the bot has to get right that the generic fallback would not:
//   - taking turns to judge is the same screens for a fixed number of rounds;
//   - "judge picks" is a list of "Use “<prompt>”" buttons, and "judge writes"
//     is the "Your prompt" box and "Use this prompt";
//   - an answer is the "Your answer" box and "Lock in" (or "Pass"); the judge
//     may be refused an answer that doesn't fit or one they gave before, which
//     leaves the box full — so a refused answer is replaced, never re-sent;
//   - the reveal is "Accept “x”" / "Reject “x”" per unknown answer, and online
//     "Challenge “x”" / "Fair enough" on your own answer the arcade marked
//     wrong; locally "Continue" moves on.
// Every seat draws from one small pool, so the judge catches someone often and
// repeats come up — the two ways a real game ends.
import { makeStrategy } from './base.js';
import { find, findAll, click, fill } from '../core/generic.js';

const POOL = ['Naruto', 'Luffy', 'Goku', 'Hero One', 'Rival Two', 'Sensei Four', 'Frieren', 'Spike', 'Ghost Six', 'Doctor Five'];
const PROMPTS = ['Anime with a big secret', 'Characters who wear a hat', 'Shows with a tournament arc'];

export default makeStrategy({
  players: [3, 5],
  axes: {
    prompts: ['ladder', 'pick', 'write'],
    lives: [1, 2, 3],
    // Judging that goes round the table: points, and nobody out.
    judging: ['one', 'turns'],
    judgeTurns: [1, 2],
    seconds: [15, 30, 60],
  },
  onBlocked: () => ({ expected: true }),

  act(snap, ctx) {
    const { rng } = ctx;

    const options = findAll(snap, /^use “/i);
    if (options.length) return click(rng.pick(options), 'pick a prompt');

    const prompt = find(snap, /your prompt/i, { role: 'textbox' });
    if (prompt) {
      const use = find(snap, /^use this prompt$/i);
      if (prompt.value && use) return click(use, 'use the prompt');
      return fill(prompt, rng.pick(PROMPTS), 'write a prompt');
    }

    const begin = find(snap, /^start my clock$/i);
    if (begin) return click(begin, 'start the clock');

    const box = find(snap, /your answer/i, { role: 'combobox' }) ?? find(snap, /your answer/i, { role: 'textbox' });
    if (box) {
      const lock = find(snap, /^lock in$/i);
      // A value still in the box after a Lock in was refused: try another.
      if (box.value && lock && ctx.memory.sent !== box.value) {
        ctx.memory.sent = box.value;
        return click(lock, 'lock in');
      }
      const pass = find(snap, /^pass$/i);
      if (pass && rng.chance(0.05)) return click(pass, 'pass');
      ctx.memory.sent = null;
      const fresh = POOL.filter((n) => n !== box.value);
      return fill(box, rng.pick(fresh), 'type an answer');
    }

    const challenge = find(snap, /^challenge /i);
    if (challenge && rng.chance(0.3)) return click(challenge, 'challenge');
    const fair = find(snap, /^fair enough$/i);
    if (fair) return click(fair, 'take the mark');

    const rulings = findAll(snap, /^(accept|reject) /i);
    if (rulings.length) return click(rng.pick(rulings), 'rule on an answer');

    const go = find(snap, /^continue$/i);
    if (go) return click(go, 'continue');

    const next = find(snap, /^(next round|see results)$/i);
    if (next) return click(next, 'next');
    return null;
  },
});
