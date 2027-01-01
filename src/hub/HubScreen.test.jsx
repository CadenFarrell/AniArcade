// @vitest-environment jsdom
//
// The hub itself: the title screen, the board, the rules sheet, feedback and
// auto-seating, through the real screens and on the real panel wipe. That every
// game opens and closes from here is everyGame.test.jsx.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HubScreen from './HubScreen';
import { games } from './registry';
import { AWAY_MS, readTitleSeen } from './titleSeen';
import { makeProfile, renderArcade, seedProfiles } from '../shared/testing/arcade';
import { findHub, findTile, isTile, preloadArcade, serveOnlyOwnFiles, tileFor } from '../shared/testing/hub';

// vitest loads .env.local, and that file points at PRODUCTION Firebase. Forcing
// the unconfigured build is what keeps this suite off the network — and it is
// the build every test here is about: local play must work with no Firebase.
vi.mock('../shared/services/firebase', () => ({
  firebaseEnabled: false,
  getFirebaseAuth: () => { throw new Error('firebase touched in a local-only test'); },
  getFirebaseDb: () => { throw new Error('firebase touched in a local-only test'); },
  ensureSignedIn: () => { throw new Error('firebase touched in a local-only test'); },
}));

beforeAll(preloadArcade, 60_000);

let errors;
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  serveOnlyOwnFiles();
  // ErrorBoundary logs through console.error, as does React for a failed
  // render — collect both so a test can assert the screen was clean.
  errors = [];
  vi.spyOn(console, 'error').mockImplementation((...args) => { errors.push(args); });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('title screen', () => {
  it('greets a fresh tab and opens the hub on Press start', async () => {
    const user = userEvent.setup();
    renderArcade(<HubScreen />, { showTitle: true });
    expect(screen.queryByRole('button', { name: isTile(games[0]) })).toBeNull();

    await user.click(screen.getByRole('button', { name: /press start/i }));
    expect(await findTile(games[0])).toBeTruthy();
    // Remembered for the session, so a refresh mid-game skips it.
    expect(readTitleSeen()).toBe(true);
  });

  // useIdleTitle.js. Only the clock is moved on: the tab coming back into view is what notices.
  const comeBackLater = () => {
    const later = Date.now() + AWAY_MS + 1000;
    vi.spyOn(Date, 'now').mockReturnValue(later);
    fireEvent(document, new Event('visibilitychange'));
  };

  it('is back after half an hour away from the menu', () => {
    seedProfiles([makeProfile('Caden')]);
    renderArcade(<HubScreen />);
    comeBackLater();
    expect(screen.getByRole('button', { name: /press start/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: isTile(games[0]) })).toBeNull();
  });

  it('never covers an open game or a dialog', async () => {
    seedProfiles([makeProfile('Caden')]);
    const user = userEvent.setup();
    renderArcade(<HubScreen />);
    await user.click(screen.getByRole('button', { name: 'Credits' }));
    await screen.findByRole('dialog');
    comeBackLater();
    expect(screen.queryByRole('button', { name: /press start/i })).toBeNull();
    vi.mocked(Date.now).mockRestore();
    await user.keyboard('{Escape}');

    await user.click(tileFor(games[0]));
    await screen.findByRole('button', { name: /play on this device/i });
    comeBackLater();
    expect(screen.queryByRole('button', { name: /press start/i })).toBeNull();
    expect(screen.getByRole('button', { name: /play on this device/i })).toBeTruthy();
  });
});

describe('hub', () => {
  it('renders one tile per registered game', () => {
    renderArcade(<HubScreen />);
    for (const game of games) expect(tileFor(game)).toBeTruthy();
  });

  it('puts the Hub control in the top bar inside a game', async () => {
    const user = userEvent.setup();
    renderArcade(<HubScreen />);
    await user.click(tileFor(games[0]));
    const hub = await screen.findByRole('button', { name: /^hub$/i });
    expect(hub.closest('header')).toBeTruthy();
  });

  it('asks a first-time player to set up a profile', () => {
    renderArcade(<HubScreen />);
    expect(screen.getByText(/no list yet/i)).toBeTruthy();
  });

  it('welcomes a device with no profiles, once', async () => {
    const user = userEvent.setup();
    renderArcade(<HubScreen />);
    // Awaited: the dialog loads on demand, so the first test to show it waits.
    expect(await screen.findByRole('heading', { name: 'Welcome to AniArcade' })).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Not now' }));
    expect(screen.queryByRole('heading', { name: 'Welcome to AniArcade' })).toBeNull();
    cleanup();
    renderArcade(<HubScreen />);
    expect(screen.queryByRole('heading', { name: 'Welcome to AniArcade' })).toBeNull();
    expect(screen.getByText(/no list yet/i)).toBeTruthy();
  });

  it('takes a new player straight to an import that makes their profile', async () => {
    const user = userEvent.setup();
    renderArcade(<HubScreen />);
    await user.click(screen.getByRole('button', { name: 'Add my list' }));
    expect(screen.getByRole('heading', { name: 'Add your anime list' })).toBeTruthy();
    expect(screen.getByLabelText('Your name in the arcade')).toBeTruthy();
    // Closing the import goes back to the welcome, having made nothing.
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('heading', { name: 'Welcome to AniArcade' })).toBeTruthy();
    expect(localStorage.getItem('aniguess_profiles')).toBeNull();
  });

  it('shows a new player around only when asked, then goes back to the welcome', async () => {
    const user = userEvent.setup();
    renderArcade(<HubScreen />);
    expect(await screen.findByText('Kachi')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Show me the tutorial' }));
    expect(await screen.findByRole('dialog', { name: 'Pick a game' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.getByRole('heading', { name: 'Welcome to AniArcade' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add my list' })).toBeTruthy();
  });

  it('opens the tour again from the banner', async () => {
    seedProfiles([makeProfile('Caden')]);
    const user = userEvent.setup();
    renderArcade(<HubScreen />);
    await user.click(screen.getByRole('button', { name: 'Tutorial' }));
    expect(await screen.findByRole('dialog', { name: 'Pick a game' })).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('does not welcome a returning player', () => {
    seedProfiles([makeProfile('Caden')]);
    renderArcade(<HubScreen />);
    expect(screen.queryByRole('heading', { name: 'Welcome to AniArcade' })).toBeNull();
  });

  it('does not nag a player who already has one', () => {
    seedProfiles([makeProfile('Caden')]);
    renderArcade(<HubScreen />);
    expect(screen.queryByText(/no list yet/i)).toBeNull();
  });

  // The tiles wear characters from the MAIN profile's list — a different one
  // on every tile — and a tile with nobody left for it is a bare panel.
  const withPortraits = (name, count) => {
    const p = makeProfile(name, count);
    for (const show of p.animeList) {
      for (const c of show.characters) c.imageUrl = `https://img.test/${encodeURIComponent(c.name)}.jpg`;
    }
    return p;
  };
  const tilePortraits = () =>
    games.map((g) => tileFor(g).querySelector('img')?.getAttribute('src') ?? null);

  it('puts a different character from your list on every tile', () => {
    seedProfiles([withPortraits('Caden', 14), withPortraits('Ayu', 14)], 'caden');
    renderArcade(<HubScreen />);
    const srcs = tilePortraits();
    expect(srcs.every(Boolean)).toBe(true);
    expect(new Set(srcs).size).toBe(games.length);
    // The main profile's characters, never the other saved profile's.
    const caden = withPortraits('Caden', 14).animeList.flatMap((s) => s.characters.map((c) => c.imageUrl));
    for (const src of srcs) expect(caden).toContain(src);
  });

  it('opens the tapped tile into a cover page wearing the same character', async () => {
    seedProfiles([withPortraits('Caden', 14)]);
    const user = userEvent.setup();
    renderArcade(<HubScreen />);
    const game = games[0];
    const src = tileFor(game).querySelector('img').getAttribute('src');

    await user.click(tileFor(game));
    await screen.findByRole('button', { name: /play on this device/i });
    expect(screen.getByRole('heading', { level: 1, name: game.title })).toBeTruthy();
    expect([...document.querySelectorAll('img')].map((i) => i.getAttribute('src'))).toContain(src);
  });

  // shared/utils/inviteLink.js. On this unconfigured build the link can only
  // open the cover — RoomSetup.test.jsx covers the join itself.
  it('opens an invite link’s game past the title screen, and takes the invite off the address bar', async () => {
    const game = games[games.length - 1];
    window.history.replaceState(null, '', `/?game=${game.id}&join=ABCDE&ref=chat`);
    try {
      renderArcade(<HubScreen />, { showTitle: true });
      await screen.findByRole('button', { name: /play on this device/i });
      expect(screen.getByRole('heading', { level: 1, name: game.title })).toBeTruthy();
      expect(window.location.search).toBe('?ref=chat');
      expect(readTitleSeen()).toBe(true);
    } finally {
      window.history.replaceState(null, '', '/');
    }
  });

  it('ignores an invite to a game this build does not have', () => {
    window.history.replaceState(null, '', '/?game=pacman&join=ABCDE');
    try {
      renderArcade(<HubScreen />);
      for (const game of games) expect(tileFor(game)).toBeTruthy();
    } finally {
      window.history.replaceState(null, '', '/');
    }
  });

  it('borrows popular faces and covers with no profile, and fills only what a small list can', async () => {
    renderArcade(<HubScreen />);
    await waitFor(() => expect(new Set(tilePortraits().filter(Boolean)).size).toBe(games.length));
    expect(document.querySelectorAll('[data-wall=posters] img').length).toBeGreaterThan(0);
    cleanup();

    // Two shows × two characters: four faces for seven tiles.
    seedProfiles([withPortraits('Caden', 2)]);
    renderArcade(<HubScreen />);
    expect(tilePortraits().filter(Boolean)).toHaveLength(4);
  });

  // useUniformCaptions.js: every caption box takes the tallest one's height
  // from `--caption-h` on the board. The board is unmounted behind the title
  // screen and the record, and comes back with the same draw — which once left
  // it unmeasured, every box at its own height. jsdom has no layout, so each
  // line is given a height by its length.
  it('evens out the caption boxes on every board that mounts, not only a new draw', async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
      .mockImplementation(function height() { return this.textContent.length; });
    seedProfiles([withPortraits('Caden', 14)]);
    const user = userEvent.setup();
    renderArcade(<HubScreen />, { showTitle: true });
    const boardHeight = () =>
      tileFor(games[0]).closest('[data-tile]').parentElement.style.getPropertyValue('--caption-h');

    await user.click(screen.getByRole('button', { name: /press start/i }));
    await findTile(games[0]);
    expect(boardHeight()).toMatch(/^[1-9]\d*px$/);

    await user.click(screen.getByRole('button', { name: 'Your record' }));
    await user.click(await screen.findByRole('button', { name: '← Hub' }));
    await findTile(games[0]);
    expect(boardHeight()).toMatch(/^[1-9]\d*px$/);
  });

  // The tip that points at the trophy (recordTip.js).
  const TIP = /your wins and achievements are saved here/i;
  const finishAGame = (id) => localStorage.setItem('aniarcade_history', JSON.stringify({
    [id]: [{ at: 1, game: games[0].id, won: true, place: 1, size: 2, with: ['Ayu'], fp: 'x' }],
  }));

  it('points at the record once there is a game in it, until it is opened', async () => {
    const user = userEvent.setup();
    const me = makeProfile('Caden');
    seedProfiles([me]);
    renderArcade(<HubScreen />);
    expect(screen.queryByText(TIP)).toBeNull();

    // Finished while a game was open: the tip is there on the way back.
    await user.click(tileFor(games[0]));
    await screen.findByRole('button', { name: /play on this device/i });
    finishAGame(me.id);
    await waitFor(() => expect(document.querySelector('[data-wipe]')).toBeNull());
    await user.click(screen.getByRole('button', { name: /hub/i }));
    expect(await screen.findByText(TIP)).toBeTruthy();
    await waitFor(() => expect(document.querySelector('[data-wipe]')).toBeNull());

    await user.click(screen.getByRole('button', { name: 'See my record' }));
    await user.click(await screen.findByRole('button', { name: '← Hub' }));
    await findTile(games[0]);
    expect(screen.queryByText(TIP)).toBeNull();
    // Four screens and three wipes: ~6s on a laptop, past the default five.
  }, 20_000);

  it('keeps a dismissed record tip away', async () => {
    const user = userEvent.setup();
    const me = makeProfile('Caden');
    seedProfiles([me]);
    finishAGame(me.id);
    renderArcade(<HubScreen />);
    expect(await screen.findByText(TIP)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText(TIP)).toBeNull();
    cleanup();
    renderArcade(<HubScreen />);
    expect(screen.queryByText(TIP)).toBeNull();
  });

  // Pinning (pinnedGames.js): pinned games lead the board in MENU order, the
  // choice outlives a reload, and the pin keeps the focus as its tile moves.
  it('pins a game to the front, remembers it, and keeps the focus on the pin', async () => {
    const user = userEvent.setup();
    const [late, later] = [games[games.length - 1], games[games.length - 2]];
    const order = () => [...document.querySelectorAll('[data-tile]')].map((t) => t.dataset.tile);
    const pin = (game) => screen.getByRole('button', { name: `Pin ${game.title}` });
    const view = renderArcade(<HubScreen />);

    expect(pin(late).getAttribute('aria-pressed')).toBe('false');
    await user.click(pin(late));
    await user.click(pin(later));
    expect(order().slice(0, 2)).toEqual([later.id, late.id]);
    expect(pin(late).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('status').textContent).toBe(`${later.title} pinned to the front`);

    // Unpinning moves the tile itself back down; the pin must keep the focus.
    await user.click(pin(later));
    expect(order()[0]).toBe(late.id);
    expect(order()[order().length - 1]).toBe(later.id);
    expect(document.activeElement).toBe(pin(later));
    expect(screen.getByRole('status').textContent).toBe(`${later.title} unpinned`);

    view.unmount();
    renderArcade(<HubScreen />);
    expect(order()[0]).toBe(late.id);
    expect(pin(late).getAttribute('aria-pressed')).toBe('true');
  });
});

describe('surprise me', () => {
  const ask = async (user, size) => {
    await user.click(screen.getByRole('button', { name: 'Surprise me' }));
    await user.click(screen.getByRole('button', { name: size }));
  };
  const stored = () => JSON.parse(localStorage.getItem('aniarcade_surprise'));

  it('lights a game the group fits, opens it, and remembers the group', async () => {
    seedProfiles([makeProfile('Caden')]);
    const user = userEvent.setup();
    renderArcade(<HubScreen />);
    await ask(user, '2 players');
    await waitFor(() => expect(document.querySelectorAll('[data-lit]')).toHaveLength(1));
    await screen.findByRole('button', { name: /^hub$/i }, { timeout: 5000 });

    const { players, last } = stored();
    const game = games.find((g) => g.id === last);
    expect(players).toBe(2);
    expect(game.players.min).toBeLessThanOrEqual(2);
    await waitFor(() => expect(within(screen.getByRole('banner')).getByText(game.title)).toBeTruthy());

    await user.click(await findHub());
    if (screen.queryByRole('dialog')) await user.keyboard('{Escape}');
    await findTile(games[0]);
    expect(document.querySelector('[data-lit]')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Surprise me' }));
    const two = screen.getByRole('button', { name: '2 players' });
    expect(two.getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(two);
  }, 15_000);

  it('is called off by opening something else', async () => {
    seedProfiles([makeProfile('Caden')]);
    const user = userEvent.setup();
    renderArcade(<HubScreen />);
    await ask(user, '4+ players');
    await waitFor(() => expect(document.querySelector('[data-lit]')).toBeTruthy());
    await user.click(screen.getByRole('button', { name: 'Credits' }));
    await waitFor(() => expect(document.querySelector('[data-lit]')).toBeNull());
    await new Promise((r) => { setTimeout(r, 2200); });
    expect(screen.queryByRole('button', { name: /^hub$/i })).toBeNull();
  }, 15_000);
});

// The rules sheet (shared/components/HowToSheet.jsx, hub/howToSeen.js) and the
// feedback box (shared/components/FeedbackModal.jsx). The sheet opens by itself
// once per game per device, so these tests ask renderArcade for it with
// `showHowTo`; every other test here lands on the cover with no dialog.
describe('how to play and feedback', () => {
  const sheetHeading = () => screen.queryByRole('heading', { name: 'How to play' });
  // The top bar's button. The cover has a labelled one of its own (ModePicker,
  // via shared/context/howToContext.js), so a bare name finds two there.
  // Waited for, since the bar the hub shows during the wipe is a different one.
  const barHowTo = () => waitFor(() => within(screen.getByRole('banner')).getByRole('button', { name: 'How to play' }));

  it('opens a game’s rules by itself the first time, and only the first time', async () => {
    seedProfiles([makeProfile('Caden')]);
    const user = userEvent.setup();
    renderArcade(<HubScreen />, { showHowTo: true });
    const game = games[0];
    const { HOW_TO } = await game.howTo();

    await user.click(tileFor(game));
    // Not over the tile on its way to the cover: only once it has landed.
    await screen.findByRole('button', { name: /play on this device/i });
    expect(document.querySelector('[data-wipe]')).toBeTruthy();
    expect(sheetHeading()).toBeNull();
    expect(await screen.findByText(HOW_TO.goal, {}, { timeout: 3000 })).toBeTruthy();
    expect(document.querySelector('[data-wipe]')).toBeNull();
    expect(sheetHeading()).toBeTruthy();
    // Kachi has a word about the first sheet of all, and no other.
    expect(screen.getByText(/you might even beat me/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Got it' }));
    expect(sheetHeading()).toBeNull();
    expect(JSON.parse(localStorage.getItem('aniarcade_howto_seen'))).toEqual([game.id]);

    // Back out and in again: the cover, with no sheet over it.
    await user.click(await findHub());
    await user.click(await findTile(game));
    await screen.findByRole('button', { name: /play on this device/i });
    await findHub();
    expect(sheetHeading()).toBeNull();
    // A different game is still new.
    await user.click(await findHub());
    await user.click(await findTile(games[1]));
    expect(await screen.findByRole('heading', { name: 'How to play' }, { timeout: 3000 })).toBeTruthy();
    expect(screen.queryByText(/you might even beat me/)).toBeNull();
    expect(errors).toEqual([]);
  }, 15_000);

  it('keeps How to play in the top bar, on the cover and inside local setup', async () => {
    seedProfiles([makeProfile('Caden')]);
    const user = userEvent.setup();
    renderArcade(<HubScreen />);
    const game = games[games.length - 1];
    const { HOW_TO } = await game.howTo();

    await user.click(tileFor(game));
    await user.click(await barHowTo());
    expect(await screen.findByText(HOW_TO.goal)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Got it' }));

    await user.click(await screen.findByRole('button', { name: /play on this device/i }));
    await user.click(screen.getByRole('button', { name: 'How to play' }));
    expect(await screen.findByText(HOW_TO.goal)).toBeTruthy();
    expect(errors).toEqual([]);
  });

  it('opens the rules from the cover page’s own button too', async () => {
    seedProfiles([makeProfile('Caden')]);
    const user = userEvent.setup();
    renderArcade(<HubScreen />);
    const game = games[1];
    const { HOW_TO } = await game.howTo();

    await user.click(tileFor(game));
    await screen.findByRole('button', { name: /play on this device/i });
    const onCover = screen.getAllByRole('button', { name: 'How to play' }).find((b) => !b.closest('header'));
    expect(onCover).toBeTruthy();
    await user.click(onCover);
    expect(await screen.findByText(HOW_TO.goal)).toBeTruthy();
  });

  // One page (HowToSheet.jsx): every rule at once, and exactly one "Got it",
  // because the bots close the sheet by that name.
  it('shows every rule on one page, with one way out', async () => {
    seedProfiles([makeProfile('Caden')]);
    const user = userEvent.setup();
    renderArcade(<HubScreen />);
    const game = games[0];
    const { HOW_TO } = await game.howTo();

    await user.click(tileFor(game));
    await user.click(await barHowTo());
    await screen.findByText(HOW_TO.goal);
    const sheet = within(screen.getByRole('dialog'));
    for (const { title, items } of HOW_TO.sections) {
      expect(sheet.getByRole('heading', { name: title })).toBeTruthy();
      for (const item of items) expect(sheet.getByText(item)).toBeTruthy();
    }
    expect(sheet.queryByRole('button', { name: 'Next' })).toBeNull();
    await user.click(sheet.getByRole('button', { name: 'Got it' }));
    expect(sheetHeading()).toBeNull();
    expect(errors).toEqual([]);
  });

  it('offers feedback from the hub, and says when this build cannot send it', async () => {
    const user = userEvent.setup();
    seedProfiles([makeProfile('Caden')]);
    renderArcade(<HubScreen />);

    await user.click(screen.getByRole('button', { name: 'Feedback' }));
    // Every footer dialog loads on demand (onDemand.js): preloaded above, but
    // React.lazy still takes a tick to render it.
    expect(await screen.findByRole('heading', { name: 'Send feedback' })).toBeTruthy();
    // This suite is the unconfigured build (firebase is mocked off above).
    expect(await screen.findByText(/isn’t set up to receive feedback/i)).toBeTruthy();
    await user.type(screen.getByLabelText('Your message'), 'The quiz is great');
    expect(screen.getByRole('button', { name: 'Send' }).disabled).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('heading', { name: 'Send feedback' })).toBeNull();
  });

  // The disclaimer is on the page itself; its full sentence and the privacy
  // note are one press away, each from its own footer link.
  it('says it is a fan project, and opens the privacy note and the credits from the footer', async () => {
    const user = userEvent.setup();
    seedProfiles([makeProfile('Caden')]);
    renderArcade(<HubScreen />);

    expect(screen.getByText(/fan project, not affiliated/i)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Privacy' }));
    expect(await screen.findByRole('heading', { name: 'Privacy' })).toBeTruthy();
    expect(screen.getByText('No ads, no tracking, and you never need an account.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('heading', { name: 'Privacy' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Credits' }));
    expect(await screen.findByText(/not affiliated with or endorsed by/i)).toBeTruthy();
  });

  it('opens feedback about a game from that game’s rules sheet', async () => {
    seedProfiles([makeProfile('Caden')]);
    const user = userEvent.setup();
    renderArcade(<HubScreen />);
    const game = games[2];

    await user.click(tileFor(game));
    await user.click(await barHowTo());
    await user.click(await screen.findByRole('button', { name: 'Send feedback' }));
    expect(sheetHeading()).toBeNull();
    expect(await screen.findByRole('heading', { name: 'Send feedback' })).toBeTruthy();
    expect(screen.getByLabelText('About').value).toBe(game.id);
  });
});

// shared/utils/autoSeat.js: a game that needs a crowd seats the couch; a game
// that plays solo seats only the main profile.
describe('auto-seating', () => {
  const byId = (id) => games.find((g) => g.id === id);
  const seats = () => screen.getAllByRole('button', { name: /^options for /i }).length;
  const openLocal = async (user, game) => {
    await user.click(await findTile(game));
    await user.click(await screen.findByRole('button', { name: /play on this device/i }));
  };

  it('seats the three AniFake needs, and only you in AniRank', async () => {
    seedProfiles([makeProfile('Caden'), makeProfile('Ayu'), makeProfile('Mio'), makeProfile('Ren')]);
    const user = userEvent.setup();
    renderArcade(<HubScreen />);

    await openLocal(user, byId('anifake'));
    expect(seats()).toBe(3);
    await user.click(await findHub());
    await openLocal(user, byId('anirank'));
    expect(seats()).toBe(1);
    expect(errors).toEqual([]);
  });

  it('seats everyone there is when the device has fewer than the game needs', async () => {
    seedProfiles([makeProfile('Caden'), makeProfile('Ayu')]);
    const user = userEvent.setup();
    renderArcade(<HubScreen />);

    await openLocal(user, byId('aniturf'));
    expect(seats()).toBe(2);
  });

  it('restores the table this device last started the game with', async () => {
    seedProfiles([makeProfile('Caden'), makeProfile('Ayu'), makeProfile('Mio'), makeProfile('Ren')]);
    localStorage.setItem('aniarcade_last_tables', JSON.stringify({ anitag: ['caden', 'ren', 'mio', 'ayu'] }));
    const user = userEvent.setup();
    renderArcade(<HubScreen />);

    await openLocal(user, byId('anitag'));
    expect(screen.getAllByRole('button', { name: /^options for /i }).map((b) => b.getAttribute('aria-label')))
      .toEqual(['Options for Caden', 'Options for Ren', 'Options for Mio', 'Options for Ayu']);
  });
});
