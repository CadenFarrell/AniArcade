// AniFrame: name the anime from one episode frame that zooms out. Runs against
// the real stills pack, served from public/stills/ (fakes/staticPacks.js), and
// a stubbed <img> that loads at once (fakes/media.js), so a frame is on screen
// the moment it is dealt. The round is AniTune's, shared, so the words pressed
// here are AniTune's strategy's: "Buzz <name>", "Lock in", the guess box.
import { makeStrategy } from './base.js';
import { find, findAll, click, fill, wait } from '../core/generic.js';

export default makeStrategy({
  players: [1, 4],
  axes: {
    mode: ['race', 'simultaneous', 'lives'],
    roundSize: [3, 5],
    guessSeconds: [10, 20],
    pool: ['lists', 'popular'],
    sharedOnly: [true, false],
    popularity: ['any', 'known', 'popular'],
    seasonMode: ['off', 'bonus', 'required'],
    // One device only (online ignores them).
    localRace: ['buzz', 'shout'],
    localEntry: ['private', 'aloud'],
  },
  act(snap, ctx) {
    const { rng, scenario } = ctx;
    const resume = find(snap, /^resume round$/i);
    if (resume) return click(rng.chance(0.7) ? resume : find(snap, /^start fresh$/i) ?? resume, 'saved game');

    // Dealing, or a frame still covered (online, the room waits for every phone
    // before it uncovers the frame for all of them at once).
    // Not the reveal, whose Ready line (HostNext.jsx) says "Waiting for" too:
    // read as a covered frame, every bot waited there until the run timed out.
    const reveal = find(snap, /^(ready( ✓)?|next frame|see results)/i);
    const covered = !reveal && /frame \d+\/\d+/i.test(snap.text) && /loading the frame|get ready|waiting for /i.test(snap.text);
    if ((/dealing frames/i.test(snap.text) || covered)
      && !find(snap, /which anime is this/i) && !findAll(snap, /^buzz /i).some((b) => !b.disabled)) {
      return wait(500, 'wait for the frame');
    }

    // Shout it: a claimed frame is checked by the table, right about half the time.
    const right = find(snap, /^(right|show and season)$/i);
    const wrong = find(snap, /^wrong$/i);
    const justShow = find(snap, /^just the show$/i);
    if (justShow && rng.chance(0.3)) return click(justShow, 'right show, no season');
    if (right && wrong) return click(rng.chance(0.5) ? right : wrong, 'check the shouted answer');
    const first = findAll(snap, / said it first$/i);
    if (first.length) return click(rng.pick(first), 'who said it first');
    const someone = find(snap, /^someone got it$/i);
    if (someone && rng.chance(0.35)) return click(someone, 'someone got it');

    // Out loud: show the answer, then tick a few (or nobody).
    const show = find(snap, /^show the answer$/i);
    if (show && rng.chance(0.4)) return click(show, 'show the answer');
    const ticks = findAll(snap, / got it$/i).filter((c) => c.role === 'button' && !/^(nobody|someone)/i.test(c.name));
    if (ticks.length) {
      const done = find(snap, /^done$/i);
      const pressed = ticks.filter((c) => c.pressed);
      if (!pressed.length && rng.chance(0.25)) return click(find(snap, /^nobody got it$/i), 'nobody got it');
      const unpressed = ticks.filter((c) => !c.pressed);
      if (unpressed.length && (!pressed.length || rng.chance(0.4))) return click(rng.pick(unpressed), 'tick who got it');
      const too = findAll(snap, / got that too$/i).filter((c) => !c.pressed);
      if (too.length && rng.chance(0.4)) return click(rng.pick(too), 'got the season too');
      if (done && !done.disabled) return click(done, 'done ticking');
    }

    // An answer box: a suggestion when offered, or a random word.
    const box = find(snap, /which anime is this/i);
    if (box) {
      const lock = find(snap, /^lock in/i);
      // The season buttons: picked before locking in, always when required.
      const seasons = findAll(snap, /^season \d/i).filter((c) => c.role === 'button');
      if (box.value && seasons.length && !seasons.some((c) => c.pressed) && (lock?.disabled || rng.chance(0.6))) {
        return click(rng.pick(seasons), 'pick a season');
      }
      if (box.value && lock) return click(lock, 'lock in answer');
      const options = snap.controls.filter((c) => c.role === 'option' && !c.disabled);
      if (options.length) return click(rng.pick(options), 'pick a suggestion');
      if (rng.chance(0.06)) return wait((scenario.prefs.guessSeconds ?? 20) * 1000 + 1000, 'let the clock run out');
      return fill(box, rng.chance(0.7) ? rng.pick(['a', 'the', 'o', 'ka']) : rng.word(), 'type an answer');
    }

    // Race: someone buzzes. Waiting a while first lets the frame zoom out.
    const buzz = findAll(snap, /^buzz /i).filter((b) => !b.disabled);
    if (buzz.length) {
      if (rng.chance(0.3)) return wait(rng.int(1000, 6000), 'look a little longer');
      return click(rng.pick(buzz), 'buzz in');
    }
    return null;
  },
});
