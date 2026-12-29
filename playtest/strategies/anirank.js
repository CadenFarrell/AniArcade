// AniRank: ten cards, one board. The board is tap-to-place (RankBoard.jsx):
// tap a tray card to lift it, tap "Place X in slot N" to drop it, and a filled
// slot offers "Pick up", "Swap … with …" and "Take … out". Drag exists too,
// but it is pointer-only by design (TierBoard.jsx's note), so jsdom cannot do
// it. On the tier board drag is the main way, and tapping the backup the bot
// plays; the browser layer drags for real (browser/drag.spec.js).
//
// The bot fills every slot in a random order, now and then rearranging a
// placed card first so the swap and take-out paths are exercised, and locks
// in. A tier list sorts the WHOLE list into rows or one order and has no
// answer key, so it ends on the compare screen rather than a scoreboard.
import { makeStrategy } from './base.js';
import { find, findAll, click, has, DENY, openFold } from '../core/generic.js';

const SLOT = /slot \d+/i;
const BOARD_CHROME = /slot|lock in|quit|hub|fill every|^←/i;

function boardAction(snap, ctx) {
  const { rng } = ctx;
  if (!has(snap, /left to place|locked in/i)) return null;

  const lock = find(snap, /lock in/i);
  if (lock) return click(lock, 'lock in board');

  // Card lifted: drop it, preferring an empty slot (the occasional swap keeps
  // that path covered without stalling the fill).
  const places = findAll(snap, /^place .* in slot \d+/i);
  if (places.length) {
    const swap = findAll(snap, /^swap /i);
    if (swap.length && rng.chance(0.1)) return click(rng.pick(swap), 'swap cards');
    return click(rng.pick(places), 'place card');
  }

  const takeOut = findAll(snap, /^take .* out of slot/i);
  if (takeOut.length && rng.chance(0.04)) return click(rng.pick(takeOut), 'take a card out');
  const pickUp = findAll(snap, /^pick up .* from slot/i);
  if (pickUp.length && rng.chance(0.04)) return click(rng.pick(pickUp), 'pick up a placed card');

  // Online the room's own Leave sits on this screen too; DENY keeps it out.
  const tray = snap.controls.filter((c) => c.role === 'button' && !c.disabled && !BOARD_CHROME.test(c.name)
    && !SLOT.test(c.name) && !DENY.test(c.name));
  if (tray.length) return click(rng.pick(tray), 'lift a card');
  return null;
}

// The tier builder (TierMode.jsx): a picker of saved lists per player, then a
// board of rows. While a card is held each row's letter is a "Place in <row>"
// button (Ranking has "Place at the bottom"), and a tap on a placed card takes
// its place. A placed card carries a "Return … to the tray" control, which is how tray cards are told
// apart from placed ones (both are aria-pressed tiles).
function tierAction(snap, ctx) {
  const { rng, memory, playing = ctx.scenario.names } = ctx;
  memory.lists ??= 0;

  // The new-list form: a name, then Create.
  const name = find(snap, /^name$/i, { role: 'textbox' });
  const create = find(snap, /^create$/i);
  if (name && create) {
    if (!name.value) return { fill: name.id, name: name.name, text: `${rng.word()} list`, why: 'name the list' };
    memory.lists++;
    return click(create, 'create list');
  }

  if (has(snap, /tier lists|your lists/i) && find(snap, /new list for/i)) {
    if (memory.lists >= 2 || (memory.lists >= 1 && playing.length === 1)) {
      const compare = find(snap, /compare two lists/i);
      if (compare) return click(compare, 'compare lists');
    }
    const next = findAll(snap, /^new list for /i)[memory.lists % Math.max(1, playing.length)] ?? find(snap, /^new list for /i);
    return click(next, 'new list');
  }

  if (has(snap, /everything is placed/i)) {
    if (playing.length === 1 && memory.lists >= 1) { memory.tierDone = true; return null; }
    return click(find(snap, /saved lists/i), 'back to lists');
  }

  const placed = new Set(findAll(snap, /^return .* to the tray$/i).map((c) => c.name.replace(/^return | to the tray$/gi, '')));
  // In Ranking a placed card's name starts with its number.
  const isPlaced = (c) => placed.has(c.name) || placed.has(c.name.replace(/^\d+\s*/, ''));
  const zones = findAll(snap, /^place (in .+|at the bottom)$/i);
  if (zones.length) {
    const tiles = snap.controls.filter((c) => c.pressed === false && !c.disabled && isPlaced(c));
    if (tiles.length && rng.chance(0.2)) return click(rng.pick(tiles), 'take a placed card’s place');
    return click(rng.pick(zones), 'place in a row');
  }

  if (rng.chance(0.03)) {
    const odd = findAll(snap, /^tiers$|^ranking$|edit rows|done editing|^▲$|^▼$|return .* to the tray/i);
    if (odd.length) return click(rng.pick(odd), 'rearrange the board');
  }
  const tray = snap.controls.filter((c) => c.pressed === false && !c.disabled
    && !/^(tiers|ranking|edit rows)$/i.test(c.name) && !isPlaced(c));
  if (tray.length) return click(rng.pick(tray), 'pick up a card');
  return null;
}

// "This or that" (DuelBoard.jsx): name a list, choose names for characters,
// sort every card into a pile, then answer picks until the result. The bot
// answers at random, which the ranking has to survive: contradicting itself is
// what the double-checks are for. On the result it puts the other piles in
// order too, now and then moves a card, and stops.
function duelAction(snap, ctx) {
  const { rng, memory } = ctx;
  memory.duelMoves ??= 0;

  // The card's own dialog, open over the result.
  const move = findAll(snap, /^(ask me again|move to .+|leave it out)$/i);
  if (find(snap, /^move to /i)) return click(rng.pick(move), 'move a card');

  const done = find(snap, /^rank these \d+$/i);
  if (done && (memory.chosen = (memory.chosen ?? 0) + 1) > 6) { memory.chosen = 0; return click(done, 'rank these'); }
  if (done || find(snap, /^pick at least/i, { enabled: false })) {
    const names = snap.controls.filter((c) => c.pressed === false && !c.disabled);
    if (names.length) return click(rng.pick(names), 'choose a name');
    if (done) return click(done, 'rank these');
  }

  if (has(snap, /how do you feel about this one/i)) {
    if (rng.chance(0.04)) return click(find(snap, /^leave it out$/i), 'leave a card out');
    if (rng.chance(0.04) && find(snap, /^undo$/i)) return click(find(snap, /^undo$/i), 'undo');
    return click(rng.pick(findAll(snap, /^(love it|like it|it’s okay|not for me)$/i)), 'sort into a pile');
  }
  if (has(snap, /which do you like more|still like this one more|last time: which one wins/i)) {
    if (rng.chance(0.08)) return click(find(snap, /^too close to call$/i), 'too close');
    if (rng.chance(0.03)) return click(find(snap, /^see my list so far$/i), 'look at the list');
    const pair = snap.controls.filter((c) => c.role === 'button' && !c.disabled && !DENY.test(c.name)
      && !/^(too close|undo|see my list|pick out|←|hub|quit|mute|unmute|sound|music|how to|rules|detail)/i.test(c.name));
    return click(rng.pick(pair.slice(-2)), 'pick one');
  }

  const carryOn = find(snap, /^carry on$/i);
  if (carryOn) return click(carryOn, 'carry on');
  const order = findAll(snap, /^put these in order/i);
  if (order.length) return click(rng.pick(order), 'order another pile');
  if (has(snap, /your ranking/i)) {
    const back = find(snap, /^bring back /i);
    if (back && memory.duelMoves++ < 1) return click(back, 'bring one back');
    memory.tierDone = true;
  }
  return null;
}

export default makeStrategy({
  players: [1, 4],
  axes: {
    format: ['round', 'tiers', 'duel'],
    axisId: ['best', 'year', 'rated', 'popular', 'length', 'watchtime', 'favourites', 'overrated', 'rewatch', 'fight', 'favchar', 'look'],
    sharedOnly: [true, false],
    scoring: [true, false],
    blind: [true, false],
    // A match's length (0 is endless — the bot ends it after a round or two),
    // and how a blind round passes one device.
    rounds: [1, 2, 0],
    pace: ['seat', 'card'],
  },
  // Tier formats rank opinion only (a fact axis has a right answer, and a
  // tier list has no answer key to hold it to), and a lone player with an
  // opinion axis has nobody to be scored against — setup refuses both, by
  // design, so the scenario does not ask for them.
  adjustPrefs(prefs, { players }) {
    const out = { ...prefs };
    // "This or that" starts characters by choosing names, a screen of its own.
    if (out.format !== 'round') out.axisId = out.format === 'duel' && players % 2 === 0 ? 'favchar' : 'best';
    if (players === 1) out.scoring = false;
    return out;
  },
  isDone(snap, ctx) {
    return Boolean(ctx.memory.tierDone) || /^final scores$/i.test(snap.heading)
      || has(snap, /where two lists agree/i);
  },
  // A stat axis (year, score, popularity) deals only cards that carry the
  // stat, and a shared-only pool can fall short of ten. Setup says so and
  // refuses; a player widens the pool, and failing that the refusal stands.
  fixBlocked(snap) {
    const shared = find(snap, /shared shows only/i, { role: 'checkbox' });
    if (shared?.checked) return click(shared, 'turn off shared-only');
    // A round's Shows block is folded under More settings: open it first.
    return shared ? null : openFold(snap);
  },
  onBlocked: () => ({ expected: true }),
  // Online, the tier formats compare lists already built in LOCAL play, which
  // a fresh online device does not have; the online bots play the round.
  onlinePrefs: (prefs) => ({ ...prefs, format: 'round' }),
  // A tier comparison is two lists, not the table.
  endRoster: (snap, ctx) => (ctx.scenario.prefs.format === 'round' || ctx.memory.roundBoard ? ctx.playing : null),
  act(snap, ctx) {
    // The screen decides, not the scenario: "Any popular show" deals fact rounds
    // only, so a scenario asking for a tier format can still land on a round's
    // board. Played as a tier list it never pressed "Lock in" and shuffled the
    // full board forever (the first cloud run's AniRank seed 16, 2026-12-17).
    // Once a round board has shown, the rest of the match plays as a round.
    if (has(snap, /left to place|locked in/i)) ctx.memory.roundBoard = true;
    if (ctx.scenario.prefs.format === 'round' || ctx.memory.roundBoard) {
      // Between rounds: the last goes to the final scores, an endless match is
      // ended after a round or two, otherwise the next ten are dealt.
      if (/^results$/i.test(snap.heading)) {
        const m = ctx.memory;
        if (m.lastResults !== snap.signature) { m.lastResults = snap.signature; m.results = (m.results ?? 0) + 1; }
        const final = find(snap, /^final scores$/i);
        if (final) return click(final, 'final scores');
        const end = find(snap, /^end match$/i);
        if (end && m.results >= 1 + (ctx.scenario.seed % 2) && !/round \d+ of/i.test(snap.text)) return click(end, 'end the endless match');
        const next = find(snap, /^next round$/i);
        if (next) return click(next, 'next round');
      }
      // The pass-the-device screen between whole boards.
      const ready = find(snap, /^I'm .+ — ready$/);
      if (ready) return click(ready, 'take the device');
      return boardAction(snap, ctx);
    }
    if (ctx.scenario.prefs.format === 'duel' && !find(snap, /^create$/i) && !find(snap, /new list for/i)) {
      return duelAction(snap, ctx);
    }
    return tierAction(snap, ctx);
  },
});
