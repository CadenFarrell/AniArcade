// The hub's half of the test harness, shared by hub/HubScreen.test.jsx (the menu
// itself, on the real wipe) and hub/everyGame.test.jsx (every game opened and left).
// arcade.jsx mounts the providers; this finds a tile, leaves a game and serves the
// app's own static files.
import { screen, waitFor } from '@testing-library/react';
import { readFile } from 'node:fs/promises';
import { expect, vi } from 'vitest';
import { games } from '../../hub/registry';
import { HUB_VIEWS } from '../../hub/onDemand';

// Every game's code, compiled once before any test runs. Games load on demand
// (shared/utils/lazyGame.js), and the FIRST import of one under vitest means
// transforming its whole folder — well past findBy's one-second wait on a cold
// run. Loading them in beforeAll makes each test time the hub, not the compiler;
// the tap still goes through Suspense exactly as it does in the app.
// The record page too: it is a chunk of its own, loaded the same way.
export const preloadArcade = () =>
  Promise.all([...games.map((g) => g.Component.preload()), ...HUB_VIEWS.map((v) => v.preload())]);

// A network call from a local screen is a bug (see CLAUDE.md: with no
// Firebase config, local play touches no network at all) — with TWO
// exceptions, both static files the app serves itself: the fact pack, which
// the quiz must load to have any questions, and AniFrame's stills pack, whose
// index its setup counts shows with. Serve them from public/ on disk, so the
// real loaders run; fail everything else loudly.
export function serveOnlyOwnFiles() {
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    const path = String(url);
    const at = path.search(/\/(facts|stills)\//);
    if (at === -1) throw new Error(`unexpected fetch: ${path}`);
    const file = path.slice(at + 1).split(/[?#]/)[0];
    return new Response(await readFile(`public/${file}`), { status: 200 });
  }));
}

// A tile's accessible name carries its blurb too, run together with the title
// ("…questions.AniGuessGuess the…" — jsdom applies no CSS, so both blurb homes
// are in the tree), so no word boundary can find it. A substring can — less the
// tile's corner pin, named "Pin AniGuess" (pinnedGames.js).
export const isTile = (game) => (name) => name.includes(game.title) && !name.startsWith('Pin ');
export const tileFor = (game) => screen.getByRole('button', { name: isTile(game) });

// Leaving a game runs the panel wipe (useWipe.js), which swaps the screen a
// beat after the press rather than in the same render — hence find, not get.
//
// And a press during the wipe is ignored on purpose (a player cannot reach the
// screen under it either), so a test that presses again must wait for it to end.
// Longer than findBy's one second: the walk in from the start screen takes more than that alone.
const WAIT = { timeout: 4000 };
const afterWipe = () => waitFor(() => expect(document.querySelector('[data-wipe]')).toBeNull(), WAIT);
export const findTile = async (game) => {
  const tile = await screen.findByRole('button', { name: isTile(game) }, WAIT);
  await afterWipe();
  return tile;
};
export const findHub = async () => {
  const hub = await screen.findByRole('button', { name: /^hub$/i }, WAIT);
  await afterWipe();
  return hub;
};
