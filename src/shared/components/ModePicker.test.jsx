// @vitest-environment jsdom
// The "Play online" card's disabled states must say WHY it is off. The browser
// layer's offline spec checks this in real Chrome, but on GitHub's machines the
// build has no Firebase config (no .env.local, by design), so there it can only
// ever see "isn't set up". This pins both reasons, offline included, on every push.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

// `firebaseEnabled` is a constant the picker imports by name, and a mock's value
// is fixed when the module loads, and vi.mock's factory result is cached across
// vi.resetModules (a getter on it was not re-read either). So each test resets the
// modules, registers a fresh vi.doMock with its own value and imports the picker
// afresh. The relative path is the one the picker's own import resolves to.
const state = vi.hoisted(() => ({ firebaseEnabled: true, online: true }));
vi.mock('../hooks/useOnline', () => ({ useOnline: () => state.online }));

const game = { id: 'aniquiz', title: 'AniQuiz', kana: 'アニクイズ', accent: 'pink' };
const renderPicker = async () => {
  vi.doMock('../services/firebase', () => ({ firebaseEnabled: state.firebaseEnabled }));
  const { default: ModePicker } = await import('./ModePicker');
  render(<ModePicker game={game} tagline="A test tagline" onLocal={() => {}} onOnline={() => {}} onExit={() => {}} />);
};
const onlineCard = () => screen.getByRole('button', { name: /^play online/i });

describe('ModePicker\'s online card', () => {
  beforeEach(() => { state.firebaseEnabled = true; state.online = true; vi.resetModules(); });
  afterEach(cleanup);

  it('is open with Firebase and a connection', async () => {
    await renderPicker();
    expect(onlineCard().disabled).toBe(false);
  });

  it('says the device is offline when there is no connection', async () => {
    state.online = false;
    await renderPicker();
    expect(onlineCard().disabled).toBe(true);
    expect(onlineCard().textContent).toMatch(/offline/i);
  });

  it('says online play is not set up on a build without Firebase', async () => {
    state.firebaseEnabled = false;
    await renderPicker();
    expect(onlineCard().disabled).toBe(true);
    expect(onlineCard().textContent).toMatch(/isn.t set up/i);
  });
});
