// @vitest-environment jsdom
// One sound for a tap on the menu and one for the way back, through the real hub and its real wipe.
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { makeProfile, renderArcade, seedProfiles } from '../shared/testing/arcade';
import { findHub, findTile, preloadArcade, serveOnlyOwnFiles, tileFor } from '../shared/testing/hub';
import { playCue, playSound } from '../shared/services/sound';
import HubScreen from './HubScreen';
import { games } from './registry';

vi.mock('../shared/services/firebase', () => ({ firebaseEnabled: false }));
vi.mock('../shared/services/sound', async (real) => ({ ...await real(), playCue: vi.fn(), playSound: vi.fn() }));

beforeAll(preloadArcade, 60_000);
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  serveOnlyOwnFiles();
  Element.prototype.animate = vi.fn();
  seedProfiles([makeProfile('Caden')]);
  playCue.mockClear();
  playSound.mockClear();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); delete Element.prototype.animate; });

const NAMES = ['select', 'back', 'lights', 'home'];
const heard = () => [...playSound.mock.calls, ...playCue.mock.calls].map(([n]) => n).filter((n) => NAMES.includes(n));

it('a tile turns the lights off instead of clicking, and a second tap adds nothing', async () => {
  renderArcade(<HubScreen />);
  fireEvent.click(tileFor(games[0]));
  fireEvent.click(tileFor(games[1]));
  const hub = await findHub();
  expect(heard()).toEqual(['lights']);
  playSound.mockClear();
  fireEvent.click(hub);
  await findTile(games[0]);
  expect(heard()).toEqual(['home']);
}, 15_000);

it('with reduced motion both are the plain click', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  renderArcade(<HubScreen />);
  fireEvent.click(tileFor(games[0]));
  fireEvent.click(await screen.findByRole('button', { name: /^hub$/i }));
  await findTile(games[0]);
  expect(heard()).toEqual(['select', 'back']);
}, 15_000);
