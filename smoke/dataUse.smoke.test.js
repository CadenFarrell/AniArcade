import { Buffer } from 'node:buffer';
import process from 'node:process';
import { describe, it, expect, afterAll } from 'vitest';
import { device, sleep, until } from './harness';
import { countDataUse } from '../playtest/core/dataUse.js';

// What a lobby downloads when the lists are real. The playtest bots measure
// every game (playtest/core/dataUse.js), but on lists cut to 20 shows, and the
// room holds a copy of every player's whole profile, so the lobby is the one
// part whose cost follows list size.
//
// Any game's room would do: the lifecycle is useRoomCore's. AniTag's, because
// its hook does nothing with a list.
//
// A measurement printed for reading, with only sanity checks asserted: a budget
// is a decision nobody has taken yet.
const dataUse = countDataUse();
const all = [];
const TAG = (n) => { const d = device(n, 'src/games/categories/hooks/useCategoriesRoom.js', 'useCategoriesRoom'); all.push(d); return d; };

// The stored shape (.claude/rules/profiles.md) at a real import's size: ten
// characters a show, each with a couple of sentences of description (an import
// trims them to 280 characters) and AniList's own URL lengths.
const CAST = 10;
const BIO = 'A quiet second-year who joined the club to keep a promise, and stayed for the people in it. Rarely says what is on their mind, and is usually right when they do.';
function fullProfile(name, shows, seed) {
  return {
    id: name.toLowerCase(),
    name,
    animeList: Array.from({ length: shows }, (_, i) => ({
      id: `anilist_anime_${seed}${1000 + i}`,
      title: `The Long Second Summer of ${name} ${i}`,
      coverImageUrl: `https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx${seed}${1000 + i}-aBcDeFgHiJkL.jpg`,
      startDate: { year: 2000 + (i % 25), month: 4, day: 7 },
      episodes: 12, averageScore: 60 + (i % 35), popularity: 1000 * (i + 1), format: 'TV',
      studio: 'Studio Example', source: 'MANGA', season: 'SPRING', seasonYear: 2000 + (i % 25), duration: 24,
      characters: Array.from({ length: CAST }, (__, c) => ({
        id: `anilist_char_${seed}${i}${c}`,
        name: `Given${i} Family${c}`,
        role: c < 3 ? 'MAIN' : 'SUPPORTING',
        gender: c % 2 ? 'Female' : 'Male',
        imageUrl: `https://s4.anilist.co/file/anilistcdn/character/large/b${seed}${i}${c}-aBcDeFgHiJkL.png`,
        description: BIO,
        favourites: 100 * (c + 1),
        genres: ['Action', 'Drama', 'Slice of Life'],
      })),
    })),
  };
}

const jsonBytes = (v) => Buffer.byteLength(JSON.stringify(v));

// Everything a step sends has landed: no new byte for a while.
async function settled() {
  let last = -1;
  for (let quiet = 0; quiet < 4;) {
    await sleep(150);
    const now = dataUse.total();
    quiet = now === last ? quiet + 1 : 0;
    last = now;
  }
  return last;
}

const lines = [];
afterAll(() => {
  all.forEach((d) => d.unmount());
  if (!lines.length) return;
  const text = ['shows | one profile KB | table of 2 | of 4 | of 6 | then one refresh | one republish (KB, whole table)', ...lines].join('\n');
  console.log(text);
  // The one part of an Actions run readable without a token (playtest/ci.js).
  // Straight to stdout: vitest puts its own heading on a console.log.
  if (process.env.GITHUB_ACTIONS) process.stdout.write(`\n::notice title=Lobby data use::${text.replace(/\n/g, '%0A')}\n`);
});

describe('what a lobby downloads', () => {
  // Six only on the short lists. The cost is proportional to list size (measured
  // 2026-12-22: 200 shows came to 4.0 times 50 at every table size), so six on the
  // long ones is a 138 MB, minute-long way to learn a multiplication.
  it.each([[50, 6], [200, 4]])('with %i-show lists, up to a table of %i', async (shows, size) => {
    const names = ['Ada', 'Bo', 'Cy', 'Di', 'Ed', 'Flo'].slice(0, size);
    const profiles = names.map((n, i) => fullProfile(n, shows, i + 1));
    const seats = names.map((n) => TAG(`${n}${shows}`));
    // One room filling up, read at each size: what a table of four downloads is
    // what this one has once the fourth is in.
    dataUse.reset();
    for (const d of seats) await d.mount();
    let code;
    await seats[0].act(async (r) => { code = await r.createRoom(profiles[0]); });
    const at = { 1: await settled() };
    for (let i = 1; i < seats.length; i++) {
      await seats[i].act((r) => r.joinRoom(code, profiles[i]));
      const here = seats.slice(0, i + 1);
      await until(() => here.every((d) => d.r.players.length === here.length), { what: `${i + 1} on every roster` });
      at[i + 1] = await settled();
    }

    const last = size - 1;
    await seats[last].reload();
    await until(() => seats[last].r.players?.length === size, { what: 'the refreshed device back in' });
    const refreshed = await settled();
    await seats[last].act((r) => r.updateMyProfile({ ...profiles[last], portraitKey: 'given0_family0' }));
    await until(() => seats[0].r.players[last]?.portraitKey, { what: 'the republish seen' });
    const republished = await settled();

    const one = jsonBytes(profiles[0]);
    const kb = (n) => Math.round(n / 1000);
    lines.push([shows, kb(one), kb(at[2]), kb(at[4]), at[6] ? kb(at[6]) : '-', kb(refreshed - at[size]), kb(republished - refreshed)].join(' | '));

    // At the very least every device downloaded everyone else's list once, and a
    // refresh downloads the whole room again.
    expect(at[size]).toBeGreaterThan(size * last * one * 0.9);
    expect(refreshed - at[size]).toBeGreaterThan(size * one * 0.9);
  });
});
