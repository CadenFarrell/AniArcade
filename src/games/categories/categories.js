// Every category AniTag can deal, plus the resolver that lets a player-written
// one travel beside a built-in. Adding a category means adding an entry here and
// nothing else: rules.js never learns what a category IS — it only ever moves an
// opaque spec around — and the screens read their prompt off the resolved object
// rather than hardcoding a clause.
//
// THE ONE RULE A NEW CATEGORY MUST OBEY:
//
//   `label` completes the sentence "Your category is …", and a human — never
//   this file — decides whether a proposal fits it.
//
// That is not a shortcut, it is the whole reason this game needs no AniList
// import. A profile stores id/title/characters plus five show stats and eight
// character fields (see CLAUDE.md); it has no studios, no tags, and no
// show-level genres. "Wears glasses" is therefore unanswerable by any code in
// this repo and always will be, so the judge is a person, so a proposal is free
// text, so nothing has to be drawn from anybody's list. Every attempt to make
// the app adjudicate ends by deleting most of this list.
//
// Deliberately a FORK of wavelength/spectra.js's discipline rather than an
// import — the same call anifake/utils/pool.js made against anirank's deck.js. A
// spectrum is two labels naming the ends of a dial and carries a direction rule
// that inverts every score if flipped; a category is one clause with no ends, no
// direction and nothing to invert. What IS copied is the part that generalises:
// a written category travels as its whole definition, and getCategory is the one
// place that knows the difference.

// A category is a clause, not a caption, so this is far longer than a spectrum's
// MAX_LABEL_LEN of 14 — "characters who die before the halfway point" has to
// fit. Matched to AniWave's MAX_CLUE_LEN for the reason that number exists: long
// enough for the thought the game is actually played with, short enough that
// nobody can smuggle a paragraph into a card.
export const MAX_LABEL_LEN = 48;

// EVERY CATEGORY DECLARES ITS POOL, and a session plays exactly one of them —
// see prefs.categoryPool. Mixing them within a session would be a real leak
// rather than a style choice: the hot seat cannot see their category, so the
// only way they know whether to name a show or a character is the prompt in
// front of them, and a per-player pool would make that prompt a clue about the
// category it is meant to hide. One pool per session, chosen at setup, tells
// everyone the same thing and tells nobody anything they should not have.
//
// EVERY CATEGORY DECLARES ITS TONE, too, and that is what the "opinion
// categories" setting (prefs.opinionCategories) reads:
//
//   - `fact`    — something anybody who knows the character or show can rule on
//                 the same way: "Wears glasses", "Is set in space". The default
//                 game deals only these, because a hot seat reasoning from the
//                 verdicts needs the verdicts to be about the clause, not about
//                 whoever happens to be judging.
//   - `opinion` — a matter of taste: "Never shuts up", "Is overrated". Fun, and
//                 also the clauses a table reported as near-impossible to work
//                 out, since two judges would answer the same name differently.
//   - `table`   — about the people playing rather than about anime: "Somebody
//                 here dropped it". Rulable, but only by this table, and a hot
//                 seat has to know the table to induce it — so it sits behind
//                 the same switch as opinion.
//
// The list used to be fourteen and ten, which a table that pressed "Deal one at
// random" a few times had seen all of in one evening. It is long now on
// purpose: the bigger the list, the less knowing it tells a hot seat.
//
// WHAT EARNS A PLACE (2026-12-26, after a playtest called the list boring): it
// fits some famous characters or shows and not others. "Has a job" and "Is a
// student" were a yes to nearly everyone and "Has a twin" a no, so either way
// the answers taught nothing. `node scripts/check-categories.js` prints how
// common the ideas are on AniList; aim for 10-50%, or 8 to 24 of the forty
// characters it lists. A few rarer ones ("Wears glasses") stay because anybody
// can see them. Never give a removed id a new meaning: a device's recent deals
// still name it.
const C = (id, label, tone = 'fact') => ({ id, pool: 'characters', label, tone });
const S = (id, label, tone = 'fact') => ({ id, pool: 'shows', label, tone });

// The heading an entry sits under in the picker (see groupSuggestions). Order
// here is the order on screen.
const group = (name, entries) => entries.map((c) => ({ ...c, group: name }));

export const CATEGORIES = [
  ...group('Looks', [
    C('glasses', 'Wears glasses'),
    C('whitehair', 'Has white or silver hair'),
    C('blond', 'Is blond'),
    C('redhair', 'Has red hair'),
    C('longhair', 'Has long hair'),
    C('eyes', 'Has unusual eyes'),
    C('scar', 'Has a visible scar'),
    C('hiddenface', 'Covers part of their face'),
    C('cape', 'Wears a cape or a cloak'),
    C('uniform', 'Wears a school uniform'),
    C('jewellery', 'Wears earrings or other jewellery'),
    C('tattoo', 'Has a tattoo or a marking'),
  ]),
  ...group('Fighting and powers', [
    C('sword', 'Fights with a blade'),
    C('weapon', 'Carries a weapon'),
    C('fists', 'Fights with their bare hands'),
    C('attacks', 'Shouts the names of their attacks'),
    C('magic', 'Uses magic'),
    C('fly', 'Can fly'),
    C('transform', 'Has a transformation'),
    C('powerless', 'Has no powers at all'),
    C('heals', 'Heals faster than anyone should'),
    C('inside', 'Has something living inside them'),
    C('nothuman', 'Is not human'),
  ]),
  ...group('Their story', [
    C('lostpart', 'Has lost part of their body'),
    C('cameback', 'Has died and come back'),
    C('dies', 'Dies in their own show'),
    C('lead', 'Is the main character'),
    C('villain', 'Is a villain'),
    C('redeemed', 'Was an enemy first'),
    C('glowup', 'Starts weak and ends strong'),
    C('childstart', 'Starts their story as a child'),
    C('revenge', 'Wants revenge'),
    C('thebest', 'Wants to be the best at something'),
    C('bigloss', 'Has lost a big fight'),
  ]),
  ...group('Secrets and crimes', [
    C('hiding', 'Is hiding something'),
    C('alias', 'Has a secret identity'),
    C('liar', 'Lies a lot'),
    C('betrays', 'Betrays somebody'),
    C('rules', 'Breaks the rules'),
    C('wanted', 'Is a wanted criminal'),
    C('captured', 'Has been locked up or captured'),
    C('killer', 'Has killed somebody'),
  ]),
  ...group('Family and friends', [
    C('sibling', 'Has a brother or sister'),
    C('raised', 'Was raised by someone else'),
    C('outcast', 'Was bullied or shunned as a child'),
    C('lostloved', 'Lost someone they loved'),
    C('bigfamily', 'Comes from a famous family'),
    C('rich', 'Comes from money'),
    C('married', 'Is married by the end'),
    C('inlove', 'Is in love with somebody'),
    C('date', 'Has been on a date'),
    C('rival', 'Has a rival'),
    C('animalfriend', 'Has an animal friend'),
  ]),
  ...group('Role and personality', [
    C('riskyjob', 'Has a job that could kill them'),
    C('captain', 'Leads a team, a crew or an army'),
    C('trainer', 'Teaches or trains somebody'),
    C('known', 'Is famous in their world'),
    C('genius', 'Gets called a genius'),
    C('temper', 'Loses their temper easily'),
    C('nosmile', 'Hardly ever smiles'),
    C('cries', 'Cries easily'),
    C('scares', 'Scares their own friends'),
    C('showoff', 'Loves to show off'),
    C('catchphrase', 'Has a catchphrase'),
    C('hungry', 'Is always hungry'),
    C('favefood', 'Has a favourite food everyone knows'),
    C('cancook', 'Can actually cook'),
  ]),
  ...group('Matters of opinion', [
    C('loud', 'Never shuts up', 'opinion'),
    C('roommate', 'Would be a nightmare roommate', 'opinion'),
    C('overpowered', 'Is overpowered', 'opinion'),
    C('deserved', 'Deserved better', 'opinion'),
    C('design', 'Has the best design in their show', 'opinion'),
    C('annoying', 'Is annoying', 'opinion'),
    C('horror', 'Would survive a horror film', 'opinion'),
    C('friend', 'Would make a good friend', 'opinion'),
    C('arrested', 'Would get arrested in real life', 'opinion'),
    C('groupproject', 'Would do all the work in a group project', 'opinion'),
  ]),
  ...group('Kind of show', [
    S('school', 'Is set at a school'),
    S('club', 'Is about a school club'),
    S('sport', 'Is about a sport'),
    S('romance', 'Is a romance'),
    S('comedy', 'Is mainly a comedy'),
    S('fantasyworld', 'Is set in a fantasy world'),
    S('isekai', 'Sends somebody to another world'),
    S('modernmagic', 'Has magic or monsters in the modern day'),
    S('badfuture', 'Is set in a future gone wrong'),
    S('past', 'Is set in the past'),
    S('criminals', 'Is about criminals'),
    S('survive', 'Is about trying to stay alive'),
    S('journey', 'Is mostly one long journey'),
    S('mystery', 'Has a mystery at its centre'),
  ]),
  ...group('What’s in it', [
    S('triangle', 'Has a love triangle'),
    S('tsundere', 'Someone is mean to the person they like'),
    S('scary', 'Would scare a little kid'),
    S('fightblood', 'Shows a lot of blood'),
    S('magicshow', 'Has magic in it'),
    S('powers', 'Has a cast where nearly everyone has powers'),
    S('vampires', 'Has vampires or demons'),
    S('gods', 'Has a god in it'),
    S('swords', 'Has sword fights'),
    S('transforming', 'Has somebody who transforms'),
    S('animals', 'Has a talking animal'),
    S('war', 'Has a war in it'),
    S('training', 'Has a training arc'),
    S('tournament', 'Has a tournament arc'),
    S('timeskip', 'Has a time skip'),
    S('beachbath', 'Has a beach or hot spring episode'),
  ]),
  ...group('Story and heroes', [
    S('coverup', 'The people in charge are hiding something'),
    S('showrevenge', 'Someone wants revenge'),
    S('newfamily', 'The heroes become a family'),
    S('nothero', 'The hero isn’t really a good person'),
    S('heroorphan', 'The hero has lost their parents'),
    S('girllead', 'Has a girl or a woman as its lead'),
    S('adultlead', 'Has a grown adult as its lead'),
    S('traitor', 'Somebody betrays their friends'),
    S('showmemory', 'Somebody loses their memory'),
    S('showidentity', 'Somebody has a secret identity'),
    S('maindeath', 'Kills off a main character'),
  ]),
  ...group('The show itself', [
    S('film', 'Has a film as well as a series'),
    S('long', 'Runs more than fifty episodes'),
    S('oneseason', 'Has only one season'),
    S('unfinished', 'Has a story the anime never finished'),
    S('nametitle', 'Has a character’s name in the title'),
    S('longtitle', 'Has a title longer than five words'),
    S('tens', 'First aired in the 2010s'),
    S('noughties', 'First aired before 2005'),
    S('recent', 'First aired in the last three years'),
  ]),
  ...group('Matters of opinion', [
    S('rewatch', 'You would rewatch it tomorrow', 'opinion'),
    S('overrated', 'Is overrated', 'opinion'),
    S('bestop', 'Has a great opening song', 'opinion'),
    S('better', 'Got better as it went on', 'opinion'),
    S('badending', 'Has a bad ending', 'opinion'),
    S('starter', 'Is a good first anime', 'opinion'),
    S('villainpoint', 'The villain has a point', 'opinion'),
    S('bettervillain', 'The villain is better than the hero', 'opinion'),
  ]),
  ...group('About this table', [
    S('finished', 'Somebody here actually finished it', 'table'),
    S('cried', 'Made somebody here cry', 'table'),
    S('old', 'Aired before you were born', 'table'),
    S('dropped', 'Somebody here dropped it', 'table'),
    S('allseen', 'Everyone here has seen some of it', 'table'),
    S('recommended', 'Somebody here has recommended it', 'table'),
  ]),
];

export const TONES = ['fact', 'opinion', 'table'];

// Only ever reached by a spec an older build wrote — see getCategory — never
// offered as a suggestion, so it does not need to be a good category, only a
// valid one.
export const DEFAULT_CATEGORY_ID = CATEGORIES[CATEGORIES.length - 1].id;

const BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));

/**
 * Resolves a spec into a full category.
 *
 * Four accepted shapes, mirroring wavelength's getSpectrum and anirank's getAxis
 * before it: a built-in's id, a stored custom, an already-resolved category, and
 * a bare `{ id }` wrapper. Carrying all four here is what lets every caller hold
 * "the category" without tracking which kind it has.
 *
 * THE CUSTOM BRANCH MUST COME FIRST. A stored custom carries an id that resolves
 * to nothing in BY_ID, so checking `spec.id` before `spec.custom` would silently
 * play every written category as DEFAULT_CATEGORY_ID on every device — and the
 * judge would then be answering yes/no against a clause its author never wrote,
 * which reads as the other players cheating rather than as a bug.
 *
 * Never returns undefined, for the reason getSpectrum doesn't: a spec can arrive
 * from a saved room written by an older build, and a turn that cannot name its
 * category renders a judge screen with nothing on it.
 */
export function getCategory(spec) {
  if (spec && typeof spec === 'object') {
    if (spec.custom) return customCategory(spec);
    if (spec.label) return spec;
    if (spec.id) return getCategory(spec.id);
  }
  return BY_ID.get(spec) ?? BY_ID.get(DEFAULT_CATEGORY_ID);
}

export const isCustom = (category) => category?.custom === true;

/** The id a spec is remembered by. Only ever persisted for a built-in. */
export const categoryIdOf = (spec) => (
  typeof spec === 'string' ? spec : spec?.id ?? DEFAULT_CATEGORY_ID
);

/** The clause itself — what a judge reads and what the reveal prints. */
export const categoryLabel = (spec) => getCategory(spec).label;

/**
 * Whether a category may be OFFERED for a session drawn from `pool`.
 *
 * A null pool means NO FILTER, and a category carrying no `pool` of its own is a
 * player-written one, which is never filtered: you wrote it, so you know which
 * pool it is for, and tagging customs would cost a field in a stored shape that
 * is deliberately one string and one boolean.
 */
export const categoryInPool = (c, pool) => (
  !pool || !c?.pool || c.pool === 'both' || c.pool === pool
);

/**
 * Whether a category may be offered under the table's opinion setting. Only a
 * built-in carries a tone; a written one is never filtered, by the same
 * argument categoryInPool makes about pools — the person who wrote it chose to
 * play it.
 */
export const categoryInTone = (c, opinion = false) => (
  opinion || !c?.tone || c.tone === 'fact'
);

/**
 * The written categories still in play: those not yet used. A played one is
 * retired on this device (see normalizeCustomCategory), because a clause the
 * whole table has already watched be solved is one they can all guess.
 */
export const unplayed = (extra = []) => extra.filter((c) => c && !c.played);

// Everything a session may offer, built-ins and written ones together.
function eligible(pool, extra, opinion) {
  return [...CATEGORIES, ...unplayed(extra)]
    .filter((c) => categoryInPool(c, pool) && categoryInTone(c, opinion));
}

/** How many categories a pool can offer — the setup screen warns below MIN. */
export const poolSize = (pool, extra = [], { opinion = false } = {}) => eligible(pool, extra, opinion).length;

/**
 * What a written category looks like once it leaves this device: its id, its
 * label and the custom flag, and NOTHING about whether this device has played
 * it. `played` is local bookkeeping — a room has no use for it, and publishing
 * it would tell the table which of this device's clauses are still unspent.
 */
export const publishable = (c) => ({ id: c.id, label: c.label, custom: true });

/**
 * The picker's list: every eligible clause whose label contains `query`, under
 * its heading, with written ones first under "Your own".
 *
 * Within a heading, what this device has not used lately comes first
 * (shared/utils/recentDeals.js: a preference, never a filter) and the rest are
 * flagged `stale` so the screen can dim them. A heading with nothing in it is
 * left out.
 *
 * It replaced a shuffled strip of six (2026-12-26). That hid the list only from
 * people unwilling to press "Show others", and made finding a good one slow.
 */
export function groupSuggestions(suggestions = [], { query = '', recent = null } = {}) {
  const q = query.trim().toLowerCase();
  const groups = new Map([['Your own', []]]);
  for (const c of suggestions) {
    const name = c.custom ? 'Your own' : c.group;
    if (!groups.has(name)) groups.set(name, []);
    if (c.label.toLowerCase().includes(q)) groups.get(name).push({ ...c, stale: !!recent?.has(c.id) });
  }
  return [...groups]
    .filter(([, items]) => items.length)
    .map(([name, items]) => ({
      name, items: [...items.filter((c) => !c.stale), ...items.filter((c) => c.stale)],
    }));
}

/**
 * What to OFFER the table when it is picking a clause for somebody.
 *
 * The same eligible list dealCategories draws from, only handed over whole
 * instead of sampled — which is the entire difference between the two sources
 * at this layer. Written categories come FIRST because a player who wrote one
 * wrote it to play it, and they are the entries that would otherwise be buried
 * under two dozen built-ins.
 *
 * Never filters `extra` by pool: a custom carries no `pool` of its own on
 * purpose (see categoryInPool), so the person who wrote it is the one who knows
 * which it is for.
 */
export function suggestionsFor(pool = null, extra = [], { opinion = false } = {}) {
  return eligible(pool, extra, opinion);
}

/**
 * One category each, all different.
 *
 * DISTINCT IS THE WHOLE REQUIREMENT, and it bites harder here than in
 * pickSpectra's "an offer of three where two are the same is not an offer of
 * three". Two players holding one clause means the table answers both with the
 * same yes/no, and the second of them is playing a game whose answer is already
 * on screen behind them.
 *
 * Draws by splicing a copy rather than by retrying, so it terminates when there
 * are fewer categories than players — and when it runs out it REFILLS from the
 * eligible list rather than returning short, because a player with no category
 * has no turn at all. A table of twelve on a pool of ten gets two repeats; a
 * table of four never does.
 *
 * `exclude` is last round's draw, kept out of this one so a short session does
 * not hand somebody back the clause they just solved. Falls back to the full
 * eligible list rather than to nothing when excluding would empty it.
 *
 * `recent` (a Set of ids this device dealt lately) is a preference: the fresh
 * ones are drawn first whenever there are enough of them for the table.
 * `opinion` lets the opinion and about-the-table built-ins in; a played written
 * category never is (see unplayed).
 *
 * Returns a BUILT-IN AS ITS ID and a custom as its whole definition — the same
 * asymmetry getCategory resolves, for the reason spectra.js states: every device
 * ships every built-in, and a written one has been seen by exactly one. The
 * custom goes out `publishable`, never with this device's `played` flag.
 */
export function dealCategories(playerIds = [], rng = Math.random, {
  pool = null, extra = [], exclude = [], opinion = false, recent = null,
} = {}) {
  const all = [...CATEGORIES, ...unplayed(extra)];
  const inPool = eligible(pool, extra, opinion);
  const allowed = inPool.length ? inPool : all;
  const excluded = new Set(exclude.map((s) => categoryIdOf(s)));
  const kept = allowed.filter((c) => !excluded.has(c.id));
  const base = kept.length ? kept : allowed;
  const fresh = recent?.size ? base.filter((c) => !recent.has(c.id)) : base;
  const from = fresh.length >= playerIds.length ? fresh : base;

  const out = {};
  let rest = [];
  for (const playerId of playerIds) {
    if (!rest.length) rest = [...from];
    const i = Math.min(rest.length - 1, Math.floor(rng() * rest.length));
    const [picked] = rest.splice(i, 1);
    if (picked) out[playerId] = picked.custom ? publishable(picked) : picked.id;
  }
  return out;
}

/** The ids of the written categories in a deal or a set of picks, to retire. */
export const customIdsIn = (specs = []) => specs
  .filter((s) => s && typeof s === 'object' && s.custom && s.id)
  .map((s) => s.id);

// --- player-written categories -----------------------------------------------
//
// A stored custom is ONE STRING AND ONE BOOLEAN. No arrays, no nesting, and
// nothing that can legitimately be empty — deliberate, because this object
// travels through RTDB inside an assignments/ node, and every one of CLAUDE.md's
// storage traps is about a shape Realtime Database declines to store. Keep it
// this flat and none of them apply.

// AniFake's submitClue idiom — trim, collapse runs of whitespace, truncate.
// Deliberately NOT uppercased, unlike a spectrum's end caps: those are two words
// rendered as a pair of captions, while this is a sentence a judge reads.
const clean = (text, max) => (text || '')
  .trim()
  .replace(/\s+/g, ' ')
  .slice(0, max);

/**
 * Repairs a draft into the stored shape, or returns null when there is nothing
 * worth storing.
 *
 * Runs on every READ as well as every write (see useCustomCategories), so an
 * entry saved by an older build is repaired with no migration flag. Returning
 * null rather than defaulting the missing label is what lets the editor disable
 * its own save button on the same call it uses to preview the result.
 */
export function normalizeCustomCategory(draft) {
  const label = clean(draft?.label, MAX_LABEL_LEN);
  if (!label) return null;
  const out = {
    // Keeping an existing id is what makes the editor's save an UPDATE rather
    // than a duplicate — the same reason normalizeCustomSpectrum keeps one.
    id: draft?.id || `custom_${Date.now().toString(36)}`,
    label,
    custom: true,
  };
  // USED ONCE, THEN RETIRED. A written category is known to everybody who
  // watched it be written, so once it has been played it is the one clause the
  // whole table can guess. It stays on the list, marked, until somebody puts it
  // back from the editor. Written only when true, so the stored shape stays one
  // string and one boolean for every category that has not been played — and
  // it never leaves the device (see publishable).
  if (draft?.played === true) out.played = true;
  return out;
}

/**
 * Hydrates a stored custom into something a screen can render.
 *
 * Barely does anything today — a category is already only a label — and exists
 * so getCategory has one branch per shape and a future field lands here rather
 * than in six screens. Falls back to a built-in rather than returning null,
 * because getCategory's contract is that it never does.
 */
export function customCategory(saved) {
  return normalizeCustomCategory(saved) ?? BY_ID.get(DEFAULT_CATEGORY_ID);
}
