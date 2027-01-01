// @vitest-environment jsdom
// One sound for a tap on the menu and one for the way back, through the real hub and its real wipe.
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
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

it('Press start clicks, and the welcome waits until the tiles have lit up', async () => {
  localStorage.clear();
  renderArcade(<HubScreen />, { showTitle: true });
  vi.useFakeTimers();
  const wait = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));
  try {
    fireEvent.click(screen.getByRole('button', { name: /press start/i }));
    expect(playSound.mock.calls).toEqual([['tap']]);
    // In steps: a state change only lands when act() ends, and the welcome's wait starts from one.
    for (let t = 0; t < 2900; t += 100) await wait(100);
    expect(playCue.mock.calls.map(([n]) => n)).toEqual(['hum', 'blip', 'blip', 'blip', 'blip']);
    expect(document.querySelector('.power-on')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    await wait(300);
    expect(document.querySelector('.power-on')).toBeNull();
  } finally { vi.useRealTimers(); }
  expect(await screen.findByRole('heading', { name: 'Welcome to AniArcade' })).toBeTruthy();
}, 15_000);

it('with reduced motion both are the plain click', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  renderArcade(<HubScreen />);
  fireEvent.click(tileFor(games[0]));
  fireEvent.click(await screen.findByRole('button', { name: /^hub$/i }));
  await findTile(games[0]);
  expect(heard()).toEqual(['select', 'back']);
}, 15_000);
