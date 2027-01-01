// @vitest-environment jsdom
//
// Renaming a profile through the real hub. What moves in storage is
// shared/utils/renameProfile.test.js.
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import HubScreen from './HubScreen';
import { makeProfile, renderArcade, seedProfiles } from '../shared/testing/arcade';
import { preloadArcade, serveOnlyOwnFiles } from '../shared/testing/hub';

vi.mock('../shared/services/firebase', () => ({ firebaseEnabled: false }));

beforeAll(preloadArcade, 60_000);
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  serveOnlyOwnFiles();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const openList = async (user, name) => {
  await user.click(screen.getByRole('button', { name: new RegExp(`^Profile: ${name}`) }));
  await user.click(await screen.findByRole('button', { name: `Edit ${name}'s profile` }));
  await user.click(await screen.findByRole('button', { name: 'Rename' }));
  return screen.getByRole('textbox', { name: 'New name' });
};

it('renames the main profile and stays on its page, then shows it on the menu', async () => {
  seedProfiles([makeProfile('Cadn'), makeProfile('Mia')]);
  localStorage.setItem('anitune_session', JSON.stringify({ playerIds: ['cadn'] }));
  const user = userEvent.setup();
  renderArcade(<HubScreen />);
  const box = await openList(user, 'Cadn');

  await user.clear(box);
  await user.type(box, 'mia{Enter}');
  expect(screen.getByRole('alert').textContent).toMatch(/already a profile called Mia/);

  await user.clear(box);
  await user.type(box, 'Caden');
  expect(screen.getByText('This deletes the paused game in AniTune.')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Save name' }));
  expect(await screen.findByRole('heading', { name: "Caden's Anime List" })).toBeTruthy();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(JSON.parse(localStorage.getItem('aniarcade_active_profile'))).toBe('caden');

  await user.click(screen.getByRole('button', { name: /^hub$/i }));
  await waitFor(() => expect(screen.getByRole('button', { name: /^Profile: Caden/ })).toBeTruthy());
});

it('closes when only the capitals change', async () => {
  seedProfiles([makeProfile('mia')]);
  const user = userEvent.setup();
  renderArcade(<HubScreen />);
  const box = await openList(user, 'mia');
  await user.clear(box);
  await user.type(box, 'Mia{Enter}');
  expect(await screen.findByRole('heading', { name: "Mia's Anime List" })).toBeTruthy();
  expect(screen.queryByRole('dialog')).toBeNull();
});
