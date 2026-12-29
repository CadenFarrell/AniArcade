// AniDraft: snake-draft characters from the table's lists into five roles,
// then vote role by role for the best pick that isn't yours.
//
// What the bot has to get right that the generic fallback would not:
//   - a pick is TWO presses: a "Take <name>" card on the board, then a
//     "Draft as <role>" button in the bar — the fallback would tap cards
//     forever, since tapping one only selects it;
//   - a ballot is one "<name> as <role>" radio in EVERY role's group before
//     "Cast votes" opens; the voter's own team is never offered, so any radio
//     is a legal vote;
//   - the reveal is "Next role" five times, then "Next round" / "See results".
//   - "Best build" is the same draft with "Use their <part>" buttons, ONE
//     "<name>’s build" radio before "Cast vote", and "Show the votes" once;
//   - random characters have no board: the slot buttons are up at once.
// "Shuffle roles" (or "Shuffle theme", or a named theme) is pressed now and then before a round's first pick, so the
// reshuffle path is exercised; online only the host sees it.
import { makeStrategy } from './base.js';
import { find, findAll, click, choose, fill, has, wait } from '../core/generic.js';

// The optional "why them?" line, typed on some picks so the ballot and the
// reveal render one (and the longest runs into the cap).
const WHYS = ['Carried the whole arc', 'Nobody else could pull this off', 'Trust me on this one',
  'Peak fiction, no notes', 'They would never lose this fight', 'x'.repeat(70)];

export default makeStrategy({
  players: [3, 5],
  onlinePlayers: [3, 4],
  axes: {
    mode: ['roles', 'build'],
    dealFrom: ['board', 'random'],
    theme: ['shuffle', 'heist'],
    // Text, as prefs.js keeps it: a number is dropped for the default.
    rounds: ['1', 'auto', '2'],
    // Locally the clock is not on the card at all; online a short one makes
    // the clock's auto-pick happen whenever a bot dawdles past it (it never
    // does at 30s, but the seed axis keeps the path in the matrix).
    pickClock: [0, 30],
    // Which deck the roles come from. The bots write no roles, so both of
    // these deal the built-in 30; "Only mine" would only ever be refused
    // (AniDraftGame.test.jsx writes five and plays them instead).
    roleDeck: ['both', 'builtin'],
  },
  // A random settings tweak can land on "Only mine" with nothing written:
  // Start says so, and a player would pick a deck that has roles.
  fixBlocked(snap) {
    const deck = find(snap, /^roles$/i, { role: 'combobox' });
    if (deck && deck.value === 'mine' && has(snap, /write at least \d+ roles/i)) return choose(deck, 'both', 'a deck with roles in it');
    return null;
  },
  onBlocked: () => ({ expected: true }),

  act(snap, ctx) {
    const { rng, memory } = ctx;

    // The vote's handoff, locally.
    const vote = find(snap, /— vote$/);
    if (vote) return click(vote, 'take the phone to vote');

    // Before a round's first pick, and before the slot buttons: with random
    // characters those are on screen from the start.
    const shuffle = find(snap, /^shuffle (roles|theme)$/i);
    const round = snap.text.match(/Round (\d+)\//)?.[1] ?? '?';
    if (shuffle && memory.shuffled !== round) {
      memory.shuffled = round;
      const theme = find(snap, /^theme$/i, { role: 'combobox' });
      if (theme && rng.chance(0.3)) return choose(theme, theme.value === 'chef' ? 'band' : 'chef', 'name the theme');
      if (rng.chance(0.3)) return click(shuffle, 'reshuffle');
    }

    // A slot for the card already picked, or dealt.
    const roles = findAll(snap, /^(Draft as|Use their) /);
    if (roles.length) {
      // One decision a pick: an empty box is either filled now or left.
      const why = find(snap, /why them/i, { role: 'textbox' });
      if (why && !why.value && rng.chance(0.2)) return fill(why, rng.pick(WHYS), 'say why them');
      return click(rng.pick(roles), 'draft it into a role');
    }

    const board = findAll(snap, /^Take /);
    if (board.length) {
      return click(rng.pick(board), 'pick a card off the board');
    }

    // The ballot: a choice in every role, then cast. A radio is named
    // "<character> as <role>", and the role is what follows the LAST " as "
    // (a character's name may hold one; no role's does).
    const radios = findAll(snap, / as .+$/, { role: 'radio' });
    if (radios.length) {
      const roleOf = (r) => r.name.slice(r.name.lastIndexOf(' as ') + 4);
      const voted = new Set(radios.filter((r) => r.checked).map(roleOf));
      const open = radios.filter((r) => !voted.has(roleOf(r)));
      if (open.length) return click(rng.pick(open), 'vote in a role');
      const cast = find(snap, /^cast votes$/i);
      if (cast) return click(cast, 'cast the ballot');
    }

    // One vote on a whole build.
    const builds = findAll(snap, /’s build$/, { role: 'radio' });
    if (builds.length) {
      if (!builds.some((b) => b.checked)) return click(rng.pick(builds), 'vote for a build');
      const cast = find(snap, /^cast vote$/i);
      if (cast) return click(cast, 'cast the vote');
    }

    const nextRole = find(snap, /^(next role|show the votes)$/i);
    if (nextRole) return click(nextRole, 'turn over the votes');
    const move = find(snap, /^(next round|see results)$/i);
    if (move) return click(move, 'move on');

    // Online, everyone else waits on the picker or the other voters.
    if (has(snap, /waiting for|votes are in|counting the votes/i)) return wait(500, 'waiting on the table');
    return null;
  },
});
