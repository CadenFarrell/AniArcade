// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { SETTLE_MS, useFreshBuild } from './useFreshBuild';
import { RETRY_MS, claimReload, differentBuild } from '../shared/services/freshBuild';

// Not a real Response: reading one takes more than the fake clock gives it.
const serve = (body) => vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => JSON.parse(body) })));
const build = (id) => serve(JSON.stringify({ build: id }));
const wait = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));
const comeBack = () => act(async () => { document.dispatchEvent(new Event('visibilitychange')); });

beforeEach(() => { sessionStorage.clear(); vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const open = (ready = true) => {
  const reload = vi.fn();
  const view = renderHook((props) => useFreshBuild({ enabled: true, reload, ...props }), { initialProps: { ready } });
  return { reload, setReady: (next) => view.rerender({ ready: next }) };
};

describe('which build the site is on', () => {
  it('says so only when it is another one', async () => {
    build('bbb');
    expect(await differentBuild('aaa')).toBe('bbb');
    expect(await differentBuild('bbb')).toBeNull();
    expect(fetch).toHaveBeenCalledWith('/version.json', { cache: 'no-store' });
  });

  it('takes no signal, or the page Hosting sends for a missing file, as no news', async () => {
    serve('<!doctype html>');
    expect(await differentBuild('aaa')).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    expect(await differentBuild('aaa')).toBeNull();
  });
});

describe('moving an open page to a new build', () => {
  it('reloads on the menu when the tab comes back', async () => {
    build('bbb');
    const { reload } = open();
    await wait(2 * 60_000);
    expect(fetch).not.toHaveBeenCalled();
    await comeBack();
    await wait(0);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('waits for the menu when it is found under a game, and lets the room go first', async () => {
    build('bbb');
    const { reload, setReady } = open(false);
    await wait(2 * 60_000);
    await comeBack();
    await wait(60_000);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
    setReady(true);
    await wait(SETTLE_MS - 1);
    expect(reload).not.toHaveBeenCalled();
    await wait(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does not reload if a game is opened in that moment', async () => {
    build('bbb');
    const { reload, setReady } = open(false);
    await wait(2 * 60_000);
    await comeBack();
    setReady(true);
    await wait(SETTLE_MS / 2);
    setReady(false);
    await wait(60_000);
    expect(reload).not.toHaveBeenCalled();
  });

  // A reload can land on the old page again, and that page finds the same new build.
  it('tries one build once in half an hour, then again', async () => {
    build('bbb');
    expect(claimReload('bbb')).toBe(true);
    const { reload } = open();
    await wait(2 * 60_000);
    await comeBack();
    await wait(0);
    expect(reload).not.toHaveBeenCalled();
    await wait(RETRY_MS);
    await wait(0);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(claimReload('ccc')).toBe(true);
  });

  it('never reloads where the try cannot be remembered', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(claimReload('bbb')).toBe(false);
  });
});
