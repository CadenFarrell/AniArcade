import { describe, it, expect } from 'vitest';
import {
  CATEGORIES, DEFAULT_CATEGORY_ID, MAX_LABEL_LEN,
  TONES, categoryIdOf, categoryInPool, categoryInTone, categoryLabel, customCategory,
  customIdsIn, dealCategories, getCategory, isCustom, normalizeCustomCategory, poolSize, publishable,
  groupSuggestions, suggestionsFor, unplayed,
} from './categories';

// A stand-in for Math.random that walks a fixed list, so a draw is reproducible
// without stubbing globals. Values are consumed in order and wrap.
const seq = (...values) => {
  let i = 0;
  return () => values[i++ % values.length];
};

describe('the category registry', () => {
  it('gives every category the fields a judge screen reads off it', () => {
    for (const c of CATEGORIES) {
      expect(c.id, `${c.id} id`).toBeTruthy();
      expect(c.label, `${c.id} label`).toBeTruthy();
      expect(['shows', 'characters', 'both'], `${c.id} pool`).toContain(c.pool);
    }
  });

  it('keeps ids unique, so getCategory cannot resolve two different clauses', () => {
    const ids = CATEGORIES.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps every label inside what the editor will accept', () => {
    for (const c of CATEGORIES) {
      expect(c.label.length, `${c.id} label`).toBeLessThanOrEqual(MAX_LABEL_LEN);
    }
  });

  // Two players must never hold one clause (see dealCategories), so a pool
  // thinner than a plausible table starts repeating immediately. Not a hard
  // requirement of the code — it refills deliberately — but a thin pool is a
  // content bug this catches before a table does.
  it('offers enough of each pool for a normal table', () => {
    expect(poolSize('shows')).toBeGreaterThanOrEqual(8);
    expect(poolSize('characters')).toBeGreaterThanOrEqual(8);
  });

  // The complaint this list answers: fourteen and ten, so "Deal one at random"
  // cycled through the same few. Pinned on the FACT tone, which is what a
  // default table is dealt.
  it('ships a long list of facts in each pool', () => {
    expect(poolSize('characters')).toBeGreaterThanOrEqual(50);
    expect(poolSize('shows')).toBeGreaterThanOrEqual(35);
  });

  it('gives every built-in a tone the opinion setting knows', () => {
    for (const c of CATEGORIES) expect(TONES, c.id).toContain(c.tone);
  });

  it('keeps labels unique, so the picker cannot match two built-ins at once', () => {
    const labels = CATEGORIES.map((c) => c.label.toLowerCase());
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('counts player-written categories into whichever pool is asked for', () => {
    const mine = normalizeCustomCategory({ label: 'Has a hat' });
    expect(poolSize('shows', [mine])).toBe(poolSize('shows') + 1);
    expect(poolSize('characters', [mine])).toBe(poolSize('characters') + 1);
  });
});

describe('getCategory', () => {
  it('resolves a built-in id', () => {
    expect(getCategory(CATEGORIES[0].id)).toEqual(CATEGORIES[0]);
  });

  it('resolves an already-resolved category and a bare id wrapper', () => {
    expect(getCategory(CATEGORIES[1])).toEqual(CATEGORIES[1]);
    expect(getCategory({ id: CATEGORIES[1].id })).toEqual(CATEGORIES[1]);
  });

  it('never returns undefined, however broken the spec', () => {
    for (const spec of [null, undefined, '', {}, [], 42, 'no-such-id']) {
      expect(getCategory(spec), JSON.stringify(spec)).toBeTruthy();
      expect(getCategory(spec).label).toBeTruthy();
    }
    expect(getCategory('no-such-id').id).toBe(DEFAULT_CATEGORY_ID);
  });

  // THE regression this file exists for. A stored custom carries an id that
  // resolves to nothing, so a resolver checking `spec.id` before `spec.custom`
  // hands back DEFAULT_CATEGORY_ID — and the judge then rules yes/no against a
  // clause its author never wrote, on every device, silently.
  it('checks custom BEFORE id, so a written category is never played as a built-in', () => {
    const mine = normalizeCustomCategory({ label: 'Has a distinctive hat' });
    expect(mine.id.startsWith('custom_')).toBe(true);
    const resolved = getCategory(mine);
    expect(resolved.label).toBe('Has a distinctive hat');
    expect(resolved.id).toBe(mine.id);
    expect(isCustom(resolved)).toBe(true);
  });

  // A written category travels as its whole definition inside assignments/,
  // which means it goes through JSON. This round trip IS the online path.
  it('survives the JSON round trip a room write puts it through', () => {
    const mine = normalizeCustomCategory({ label: 'Would win in a fight' });
    const throughRtdb = JSON.parse(JSON.stringify(mine));
    expect(getCategory(throughRtdb).label).toBe('Would win in a fight');
    expect(categoryLabel(throughRtdb)).toBe('Would win in a fight');
  });
});

describe('normalizeCustomCategory', () => {
  it('trims, collapses runs of whitespace and truncates', () => {
    const c = normalizeCustomCategory({ label: '  wears   a\that  ' });
    expect(c.label).toBe('wears a hat');
    expect(normalizeCustomCategory({ label: 'x'.repeat(200) }).label.length)
      .toBe(MAX_LABEL_LEN);
  });

  it('does NOT uppercase — a category is a sentence, not an end cap', () => {
    expect(normalizeCustomCategory({ label: 'Wears a hat' }).label).toBe('Wears a hat');
  });

  it('returns null when there is nothing worth storing', () => {
    for (const label of ['', '   ', null, undefined]) {
      expect(normalizeCustomCategory({ label }), JSON.stringify(label)).toBeNull();
    }
    expect(normalizeCustomCategory(null)).toBeNull();
  });

  // What makes the editor's save an update rather than a duplicate.
  it('keeps an existing id', () => {
    const first = normalizeCustomCategory({ label: 'Has a hat' });
    const edited = normalizeCustomCategory({ id: first.id, label: 'Has two hats' });
    expect(edited.id).toBe(first.id);
  });

  it('stays one string and one boolean, so RTDB stores all of it', () => {
    const c = normalizeCustomCategory({ label: 'Has a hat' });
    expect(Object.keys(c).sort()).toEqual(['custom', 'id', 'label']);
    for (const v of Object.values(c)) {
      expect(['string', 'boolean']).toContain(typeof v);
    }
  });

  it('customCategory falls back to a built-in rather than returning null', () => {
    expect(customCategory({ label: '' }).id).toBe(DEFAULT_CATEGORY_ID);
  });
});

describe('categoryInPool', () => {
  it('passes everything when no pool is named', () => {
    expect(categoryInPool({ pool: 'shows' }, null)).toBe(true);
  });

  it('never filters a player-written category, which carries no pool', () => {
    const mine = normalizeCustomCategory({ label: 'Has a hat' });
    expect(categoryInPool(mine, 'shows')).toBe(true);
    expect(categoryInPool(mine, 'characters')).toBe(true);
  });

  it('filters a built-in to its own pool', () => {
    expect(categoryInPool({ pool: 'shows' }, 'characters')).toBe(false);
    expect(categoryInPool({ pool: 'both' }, 'characters')).toBe(true);
  });
});

describe('dealCategories', () => {
  it('gives every player a category', () => {
    const dealt = dealCategories(['a', 'b', 'c'], seq(0.1, 0.5, 0.9));
    expect(Object.keys(dealt).sort()).toEqual(['a', 'b', 'c']);
  });

  // The requirement the whole function exists for: two players sharing a clause
  // means the table answers both the same way, and the second is playing a game
  // whose answer is already on screen.
  it('never deals one clause to two players while the pool can cover them', () => {
    const ids = Array.from({ length: 8 }, (_, i) => `p${i}`);
    const dealt = dealCategories(ids, seq(0.3, 0.7, 0.1, 0.95, 0.5, 0.2, 0.8, 0.4));
    const specs = Object.values(dealt).map((s) => categoryIdOf(s));
    expect(new Set(specs).size).toBe(ids.length);
  });

  // Refills rather than returning short: a player with no category has no turn.
  it('refills instead of running out when there are more players than clauses', () => {
    const ids = Array.from({ length: poolSize('shows') + 3 }, (_, i) => `p${i}`);
    const dealt = dealCategories(ids, seq(0.5), { pool: 'shows' });
    expect(Object.keys(dealt)).toHaveLength(ids.length);
    for (const id of ids) expect(dealt[id], id).toBeTruthy();
  });

  it('draws only from the requested pool', () => {
    const ids = ['a', 'b', 'c', 'd'];
    const dealt = dealCategories(ids, seq(0.1, 0.4, 0.6, 0.9), { pool: 'characters' });
    for (const spec of Object.values(dealt)) {
      expect(getCategory(spec).pool).toBe('characters');
    }
  });

  it('keeps last round out of this one', () => {
    const excluded = CATEGORIES.filter((c) => c.pool === 'shows').slice(0, 4);
    const dealt = dealCategories(['a'], seq(0), { pool: 'shows', exclude: excluded });
    expect(excluded.map((c) => c.id)).not.toContain(categoryIdOf(dealt.a));
  });

  // Excluding everything must not deal nothing.
  it('falls back to the whole pool when excluding would empty it', () => {
    const shows = CATEGORIES.filter((c) => c.pool === 'shows');
    const dealt = dealCategories(['a'], seq(0), { pool: 'shows', exclude: shows });
    expect(dealt.a).toBeTruthy();
  });

  // Built-ins ship on every device so an id suffices; a written one has been
  // seen by exactly one device, so the definition has to travel.
  it('returns a built-in as its id and a custom as its whole definition', () => {
    const mine = normalizeCustomCategory({ label: 'Has a hat' });
    const dealt = dealCategories(['a', 'b'], seq(0.99, 0), { pool: 'shows', extra: [mine] });
    for (const spec of Object.values(dealt)) {
      if (typeof spec === 'string') expect(getCategory(spec).custom).toBeUndefined();
      else expect(spec.custom).toBe(true);
    }
  });

  it('deals nothing for an empty table rather than throwing', () => {
    expect(dealCategories([], seq(0.5))).toEqual({});
  });
});

// CHOSEN MODE's half of the same eligible list dealCategories draws from —
// handed over whole instead of sampled, which is the entire difference between
// the two modes at this layer.
describe('suggestionsFor', () => {
  it('offers exactly the pool the deal would have drawn from', () => {
    expect(suggestionsFor('shows')).toHaveLength(poolSize('shows'));
    for (const c of suggestionsFor('shows')) expect(c.pool).toBe('shows');
    expect(suggestionsFor(null)).toHaveLength(CATEGORIES.filter((c) => c.tone === 'fact').length);
    expect(suggestionsFor(null, [], { opinion: true })).toHaveLength(CATEGORIES.length);
  });

  // No longer FIRST: a written category pinned at the head of the strip was a
  // clause every hot seat had just been shown. The picker shuffles instead.
  it('includes written categories in every pool, and never filters them by tone', () => {
    const mine = normalizeCustomCategory({ label: 'Has a hat' });
    expect(suggestionsFor('shows', [mine])).toContainEqual(mine);
    expect(suggestionsFor('characters', [mine])).toContainEqual(mine);
  });

  it('offers no written category this device has already played', () => {
    const spent = normalizeCustomCategory({ label: 'Has a hat', played: true });
    expect(suggestionsFor('shows', [spent])).not.toContainEqual(spent);
  });

  it('drops nothing real when handed a ragged extras list', () => {
    expect(suggestionsFor('shows', [null, undefined])).toHaveLength(poolSize('shows'));
    expect(suggestionsFor('shows', undefined)).toHaveLength(poolSize('shows'));
  });
});

describe('the opinion setting', () => {
  it('lets only facts through by default, and everything when on', () => {
    expect(categoryInTone({ tone: 'fact' })).toBe(true);
    expect(categoryInTone({ tone: 'opinion' })).toBe(false);
    expect(categoryInTone({ tone: 'table' })).toBe(false);
    expect(categoryInTone({ tone: 'table' }, true)).toBe(true);
    // A written one carries no tone, and is never filtered.
    expect(categoryInTone(normalizeCustomCategory({ label: 'Never shuts up' }))).toBe(true);
  });

  it('keeps opinion categories out of a default deal', () => {
    const ids = Array.from({ length: 30 }, (_, i) => `p${i}`);
    const dealt = dealCategories(ids, Math.random, { pool: 'shows' });
    for (const spec of Object.values(dealt)) expect(getCategory(spec).tone).toBe('fact');
  });

  it('counts the pool the setting would deal', () => {
    expect(poolSize('shows', [], { opinion: true })).toBeGreaterThan(poolSize('shows'));
  });
});

describe('written categories are used once', () => {
  it('remembers played only when true, so an unplayed one stays one string and one boolean', () => {
    const fresh = normalizeCustomCategory({ label: 'Has a hat' });
    expect(Object.keys(fresh).sort()).toEqual(['custom', 'id', 'label']);
    expect(normalizeCustomCategory({ ...fresh, played: true }).played).toBe(true);
    expect(normalizeCustomCategory({ ...fresh, played: false })).not.toHaveProperty('played');
    expect(normalizeCustomCategory({ ...fresh, played: 'yes' })).not.toHaveProperty('played');
  });

  it('never deals a played one', () => {
    const spent = normalizeCustomCategory({ id: 'custom_spent', label: 'Has a hat', played: true });
    const ids = Array.from({ length: 40 }, (_, i) => `p${i}`);
    const dealt = dealCategories(ids, Math.random, { pool: 'shows', extra: [spent] });
    expect(Object.values(dealt).map(categoryIdOf)).not.toContain('custom_spent');
    expect(poolSize('shows', [spent])).toBe(poolSize('shows'));
    expect(unplayed([spent, null])).toEqual([]);
  });

  // `played` is this device's bookkeeping; a room must never learn which of a
  // device's clauses are still unspent.
  it('publishes a written category without its played flag', () => {
    const mine = normalizeCustomCategory({ id: 'custom_x', label: 'Has a hat' });
    const table = Array.from({ length: 60 }, (_, i) => `p${i}`);
    const dealt = Object.values(dealCategories(table, Math.random, { pool: 'shows', extra: [mine] }));
    const written = dealt.filter((spec) => typeof spec === 'object');
    expect(written.length).toBeGreaterThan(0);
    for (const spec of written) expect(spec).toEqual(publishable(mine));
    expect(publishable({ ...mine, played: true })).toEqual({ id: 'custom_x', label: 'Has a hat', custom: true });
  });

  it('finds the written ones in a deal, to retire them', () => {
    const mine = normalizeCustomCategory({ id: 'custom_x', label: 'Has a hat' });
    expect(customIdsIn(['glasses', publishable(mine), null])).toEqual(['custom_x']);
  });
});

describe('fresh first', () => {
  it('deals what this device has not dealt lately, while there are enough of them', () => {
    const shows = CATEGORIES.filter((c) => c.pool === 'shows' && c.tone === 'fact');
    const recent = new Set(shows.slice(0, shows.length - 3).map((c) => c.id));
    const dealt = dealCategories(['a', 'b', 'c'], Math.random, { pool: 'shows', recent });
    for (const spec of Object.values(dealt)) expect(recent.has(categoryIdOf(spec))).toBe(false);
    // More players than fresh clauses: the whole pool, not a short deal.
    const many = dealCategories(['a', 'b', 'c', 'd', 'e'], Math.random, { pool: 'shows', recent });
    expect(Object.keys(many)).toHaveLength(5);
  });

  it('lists everything under its heading, with what was used lately flagged and last', () => {
    const list = suggestionsFor('characters', [], { opinion: true });
    const recent = new Set(['glasses']);
    const groups = groupSuggestions(list, { recent });
    expect(groups.flatMap((g) => g.items)).toHaveLength(list.length);
    const looks = groups.find((g) => g.name === 'Looks').items;
    expect(looks.at(-1)).toMatchObject({ id: 'glasses', stale: true });
    expect(looks.filter((c) => c.stale)).toHaveLength(1);
  });

  it('gives every built-in a heading', () => {
    for (const c of CATEGORIES) expect(c.group, c.id).toBeTruthy();
  });

  it('puts written ones first, and narrows to what was typed', () => {
    const mine = normalizeCustomCategory({ label: 'Wears a hat' });
    const list = suggestionsFor('characters', [mine]);
    expect(groupSuggestions(list)[0]).toMatchObject({ name: 'Your own', items: [{ label: 'Wears a hat' }] });
    const found = groupSuggestions(list, { query: ' WEARS ' }).flatMap((g) => g.items);
    expect(found.length).toBeGreaterThan(1);
    expect(found.every((c) => /wears/i.test(c.label))).toBe(true);
    expect(groupSuggestions(list, { query: 'zzz' })).toEqual([]);
  });
});
