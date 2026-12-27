// AniAct: two teams play charades. The actor picks a card in secret and acts
// it out; their own team names it — tapped on one device, typed online.
//
// What the bot has to get right that the generic fallback would not:
//   - locally the device then says "They got it", "Skip turn", or lets the
//     clock run out — the fallback would press "Peek at the answer" forever;
//   - online a guess is the "Your guess" box then "Guess", held while one is
//     being checked (waited out, not resent), and only the actor's team has it.
// The bot cannot see anyone act, so its typed guesses are names off the fixture
// lists, right only by luck. An online actor therefore says "They said it" or
// skips after a look at the feed, so a run is not every turn's whole clock.
import { makeStrategy } from './base.js';
import { find, findAll, click, fill, wait, openFold } from '../core/generic.js';
import { FIXTURE_PROFILES } from '../core/scenarios.js';

const LISTS = (Array.isArray(FIXTURE_PROFILES) ? FIXTURE_PROFILES : Object.values(FIXTURE_PROFILES)).flatMap((p) => p.animeList ?? []);
const NAMES = [...new Set([
  ...LISTS.map((a) => a.title),
  ...LISTS.flatMap((a) => (a.characters ?? []).map((c) => c.name)),
  'Rasengan', 'Domain Expansion', 'Kamehameha',
].filter(Boolean))];

export default makeStrategy({
  players: [4, 6],
  onlinePlayers: [4, 4],
  axes: {
    laps: [1, 1, 2],
    actSeconds: [60, 90, 120],
    choices: [2, 3, 4],
    sounds: [true, false],
    // One kind at a time can be switched off; all three off cannot start.
    characters: [true, true, false],
    moves: [true, true, false],
  },
  // Lists short of cards: once round the table, and fewer to choose from.
  fixBlocked(snap) {
    const laps = find(snap, /^times round the table$/i, { role: 'spinbutton' }) ?? find(snap, /^times round the table$/i);
    if (laps && Number(laps.value) > 1) return { fill: laps.id, name: laps.name, text: '1', why: 'once round the table' };
    const choices = find(snap, /^cards to choose from$/i, { role: 'spinbutton' }) ?? find(snap, /^cards to choose from$/i);
    if (choices && Number(choices.value) > 2) return { fill: choices.id, name: choices.name, text: '2', why: 'fewer to choose from' };
    return choices ? null : openFold(snap);
  },
  onBlocked: () => ({ expected: true }),

  act(snap, ctx) {
    const { rng, memory } = ctx;
    const turn = /turn (\d+)\//i.exec(snap.text)?.[1] ?? '0';
    const heading = `${snap.heading ?? ''}`;

    const ready = find(snap, /— ready$/i);
    if (ready) return click(ready, 'take the device to act');
    const choices = findAll(snap, /^act out /i);
    if (choices.length) return click(rng.pick(choices), 'pick a card');
    const start = find(snap, /^start acting$/i);
    if (start) return click(start, 'start acting');

    const skip = find(snap, /^skip turn$/i);
    // Locally: whoever holds the device.
    const got = find(snap, /^they got it$/i);
    if (got) {
      const peek = find(snap, /^peek at the answer$/i);
      if (peek && memory.peeked !== turn && rng.chance(0.2)) { memory.peeked = turn; return click(peek, 'peek at the answer'); }
      if (skip && rng.chance(0.15)) return click(skip, 'skip this one');
      if (rng.chance(0.15)) return wait((ctx.scenario.prefs.actSeconds ?? 90) * 1000 + 2000, 'let the clock run out');
      return click(got, 'their team named it');
    }
    // Online: the actor, watching the guesses. Decided once a turn, so about
    // one in ten still runs the whole (real) clock.
    const said = find(snap, /^they said it$/i);
    if (said) {
      if (memory.plan?.turn !== turn) memory.plan = { turn, end: rng.chance(0.1) ? 'clock' : rng.chance(0.3) ? 'skip' : 'said', looks: 0 };
      memory.plan.looks += 1;
      if (memory.plan.looks > 1 && memory.plan.end === 'said') return click(said, 'somebody said it out loud');
      if (memory.plan.looks > 1 && memory.plan.end === 'skip' && skip) return click(skip, 'skip this one');
      return wait(2000, 'watch the guesses come in');
    }

    const box = find(snap, /^your guess$/i, { role: 'textbox' });
    if (box) {
      const send = find(snap, /^guess$/i);
      if (box.value && send) return click(send, 'send the guess');
      if (box.value) return wait(600, 'the guess is being checked');
      return fill(box, rng.pick(NAMES), 'guess');
    }
    if (/is (choosing|acting)|name it/i.test(heading)) return wait(800, 'wait on the actor');

    const next = find(snap, /^(next turn|see results)$/i);
    if (next) return click(next, 'next');
    return null;
  },
});
