// @vitest-environment jsdom
//
// Whole local games through the real screens: four players split into teams,
// clues given behind handoffs, characters guessed, through to the results — and
// a second game with the crown moved on. The rules tests prove a guess resolves
// correctly; this proves a couch can get from Start to "Final Board" without a
// screen dead-ending.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AniTurfGame from './AniTurfGame';
import { makeProfile, renderArcade, seedProfiles } from '../../shared/testing/arcade';

vi.mock('../../shared/services/firebase', () => ({
  firebaseEnabled: false,
  getFirebaseAuth: () => { throw new Error('firebase touched in a local-only test'); },
  getFirebaseDb: () => { throw new Error('firebase touched in a local-only test'); },
  ensureSignedIn: () => { throw new Error('firebase touched in a local-only test'); },
}));

const NAMES = ['Caden', 'Ayu', 'Ben', 'Dee'];
let errors;

beforeEach(() => {
  localStorage.clear();
  // Every makeProfile holds the same 28 characters, so four of them deal a board.
  seedProfiles(NAMES.map((n) => makeProfile(n)));
  errors = vi.spyOn(console, 'error');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function seedPrefs(prefs) {
  localStorage.setItem('aniarcade_game_prefs', JSON.stringify({ aniturf: prefs }));
}

async function seatTable(user) {
  renderArcade(<AniTurfGame onExit={() => {}} />);
  await user.click(screen.getByRole('button', { name: /play on this device/i }));
  for (const name of NAMES.slice(1)) {
    if (!screen.queryByRole('button', { name: new RegExp(`add ${name} to this game`, 'i') })) {
      await user.click(screen.getByRole('button', { name: /add player/i }));
    }
    await user.click(screen.getByRole('button', { name: new RegExp(`add ${name} to this game`, 'i') }));
  }
  const close = screen.queryByRole('button', { name: /^close$/i });
  if (close) await user.click(close);
}

// Whatever the screen asks for, the cheapest answer. Returns what it did.
let clueNo = 0;
async function step(user) {
  const q = (role, name) => screen.queryByRole(role, { name });
  const show = q('button', /show me$/i);
  if (show) { await user.click(show); return 'handoff'; }
  const clue = q('textbox', /^clue$/i);
  if (clue) {
    clueNo += 1;
    await user.clear(clue);
    await user.type(clue, `zeta${clueNo}`);
    await user.click(screen.getByRole('button', { name: /give the clue/i }));
    return 'clue';
  }
  const picks = screen.queryAllByRole('button', { name: /^Pick / });
  if (picks.length) {
    await user.click(picks[0]);
    await user.click(screen.getByRole('button', { name: /^Guess / }));
    return 'guess';
  }
  const end = q('button', /^end turn$/i);
  if (end && !end.disabled) { await user.click(end); return 'stop'; }
  const results = q('button', /^see results$/i);
  if (results) { await user.click(results); return 'over'; }
  return null;
}

async function playToResults(user) {
  const seen = [];
  for (let i = 0; i < 600; i++) {
    if (screen.queryByRole('heading', { level: 1, name: /final board/i })) return seen;
    const did = await step(user);
    if (!did) throw new Error(`stuck after ${seen.slice(-6).join(', ')}:\n${document.body.textContent.slice(0, 600)}`);
    seen.push(did);
  }
  throw new Error('game never ended');
}

// A whole game is a few hundred presses through jsdom; five seconds is not enough.
describe('AniTurf, played locally', { timeout: 60000 }, () => {
  it('splits the table evenly into teams and needs four players', async () => {
    const user = userEvent.setup();
    renderArcade(<AniTurfGame onExit={() => {}} />);
    await user.click(screen.getByRole('button', { name: /play on this device/i }));
    // The four profiles on this device are seated already (shared/utils/autoSeat.js).
    // Each seat's face opens its options (PlayerSlots), Remove among them.
    expect(screen.getAllByRole('button', { name: /^options for /i })).toHaveLength(4);
    await user.click(screen.getByRole('button', { name: /^options for dee$/i }));
    await user.click(screen.getByRole('button', { name: /^remove dee$/i }));
    expect(screen.getByRole('button', { name: /start game/i }).disabled).toBe(true);
    expect(screen.getByText(/needs 4 players/i)).toBeTruthy();
  });

  it('plays a whole game, then a second with the crown moved on', async () => {
    seedPrefs({ sharedOnly: false, toFind: 5, rivals: 2 });
    const user = userEvent.setup();
    await seatTable(user);
    // Seats alternate, so Caden and Ben are Red, Ayu and Dee Blue; the first
    // seat of each is its clue-giver.
    expect(screen.getByRole('button', { name: /make caden clue-giver/i }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: /make ayu clue-giver/i }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: /move ben to blue/i })).toBeTruthy();
    const start = screen.getByRole('button', { name: /start game/i });
    await waitFor(() => expect(start.disabled).toBe(false));
    await user.click(start);

    const seen = await playToResults(user);
    // Every clue came from behind a handoff.
    expect(seen.filter((s) => s === 'handoff')).toHaveLength(seen.filter((s) => s === 'clue').length);
    expect(seen).toContain('guess');
    expect(screen.getByRole('region', { name: /^winner:/i })).toBeTruthy();
    // The final board says whose everybody was.
    const squares = screen.getAllByRole('img').map((el) => el.getAttribute('aria-label') ?? '');
    expect(squares.filter((l) => /, (Red|Blue).s$/.test(l))).toHaveLength(9);
    expect(squares.filter((l) => /, rival/.test(l))).toHaveLength(2);
    expect(squares.filter((l) => /nobody.s$/.test(l))).toHaveLength(14);

    // Play again: the same teams, the crown on each team's next seat.
    await user.click(screen.getByRole('button', { name: /^play again$/i }));
    const first = await screen.findByRole('button', { name: /show me$/i });
    expect(first.textContent).toMatch(/I'm (Ben|Dee)\. Show me/);
    expect(errors).not.toHaveBeenCalled();
  });

  it('shows the key to the clue-giver only, and refuses a name on the board', async () => {
    seedPrefs({ sharedOnly: false, toFind: 8, rivals: 2 });
    const user = userEvent.setup();
    await seatTable(user);
    await user.click(screen.getByRole('button', { name: /start game/i }));
    await user.click(await screen.findByRole('button', { name: /show me$/i }));
    expect(screen.getByRole('heading', { name: /your clue/i })).toBeTruthy();
    const labels = () => within(screen.getByRole('list', { name: 'Board' })).getAllByRole('img').map((el) => el.getAttribute('aria-label'));
    expect(labels().filter((l) => /, (Red|Blue).s$/.test(l))).toHaveLength(15);
    expect(labels().filter((l) => /, rival$/.test(l))).toHaveLength(2);
    // One that is on it: the deal is random, and any single hero may sit out.
    const onBoard = labels()[0].split(/[ ,]/)[0];
    const clue = screen.getByRole('textbox', { name: /^clue$/i });
    await user.type(clue, onBoard);
    expect(screen.getByText(new RegExp(`part of ${onBoard}`, 'i'))).toBeTruthy();
    expect(screen.getByRole('button', { name: /give the clue/i }).disabled).toBe(true);
    // Given, the key is gone: the guessers see names and nothing else.
    await user.clear(clue);
    await user.type(clue, 'zeta');
    await user.click(screen.getByRole('button', { name: /give the clue/i }));
    expect(screen.getAllByRole('button', { name: /^Pick / })).toHaveLength(25);
    expect(screen.queryByText(/nobody.s/i)).toBe(null);
  });

  it('keeps the teams a table arranged when it goes back to change them', async () => {
    seedPrefs({ sharedOnly: false, toFind: 5, rivals: 2 });
    const user = userEvent.setup();
    await seatTable(user);
    await user.click(screen.getByRole('button', { name: /move ben to blue/i }));
    await user.click(screen.getByRole('button', { name: /move ayu to red/i }));
    await user.click(screen.getByRole('button', { name: /make ben clue-giver/i }));
    await user.click(screen.getByRole('button', { name: /start game/i }));
    await playToResults(user);
    await user.click(screen.getByRole('button', { name: /change teams/i }));
    expect(screen.getByRole('button', { name: /make ben clue-giver/i }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: /move ayu to blue/i })).toBeTruthy();
  });
});
