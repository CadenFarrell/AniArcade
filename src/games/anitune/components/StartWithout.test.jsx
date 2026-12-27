// @vitest-environment jsdom
//
// The host's way past a player who never taps ready.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import StartWithout, { START_WITHOUT_MS } from './StartWithout';

vi.mock('../../../shared/services/firebase', () => ({ firebaseEnabled: false }));

const room = (over = {}) => ({
  isHost: true, iAmReady: true, allReady: false, setClipStart: vi.fn(),
  game: { index: 0, phase: 'listening', clipStartAt: null }, ...over,
});
const button = () => screen.queryByRole('button', { name: 'Start without them' });
const wait = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('StartWithout', () => {
  it('gives the host a way on after ten seconds, and not before', async () => {
    const r = room();
    render(<StartWithout room={r} />);
    await wait(START_WITHOUT_MS - 1);
    expect(button()).toBeNull();
    await wait(1);
    fireEvent.click(button());
    expect(r.setClipStart).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a guest', { isHost: false }],
    ['a host who has not tapped yet', { iAmReady: false }],
    ['a table that is all ready', { allReady: true }],
    ['a song that has started', { game: { index: 0, phase: 'listening', clipStartAt: 5 } }],
  ])('is not shown to %s', async (_, over) => {
    render(<StartWithout room={room(over)} />);
    await wait(START_WITHOUT_MS * 2);
    expect(button()).toBeNull();
  });
});
