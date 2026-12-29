// @vitest-environment jsdom
//
// Whole local games through the real screens: a role reshuffle, every pick of
// a snake draft (card, then "Draft as <role>"), each voter's handoff and
// ballot — with their own team missing from it — the role-by-role reveal, and
// on to "Final Scores". The rules tests prove the scoring; these prove a couch
// gets from Start to the results without a screen dead-ending.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AniDraftGame from './AniDraftGame';
import { renderArcade, seedProfiles } from '../../shared/testing/arcade';
import { profileIdFromName } from '../../shared/utils/profileStats';

vi.mock('../../shared/services/firebase', () => ({
  firebaseEnabled: false,
  getFirebaseAuth: () => { throw new Error('firebase touched in a local-only test'); },
  getFirebaseDb: () => { throw new Error('firebase touched in a local-only test'); },
  ensureSignedIn: () => { throw new Error('firebase touched in a local-only test'); },
}));

// Each player's own five shows of six main characters, plus one show the whole
// table shares: plenty for three boards, and a few names everyone knows.
function listFor(name) {
  const own = Array.from({ length: 5 }, (_, i) => ({
    id: `${name}-s${i}`,
    title: `${name} Show ${i}`,
    characters: Array.from({ length: 6 }, (__, j) => ({
      id: `${name}-c${i}-${j}`, name: `${name} Hero ${i} ${j}`, role: 'Main', gender: 'Male', genres: ['Action'],
    })),
  }));
  const shared = {
    id: 'shared', title: 'Shared Show',
    characters: ['Common One', 'Common Two'].map((n) => ({ id: n, name: n, role: 'Main', gender: 'Female', genres: ['Drama'] })),
  };
  return [...own, shared];
}
const makeTable = (names) => names.map((n) => ({ id: profileIdFromName(n), name: n, animeList: listFor(n) }));

let errors;
beforeEach(() => {
  localStorage.clear();
  // Local play fetches nothing it does not own; this game not even the pack.
  vi.stubGlobal('fetch', vi.fn(async (url) => { throw new Error(`unexpected fetch: ${url}`); }));
  errors = vi.spyOn(console, 'error');
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function start(user, names, prefs) {
  seedProfiles(makeTable(names));
  localStorage.setItem('aniarcade_game_prefs', JSON.stringify({ anidraft: prefs }));
  // Seat exactly this table next time the setup opens (useAutoSeat).
  localStorage.setItem('aniarcade_last_tables', JSON.stringify({ anidraft: names.map(profileIdFromName) }));
  renderArcade(<AniDraftGame onExit={() => {}} />);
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

// Every pick of the round: a free card off the board, into a role. Returns
// what was taken, by its button name. `why` is typed with the first pick.
async function draftRound(user, n, { why = null } = {}) {
  const taken = [];
  for (let i = 0; i < n * 5; i++) {
    expect(screen.getByRole('heading', { level: 2, name: /'s Pick$/ })).toBeTruthy();
    const free = screen.getAllByRole('button', { name: /^Take / });
    const card = free[i % free.length];
    taken.push(card.getAttribute('aria-label'));
    await user.click(card);
    // The box is there for every pick, and starts empty each time.
    const box = screen.getByRole('textbox', { name: /why them/i });
    expect(box.value).toBe('');
    if (why && i === 0) await user.type(box, why);
    const roles = screen.getAllByRole('button', { name: /^Draft as / });
    await user.click(roles[roles.length - 1]);
  }
  return taken;
}

// Each voter in turn: the handoff, then one choice per role, then cast.
// `why` is a reason the FIRST seat typed: every other voter sees it, as the
// description of that pick's radio.
async function voteRound(user, names, { why = null } = {}) {
  for (const name of names) {
    await user.click(screen.getByRole('button', { name: `I'm ${name} — vote` }));
    expect(screen.getByRole('heading', { level: 2, name: `${name}'s Vote` })).toBeTruthy();
    if (why) {
      const shown = screen.queryByText(`“${why}”`);
      if (name === names[0]) expect(shown).toBeNull();
      else expect(screen.getAllByRole('radio').some((r) => r.getAttribute('aria-describedby') === shown.id)).toBe(true);
    }
    const cast = screen.getByRole('button', { name: 'Cast votes' });
    expect(cast.disabled).toBe(true);
    for (const group of screen.getAllByRole('radiogroup')) {
      // Your own team is not on your ballot: one option per OTHER team.
      const options = within(group).getAllByRole('radio');
      expect(options).toHaveLength(names.length - 1);
      await user.click(options[0]);
    }
    await user.click(cast);
  }
}

async function revealRound(user) {
  expect(screen.getByRole('heading', { level: 2, name: 'Votes Are In' })).toBeTruthy();
  for (let i = 0; i < 5; i++) await user.click(screen.getByRole('button', { name: 'Next role' }));
  expect(screen.queryByRole('button', { name: 'Next role' })).toBeNull();
}

// Whole games through the real screens run 3-7s each — past vitest's 5s
// default on a busy machine (and AniDraft's one-round game on a quiet one).
// AniTurfGame.test.jsx's allowance.
describe('AniDraft, one device', { timeout: 60000 }, () => {
  it('plays a one-round game from Start to the final scores', async () => {
    const user = userEvent.setup();
    const names = ['Ann', 'Ben', 'Cal'];
    await start(user, names, { rounds: '1', pool: 'main', pickClock: 0 });

    // The roles can be reshuffled until the first pick, and not after.
    await user.click(screen.getByRole('button', { name: 'Shuffle roles' }));
    const why = 'Always late, always right';
    await draftRound(user, names.length, { why });
    expect(screen.queryByRole('button', { name: 'Shuffle roles' })).toBeNull();

    await voteRound(user, names, { why });
    await revealRound(user);
    expect(screen.getByText(`“${why}”`)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'See results' }));
    expect(await screen.findByRole('heading', { name: 'Final Scores' })).toBeTruthy();
    expect(screen.getByText('Round 1')).toBeTruthy();
    expect(errors).not.toHaveBeenCalled();
  });

  it('plays three rounds, each with a fresh board', async () => {
    const user = userEvent.setup();
    const names = ['Ann', 'Ben', 'Cal'];
    await start(user, names, { rounds: '3', pool: 'main', pickClock: 0 });
    const seen = new Set();
    for (let r = 0; r < 3; r++) {
      const board = screen.getAllByRole('button', { name: /^Take / }).map((b) => b.getAttribute('aria-label'));
      // Nothing drafted in an earlier round comes back.
      for (const name of board) expect(seen.has(name)).toBe(false);
      for (const name of await draftRound(user, names.length)) seen.add(name);
      await voteRound(user, names);
      await revealRound(user);
      await user.click(screen.getByRole('button', { name: r < 2 ? 'Next round' : 'See results' }));
    }
    expect(await screen.findByRole('heading', { name: 'Final Scores' })).toBeTruthy();
    expect(screen.getByText('Round 3')).toBeTruthy();
    expect(errors).not.toHaveBeenCalled();
  }, 60_000);

  // Written roles: "Only mine" holds Start until five are written, then deals
  // nothing else — on the team sheet, on the draft's role buttons, through a
  // reshuffle, and on every ballot.
  it('deals only the roles written in setup when the deck is "Only mine"', async () => {
    const user = userEvent.setup();
    const names = ['Ann', 'Ben', 'Cal'];
    const written = ['Karaoke Partner', 'Group Chat Admin', 'Night Owl', 'Plus One', 'Tour Guide', 'Snack Dealer'];
    seedProfiles(makeTable(names));
    localStorage.setItem('aniarcade_game_prefs', JSON.stringify({ anidraft: { rounds: '1', pool: 'main', pickClock: 0, roleDeck: 'mine' } }));
    localStorage.setItem('aniarcade_last_tables', JSON.stringify({ anidraft: names.map(profileIdFromName) }));
    renderArcade(<AniDraftGame onExit={() => {}} />);
    await user.click(screen.getByRole('button', { name: /play on this device/i }));

    const go = await screen.findByRole('button', { name: /start game/i });
    expect(go.disabled).toBe(true);
    expect(screen.getAllByText(/Write at least 5 roles/).length).toBeGreaterThan(0);

    for (const [i, role] of written.entries()) {
      await user.type(screen.getByRole('textbox', { name: 'Role name' }), role);
      // The hint is optional: every other role goes without one.
      if (i % 2 === 0) await user.type(screen.getByRole('textbox', { name: /what it’s for/i }), `Hint ${i}`);
      await user.click(screen.getByRole('button', { name: '+ Add role' }));
    }
    expect(screen.getByRole('button', { name: `Edit “${written[0]}”` })).toBeTruthy();
    await waitFor(() => expect(go.disabled).toBe(false));
    await user.click(go);

    const dealt = () => screen.getAllByRole('button', { name: /^Take / });
    expect(dealt().length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Shuffle roles' }));
    await user.click(dealt()[0]);
    const roleButtons = screen.getAllByRole('button', { name: /^Draft as / }).map((b) => b.getAttribute('aria-label').slice('Draft as '.length));
    expect(roleButtons).toHaveLength(5);
    for (const role of roleButtons) expect(written).toContain(role);
    await user.click(dealt()[0]);
    await draftRound(user, names.length);

    await user.click(screen.getByRole('button', { name: `I'm ${names[0]} — vote` }));
    const groups = screen.getAllByRole('radiogroup').map((g) => g.getAttribute('aria-label'));
    expect(groups).toHaveLength(5);
    for (const role of groups) expect(written).toContain(role);
    expect(errors).not.toHaveBeenCalled();
  });

  // The two settings are separate, so the other three combinations each play a
  // whole round: a board or a dealt card, and a role-by-role vote or one.
  it.each([
    ['build', 'board'], ['build', 'random'], ['roles', 'random'],
  ])('plays %s with characters from %s', async (mode, dealFrom) => {
    const user = userEvent.setup();
    const names = ['Ann', 'Ben', 'Cal'];
    const build = mode === 'build';
    await start(user, names, { rounds: '1', mode, dealFrom, theme: 'fight' });

    if (build) {
      expect(screen.getByText('Who wins the fight?')).toBeTruthy();
      await user.selectOptions(screen.getByRole('combobox', { name: 'Theme' }), 'heist');
      expect(screen.getByText('Who pulls off the heist?')).toBeTruthy();
      await user.click(screen.getByRole('button', { name: 'Shuffle theme' }));
      expect(screen.queryByText('Who pulls off the heist?')).toBeNull();
      await user.selectOptions(screen.getByRole('combobox', { name: 'Theme' }), 'fight');
    }
    for (let i = 0; i < names.length * 5; i++) {
      const cards = screen.queryAllByRole('button', { name: /^Take / });
      if (dealFrom === 'board') await user.click(cards[0]);
      else expect(cards).toHaveLength(0);
      await user.click(screen.getAllByRole('button', { name: build ? /^Use their / : /^Draft as / }).at(-1));
    }
    expect(screen.queryByRole('combobox', { name: 'Theme' })).toBeNull();

    if (build) {
      for (const name of names) {
        await user.click(screen.getByRole('button', { name: `I'm ${name} — vote` }));
        expect(screen.queryByRole('radio', { name: `${name}’s build` })).toBeNull();
        const cast = screen.getByRole('button', { name: 'Cast vote' });
        expect(cast.disabled).toBe(true);
        expect(screen.getAllByRole('radio')).toHaveLength(names.length - 1);
        await user.click(screen.getAllByRole('radio')[0]);
        await user.click(cast);
      }
      await user.click(screen.getByRole('button', { name: 'Show the votes' }));
    } else {
      await voteRound(user, names);
      await revealRound(user);
    }
    await user.click(screen.getByRole('button', { name: 'See results' }));
    expect(await screen.findByRole('heading', { name: 'Final Scores' })).toBeTruthy();
    expect(errors).not.toHaveBeenCalled();
  });
});
