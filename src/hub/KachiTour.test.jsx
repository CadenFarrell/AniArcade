// @vitest-environment jsdom
//
// Kachi's tour on its own. Opening it, and where it leads back to, is HubScreen.test.jsx.
import { existsSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// A laptop's .env.local says online and CI has none, so each test says which.
const build = vi.hoisted(() => ({ online: true }));
vi.mock('../shared/services/onlineAvailable', () => ({ get onlineAvailable() { return build.online; } }));
vi.mock('../shared/services/firebase', () => ({ firebaseEnabled: false }));
const { default: KachiTour } = await import('./KachiTour');

beforeEach(() => { build.online = true; });
afterEach(cleanup);

// Presses through to the end: each card's heading, and its picture on disk.
async function walk() {
  const user = userEvent.setup();
  const onClose = vi.fn();
  render(<KachiTour onClose={onClose} />);
  const titles = [];
  for (;;) {
    titles.push(screen.getByRole('heading').textContent);
    const src = document.querySelector('img').getAttribute('src');
    expect(existsSync(`public${src}`), src).toBe(true);
    const next = screen.queryByRole('button', { name: 'Next' });
    if (!next) break;
    expect(screen.getByRole('button', { name: 'Skip' })).toBeTruthy();
    await user.click(next);
  }
  expect(onClose).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Done' }));
  expect(onClose).toHaveBeenCalledTimes(1);
  return titles;
}

describe('KachiTour', () => {
  it('is four cards, each but the last with a way out', async () => {
    expect(await walk()).toEqual(['Pick a game', 'One device or one each', 'Bring your friends', 'Keep your wins']);
  });

  it('leaves friends out of a build that cannot play online', async () => {
    build.online = false;
    expect(await walk()).toEqual(['Pick a game', 'One device or one each', 'Keep your wins']);
  });
});
