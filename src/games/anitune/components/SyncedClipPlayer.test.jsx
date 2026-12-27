// @vitest-environment jsdom
//
// The online clip player's two promises to the room:
//   - a phone that cannot load the clip still reports ready, so it can never
//     hold every other phone on "Waiting for everyone…" (which, in
//     everyone-guesses, nothing else could end);
//   - once the game's shared <audio> has been unlocked by one tap, later songs
//     report ready by themselves, with no "Tap when ready".
// And two to the table: ready means the clip can play now, and a phone that
// starts late joins where everyone else is.
// Audio is the bots' media stub (playtest/fakes/media.js): load() fires
// loadedmetadata on the next microtask, or `error` for a src containing
// "broken".
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { finishBuffering, installMediaStubs } from '../../../../playtest/fakes/media.js';
import SyncedClipPlayer from './SyncedClipPlayer';
import { createPrimedAudio } from '../hooks/usePrimedAudio';

vi.mock('../../../shared/services/firebase', () => ({ firebaseEnabled: false }));

beforeAll(() => installMediaStubs());
afterEach(cleanup);

// Lets the stub's queued loadedmetadata / error land.
const settle = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

describe('SyncedClipPlayer', () => {
  it('reports ready when its clip will not load, and says the player can still answer', async () => {
    const onReady = vi.fn();
    const onUnplayable = vi.fn();
    render(<SyncedClipPlayer src="https://cdn.test/broken.ogg" onReady={onReady} onUnplayable={onUnplayable} />);
    await settle();
    expect(onUnplayable).toHaveBeenCalled();
    expect(onReady).toHaveBeenCalled();
    expect(screen.getByText(/couldn.t load the song\..*you can still guess/i)).toBeTruthy();
    expect(screen.queryByText(/tap when ready/i)).toBeNull();
  });

  it('asks for the tap on the first song, then readies later songs by itself', async () => {
    const shared = createPrimedAudio();
    const first = vi.fn();
    const { unmount } = render(<SyncedClipPlayer src="https://cdn.test/one.ogg" shared={shared} onReady={first} />);
    await settle();
    expect(first).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /tap when ready/i }));
    expect(first).toHaveBeenCalledTimes(1);
    await settle();
    expect(shared.primed).toBe(true);
    unmount();

    const second = vi.fn();
    render(<SyncedClipPlayer src="https://cdn.test/two.ogg" shared={shared} onReady={second} waitingOn={['Gavin']} />);
    await settle();
    expect(second).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: /tap when ready/i })).toBeNull();
    // And while the room waits, it names who on.
    expect(screen.getByText('Waiting on Gavin…')).toBeTruthy();
  });
});

describe('SyncedClipPlayer, on the clock', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { cleanup(); vi.useRealTimers(); });

  // 90s clip, 20s window: the clip starts at 0.5 of the 68s that leaves.
  const START = 34;
  const draw = (props) => <SyncedClipPlayer clipFraction={0.5} {...props} />;
  const primed = () => { const shared = createPrimedAudio(); shared.markPrimed(true); return shared; };
  const step = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

  it('is not ready until the clip can play', async () => {
    const shared = primed();
    const onReady = vi.fn();
    render(draw({ src: 'https://cdn.test/slow.ogg', shared, onReady }));
    await step(1000);
    expect(onReady).not.toHaveBeenCalled();
    expect(screen.getByText('Loading clip…')).toBeTruthy();
    await act(async () => { finishBuffering(shared.element); });
    expect(onReady).toHaveBeenCalledTimes(1);
    // The silent play has stopped, back at the clip's start.
    expect(shared.element.paused).toBe(true);
    expect(shared.element.muted).toBe(false);
    expect(shared.element.currentTime).toBe(START);
    await step(10_000);
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  it('holds the room for five seconds at most, then joins where the song is', async () => {
    const shared = primed();
    const onReady = vi.fn();
    const props = { src: 'https://cdn.test/slow.ogg', shared, onReady };
    const { rerender } = render(draw(props));
    await step(5000);
    expect(onReady).toHaveBeenCalledTimes(1);
    const startAt = Date.now() + 1000;
    rerender(draw({ ...props, clipStartAt: startAt, playedMs: () => Date.now() - startAt }));
    await step(5000);
    await act(async () => { finishBuffering(shared.element); });
    await step();
    expect(shared.element.paused).toBe(false);
    expect(shared.element.currentTime).toBeCloseTo(START + 4, 1);
  });

  it('plays, and keeps playing, for a tap after the song has started', async () => {
    const shared = createPrimedAudio();
    const onStarted = vi.fn();
    const startAt = Date.now() - 6000;
    render(draw({
      src: 'https://cdn.test/one.ogg', shared, onStarted, clipStartAt: startAt, playedMs: () => Date.now() - startAt,
    }));
    await step();
    fireEvent.click(screen.getByRole('button', { name: /tap when ready/i }));
    await step(500);
    expect(onStarted).toHaveBeenCalledTimes(1);
    expect(shared.element.paused).toBe(false);
    expect(shared.element.muted).toBe(false);
    expect(shared.element.currentTime).toBeCloseTo(START + 6.5, 1);
  });

  it('closes a gap a buzz opened, once the song resumes', async () => {
    const shared = primed();
    const startAt = Date.now();
    let played = () => Date.now() - startAt;
    const props = { src: 'https://cdn.test/one.ogg', shared, clipStartAt: startAt };
    const { rerender } = render(draw({ ...props, playedMs: played }));
    await step(3000);
    rerender(draw({ ...props, playedMs: played, paused: true }));
    await step(4000);
    const stopped = shared.element.currentTime;
    // The room says the song had got a second further than this phone did.
    played = () => 4000;
    rerender(draw({ ...props, playedMs: played, paused: false }));
    expect(stopped).toBeCloseTo(START + 3, 1);
    expect(shared.element.currentTime).toBeCloseTo(START + 4, 1);
    expect(shared.element.paused).toBe(false);
  });
});
