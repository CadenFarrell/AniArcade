// @vitest-environment jsdom
//
// The one-device clip player when the CDN goes quiet (stallWatch.js): it loads the
// song again and picks up where it was, and gives up out loud.
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { freeze, installMediaStubs } from '../../../../playtest/fakes/media.js';
import ClipPlayer from './ClipPlayer';
import { CALL_MS, callStarts } from '../../../shared/utils/matchOpening';
import { createPrimedAudio } from '../hooks/usePrimedAudio';
import { setSettings } from '../../../shared/services/settings';

beforeAll(() => installMediaStubs());
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

const START = 34; // half of the 68s a 90s song leaves a 20s window
const step = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

it('holds the first song until the title card has gone, then plays it from its start', async () => {
  const shared = createPrimedAudio();
  const onStarted = vi.fn();
  // Long ago, so the card is over by the next test's clock.
  vi.setSystemTime(0);
  callStarts();
  render(<ClipPlayer src="https://cdn.test/one.ogg" fraction={0.5} shared={shared} onStarted={onStarted} />);
  await step(CALL_MS - 1);
  expect(onStarted).not.toHaveBeenCalled();
  expect(screen.getByText(/loading clip/i)).toBeTruthy();
  await step(200);
  expect(onStarted).toHaveBeenCalledTimes(1);
  expect(shared.element.currentTime).toBeLessThan(START + 1);
});

it('loads the song again when it never starts', async () => {
  const shared = createPrimedAudio();
  const onStarted = vi.fn();
  render(<ClipPlayer src="https://cdn.test/stuck.ogg" fraction={0.5} shared={shared} onStarted={onStarted} />);
  await step(6000);
  expect(onStarted).toHaveBeenCalledTimes(1);
  expect(shared.element.currentTime).toBeGreaterThan(START);
  expect(shared.element.currentTime).toBeLessThan(START + 2);
  expect(screen.getByText('Listen…')).toBeTruthy();
});

it('picks a stopped song up where it was, then says so when it cannot', async () => {
  const shared = createPrimedAudio();
  const onUnplayable = vi.fn();
  render(<ClipPlayer src="https://cdn.test/one.ogg" fraction={0.5} shared={shared} onUnplayable={onUnplayable} />);
  await step(4000);
  freeze(shared.element);
  await step(5500);
  expect(shared.element.paused).toBe(false);
  expect(shared.element.currentTime).toBeGreaterThanOrEqual(START + 4);
  expect(shared.element.currentTime).toBeLessThan(START + 5);
  freeze(shared.element);
  await step(6000);
  freeze(shared.element);
  await step(6000);
  expect(onUnplayable).toHaveBeenCalledTimes(1);
  expect(screen.getByText(/couldn.t play this clip/i)).toBeTruthy();
});

it('plays at the volume set under the gear, and follows a change mid-song', async () => {
  const shared = createPrimedAudio();
  setSettings({ song: 0.5 });
  render(<ClipPlayer src="https://cdn.test/one.ogg" fraction={0.5} shared={shared} />);
  await step(4000);
  expect(shared.element.volume).toBe(0.25);
  act(() => setSettings({ song: 1 }));
  expect(shared.element.volume).toBe(1);
});
