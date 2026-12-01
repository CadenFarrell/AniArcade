import { describe, it, expect } from 'vitest';
import {
  validateFact, normalizePack, indexPack, factsFor, allSubjectKeys, factCount,
  subjectKeyForShow, subjectKeyForCharacter, pickCredit, resolveShowKey,
  episodeTitlesFrom, EPISODES_PER_SHOW,
} from './facts';

const showRow = (field, value, key = 'attack on titan') => ({ kind: 'show', key, field, value });

const PACK = {
  version: 1,
  shows: {
    'attack on titan': {
      anilistId: 16498,
      title: 'Attack on Titan',
      studio: 'WIT STUDIO',
      director: 'Tetsuro Araki',
      seasonYear: 2013,
    },
    'cowboy bebop': {
      anilistId: 1,
      title: 'Cowboy Bebop',
      studio: 'Sunrise',
      seasonYear: 1998,
    },
  },
  characters: {
    levi: { anilistId: 45627, name: 'Levi', voiceActorJp: 'Hiroshi Kamiya', appearsIn: ['attack on titan'] },
  },
};

describe('validateFact', () => {
  it('accepts a well-formed row', () => {
    expect(validateFact(showRow('studio', 'WIT STUDIO')).ok).toBe(true);
  });

  // The three ways a source adapter degrades quietly. Each has to be caught
  // here, because the generator's only other option is shipping it.
  it('rejects a field that is not in the schema', () => {
    const result = validateFact(showRow('animationStudio', 'WIT STUDIO'));
    expect(result.ok).toBe(false);
    expect(result.reason).toMatch(/unknown field/);
  });

  it('rejects an empty string, which is not an answer to anything', () => {
    expect(validateFact(showRow('studio', '   ')).ok).toBe(false);
  });

  it('rejects an out-of-range year', () => {
    expect(validateFact(showRow('seasonYear', 2013)).ok).toBe(true);
    expect(validateFact(showRow('seasonYear', 12013)).ok).toBe(false);
    expect(validateFact(showRow('seasonYear', 1899)).ok).toBe(false);
  });

  it('rejects a character field asserted about a show', () => {
    const result = validateFact(showRow('voiceActorJp', 'Hiroshi Kamiya'));
    expect(result.ok).toBe(false);
    expect(result.reason).toMatch(/belongs to character/);
  });

  it('rejects a null value rather than storing "we do not know" as a fact', () => {
    expect(validateFact(showRow('studio', null)).ok).toBe(false);
  });

  it('rejects an empty subject key', () => {
    expect(validateFact(showRow('studio', 'Sunrise', '')).ok).toBe(false);
  });

  it('rejects a list field given a bare string', () => {
    expect(validateFact(showRow('genres', 'Action')).ok).toBe(false);
    expect(validateFact(showRow('genres', ['Action', 'Drama'])).ok).toBe(true);
    expect(validateFact(showRow('genres', [])).ok).toBe(false);
  });
});

describe('normalizePack', () => {
  it('drops unknown fields and invalid values but keeps the rest of the entry', () => {
    const pack = normalizePack({
      version: 1,
      shows: { 'cowboy bebop': { title: 'Cowboy Bebop', studio: 'Sunrise', vibes: 'jazzy', episodes: 0 } },
    });
    expect(pack.shows['cowboy bebop']).toEqual({ title: 'Cowboy Bebop', studio: 'Sunrise' });
  });

  it('drops an entry that carries no facts at all', () => {
    const pack = normalizePack({ shows: { 'cowboy bebop': { title: 'Cowboy Bebop', anilistId: 1 } } });
    expect(pack.shows).toEqual({});
  });

  it('survives missing sections and a garbage payload', () => {
    expect(normalizePack(null)).toEqual({ version: 0, shows: {}, characters: {}, aliases: {} });
    expect(normalizePack({ shows: 'nope' }).shows).toEqual({});
  });
});

describe('factsFor', () => {
  const index = indexPack(PACK);

  it('returns only the subjects asked for', () => {
    const found = factsFor(index, ['attack on titan']);
    expect(found).toHaveLength(1);
    expect(found[0].studio).toBe('WIT STUDIO');
  });

  // The fail-open bug: an empty key set must not mean "everything". That would
  // silently turn a shared-list draw into a global one for exactly the rooms
  // whose lists failed to load — the one case nobody would think to test by hand.
  it('returns nothing for an empty key set rather than everything', () => {
    expect(factsFor(index, [])).toEqual([]);
    expect(allSubjectKeys(index)).toHaveLength(2);
  });

  it('ignores keys the pack has never heard of, and duplicates', () => {
    const found = factsFor(index, ['attack on titan', 'attack on titan', 'some ova nobody has']);
    expect(found.map((f) => f.key)).toEqual(['attack on titan']);
  });

  it('reads characters from their own section', () => {
    expect(factsFor(index, ['levi'], 'character')[0].voiceActorJp).toBe('Hiroshi Kamiya');
    // A character key must not resolve against the show map.
    expect(factsFor(index, ['levi'])).toEqual([]);
  });
});

// The single assumption the whole targeting design rests on: a pack key is the
// same fold a saved profile produces, so a season-marked title in somebody's
// list still finds the franchise row. If these two ever drift, every clue
// silently stops matching the shows the table actually owns.
describe('pack keys match the folds a profile keys on', () => {
  const index = indexPack(PACK);

  it('finds the franchise row from a season-marked title', () => {
    for (const title of [
      'Attack on Titan',
      'Attack on Titan Season 2',
      'Attack on Titan: The Final Season',
      'ATTACK ON TITAN S2',
    ]) {
      expect(subjectKeyForShow(title)).toBe('attack on titan');
      expect(factsFor(index, [subjectKeyForShow(title)])).toHaveLength(1);
    }
  });

  it('folds diacritics in a character name the way a profile does', () => {
    expect(subjectKeyForCharacter('Levi')).toBe('levi');
    expect(subjectKeyForCharacter('Rem')).toBe(subjectKeyForCharacter('  REM '));
    expect(subjectKeyForCharacter('Rōshi')).toBe(subjectKeyForCharacter('Roshi'));
  });
});

describe('factCount', () => {
  it('counts facts, not identifying fields', () => {
    expect(factCount({ anilistId: 1, title: 'Cowboy Bebop', studio: 'Sunrise', seasonYear: 1998 })).toBe(2);
    expect(factCount(null)).toBe(0);
  });
});

describe('pickCredit', () => {
  const staff = (...roles) => roles.map((role, i) => ({ role, node: { name: { full: `Person ${i}` } } }));
  const who = (edges, field) => pickCredit(edges, field)?.node.name.full ?? null;

  it("finds a long-runner's qualified director when nobody is credited plainly", () => {
    // Dragon Ball Z's actual shape: per-episode-range directors, no plain one.
    expect(who(staff('Animation Director', 'Director (eps 1-199)', 'Director (eps 200-291)'), 'director'))
      .toBe('Person 1');
  });

  it('prefers a plain credit over an earlier qualified one', () => {
    expect(who(staff('Director (eps 1-12)', 'Director'), 'director')).toBe('Person 1');
  });

  it("never mistakes another department's director for the show's", () => {
    for (const role of ['Animation Director', 'ADR Director', 'Sound Director', 'Episode Director',
      'Director of Photography', 'Art Director', 'Assistant Director']) {
      expect(pickCredit(staff(role), 'director')).toBeNull();
    }
    expect(who(staff('Chief Director'), 'director')).toBe('Person 0');
  });

  it('matches a composer credited with trailing whitespace or an episode range', () => {
    expect(who(staff('Music '), 'composer')).toBe('Person 0');
    expect(who(staff('Theme Song Performance', 'Music (eps 1-50)'), 'composer')).toBe('Person 1');
    expect(pickCredit(staff('Music Producer', 'Sound Effects'), 'composer')).toBeNull();
  });

  it('is empty-handed rather than throwing on junk', () => {
    expect(pickCredit(null, 'director')).toBeNull();
    expect(pickCredit(staff('Director'), 'no such field')).toBeNull();
  });
});

describe('aliases', () => {
  const raw = {
    ...PACK,
    aliases: {
      're:zero starting life in another world': 'attack on titan',
      'attack on titan': 'cowboy bebop', // a key that is itself a show never aliases away
      'gone show': 'not in the pack', // nothing to land on
      '  ': 'cowboy bebop',
    },
  };

  it('keeps only aliases that land on a surviving show', () => {
    expect(normalizePack(raw).aliases).toEqual({ 're:zero starting life in another world': 'attack on titan' });
  });

  it('resolves a member title to the canonical key, and passes anything else through', () => {
    const index = indexPack(raw);
    expect(resolveShowKey(index, 're:zero starting life in another world')).toBe('attack on titan');
    expect(resolveShowKey(index, 'attack on titan')).toBe('attack on titan');
    expect(resolveShowKey(index, 'not a show')).toBe('not a show');
    expect(resolveShowKey(null, 'x')).toBe('x');
  });
});

describe('stat and cast fields', () => {
  it('accepts the numbers an import stores, and rejects impossible ones', () => {
    expect(validateFact(showRow('popularity', 1065199)).ok).toBe(true);
    expect(validateFact(showRow('averageScore', 85)).ok).toBe(true);
    expect(validateFact(showRow('averageScore', 0)).ok).toBe(false);
    expect(validateFact(showRow('averageScore', 101)).ok).toBe(false);
    expect(validateFact(showRow('startYear', 2013)).ok).toBe(true);
    expect(validateFact(showRow('showFavourites', 80350)).ok).toBe(true);
  });

  it('keeps supporting appearances apart from main ones', () => {
    const row = { kind: 'character', key: 'levi', field: 'supportingIn', value: ['attack on titan'] };
    expect(validateFact(row).ok).toBe(true);
    expect(validateFact({ ...row, kind: 'show' }).ok).toBe(false);
  });
});

describe('episodeTitlesFrom', () => {
  const ep = (title, site = 'Crunchyroll') => ({ title, site });

  it('reads the words after the number, in episode order', () => {
    expect(episodeTitlesFrom([ep('Episode 2 - It Didn’t Have to Be Magic...'), ep('Episode 1 - The Journey’s End')]))
      .toEqual([{ n: 1, title: 'The Journey’s End' }, { n: 2, title: 'It Didn’t Have to Be Magic...' }]);
  });

  it('accepts a dash, an en dash or a colon after the number', () => {
    expect(episodeTitlesFrom([ep('Episode 1 – A'), ep('Episode 2: B'), ep('Episode 3-C')]).map((e) => e.title))
      .toEqual(['A', 'B', 'C']);
  });

  it('drops entries that name nothing, and counts an episode two sites list once', () => {
    expect(episodeTitlesFrom([
      ep('Episode 1'), ep('Episode 2 - 2'), ep('Episode 3 - Episode 3'), ep('Movie'), ep(null),
      ep('Episode 4 - Real'), ep('Episode 4 - Real (Dub)', 'Funimation'),
    ])).toEqual([{ n: 4, title: 'Real' }]);
    expect(episodeTitlesFrom(undefined)).toEqual([]);
  });

  it('keeps the first, the last and an even spread between, on a long show', () => {
    const list = Array.from({ length: 50 }, (_, i) => ep(`Episode ${i + 1} - Title ${i + 1}`));
    const kept = episodeTitlesFrom(list);
    expect(kept).toHaveLength(EPISODES_PER_SHOW);
    expect(kept[0].n).toBe(1);
    expect(kept.at(-1).n).toBe(50);
    expect(new Set(kept.map((e) => e.n)).size).toBe(EPISODES_PER_SHOW);
  });

  it('is a valid pack field only as a non-empty list of numbered titles', () => {
    expect(validateFact(showRow('episodeTitles', [{ n: 1, title: 'A' }])).ok).toBe(true);
    expect(validateFact(showRow('episodeTitles', [])).ok).toBe(false);
    expect(validateFact(showRow('episodeTitles', [{ n: 0, title: 'A' }])).ok).toBe(false);
    expect(validateFact(showRow('episodeTitles', [{ n: 1, title: ' ' }])).ok).toBe(false);
  });
});
