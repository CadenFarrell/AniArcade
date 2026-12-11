// @vitest-environment jsdom
//
// Whole local games through the real screens: a judge and two dodgers pass the
// device round, the table rules on answers the arcade does not know, one
// dodger keeps saying what the judge says and goes out, and the game reaches
// "Final Scores" — once for each of the three prompt sources. The rules,
// answers and prompts tests prove a verdict is right; these prove a couch gets
// from Start to the results without a screen dead-ending.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFile } from 'node:fs/promises';
import AniDodgeGame from './AniDodgeGame';
import { renderArcade, seedProfiles } from '../../shared/testing/arcade';
import { profileIdFromName } from '../../shared/utils/profileStats';

vi.mock('../../shared/services/firebase', () => ({
  firebaseEnabled: false,
  getFirebaseAuth: () => { throw new Error('firebase touched in a local-only test'); },
  getFirebaseDb: () => { throw new Error('firebase touched in a local-only test'); },
  ensureSignedIn: () => { throw new Error('firebase touched in a local-only test'); },
}));

const GENRES = ['Action', 'Comedy', 'Drama'];
function listFor() {
  return Array.from({ length: 12 }, (_, i) => ({
    id: `s${i}`,
    title: `Show ${i}`,
    studio: `Studio ${i % 4}`,
    seasonYear: 2000 + i * 2,
    format: i % 3 ? 'TV' : 'MOVIE',
    source: 'MANGA',
    characters: Array.from({ length: 8 }, (__, j) => ({
      id: `c${i}-${j}`, name: `Hero ${i} ${j}`, role: j < 3 ? 'Main' : 'Supporting', gender: j % 2 ? 'Male' : 'Female', genres: [GENRES[i % 3]],
    })),
  }));
}
const NAMES = ['Caden', 'Ayu', 'Bo'];

let errors;
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const path = String(url);
    const at = path.indexOf('/facts/');
    if (at === -1) throw new Error(`unexpected fetch: ${path}`);
    return new Response(await readFile(`public/${path.slice(at + 1).split(/[?#]/)[0]}`), { status: 200 });
  }));
  errors = vi.spyOn(console, 'error');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function start(user, prefs) {
  seedProfiles(NAMES.map((n) => ({ id: profileIdFromName(n), name: n, animeList: listFor() })));
  localStorage.setItem('aniarcade_game_prefs', JSON.stringify({ anidodge: prefs }));
  localStorage.setItem('aniarcade_last_tables', JSON.stringify({ anidodge: NAMES.map(profileIdFromName) }));
  renderArcade(<AniDodgeGame onExit={() => {}} />);
  await user.click(screen.getByRole('button', { name: /play on this device/i }));
  await user.selectOptions(screen.getByRole('combobox', { name: /who judges/i }), profileIdFromName('Caden'));
  const go = screen.getByRole('button', { name: /start game/i });
  await waitFor(() => expect(go.disabled).toBe(false));
  await user.click(go);
}

// Whatever the screen asks for. The judge (Caden) answers "Zzyzx <round>";
// Ayu always says the same, Bo something else; the table accepts every answer
// it is asked about, so Ayu is caught every round and Bo never is.
async function step(user) {
  const q = (role, name) => screen.queryByRole(role, { name });
  const option = screen.queryAllByRole('button', { name: /^use “/i })[0];
  if (option) { await user.click(option); return 'pick'; }
  const prompt = q('textbox', /your prompt/i);
  if (prompt) {
    await user.type(prompt, 'Anime with a big secret');
    await user.click(q('button', /^use this prompt$/i));
    return 'write';
  }
  const begin = q('button', /^start my clock$/i);
  if (begin) { await user.click(begin); return 'begin'; }
  const box = q('combobox', /your answer/i) ?? q('textbox', /your answer/i);
  if (box) {
    const seat = screen.getByRole('heading', { name: /'s turn$/i }).textContent.match(/^(\w+)'s Turn/i)?.[1];
    const round = screen.getByText(/^Round \d+$/).textContent.match(/\d+/)[0];
    // Nonsense words, one a round: a real word can name a pack show, which a
    // judge may not lock if it does not fit, and a one-character word never
    // tells two answers apart, so "Zzyzx 1" and "Zzyzx 2" would be a repeat.
    const text = seat === 'Bo' ? `Qwvx${round}` : `Zzyzx${round}`;
    await user.type(box, text);
    await user.click(q('button', /^lock in$/i));
    return 'answer';
  }
  const accept = screen.queryAllByRole('button', { name: /^accept /i });
  if (accept.length) { await user.click(accept[0]); return 'accept'; }
  const go = q('button', /^continue$/i);
  if (go && !go.disabled) { await user.click(go); return 'continue'; }
  const next = q('button', /^(next round|see results)$/i);
  if (next) { await user.click(next); return 'next'; }
  return null;
}

async function playToEnd(user) {
  const log = [];
  for (let i = 0; i < 150 && !screen.queryByRole('heading', { name: /final scores/i }); i++) {
    const did = await step(user);
    if (!did) throw new Error(`stuck after ${log.join(',')}`);
    log.push(did);
  }
  expect(screen.getByRole('heading', { name: /final scores/i })).toBeTruthy();
  return log;
}

describe('AniDodge, played locally', { timeout: 60000 }, () => {
  it('passes the device round, rules on unknowns, and knocks out the dodger who reads like the judge', async () => {
    const user = userEvent.setup();
    await start(user, { prompts: 'ladder', lives: 2, seconds: 60 });
    const log = await playToEnd(user);
    // Two rounds: Ayu is caught in each and goes out on the second.
    expect(log.filter((s) => s === 'next')).toHaveLength(2);
    // Three players hand the device round each round.
    expect(log.filter((s) => s === 'begin')).toHaveLength(6);
    expect(log).toContain('accept');
    expect(screen.getByRole('region', { name: /survivor: bo/i })).toBeTruthy();
    expect(errors).not.toHaveBeenCalled();
  }, 30000);

  it('lets the judge pick each prompt', async () => {
    const user = userEvent.setup();
    await start(user, { prompts: 'pick', lives: 1, seconds: 60 });
    const log = await playToEnd(user);
    expect(log).toContain('pick');
    expect(errors).not.toHaveBeenCalled();
  }, 30000);

  it('lets the judge write each prompt', async () => {
    const user = userEvent.setup();
    await start(user, { prompts: 'write', lives: 1, seconds: 60 });
    const log = await playToEnd(user);
    expect(log).toContain('write');
    expect(errors).not.toHaveBeenCalled();
  }, 30000);
});
