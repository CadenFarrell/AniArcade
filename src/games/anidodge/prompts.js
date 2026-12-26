// The prompts: a ladder that narrows one rung a round (Caden, 2026-12-10: "the
// prompts usually get more and more narrow to make the players lose lives").
//
// A rung is `{ of, parts, text, ladder, depth }` — answers.js's parts, all of
// which must hold. A ladder starts at its root ("Any anime", "Any anime
// character") and each round adds one part: "Action anime" → "Action anime
// that began in the 2010s" → "…, animated by MAPPA". The fewer answers a prompt has, the
// likelier two people land on the same one, which is the squeeze the game is
// about. A ladder that cannot narrow any further (or has narrowed
// MAX_DEPTH times) gives way to a fresh one of the other kind, starting one
// rung down so the game does not slacken back to "any anime".
//
// **Every rung must leave room to dodge:** at least `needFor(alive)` answers
// on record, so each dodger still standing can find one nobody else said, and
// at least ROOT_MIN of them from the table's own lists — "anime animated by
// Shaft" is fair to a table that watched one, and a stranger's studio is not.
//
// Pure, with an injectable rng: a seed is a replay. Dealt by ONE device (the
// judge's, online) and written into the round, so every phone reads the same
// rung; the answers are never copied, each device derives them (answers.js).
import { answersFor, decadeOf, FORMATS, GENDERS, isOwned, SOURCES } from './answers';
import { COLOUR_LABELS } from '../../shared/utils/looks';
import { resolveShowKey } from '../../shared/utils/facts';
import { cleanShowsOff, unsharedKeys } from '../../shared/utils/showFilter';

/** The fewest answers on record a rung may have, however few are left. */
export const MIN_ANSWERS = 6;
/** How many of a rung's answers must come from the table's own lists. */
export const ROOT_MIN = 2;
/** A narrowing must leave at most this share of the answers: 55 → 53 is a wasted round. */
export const MAX_KEEP = 0.8;
/** Parts a ladder adds before a fresh one starts. */
export const MAX_DEPTH = 4;
/** How many rungs the judge chooses between in "judge picks". */
export const PICKS = 3;

/** Room to dodge: everyone still standing, plus a few to spare. */
export const needFor = (alive) => Math.max(MIN_ANSWERS, alive + 3);

const root = (of, ladder = 0) => ({ of, parts: [], text: null, ladder, depth: 0 });
const other = (of) => (of === 'shows' ? 'characters' : 'shows');
const partId = (p) => `${p.t}:${p.k}`;
/** A rung's identity, for recentDeals and "not the same option twice". */
export const rungId = (rung) => `${rung.of}|${(rung.parts ?? []).map(partId).sort().join('+')}`;

// ── What could narrow a rung ───────────────────────────────────────────────

// The parts each show or character offers, given what the rung already says.
// One part of each type, except that a second genre may join the first. On a
// character rung, the show is one part: `cast` first, `mains` replacing it.
function showOffers(s, has) {
  const out = [];
  if (has.genre < 2) for (const [k, l] of s.genres) out.push({ t: 'genre', k, l });
  if (!has.decade && s.year) out.push({ t: 'decade', k: String(decadeOf(s.year)), l: `${decadeOf(s.year)}s` });
  // One piece of trivia a ladder: who made it or what it came from, never both.
  const trivia = has.studio || has.source;
  if (!trivia && s.studioKey) out.push({ t: 'studio', k: s.studioKey, l: s.studio });
  if (!has.format && FORMATS[s.format]) out.push({ t: 'format', k: s.format, l: FORMATS[s.format].noun });
  if (!trivia && SOURCES[s.source]) out.push({ t: 'source', k: s.source, l: SOURCES[s.source] });
  if (!has.tag && s.tags) for (const [k, l] of s.tags) out.push({ t: 'tag', k, l });
  return out;
}

function characterOffers(index, ch, has, castKey, genreKey, off) {
  const out = [];
  if (!has.gender && GENDERS[ch.gender]) out.push({ t: 'gender', k: ch.gender, l: GENDERS[ch.gender] });
  for (const trait of ['hair', 'eyes']) {
    if (has[trait]) continue;
    for (const c of ch.looks?.[trait] ?? []) out.push({ t: trait, k: c, l: `${(COLOUR_LABELS[c] ?? c).toLowerCase()} ${trait}` });
  }
  if (castKey && !has.mains && ch.mains.has(castKey)) {
    out.push({ t: 'mains', k: castKey, l: index.shows.get(castKey)?.title ?? castKey });
  }
  if (!has.cast && !has.mains) {
    // A show's cast only from a show somebody here holds: a stranger's cast is
    // a round only the data has seen.
    for (const sk of ch.cast) {
      const s = index.shows.get(sk);
      // After a genre, only a show OF that genre, whose cast is wholly inside
      // the last prompt; it takes the genre's place (narrowings).
      if (s?.owners.size && !off.has(sk) && (!genreKey || s.genres.has(genreKey))) out.push({ t: 'cast', k: sk, l: s.title });
    }
    const genres = new Map();
    if (!has.genre) for (const sk of ch.cast) for (const [k, l] of index.shows.get(sk)?.genres ?? []) genres.set(k, l);
    for (const [k, l] of genres) out.push({ t: 'genre', k, l });
  }
  return out;
}

/**
 * Every rung one part narrower than `rung` that still leaves `need` answers
 * on record and ROOT_MIN from the table, with how many each has.
 */
export function narrowings(index, rung, need, off = new Set()) {
  if (!index || rung?.of === 'any' || (rung?.depth ?? 0) >= MAX_DEPTH) return [];
  const answers = answersFor(index, rung);
  const has = { genre: 0 };
  for (const p of rung.parts) has[p.t] = (has[p.t] ?? 0) + 1;
  const castKey = rung.parts.find((p) => p.t === 'cast')?.k ?? null;
  const genreKey = rung.parts.find((p) => p.t === 'genre')?.k ?? null;
  const pool = rung.of === 'characters' ? index.characters : index.shows;

  const tally = new Map(); // partId → { part, count, owned }
  for (const key of answers.keys()) {
    const e = pool.get(key);
    const owned = isOwned(index, rung.of, e, off);
    const offers = rung.of === 'characters' ? characterOffers(index, e, has, castKey, genreKey, off) : showOffers(e, has);
    for (const part of offers) {
      const id = partId(part);
      // A second genre must be a different one.
      if (rung.parts.some((p) => partId(p) === id)) continue;
      const t = tally.get(id) ?? { part, count: 0, owned: 0 };
      t.count += 1;
      if (owned) t.owned += 1;
      tally.set(id, t);
    }
  }

  // A table with no lists at all still plays, on the pack alone, so the
  // rooting rule only applies where there is something to root in.
  const rootMin = hasLists(index) ? ROOT_MIN : 0;
  const out = [];
  for (const { part, count, owned } of tally.values()) {
    if (count < need || count > answers.size * MAX_KEEP || owned < rootMin) continue;
    // `mains` replaces the `cast` part it narrows, and `cast` the genre, rather
    // than adding beside it: "from Naruto" already says which show.
    const replaced = { mains: 'cast', cast: 'genre' }[part.t];
    const parts = [...rung.parts.filter((p) => !replaced || p.t !== replaced), part];
    out.push({ rung: { of: rung.of, parts, text: null, ladder: rung.ladder, depth: rung.depth + 1 }, count, of: answers.size });
  }
  return out;
}

// A narrowing that halves the field is the squeeze the game is about: one that
// barely trims it is a wasted round, and one that cuts to a handful ends the
// game on a coin flip. So the weight peaks around a third and tails off both
// ways, and a rung this device dealt lately (recentDeals) counts for less —
// a preference, never a filter.
//
// Some kinds of part count for less too (KIND_WEIGHT): a table can argue about
// a genre or a school setting, and mostly cannot say who animated a show or
// what colour somebody's eyes are.
const KIND_WEIGHT = { studio: 0.35, source: 0.5, format: 0.6, eyes: 0.35 };

function weightOf(n, recent) {
  const r = n.count / n.of;
  // One show's cast is always a sliver of every character on record, so the
  // curve alone would never ask for one. A flat small weight each, over a
  // table's dozens of shows, makes it about as likely as everything else.
  const shape = n.rung.parts.at(-1)?.t === 'cast' ? 0.04 : Math.exp(-((Math.log(r / 0.35)) ** 2) / 0.8);
  return shape * (KIND_WEIGHT[n.rung.parts.at(-1)?.t] ?? 1) * (recent?.has(rungId(n.rung)) ? 0.25 : 1);
}

function weightedPick(list, rng, recent) {
  const weights = list.map((n) => weightOf(n, recent));
  const total = weights.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return list[Math.floor(rng() * list.length)] ?? null;
  let r = rng() * total;
  for (let i = 0; i < list.length; i += 1) {
    r -= weights[i];
    if (r < 0) return list[i];
  }
  return list[list.length - 1] ?? null;
}

const fits = (index, rung, need) => answersFor(index, rung).size >= need;
const hasLists = (index) => {
  for (const s of index.shows.values()) if (s.owners.size) return true;
  return false;
};

/**
 * The next rung after `prev` (null for the game's first). Returns a rung, or
 * null when the table's data cannot fill even a root — setup refuses that
 * table before it gets here (`canDeal`).
 */
export function dealRung(index, prev, { alive = 2, rng = Math.random, off = new Set(), recent = null } = {}) {
  const need = needFor(alive);
  if (!prev) {
    const first = rng() < 0.5 ? 'shows' : 'characters';
    for (const of of [first, other(first)]) if (fits(index, root(of), need)) return root(of);
    return null;
  }
  const next = narrowings(index, prev, need, off);
  if (next.length) return weightedPick(next, rng, recent).rung;
  return freshLadder(index, prev, need, { rng, off, recent });
}

// A new ladder of the other kind, one rung below its root; failing that, the
// same kind's; failing that, a bare root.
function freshLadder(index, prev, need, { rng, off, recent }) {
  const ladder = (prev?.ladder ?? 0) + 1;
  const kinds = prev?.of === 'shows' ? ['characters', 'shows'] : ['shows', 'characters'];
  for (const of of kinds) {
    const firstRung = narrowings(index, root(of, ladder), need, off);
    if (firstRung.length) return weightedPick(firstRung, rng, recent).rung;
  }
  for (const of of kinds) if (fits(index, root(of, ladder), need)) return root(of, ladder);
  return null;
}

/**
 * "Judge picks": up to PICKS rungs to choose between. The first round offers
 * both roots; after that, narrowings of the last rung, or a fresh ladder's
 * first rungs when it cannot narrow.
 */
export function offerRungs(index, prev, { alive = 2, rng = Math.random, off = new Set(), recent = null } = {}) {
  const need = needFor(alive);
  if (!prev) return ['shows', 'characters'].map((of) => root(of)).filter((r) => fits(index, r, need));
  let pool = narrowings(index, prev, need, off);
  if (!pool.length) {
    const ladder = (prev.ladder ?? 0) + 1;
    for (const of of [other(prev.of), prev.of]) {
      pool = narrowings(index, root(of, ladder), need, off);
      if (pool.length) break;
    }
  }
  const picked = [];
  const left = [...pool];
  // One of each part type where the pool allows, so three options are three
  // different kinds of squeeze rather than three genres.
  while (picked.length < PICKS && left.length) {
    const types = new Set(picked.map((n) => n.rung.parts.at(-1)?.t));
    const fresh = left.filter((n) => !types.has(n.rung.parts.at(-1)?.t));
    const choice = weightedPick(fresh.length ? fresh : left, rng, recent);
    picked.push(choice);
    left.splice(left.indexOf(choice), 1);
  }
  return picked.map((n) => n.rung);
}

/** Whether the table's data can deal a game at all: a root with room to dodge. */
export function canDeal(index, alive) {
  const need = needFor(alive);
  return ['shows', 'characters'].some((of) => fits(index, root(of), need));
}

/** A judge-written prompt, as a rung: no parts, so the table rules every answer. */
export const writtenRung = (text, ladder = 0) => ({ of: 'any', parts: [], text: String(text ?? '').trim(), ladder, depth: 0 });

/**
 * The table's switched-off shows (ShowPicker), as the keys the index files
 * shows under. RTDB drops an empty list, hence cleanShowsOff. A show off roots
 * no prompt of its own; its characters still ANSWER every prompt they fit,
 * because a player who names one still knows them (AniName's rule).
 */
export function offKeys(showsOff, pack = null) {
  return new Set(cleanShowsOff(showsOff).flatMap((k) => [k, resolveShowKey(pack, k)]));
}

/**
 * The settings' show pick as a list, "Shared shows only" worked into it for
 * this table: the shows not on every list are switched off with the rest.
 */
export const pickedOff = (index, tableSize, settings) => [
  ...cleanShowsOff(settings?.showsOff),
  ...(settings?.sharedOnly ? unsharedKeys(index, tableSize) : []),
];

/** Whether the pick leaves a show of the table's own to base a prompt on. */
export function hasRoot(index, tableSize, settings) {
  if (!settings?.sharedOnly || !hasLists(index)) return true;
  const off = offKeys(pickedOff(index, tableSize, settings), index.pack);
  return [...index.shows.values()].some((s) => s.owners.size && !off.has(s.key));
}

/** The written prompt's bounds. */
export const PROMPT_MIN = 3;
export const PROMPT_MAX = 80;
