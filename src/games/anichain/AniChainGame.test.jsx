// @vitest-environment jsdom
//
// Whole local games through the real screens, one per table shape: the
// givers' handoff and card (with a skip), words counted, a guesser credited,
// a banned word, running out of words, and on to "Final Scores". The rules
// tests prove the scoring; these prove a couch gets from Start to the results
// in every shape without a screen dead-ending.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFile } from 'node:fs/promises';
import { CALL_MS } from '../../shared/utils/matchOpening';
import AniChainGame from './AniChainGame';
import { renderArcade, seedProfiles } from '../../shared/testing/arcade';
import { profileIdFromName } from '../../shared/utils/profileStats';

vi.mock('../../shared/services/firebase', () => ({
  firebaseEnabled: false,
  getFirebaseAuth: () => { throw new Error('firebase touched in a local-only test'); },
  getFirebaseDb: () => { throw new Error('firebase touched in a local-only test'); },
  ensureSignedIn: () => { throw new Error('firebase touched in a local-only test'); },
}));

// Six shows of four main characters each: plenty to deal, nothing from a pack.
function listFor() {
  return Array.from({ length: 6 }, (_, i) => ({
    id: `s${i}`,
    title: `Show ${i}`,
    characters: Array.from({ length: 4 }, (__, j) => ({
      id: `c${i}-${j}`, name: `Hero ${i} ${j}`, role: 'Main', gender: 'Male', genres: ['Action'],
    })),
  }));
}
const makeTable = (names) => names.map((n) => ({ id: profileIdFromName(n), name: n, animeList: listFor() }));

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
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function start(user, names, prefs) {
  seedProfiles(makeTable(names));
  localStorage.setItem('aniarcade_game_prefs', JSON.stringify({ anichain: prefs }));
  // Seat exactly this table next time the setup opens (useAutoSeat).
  localStorage.setItem('aniarcade_last_tables', JSON.stringify({ anichain: names.map(profileIdFromName) }));
  renderArcade(<AniChainGame onExit={() => {}} />);
  await user.click(screen.getByRole('button', { name: /play on this device/i }));
  for (const name of names) {
    if (!screen.queryByRole('button', { name: new RegExp(`remove ${name}`, 'i') })) {
      await user.click(screen.getByRole('button', { name: /add player/i }));
      await user.click(screen.getByRole('button', { name: new RegExp(`add ${name} to this game`, 'i') }));
    }
  }
  const go = screen.getByRole('button', { name: /start game/i });
  await waitFor(() => expect(go.disabled).toBe(false));
  await user.click(go);
}

const button = (name) => screen.queryByRole('button', { name });

// One turn, played as `how`: 'got' (a word, then a guesser), 'banned', or 'out'.
async function playTurn(user, how) {
  await user.click(await screen.findByRole('button', { name: /show us$/i }));
  expect(screen.getByRole('heading', { name: 'Your Character' })).toBeTruthy();
  await user.click(button('Hide it'));
  if (how === 'banned') {
    await user.click(button('Banned word'));
  } else if (how === 'out') {
    while (button('Next word')) await user.click(button('Next word'));
    await user.click(button('Out of words'));
  } else {
    await user.click(button('Next word'));
    await user.click(button('Next word'));
    await user.click(button('Got it'));
    await user.click(screen.getAllByRole('button', { name: / got it$/i })[0]);
  }
  expect(screen.getByRole('heading', { level: 2, name: { got: 'Got It!', banned: 'Banned Word', out: 'Out of Words' }[how] })).toBeTruthy();
  // The character is revealed on the spot locally.
  expect(screen.getByText('It was')).toBeTruthy();
}

// The Teams card on the final screen agrees with the splash: the winning
// team's total is the splash's points, and the card holds both teams'.
// Read from CountUp's screen-reader copy, which is final from the first
// render (the visible copy counts up from 0, which a screenshot can catch).
function expectTeamTotals() {
  const splash = Number(screen.getByText(/^\d+ pts$/).textContent.match(/\d+/)[0]);
  const card = screen.getByText('Teams').closest('.card-pop');
  const totals = [...card.querySelectorAll('.sr-only')].map((el) => Number(el.textContent)).filter(Number.isFinite);
  expect(totals).toHaveLength(2);
  expect(Math.max(...totals)).toBe(splash);
  expect(splash).toBeGreaterThan(0);
}

async function nextOrResults(user) {
  const next = button(/^(next round|next turn|see results)$/i);
  await user.click(next);
}

// Whole games through the real screens run 3-7s each — past vitest's 5s
// default on a busy machine (and AniDraft's one-round game on a quiet one).
// AniTurfGame.test.jsx's allowance.
describe('AniChain, one device', { timeout: 60000 }, () => {
  it('plays a pair game from Start to the final scores', async () => {
    const user = userEvent.setup();
    await start(user, ['Ann', 'Ben', 'Cal'], { shape: 'pair', cap: 6, rounds: 4, pool: 'main' });

    // A skip first: straight to a new card, no second handoff.
    await user.click(await screen.findByRole('button', { name: /show us$/i }));
    await user.click(button(/don.t know them/i));
    expect(screen.getByRole('heading', { name: 'Your Character' })).toBeTruthy();
    await user.click(button('Hide it'));
    await user.click(button('Next word'));
    await user.click(button('Got it'));
    await user.click(screen.getAllByRole('button', { name: / got it$/i })[0]);
    expect(screen.getByText(/Passed on first/)).toBeTruthy();
    await nextOrResults(user);

    for (const how of ['banned', 'out', 'got']) {
      await playTurn(user, how);
      await nextOrResults(user);
    }
    expect(await screen.findByRole('heading', { name: 'Final Scores' })).toBeTruthy();
    expect(screen.getByText('Every turn')).toBeTruthy();
    expect(errors).not.toHaveBeenCalled();
  });

  it('plays rival givers, crediting only the word’s own team', async () => {
    const user = userEvent.setup();
    await start(user, ['Ann', 'Ben', 'Cal', 'Dee'], { shape: 'rivals', cap: 6, rounds: 4, pool: 'main' });
    await user.click(await screen.findByRole('button', { name: /show us$/i }));
    await user.click(button('Hide it'));
    await user.click(button('Next word'));
    expect(screen.getByText(/word is for Red only/)).toBeTruthy();
    await user.click(button('Got it'));
    // Red's word: one Red guesser to credit.
    expect(screen.getAllByRole('button', { name: / got it$/i })).toHaveLength(1);
    await user.click(screen.getAllByRole('button', { name: / got it$/i })[0]);
    await nextOrResults(user);
    for (let i = 0; i < 3; i++) {
      await playTurn(user, 'got');
      await nextOrResults(user);
    }
    expect(await screen.findByRole('heading', { name: 'Final Scores' })).toBeTruthy();
    expectTeamTotals();
    expect(errors).not.toHaveBeenCalled();
  });

  it('plays team pairs, two turns a round', async () => {
    const user = userEvent.setup();
    await start(user, ['Ann', 'Ben', 'Cal', 'Dee', 'Eve', 'Fox'], { shape: 'teams', cap: 6, rounds: 4, pool: 'main' });
    for (let i = 0; i < 8; i++) {
      await playTurn(user, i % 3 === 0 ? 'out' : 'got');
      if (i === 0) expect(button('Next turn')).toBeTruthy();
      await nextOrResults(user);
    }
    expect(await screen.findByRole('heading', { name: 'Final Scores' })).toBeTruthy();
    expectTeamTotals();
    expect(errors).not.toHaveBeenCalled();
  });

  // Typed words on one device: the givers type into the online game's word
  // bar, a banned word is refused with its reason before anything is added,
  // the sentence builds up on screen, and the reveal reads it back.
  it('plays a typed turn, refusing a banned word as it is typed', async () => {
    const user = userEvent.setup();
    await start(user, ['Ann', 'Ben', 'Cal'], { shape: 'pair', cap: 6, rounds: 4, pool: 'main', words: 'typed' });
    await user.click(await screen.findByRole('button', { name: /show us$/i }));
    await user.click(button('Hide it'));
    // Typed words are checked, so nobody calls a slip.
    expect(button('Banned word')).toBeNull();
    expect(button('Next word')).toBeNull();
    const first = screen.getByRole('heading', { level: 2, name: /'s Word$/ }).textContent;

    // Every character in the fixture is a "Hero".
    await user.type(screen.getByRole('textbox', { name: 'Your word' }), 'Heroic');
    expect(screen.getByText('“Heroic” is part of the name.')).toBeTruthy();
    expect(button('Add word').disabled).toBe(true);
    await user.clear(screen.getByRole('textbox', { name: 'Your word' }));
    await user.type(screen.getByRole('textbox', { name: 'Your word' }), 'ninja');
    await user.click(button('Add word'));

    expect(screen.getByText('ninja')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: /'s Word$/ }).textContent).not.toBe(first);
    expect(screen.getByRole('textbox', { name: 'Your word' }).value).toBe('');
    await user.type(screen.getByRole('textbox', { name: 'Your word' }), 'ramen{Enter}');
    expect(screen.getByText('ramen')).toBeTruthy();

    await user.click(button('Got it'));
    await user.click(screen.getAllByRole('button', { name: / got it$/i })[0]);
    expect(screen.getByRole('heading', { level: 2, name: 'Got It!' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'The sentence' })).toBeTruthy();
    expect(screen.getByText('ninja ramen')).toBeTruthy();
    expect(errors).not.toHaveBeenCalled();
  });

  // The word clock: a word not said in time is lost (counted, the turn passes
  // on), and the clock is off screen while the table settles "Who got it?". Fake
  // timers that still run in real time, so the pack load and waitFor work.
  it('loses a word to the word clock, and holds it while the table picks who got it', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    await start(user, ['Ann', 'Ben', 'Cal'], { shape: 'pair', cap: 6, rounds: 4, pool: 'main', wordClock: 10 });
    await user.click(await screen.findByRole('button', { name: /show us$/i }));
    await user.click(button('Hide it'));
    const first = screen.getByRole('heading', { level: 2, name: /'s Word$/ }).textContent;
    expect(screen.getByRole('progressbar', { name: 'Time for the word' })).toBeTruthy();

    // This fast the title card is still up, and the first clock starts as it goes (matchOpening.js).
    await act(async () => { vi.advanceTimersByTime(10_500 + CALL_MS); });
    expect(screen.getByText(/0 words said, 1 lost/i)).toBeTruthy();
    expect(screen.getByText(/Time ran out. \w+’s word is lost/)).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: /'s Word$/ }).textContent).not.toBe(first);
    // Nothing was said, so nobody has a guess to credit.
    expect(button('Got it')).toBeNull();

    await user.click(button('Next word'));
    await user.click(button('Got it'));
    await act(async () => { vi.advanceTimersByTime(30_000); });
    expect(screen.getByText(/1 word said, 1 lost/i)).toBeTruthy();
    await user.click(screen.getAllByRole('button', { name: / got it$/i })[0]);
    expect(screen.getByRole('heading', { level: 2, name: 'Got It!' })).toBeTruthy();
    expect(screen.getByText('1 word lost to the clock.')).toBeTruthy();
    expect(errors).not.toHaveBeenCalled();
  });
});
