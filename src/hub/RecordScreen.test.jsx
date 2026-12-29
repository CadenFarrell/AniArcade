// @vitest-environment jsdom
//
// The full play record: the screen itself over a seeded history, and the two
// ways into it from the hub — the top bar's trophy (the main profile) and a row of
// the profile picker (anyone on this device), each with its own way back.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HubScreen from './HubScreen';
import RecordScreen from './RecordScreen';
import { games } from './registry';
import { HUB_VIEWS } from './onDemand';
import { HISTORY_KEY, addEntries, entriesForGame } from '../shared/utils/history';
import { makeProfile, renderArcade, seedProfiles } from '../shared/testing/arcade';

vi.mock('../shared/services/firebase', () => ({
  firebaseEnabled: false,
  getFirebaseAuth: () => { throw new Error('firebase touched'); },
  getFirebaseDb: () => { throw new Error('firebase touched'); },
  ensureSignedIn: () => { throw new Error('firebase touched'); },
}));

const T0 = 1_800_000_000_000;
const HOUR = 3_600_000;
const caden = makeProfile('Caden');
const ayu = makeProfile('Ayu');
const table = [{ id: 'caden', name: 'Caden' }, { id: 'ayu', name: 'Ayu' }];

// `n` quiz games at Caden and Ayu's table, Caden winning the first `wins`,
// recorded for both the way a local results screen does.
function seedGames(n, wins) {
  let h = {};
  for (let i = 0; i < n; i++) {
    const winner = i < wins ? 'caden' : 'ayu';
    const loser = winner === 'caden' ? 'ayu' : 'caden';
    h = addEntries(h, entriesForGame({
      game: 'aniquiz', table, winnerIds: [winner],
      places: { [winner]: 1, [loser]: 2 }, scores: { [winner]: 10 + i, [loser]: i },
      forIds: ['caden', 'ayu'], at: T0 + i * HOUR,
    }));
  }
  localStorage.setItem(HISTORY_KEY, JSON.stringify(h));
}

const afterWipe = () => waitFor(() => expect(document.querySelector('[data-wipe]')).toBeNull());

// The profile picker loads on demand (onDemand.js), and its first import under
// vitest transforms ListImport and everything behind it, which can outlast
// findBy's one-second wait on a cold run: "Ayu's record" timed out twice on
// 2026-12-10 and then passed in the full suite. Preloaded here as
// HubScreen.test.jsx does, so the tests time the hub, not the compiler.
beforeAll(() => Promise.all(HUB_VIEWS.map((v) => v.preload())), 60_000);

// The record keeps every tab mounted, ~190 buttons on ~1,900 nodes, so one
// whole-page byRole for a button takes up to a second where the same search
// inside its card takes 2ms (measured 2026-12-22). "The log a page at a time"
// ran 2s alone and past the default 5s in a full run on a busy laptop. So
// search inside the card, and the longer limit is room for the load, since the
// tests that mount the whole hub have no card to search inside.
vi.setConfig({ testTimeout: 20_000 });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => cleanup());

describe('RecordScreen', () => {
  it('shows totals, the game, head-to-head and the log', () => {
    seedProfiles([caden, ayu]);
    seedGames(5, 3);
    renderArcade(<RecordScreen profile={caden} games={games} onBack={() => {}} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Caden' })).toBeTruthy();
    expect(document.querySelector('header').textContent).toMatch(/5 games, 3 wins \(60%\)/);
    expect(screen.getByRole('heading', { name: 'AniQuiz' })).toBeTruthy();
    expect(screen.getByText('3 of 5')).toBeTruthy();
    // Places 1, 1, 1, 2, 2: an average, since a best place sticks at 1st.
    expect(screen.getByText('Avg place').nextSibling.textContent).toBe('1.4');
    expect(screen.getByText('You 3, Ayu 2')).toBeTruthy();
    expect(screen.getByText(/5 games together/i)).toBeTruthy();
    // Caden won the first three, then lost two: the best run is three.
    expect(screen.getByText(/best streak/i).textContent).toMatch(/3 wins/);
  });

  it('shows the log a page at a time', async () => {
    const user = userEvent.setup();
    seedProfiles([caden, ayu]);
    seedGames(25, 25);
    renderArcade(<RecordScreen profile={caden} games={games} onBack={() => {}} />);
    const card = within(screen.getByText('Every game').closest('.card-pop'));
    const log = () => card.getAllByRole('listitem');
    await user.click(screen.getByRole('tab', { name: 'History' }));

    expect(log()).toHaveLength(20);
    await user.click(card.getByRole('button', { name: /show more/i }));
    expect(log()).toHaveLength(25);
    expect(card.queryByRole('button', { name: /show more/i })).toBeNull();
  });

  it('says so when a profile has no games', () => {
    seedProfiles([caden]);
    renderArcade(<RecordScreen profile={caden} games={games} onBack={() => {}} />);
    expect(within(screen.getByRole('tabpanel')).getByText(/no games yet/i)).toBeTruthy();
  });
});

describe('the ways in', () => {
  it("opens the main profile from the bar's trophy, and goes back to the hub", async () => {
    const user = userEvent.setup();
    seedProfiles([caden, ayu]);
    seedGames(2, 1);
    renderArcade(<HubScreen />);
    await afterWipe();

    // The record is not on the menu page any more — the board is games only.
    expect(screen.queryByRole('heading', { name: /your record/i })).toBeNull();
    await user.click(await screen.findByRole('button', { name: 'Your record' }));
    // The first record of the run renders in ~1.07s on a laptop (measured 2026-12-27),
    // just past findBy's default second.
    expect(await screen.findByRole('heading', { level: 1, name: 'Caden' }, { timeout: 5000 })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '← Hub' }));
    expect(await screen.findByRole('button', { name: 'Your record' })).toBeTruthy();
  });

  it('has no trophy without a main profile — there is nobody whose record it would be', () => {
    renderArcade(<HubScreen />);
    expect(screen.queryByRole('button', { name: 'Your record' })).toBeNull();
  });

  it("opens a friend's record from the profile picker, and goes back to the picker", async () => {
    const user = userEvent.setup();
    seedProfiles([caden, ayu]);
    seedGames(2, 1);
    renderArcade(<HubScreen />);
    await afterWipe();

    await user.click(screen.getByRole('button', { name: /^profile: caden/i }));
    await user.click(await screen.findByRole('button', { name: "Ayu's record" }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Ayu' })).toBeTruthy();
    expect(screen.getByText('You 1, Caden 1')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: '← Profiles' }));
    expect(await screen.findByRole('button', { name: "Ayu's record" })).toBeTruthy();
  });
});

describe('RecordScreen achievements', () => {
  it('backfills milestones from history and lists every award title, locked or not', () => {
    seedProfiles([caden, ayu]);
    seedGames(5, 3);
    localStorage.setItem('aniarcade_achievements', JSON.stringify({
      caden: { name: 'Caden', stats: { played: 250, won: 60 }, awards: { 'Lucky shot': 7 }, unlocked: { 'played-1': T0 } },
    }));
    renderArcade(<RecordScreen profile={caden} games={games} onBack={() => {}} />);

    // Lifetime totals win over history's capped count.
    expect(document.querySelector('header').textContent).toMatch(/250 games, 60 wins \(24%\)/);
    fireEvent.click(screen.getByRole('tab', { name: 'Achievements' }));
    const ach = screen.getByRole('heading', { name: 'Achievements' }).closest('.card-pop');
    expect(within(ach).getByText('First game').closest('li').textContent).toMatch(/Unlocked/);
    expect(within(ach).getByText('Legend').closest('li').textContent).toMatch(/Locked\. Win 100 games60 \/ 100/);
    fireEvent.click(screen.getByRole('tab', { name: 'Awards' }));
    const col = screen.getByRole('heading', { name: 'Award collection' }).closest('.card-pop');
    expect(within(col).getByText('Lucky shot').closest('li').textContent).toMatch(/×7/);
    expect(within(col).getByText('Rage quit').closest('li').textContent).toMatch(/not yet/);
    // Each game's titles are folded behind its bar, which carries the count:
    // open, fourteen games were most of the page on a phone.
    const bar = within(col).getByRole('button', { name: /AniGuess.*1 of 10 awards collected/ });
    expect(bar.getAttribute('aria-expanded')).toBe('false');
    expect(within(col).getByText('Lucky shot').closest('[hidden]')).toBeTruthy();
    fireEvent.click(bar);
    expect(bar.getAttribute('aria-expanded')).toBe('true');
    expect(within(col).getByText('Lucky shot').closest('[hidden]')).toBeNull();
  });

  it('shows the goals even before a first game', () => {
    seedProfiles([caden]);
    renderArcade(<RecordScreen profile={caden} games={games} onBack={() => {}} />);
    expect(within(screen.getByRole('tabpanel')).getByText('No games yet. Finish one and it shows up here.')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Achievements' }));
    expect(screen.getByRole('heading', { name: 'Achievements' }).closest('.card-pop').textContent).toMatch(/0 of \d+ unlocked/);
  });
});

describe('RecordScreen tabs', () => {
  it('opens on the overview, and the arrow keys move between tabs', async () => {
    const user = userEvent.setup();
    seedProfiles([caden, ayu]);
    seedGames(3, 2);
    renderArcade(<RecordScreen profile={caden} games={games} onBack={() => {}} />);

    const tab = (name) => screen.getByRole('tab', { name });
    expect(tab('Overview').getAttribute('aria-selected')).toBe('true');
    // One panel showing at a time; the rest are hidden but kept.
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1);
    expect(screen.getByText('You 2, Ayu 1')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Award collection' })).toBeNull();

    tab('Overview').focus();
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(tab('Achievements'));
    expect(tab('Achievements').getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('heading', { name: 'Achievements' })).toBeTruthy();
    await user.keyboard('{End}');
    expect(tab('History').getAttribute('aria-selected')).toBe('true');
    await user.keyboard('{ArrowRight}');
    expect(tab('Overview').getAttribute('aria-selected')).toBe('true');
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('heading', { name: 'Every game' })).toBeTruthy();
  });

  it.each([[12.86012, '12.9'], [1.98, '2'], [41, '41']])('prints a top score of %s as %s', (score, shown) => {
    seedProfiles([caden, ayu]);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(addEntries({}, entriesForGame({
      game: 'aniframe', table, winnerIds: ['caden'],
      places: { caden: 1, ayu: 2 }, scores: { caden: score, ayu: 0 }, forIds: ['caden'], at: T0,
    }))));
    renderArcade(<RecordScreen profile={caden} games={games} onBack={() => {}} />);
    expect(screen.getByText('Top score').nextSibling.textContent).toBe(shown);
    expect(screen.getByText('Avg place').nextSibling.textContent).toBe('1');
  });

  it('folds a ladder into one row that says what is next', async () => {
    const user = userEvent.setup();
    seedProfiles([caden, ayu]);
    seedGames(12, 2);
    renderArcade(<RecordScreen profile={caden} games={games} onBack={() => {}} />);
    await user.click(screen.getByRole('tab', { name: 'Achievements' }));

    // Twelve games backfilled: First game and Ten down unlocked, Game night next.
    const row = screen.getByRole('button', { name: /Games played.*2 of 5 steps unlocked/ });
    expect(row.textContent).toMatch(/Next: Finish 50 games12 \/ 50/);
    expect(row.textContent).not.toMatch(/Game night/);
    expect(row.getAttribute('aria-expanded')).toBe('false');
    await user.click(row);
    const steps = document.getElementById(row.getAttribute('aria-controls'));
    expect(steps.hidden).toBe(false);
    expect(within(steps).getByText('Ten down').closest('li').textContent).toMatch(/Unlocked/);
    expect(within(steps).getByText('Game night')).toBeTruthy();
    expect(within(steps).getByText('Arcade fixture').closest('li').textContent).toMatch(/12 \/ 250/);
  });

  it('says what an award takes when its chip is tapped, locked or not', async () => {
    const user = userEvent.setup();
    seedProfiles([caden]);
    localStorage.setItem('aniarcade_achievements', JSON.stringify({
      caden: { name: 'Caden', stats: { played: 1 }, awards: { 'Lucky shot': 2 }, unlocked: {} },
    }));
    renderArcade(<RecordScreen profile={caden} games={games} onBack={() => {}} />);
    await user.click(screen.getByRole('tab', { name: 'Awards' }));
    const col = within(screen.getByText('Award collection').closest('.card-pop'));
    const bar = col.getByRole('button', { name: /AniGuess.*awards collected/ });
    await user.click(bar);

    const fold = within(document.getElementById(bar.getAttribute('aria-controls')));
    expect(fold.getByText('Hall of fame')).toBeTruthy();
    expect(fold.getByText('Hall of shame')).toBeTruthy();
    const lucky = fold.getByRole('button', { name: /Lucky shot/ });
    await user.click(lucky);
    expect(lucky.getAttribute('aria-expanded')).toBe('true');
    const panel = document.getElementById(lucky.getAttribute('aria-controls'));
    expect(panel.textContent).toMatch(/Lucky shot: Guess who you are after two questions or fewer/);
    expect(panel.textContent).toMatch(/Earned ×2/);

    await user.click(fold.getByRole('button', { name: /Rage quit/ }));
    expect(lucky.getAttribute('aria-expanded')).toBe('false');
    expect(panel.textContent).toMatch(/Rage quit: Give up on your character the most/);
    expect(panel.textContent).toMatch(/Not earned yet/);
    // Tapping it again closes it.
    await user.click(fold.getByRole('button', { name: /Rage quit/ }));
    expect(panel.hidden).toBe(true);
  });
});
