// @vitest-environment jsdom
//
// Kachi's tour on its own, over a stand-in for the menu it lights up. Opening it, and where
// it leads back to, is HubScreen.test.jsx; where everything goes is tourLayout.test.js.
import { existsSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// A laptop's .env.local says online and CI has none, so each test says which.
const build = vi.hoisted(() => ({ online: true }));
vi.mock('../shared/services/onlineAvailable', () => ({ get onlineAvailable() { return build.online; } }));
vi.mock('../shared/services/firebase', () => ({ firebaseEnabled: false }));
const { default: KachiTour } = await import('./KachiTour');

// jsdom lays nothing out, so each stand-in says where it is.
let places;
beforeEach(() => {
  build.online = true;
  places = { tile: [20, 72, 180, 260], friends: [700, 4, 90, 44], trophy: [800, 4, 44, 44], profile: [850, 4, 110, 44] };
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
    const [left, top, width, height] = places[this.dataset?.place] ?? [0, 0, 0, 0];
    return { left, top, width, height, right: left + width, bottom: top + height };
  });
  window.scrollBy = vi.fn();
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function open({ tile = true, friends = true, trophy = true, profile = !trophy } = {}) {
  const onClose = vi.fn();
  render(
    <>
      <header>
        {friends && <button type="button" data-tour="friends" data-place="friends">Friends</button>}
        {trophy && <button type="button" data-tour="trophy" data-place="trophy">Your record</button>}
        {profile && <button type="button" data-tour="profile" data-place="profile">Set profile</button>}
      </header>
      {tile && <div data-tile="aniguess" data-place="tile">AniGuess</div>}
      <KachiTour onClose={onClose} />
    </>,
  );
  return onClose;
}

const light = () => {
  const el = document.querySelector('.tour-light');
  return el && { left: parseInt(el.style.left, 10), top: parseInt(el.style.top, 10) };
};
const over = (name) => ({ left: places[name][0] - 6, top: places[name][1] - 6 });
const title = () => screen.getByRole('heading').textContent;
const next = (user) => user.click(screen.getByRole('button', { name: 'Next' }));
const looks = () => [...document.querySelectorAll('.kachi-figure img')].map((i) => i.getAttribute('src'));

describe('KachiTour', () => {
  it('lights the tile, nothing, Friends and the trophy, and she points at each', async () => {
    const user = userEvent.setup();
    const onClose = open();
    const seen = [];
    for (;;) {
      seen.push([title(), light()]);
      for (const src of looks()) expect(existsSync(`public${src}`), src).toBe(true);
      expect(looks().at(-1)).toMatch(light() ? /(up|side)-/ : /rest-/);
      if (!screen.queryByRole('button', { name: 'Next' })) break;
      expect(screen.getByRole('button', { name: 'Skip' })).toBeTruthy();
      await next(user);
    }
    expect(seen).toEqual([
      ['Pick a game', over('tile')],
      ['One device or one each', null],
      ['Bring your friends', over('friends')],
      ['Keep your wins', over('trophy')],
    ]);
    expect(onClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('lights Set profile when there is no trophy yet, and says so', async () => {
    const user = userEvent.setup();
    open({ trophy: false });
    for (let i = 0; i < 3; i++) await next(user);
    expect(title()).toBe('Keep your wins');
    expect(light()).toEqual(over('profile'));
    expect(screen.getByText(/once you’ve set your profile/i)).toBeTruthy();
  });

  it('leaves friends out of a build that cannot play online', async () => {
    build.online = false;
    const user = userEvent.setup();
    open({ friends: false });
    expect(screen.getByText('1 of 3')).toBeTruthy();
    await next(user);
    await next(user);
    expect(title()).toBe('Keep your wins');
  });

  it('still says everything with nothing on the page to light', async () => {
    const user = userEvent.setup();
    open({ tile: false, friends: false, trophy: false, profile: false });
    for (let i = 0; i < 4; i++) {
      expect(light()).toBeNull();
      expect(looks().at(-1)).toMatch(/rest-/);
      if (i < 3) await next(user);
    }
    expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy();
  });

  it('takes a tap on the lit thing as Next, and no other tap', () => {
    open();
    const dialog = screen.getByRole('dialog');
    fireEvent.click(dialog, { clientX: 500, clientY: 600 });
    expect(title()).toBe('Pick a game');
    fireEvent.click(dialog, { clientX: 100, clientY: 200 });
    expect(title()).toBe('One device or one each');
    // Nothing is lit here, so nothing but Next moves it on.
    fireEvent.click(dialog, { clientX: 100, clientY: 200 });
    expect(title()).toBe('One device or one each');
  });

  it('keeps the light on its target through a scroll and a resize', () => {
    open();
    places.tile = [20, 10, 180, 260];
    act(() => { window.dispatchEvent(new Event('scroll')); });
    expect(light()).toEqual(over('tile'));
    places.tile = [60, 90, 150, 220];
    act(() => { window.dispatchEvent(new Event('resize')); });
    expect(light()).toEqual(over('tile'));
  });

  it('scrolls a tile up to the top bar, and never moves the page for the bar itself', async () => {
    places.tile = [20, 900, 180, 260];
    const user = userEvent.setup();
    open();
    expect(window.scrollBy).toHaveBeenCalledWith(expect.objectContaining({ top: 900 - 6 - 72 }));
    window.scrollBy.mockClear();
    await next(user);
    await next(user);
    expect(window.scrollBy).not.toHaveBeenCalled();
  });

  it('holds the focus, reads each line out, and closes on Escape or Skip', async () => {
    const user = userEvent.setup();
    const onClose = open();
    const dialog = screen.getByRole('dialog', { name: 'Pick a game' });
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.querySelector('header').hasAttribute('inert')).toBe(true);
    await next(user);
    // The same button, still focused, so the live region is what says the new line.
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Next' }));
    expect(document.querySelector('[aria-live="polite"]').textContent).toMatch(/One device or one each/);
    for (const img of document.querySelectorAll('img')) expect(img.closest('[aria-hidden="true"]')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
