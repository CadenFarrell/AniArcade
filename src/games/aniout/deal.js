// The deal: every round's cards, which one is out, why, and the reasons on
// offer — decided once on the dealing device, so the table never waits on a
// lookup and a room's guests never need the pack.
//
// Pure, with an injectable rng, so a seed is a replay.
//
// **A round has exactly one answer, or it is not dealt.** That is the whole
// difficulty of this game, and it is three checks (`validRound`):
//
//   1. The rule holds: the five share the value, and the odd one is KNOWN not
//      to — an unknown is never dealt as the answer.
//   2. The odd one stands out on nothing else. Every value the five share
//      besides the rule, the odd one shares too, so there is one true reason
//      and the odd card is never also "the only man" or "the only film". A
//      same-show round skips the show-level kinds here: five Naruto characters
//      also share Naruto's studio and year, and that difference is the show.
//   3. No other card is out on anything. For every other card, whatever the
//      remaining five share, it shares — and if it is unknown on a kind where
//      the other five agree, the round is refused, because a player who knows
//      the answer we do not could rightly pick it.
//
// A show-level rule draws its five from five different shows, so "same show"
// can never stand in for "same studio".
import { shuffle } from '../../shared/utils/random';
import { BACKUP_KINDS, KINDS, ROUND_KINDS, RULE_KINDS, answersFor, sentenceFor, usesBackup } from './connections';
import { cardPool } from './utils/pool';
import { withoutShows } from '../../shared/utils/showFilter';
import { dealBoards } from './groups';
import { MAX_CUSTOM, chooseBoards, customSet, playableBoards } from './boards';

export const CARDS_RANGE = { min: 5, max: 7 };
const DECOYS = 3;
// Search budgets per round. A pool of a few thousand characters makes an
// exhaustive search pointless; these find a round in every list big enough
// to hold one, and keep a setup screen's trial deal well under a frame budget.
const BUCKETS_PER_KIND = 14;
const GROUPS_PER_BUCKET = 5;
const ODD_SAMPLE = 60;
const ODDS_PER_GROUP = 12;

export const has = (card, kind, key) => Boolean(card.vals[kind]?.some((v) => v.key === key));

/** The values every card in `cards` holds for `kind`, as key → label. Any unknown: none. */
export function sharedValues(kind, cards) {
  if (!cards.length || cards.some((c) => !c.vals[kind])) return new Map();
  let out = new Map(cards[0].vals[kind].map((v) => [v.key, v.label]));
  for (const c of cards.slice(1)) {
    out = new Map([...out].filter(([key]) => has(c, kind, key)));
    if (!out.size) break;
  }
  return out;
}

/** True when `card` is out on something the other cards in `others` all share. */
function standsOut(card, others, skipKinds = null, skip = null) {
  for (const { id } of KINDS) {
    if (skipKinds?.has(id)) continue;
    for (const key of sharedValues(id, others).keys()) {
      if (skip && skip.kind === id && skip.key === key) continue;
      if (!card.vals[id] || !has(card, id, key)) return true;
    }
  }
  return false;
}

/** The three checks in this file's header. `cards` in display order. */
export function validRound(cards, oddKey, rule) {
  const odd = cards.find((c) => c.key === oddKey);
  const group = cards.filter((c) => c.key !== oddKey);
  if (!odd || group.length !== cards.length - 1) return false;
  // 1
  if (!odd.vals[rule.kind] || has(odd, rule.kind, rule.key)) return false;
  if (!sharedValues(rule.kind, group).has(rule.key)) return false;
  // 2
  const entailed = rule.kind === 'show' ? new Set(KINDS.filter((k) => k.show).map((k) => k.id)) : null;
  if (standsOut(odd, group, entailed, rule)) return false;
  // 3
  for (const c of group) {
    if (standsOut(c, cards.filter((x) => x !== c))) return false;
  }
  return true;
}

// Most-known first with a little noise, so a character three players know
// tends to beat one only its importer has seen without the same faces leading
// every game.
export const byFame = (cards, rng) => cards
  .map((c) => ({ c, w: c.owners + rng() * 2 }))
  .sort((a, b) => b.w - a.w)
  .map(({ c }) => c);

// A near miss beats a stranger: the odd one that shares the most with the five
// (a genre, a studio, a year) is the one that makes a table argue.
function overlap(card, group, ruleKind) {
  let n = 0;
  for (const { id } of KINDS) {
    if (id === ruleKind) continue;
    for (const v of card.vals[id] ?? []) n += group.filter((g) => has(g, id, v.key)).length;
  }
  return n;
}

// Weighted order without replacement: heavier kinds tend to come first.
export function weightedOrder(kinds, rng) {
  const left = [...kinds];
  const out = [];
  while (left.length) {
    const total = left.reduce((s, k) => s + k.weight, 0);
    let r = rng() * total;
    const i = left.findIndex((k) => (r -= k.weight) < 0);
    out.push(...left.splice(i < 0 ? left.length - 1 : i, 1));
  }
  return out;
}

// value key → cards holding it, for one kind.
export function buckets(pool, kind) {
  const out = new Map();
  for (const c of pool) {
    for (const v of c.vals[kind] ?? []) {
      if (!out.has(v.key)) out.set(v.key, { label: v.label, cards: [] });
      out.get(v.key).cards.push(c);
    }
  }
  return out;
}

// Five (size − 1) cards holding the value. A show-level rule takes one card per
// show, so the five come from five different shows.
export function pickGroup(members, kindDef, need, rng) {
  if (kindDef.id === 'show') return byFame(members, rng).slice(0, need);
  const perShow = new Map();
  for (const c of byFame(shuffle(members, rng), rng)) {
    const show = c.vals.show?.[0]?.key ?? c.key;
    if (!perShow.has(show)) perShow.set(show, c);
  }
  if (perShow.size < need) return null;
  return shuffle([...perShow.values()].slice(0, need * 2), rng).slice(0, need);
}

function buildRound(pool, kindDef, size, rng, usedOdd) {
  const need = size - 1;
  const all = [...buckets(pool, kindDef.id)].filter(([, b]) => b.cards.length >= need);
  for (const [key, bucket] of shuffle(all, rng).slice(0, BUCKETS_PER_KIND)) {
    const rule = { kind: kindDef.id, key, label: bucket.label };
    const outsiders = pool.filter((c) => c.vals[kindDef.id] && !has(c, kindDef.id, key) && !usedOdd.has(c.key));
    if (!outsiders.length) continue;
    for (let g = 0; g < GROUPS_PER_BUCKET; g++) {
      const group = pickGroup(bucket.cards, kindDef, need, rng);
      if (!group) break;
      const groupShows = new Set(group.map((c) => c.vals.show?.[0]?.key));
      const sample = shuffle(outsiders, rng).slice(0, ODD_SAMPLE)
        // A same-show round's outsider is from another show, by definition;
        // that is what makes it out.
        .filter((c) => kindDef.id !== 'show' || !groupShows.has(c.vals.show?.[0]?.key))
        .map((c) => ({ c, w: overlap(c, group, kindDef.id) + rng() }))
        .sort((a, b) => b.w - a.w)
        .slice(0, ODDS_PER_GROUP);
      for (const { c: odd } of sample) {
        const cards = shuffle([...group, odd], rng);
        if (validRound(cards, odd.key, rule)) return { cards, odd, rule };
      }
    }
  }
  return null;
}

/**
 * Three false reasons a table could believe. Each is "All <value>" for a value
 * at least one of the five is KNOWN to lack (an unknown could make it true),
 * and the most plausible come first: a value most of the five hold reads as
 * the answer to someone half-sure. One per kind before any kind repeats.
 */
export function decoysFor(cards, odd, rule, rng, kinds = ROUND_KINDS) {
  return decoySentences([cards.filter((c) => c !== odd)], cards, [sentenceFor(rule.kind, rule)], rng, {
    count: DECOYS,
    // Only what this match lists on screen, so "All female characters" is not
    // a reason a table rules out unread.
    kinds,
    // A same-show round's other shows are the obvious giveaway, not a decoy.
    skipShow: rule.kind === 'show',
  });
}

/**
 * The decoy search, for one group (a round's five) or several (a groups
 * board's four): a sentence is offered only when EVERY group has a member
 * known to lack its value, so it is false of each of them and no unknown can
 * make it true. Weighted by the most holders in any one group — a value three
 * of a group share is the one a half-sure player reaches for.
 */
export function decoySentences(groups, cards, truths, rng, {
  count, skipShow = false, kinds: from = KINDS.filter((k) => k.rule || k.decoy),
}) {
  const options = [];
  for (const k of from) {
    const seen = new Map();
    for (const c of cards) for (const v of c.vals[k.id] ?? []) if (!seen.has(v.key)) seen.set(v.key, v);
    for (const v of seen.values()) {
      const falseOfAll = groups.every((g) => g.some((c) => c.vals[k.id] && !has(c, k.id, v.key)));
      if (!falseOfAll) continue;
      if (k.id === 'show' && skipShow) continue;
      const holders = Math.max(...groups.map((g) => g.filter((c) => has(c, k.id, v.key)).length));
      options.push({ kind: k.id, text: sentenceFor(k.id, v), w: holders + rng() });
    }
  }
  options.sort((a, b) => b.w - a.w);
  const out = [];
  const kinds = new Set();
  for (const pass of [true, false]) {
    for (const o of options) {
      if (out.length >= count) break;
      if (truths.includes(o.text) || out.includes(o.text)) continue;
      if (pass && kinds.has(o.kind)) continue;
      kinds.add(o.kind);
      out.push(o.text);
    }
  }
  return out;
}

// What the reveal prints under each card: its value for the round's kind. A
// card without the value (the odd one, on a genre or tag round) shows two of
// its own instead, so the reveal says what it IS rather than only what it is
// not. A same-show round needs nothing — every card's show is printed anyway.
export function noteFor(card, rule) {
  if (rule.kind === 'show') return '';
  const vals = card.vals[rule.kind] ?? [];
  const hit = vals.find((v) => v.key === rule.key);
  if (hit) return hit.label;
  return vals.slice(0, 2).map((v) => v.label).join(', ');
}

/**
 * Deals a game. Returns `{ deal }`, or `{ error, found }` when the lists hold
 * fewer rounds than asked for (`found` is how many they did hold).
 *
 * `settings`: `{ rounds, cards, reasons, sharedOnly }` (prefs.js). `pack` is
 * the indexed fact pack or null.
 *
 * `recent` is the cards this device dealt lately (shared/utils/recentDeals.js),
 * tried first: a table playing again otherwise met the same best-known faces.
 * It is one more tier in front of "fresh this game", never a filter.
 *
 * CUSTOM BOARDS (`settings.customBoards`, boards.js). `boards` is every board
 * the table could play, each already carrying its `authorId` (seatBoards, or
 * the room hook's publisher); `recentBoards` the board ids this device dealt
 * lately. "mix" puts as many of this mode's boards as fit into the match at
 * random places and deals only the rest; "only" is a match of nothing but
 * boards — no lists or pack needed, and an error saying so when there are none.
 */
export function dealGame(players, settings, pack = null, rng = Math.random, {
  recent = null, boards = [], recentBoards = null,
} = {}) {
  const use = ['mix', 'only'].includes(settings?.customBoards) ? settings.customBoards : 'off';
  if (use === 'off') return dealGenerated(players, settings, pack, rng, recent);

  const mode = settings?.mode === 'groups' ? 'groups' : 'odd';
  const reasonsOn = settings?.reasons !== false;
  const style = reasonsOn && settings?.reasonStyle === 'type' ? 'type' : 'choose';
  const ready = playableBoards(boards, mode, (players ?? []).map((p) => p.id));
  const total = mode === 'groups' ? (settings?.boards ?? 3) : (settings?.rounds ?? 8);
  const want = use === 'only' ? MAX_CUSTOM[mode] : Math.min(ready.length, total);
  const chosen = chooseBoards(ready, want, rng, recentBoards);
  // Facts for the boards' cards, so a choose-style board can offer decoys.
  const poolByKey = new Map(cardPool(players ?? [], {}, pack).map((c) => [c.key, c]));
  const custom = chosen.map((b) => customSet(b, { reasonsOn, style, poolByKey, rng }));

  if (use === 'only') {
    if (!custom.length) {
      const noun = mode === 'groups' ? 'Groups of four' : 'Odd one out';
      return { error: `No boards of your own for ${noun} yet. Make one under “Your boards”.`, found: 0, custom: true };
    }
    return { deal: { mode, rounds: custom.length, size: 6, reasonsOn, reasonStyle: style, customOnly: true, sets: custom } };
  }

  const rest = total - custom.length;
  const generated = dealGenerated(players, { ...settings, rounds: rest, boards: rest }, pack, rng, recent);
  if (generated.error) return { ...generated, found: (generated.found ?? 0) + custom.length };
  const sets = [...generated.deal.sets];
  for (const s of custom) sets.splice(Math.floor(rng() * (sets.length + 1)), 0, s);
  return { deal: { ...generated.deal, rounds: sets.length, sets } };
}

function dealGenerated(seated, settings, pack, rng, recent) {
  // The table's show pick (shared/utils/showFilter.js) comes off every list
  // here, before either dealer builds its card pool; the players stay, so
  // "shared" still means all of them. A board of the table's own is never
  // trimmed by it (dealGame's custom path): somebody made that board on purpose.
  // RTDB drops an empty list, so a pick that came through a room may be absent.
  const players = withoutShows(seated, settings?.showsOff ?? []);
  // "Groups of four" deals whole boards instead of rounds (groups.js); the
  // shared-first lean and its fallback are the same either way.
  const dealer = settings?.mode === 'groups' ? dealBoards : dealFrom;
  // "Shared characters first": a game dealt only from characters on every
  // list, when those can fill it. They almost never can — a non-show round
  // wants five of them from five different shows plus a sixth one fact away —
  // so the option used to refuse to start for nearly every real table. Now a
  // shared deal that falls short deals from everyone's lists instead and says
  // so (`sharedFallback`), rather than blocking Start on a setting.
  if (settings?.sharedOnly && players?.length > 1) {
    const shared = dealer(players, settings, pack, rng, recent, true);
    if (shared.deal) return shared;
    const all = dealer(players, settings, pack, rng, recent, false);
    return all.deal ? { deal: { ...all.deal, sharedFallback: true } } : all;
  }
  return dealer(players, settings, pack, rng, recent, false);
}

function dealFrom(players, settings, pack, rng, recent, sharedOnly) {
  const rounds = settings?.rounds ?? 8;
  const size = Math.min(CARDS_RANGE.max, Math.max(CARDS_RANGE.min, settings?.cards ?? 6));
  const reasonsOn = settings?.reasons !== false;
  // "Type it" (prefs.reasonStyle): no sentences on offer, the set's `answers`
  // instead — the key words a typed reason must contain (connections.js).
  const style = reasonsOn && settings?.reasonStyle === 'type' ? 'type' : 'choose';
  const pool = cardPool(players, { sharedOnly }, pack);

  const dealt = [];
  const usedOdd = new Set();
  const used = new Set();
  let showRounds = 0;
  let last = null;
  const showCap = Math.max(1, Math.floor(rounds / 4));

  while (dealt.length < rounds) {
    const allowed = (k) => k.id !== last && (k.id !== 'show' || showRounds < showCap);
    let built = null;
    // Fresh faces first (not dealt lately on this device, then not yet this
    // game); a list too small for that may repeat a face in the five, but
    // never deals the same odd one twice.
    const tiers = recent?.size ? ['unseen', 'fresh', 'any'] : ['fresh', 'any'];
    // The clear facts get every tier before genre and tag get any: a repeated
    // face is a smaller fault than a round people can argue with.
    search: for (const kinds of [ROUND_KINDS.filter(allowed), BACKUP_KINDS.filter(allowed)]) {
      for (const tier of tiers) {
        const from = tier === 'any' ? pool
          : pool.filter((c) => !used.has(c.key) && (tier === 'fresh' || !recent.has(c.key)));
        for (const k of weightedOrder(kinds, rng)) {
          built = buildRound(from, k, size, rng, usedOdd);
          if (built) break search;
        }
      }
    }
    if (!built) break;
    const { cards, odd, rule } = built;
    for (const c of cards) used.add(c.key);
    usedOdd.add(odd.key);
    if (rule.kind === 'show') showRounds += 1;
    last = rule.kind;
    dealt.push(built);
  }

  if (dealt.length < rounds) {
    const found = dealt.length;
    return { error: `These lists hold ${found} round${found === 1 ? '' : 's'}. This game needs ${rounds}.`, found };
  }

  // The reasons wait for the whole match: one backup round puts genre and tag
  // on every round's list, so every round's wrong reasons may use them too.
  const listed = usesBackup(dealt.map((d) => d.rule)) ? RULE_KINDS : ROUND_KINDS;
  const sets = dealt.map(({ cards, odd, rule }) => {
    const truth = sentenceFor(rule.kind, rule);
    const reasons = reasonsOn && style === 'choose' ? shuffle([truth, ...decoysFor(cards, odd, rule, rng, listed)], rng) : [];
    return {
      kind: rule.kind,
      style,
      answers: answersFor(rule.kind, rule),
      sentence: truth,
      odd: odd.key,
      cards: cards.map((c) => ({
        key: c.key,
        name: c.name,
        series: c.series,
        imageUrl: c.imageUrl,
        note: noteFor(c, rule),
      })),
      reasons,
      reason: reasons.length ? reasons.indexOf(truth) : -1,
    };
  });

  return { deal: { mode: 'odd', rounds, size, reasonsOn, reasonStyle: style, sets } };
}

/** Every card a deal shows, for recentDeals. */
export const dealtKeys = (deal) => [...new Set((deal?.sets ?? []).flatMap((s) => s.cards.map((c) => c.key)))];

