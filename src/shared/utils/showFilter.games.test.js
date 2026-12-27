// Every list-dealing game's pool, with one show switched off: the show (and its
// characters) never comes up. One file rather than a case in each game's own
// tests, because the promise is arcade-wide — "a show the table switched off
// is not dealt" — and a game that forgot to pass `showsOff` through its pool
// function would otherwise pass every test it has.
import { describe, it, expect } from 'vitest';
import { showKey } from './showFilter';
import { eligibleEntries } from '../showGuess/showPool';
import { eligibleItems } from '../../games/anirank/utils/deck';
import { eligibleCharacters } from '../../games/anifake/utils/pool';
import { showKeysFor } from '../../games/aniquiz/utils/pool';
import { boardPool } from '../../games/aniturf/utils/board';
import { portraitPool } from '../../games/anipeek/utils/pool';
import { cardPool } from '../../games/aniout/utils/pool';
import { buildIndex, categoriesFor } from '../../games/aniname/answers';
import { dealGame } from '../../games/aniname/deal';
import { buildIndex as dodgeIndex } from '../../games/anidodge/answers';
import { hasRoot, narrowings, offKeys, pickedOff } from '../../games/anidodge/prompts';
import { getAssignableAnimeList } from '../../games/aniguess/utils/characterPool';
import { eligibleCards } from '../../games/wavelength/utils/cards';
import { chainPool } from '../../games/anichain/deal';
import { draftPool } from '../../games/anidraft/deal';
import { sketchPool } from '../../games/anisketch/deal';
import { actPool } from '../../games/aniact/deal';
import * as chainRules from '../../games/anichain/rules';
import * as draftRules from '../../games/anidraft/rules';
import * as sketchRules from '../../games/anisketch/rules';
import * as actRules from '../../games/aniact/rules';

const OFF = 'Frieren';
const KEPT = 'Bocchi the Rock!';
const char = (name, n) => ({
  id: name, name, role: 'MAIN', gender: 'Female', favourites: 1000 + n,
  imageUrl: `https://s4.anilist.co/file/anilistcdn/character/large/${n}.jpg`, genres: ['Drama'],
});
const show = (title, names, n) => ({
  id: `anilist_anime_${n}`, title, popularity: 50000, seasonYear: 2023, studio: 'Madhouse',
  characters: names.map((name, i) => char(name, n * 10 + i)),
});
const list = () => [
  show(OFF, ['Frieren', 'Fern', 'Stark', 'Himmel'], 1),
  show(`${OFF} Season 2`, ['Ubel'], 2),
  show(KEPT, ['Hitori Gotou', 'Nijika Ijichi', 'Ryo Yamada', 'Ikuyo Kita'], 3),
];
const players = [
  { id: 'mia', name: 'Mia', animeList: list() },
  { id: 'leo', name: 'Leo', animeList: list() },
];
const showsOff = [showKey(OFF)];
const offNames = new Set(['Frieren', 'Fern', 'Stark', 'Himmel', 'Ubel']);

const characterNames = (rows) => rows.map((r) => r.entry?.name ?? r.name ?? r.title);

describe('a switched-off show is never in a game\'s pool', () => {
  it('AniTune', () => {
    const titles = eligibleEntries(players, { sharedSongsOnly: true, showsOff }).map((e) => e.anime.title);
    expect(titles).toEqual([KEPT]);
  });

  it('AniRank (shows and characters)', () => {
    const shows = eligibleItems(players, { axis: { kind: 'opinion', items: 'shows' }, showsOff });
    expect(shows.map((c) => c.title)).toEqual([KEPT]);
    const chars = eligibleItems(players, { axis: { kind: 'opinion', items: 'characters' }, showsOff });
    expect(chars.some((c) => offNames.has(c.title))).toBe(false);
    expect(chars).toHaveLength(4);
  });

  it('AniFake, AniTurf, AniPeek, AniChain, AniDraft, AniSketch', () => {
    for (const rows of [
      eligibleCharacters(players, { sharedOnly: true, showsOff }).map((entry) => ({ entry })),
      boardPool(players, { sharedOnly: true, showsOff }),
      portraitPool(players, { showsOff }),
      chainPool(players, 'all', showsOff),
      draftPool(players, 'all', showsOff),
      sketchPool(players, showsOff),
    ]) {
      expect(characterNames(rows).some((n) => offNames.has(n))).toBe(false);
      expect(rows.length).toBeGreaterThan(0);
    }
  });

  it('AniAct: its characters, its title and its moves', () => {
    const cards = actPool(players, { showsOff }).map((c) => c.card);
    expect(cards.some((c) => offNames.has(c.name) || c.name.startsWith(OFF))).toBe(false);
    expect(cards.some((c) => c.key === 'm:mimic')).toBe(false);
    expect(actPool(players).some((c) => c.card.key === 'm:mimic')).toBe(true);
    expect(cards.length).toBeGreaterThan(0);
  });

  it('AniOut, whose pool is built after the deal takes the show off', () => {
    // dealGenerated filters before cardPool; the pool itself still sees all.
    expect(cardPool(players).some((c) => offNames.has(c.name))).toBe(true);
  });

  it('AniQuiz, from the lists and from the whole fact pack', () => {
    expect(showKeysFor(players, 'anyList', null, showsOff)).toEqual([showKey(KEPT)]);
    const index = { shows: new Map([[showKey(OFF), {}], [showKey(KEPT), {}]]), aliases: new Map() };
    // allSubjectKeys reads `index.shows`; a pick names the pack key it resolves to.
    expect(showKeysFor(players, 'everything', index, showsOff)).not.toContain(showKey(OFF));
  });

  it('AniName: a switched-off show roots no category, but still answers one', () => {
    const index = buildIndex(players, null);
    const off = new Set(showsOff);
    const cats = categoriesFor(index, off);
    // "Main characters from Frieren" (its five mains clear the four needed).
    const isFrieren = (c) => c.kind === 'mains' && c.key === showKey(OFF);
    expect(categoriesFor(index).some(isFrieren)).toBe(true);
    expect(cats.some(isFrieren)).toBe(false);
    expect(cats.some((c) => c.kind === 'mains' && c.key === showKey(KEPT))).toBe(true);
  });

  it('AniDodge: a switched-off show roots no prompt of its own', () => {
    const index = dodgeIndex(players, null);
    const characters = { of: 'characters', parts: [], text: null, ladder: 0, depth: 0 };
    // "Characters from Frieren" is offered with every show on, never with it off.
    const isFrieren = (n) => n.rung.parts.some((p) => p.t === 'cast' && p.k === showKey(OFF));
    expect(narrowings(index, characters, 2).some(isFrieren)).toBe(true);
    expect(narrowings(index, characters, 2, offKeys(showsOff)).some(isFrieren)).toBe(false);
  });

  it('AniGuess: the assignee\'s switched-off shows are not dealt from', () => {
    const left = getAssignableAnimeList(players[0], players, true, showsOff);
    expect(left.map((a) => a.title)).toEqual([KEPT]);
  });

  it('AniWave', () => {
    const cards = eligibleCards(players, { pool: 'characters', showsOff });
    expect(cards.some((c) => offNames.has(c.title))).toBe(false);
    expect(eligibleCards(players, { pool: 'shows', showsOff }).map((c) => c.title)).toEqual([KEPT]);
  });
});

describe('the shared switch keeps to what everyone has', () => {
  // Leo has not seen the show in OFF; Mia has both.
  const uneven = [players[0], { id: 'leo', name: 'Leo', animeList: list().slice(2) }];
  const kept = (rows) => rows.length > 0 && !characterNames(rows).some((n) => offNames.has(n));

  it('AniChain and AniDraft', () => {
    expect(kept(chainPool(uneven, 'all', []))).toBe(false);
    expect(kept(chainPool(uneven, 'all', [], true))).toBe(true);
    expect(kept(draftPool(uneven, 'all', [], true))).toBe(true);
  });

  it('AniName and AniDodge', () => {
    const off = pickedOff(dodgeIndex(uneven, null), 2, { sharedOnly: true, showsOff: [] });
    expect(off).toEqual(expect.arrayContaining([showKey(OFF)]));
    expect(off).not.toContain(showKey(KEPT));
    const { deal } = dealGame(uneven, { rounds: 1, pick: 'any', sharedOnly: true }, null, () => 0.3);
    expect(deal.showsOff).toContain(showKey(OFF));
    expect(deal.showsOff).not.toContain(showKey(KEPT));
  });

  it('AniDodge says when nothing is shared', () => {
    const apart = [{ ...players[0], animeList: list().slice(0, 1) }, { ...players[1], animeList: list().slice(2) }];
    const index = dodgeIndex(apart, null);
    expect(hasRoot(index, 2, { sharedOnly: true })).toBe(false);
    expect(hasRoot(index, 2, { sharedOnly: false })).toBe(true);
  });

  it.each([['AniChain', chainRules, { ids: ['a', 'b'] }], ['AniDraft', draftRules, { ids: ['a', 'b'], board: [], roles: [] }]])(
    '%s carries it on the game, and an older room reads as off', (_name, rules, args) => {
      const game = rules.startGame({ ...args, sharedOnly: true });
      expect(rules.normalizeGame({ ...game }).sharedOnly).toBe(true);
      expect(rules.normalizeGame({ ...game, sharedOnly: undefined }).sharedOnly).toBe(false);
    },
  );
});

describe('the pick rides the game node where a non-host device deals', () => {
  // RTDB drops an empty array, and a list as an index-keyed object comes back.
  it.each([
    ['AniChain', chainRules, { ids: ['a', 'b'] }],
    ['AniDraft', draftRules, { ids: ['a', 'b'], board: [], roles: [] }],
    ['AniSketch', sketchRules, { ids: ['a', 'b'] }],
    ['AniAct', actRules, { teams: { red: ['a', 'c'], blue: ['b', 'd'] } }],
  ])('%s', (_name, rules, args) => {
    const game = rules.startGame({ ...args, showsOff });
    expect(game.showsOff).toEqual(showsOff);
    const roundTrip = JSON.parse(JSON.stringify(game));
    expect(rules.normalizeGame(roundTrip).showsOff).toEqual(showsOff);
    delete roundTrip.showsOff;
    expect(rules.normalizeGame(roundTrip).showsOff).toEqual([]);
  });
});
