// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ProfileProvider from '../context/ProfileProvider';
import SoundProvider from '../context/SoundProvider';
import { useSoundCue } from '../hooks/useSoundCue';
import { musicPrefs } from '../services/musicState';
import { DEFAULT_SETTINGS, applySettings, followOtherTabs, setSettings, settings } from '../services/settings';
import { prefersStill, reducedMotion } from '../utils/motion';
import SettingsButton from './SettingsButton';

vi.mock('../services/firebase', () => ({ firebaseEnabled: false }));
vi.mock('../services/onlineAvailable', () => ({ onlineAvailable: true }));
vi.mock('../services/sound', async (real) => ({ ...(await real()), soundSupported: () => true, prefetchSounds: () => {} }));

beforeEach(() => {
  localStorage.clear();
  setSettings(DEFAULT_SETTINGS);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  delete navigator.vibrate;
});

const open = async (props) => {
  const user = userEvent.setup();
  render(<ProfileProvider><SoundProvider><SettingsButton {...props} /></SoundProvider></ProfileProvider>);
  await user.click(screen.getByRole('button', { name: 'Settings' }));
  await screen.findByRole('checkbox', { name: 'Animations' }, { timeout: 4000 });
  return user;
};
const stored = (key) => JSON.parse(localStorage.getItem(key));

it('changes each setting, keeps it, and puts them all back', async () => {
  const user = await open();
  const box = (name) => screen.getByRole('checkbox', { name });
  await user.click(box('Music'));
  await user.click(box('Sound'));
  await user.click(box('Animations'));
  await user.click(box('Appear offline'));
  await user.selectOptions(screen.getByLabelText('Text size'), 'Larger');
  await user.selectOptions(screen.getByLabelText('Character names'), 'Japanese');

  expect(stored('aniarcade_settings')).toEqual({ ...DEFAULT_SETTINGS, animations: false, text: 'larger', offline: true });
  expect([stored('aniarcade_sound_muted'), stored('aniarcade_name_style'), musicPrefs().on]).toEqual([true, 'japanese', false]);
  const root = document.documentElement;
  expect([root.hasAttribute('data-still'), root.style.getPropertyValue('--text-size')]).toEqual([true, '1.25']);
  // Off from the outside too.
  expect(screen.getByRole('button', { name: 'Settings. Sound is off' })).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Reset settings' }));
  const question = screen.getByRole('dialog', { name: 'Reset settings?' });
  expect(question.textContent).toMatch(/Friends will be able to see you/);
  await user.click(within(question).getByRole('button', { name: 'Reset settings' }));
  expect(settings()).toEqual(DEFAULT_SETTINGS);
  expect([stored('aniarcade_sound_muted'), stored('aniarcade_name_style'), musicPrefs().on]).toEqual([false, 'english', true]);
  expect([root.hasAttribute('data-still'), root.style.getPropertyValue('--text-size')]).toEqual([false, '']);
  // Still open, showing it all put back.
  expect(box('Music').checked).toBe(true);
  await user.click(screen.getByRole('button', { name: 'Done' }));
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Settings' }));
});

it('keeps names and the reset out of a game, and closes on Escape and a press beside it', async () => {
  const user = await open({ inGame: true });
  expect(screen.queryByLabelText('Character names')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Reset settings' })).toBeNull();
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Settings' }));
  // On the body, or the top bar's blur would trap it in the bar.
  const dialog = screen.getByRole('dialog', { name: 'Settings' });
  expect(dialog.parentElement).toBe(document.body);
  await user.click(dialog);
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('leaves out what the device cannot do, and says when it has animations off itself', async () => {
  // An iPhone: a song's volume stays where it is.
  vi.stubGlobal('Audio', class { get volume() { return 1; } set volume(_) { /* ignored */ } });
  vi.stubGlobal('matchMedia', (q) => ({ matches: q.includes('reduced-motion') }));
  await open();
  expect(screen.queryByLabelText('AniTune song volume')).toBeNull();
  expect(screen.queryByRole('checkbox', { name: 'Buzz on my turn' })).toBeNull();
  const box = screen.getByRole('checkbox', { name: 'Animations' });
  expect([box.checked, box.disabled]).toEqual([false, true]);
  expect(screen.getByText('This device has animations turned off.')).toBeTruthy();
});

it('stops motion wherever the code asks, and buzzes for a turn and nothing else', () => {
  expect([reducedMotion(), prefersStill()]).toEqual([false, false]);
  setSettings({ animations: false, buzz: true });
  expect([reducedMotion(), prefersStill()]).toEqual([true, true]);

  navigator.vibrate = vi.fn();
  function Cues({ turn }) {
    useSoundCue('turn', turn);
    useSoundCue('reveal', turn);
    return null;
  }
  const { rerender } = render(<Cues turn={null} />);
  expect(navigator.vibrate).not.toHaveBeenCalled();
  rerender(<Cues turn="a" />);
  rerender(<Cues turn="a" />);
  expect(navigator.vibrate).toHaveBeenCalledTimes(1);
});

it('applies what was saved, and what another tab changes', async () => {
  applySettings();
  followOtherTabs();
  localStorage.setItem('aniarcade_settings', JSON.stringify({ offline: true }));
  act(() => { window.dispatchEvent(new StorageEvent('storage', { key: 'aniarcade_settings' })); });
  await waitFor(() => expect(settings().offline).toBe(true));
});
