// @vitest-environment jsdom
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('../services/firebase', () => ({ firebaseEnabled: false }));
import RoomShell from './RoomShell';
import { NOTICE_MS } from '../hooks/useLeaveNotices';

// What a room says when somebody goes: a notice, and the stop screen for the
// last one left.
const players = [{ id: 'ana', name: 'Ana' }, { id: 'ben', name: 'Ben' }, { id: 'cy', name: 'Cy' }];
const room = (over = {}) => ({
  roomCode: 'AB2CD', myPlayerId: 'ana', isHost: true, players, dropping: [], syncError: '',
  playerStatuses: { ana: 'active', ben: 'active', cy: 'active' },
  leaveRoom: vi.fn(), returnToLobby: vi.fn(), ...over,
});
const tree = (r, opts) => (
  <StrictMode><RoomShell room={r} onExit={() => {}} {...opts}><p>The game</p></RoomShell></StrictMode>
);
const ben = (status) => ({ ana: 'active', ben: status, cy: 'active' });

beforeEach(() => vi.useFakeTimers());
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('somebody leaving', () => {
  it('says so for a few seconds, and says when they are back', () => {
    const { rerender } = render(tree(room()));
    rerender(tree(room({ playerStatuses: ben('left') })));
    expect(screen.getAllByText('Ben left the room')).toHaveLength(1);
    expect(screen.getByText('The game')).toBeTruthy();
    act(() => vi.advanceTimersByTime(NOTICE_MS));
    expect(screen.queryByText('Ben left the room')).toBeNull();
    rerender(tree(room({ playerStatuses: ben('active') })));
    expect(screen.getByText('Ben is back')).toBeTruthy();
  });

  it('waits out a dropped connection before saying they left', () => {
    const { rerender } = render(tree(room()));
    rerender(tree(room({ playerStatuses: ben('dropping') })));
    expect(screen.queryByText('Ben left the room')).toBeNull();
    rerender(tree(room({ playerStatuses: ben('gone') })));
    expect(screen.getByText('Ben left the room')).toBeTruthy();
  });

  it('does not replay who left before a refresh', () => {
    // As a refresh arrives: no players yet, then the room as it stands.
    const { rerender } = render(tree(room({ players: [], playerStatuses: {} })));
    rerender(tree(room({ playerStatuses: ben('left') })));
    expect(screen.queryByText('Ben left the room')).toBeNull();
  });

  it('is quiet when the host leaves to take the table to the next game', () => {
    const next = { gameId: 'anitune', by: 'ana', byName: 'Ana' };
    const { rerender } = render(tree(room({ handoff: { next } })));
    rerender(tree(room({ handoff: { next }, playerStatuses: ben('left') })));
    expect(screen.queryByText('Ben left the room')).toBeNull();
  });
});

describe('the last one left', () => {
  const alone = (over) => room({ alone: true, playerStatuses: { ana: 'active', ben: 'left', cy: 'gone' }, ...over });

  it('replaces the game, names who left, and gives it back on a return', () => {
    const seeScores = vi.fn();
    const r = alone({ seeScores });
    const { rerender } = render(tree(r));
    expect(screen.getByRole('heading', { name: 'Everyone else left' })).toBeTruthy();
    expect(screen.getByText(/Ben and Cy left or lost connection/)).toBeTruthy();
    expect(screen.queryByText('The game')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'See the scores' }));
    expect(seeScores).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Back to lobby' }));
    expect(r.returnToLobby).toHaveBeenCalledTimes(1);
    rerender(tree(room()));
    expect(screen.getByText('The game')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Everyone else left' })).toBeNull();
  });

  it('offers no scores where there are none, and waits for the crown', () => {
    render(tree(alone({ isHost: false })));
    expect(screen.queryByRole('button', { name: 'See the scores' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Back to lobby' }).disabled).toBe(true);
  });

  it('never covers a lobby or the final results', () => {
    for (const opts of [{ codeInPage: true }, { nextGame: true }]) {
      const { unmount } = render(tree(alone(), opts));
      expect(screen.getByText('The game')).toBeTruthy();
      unmount();
    }
  });
});

describe('joining as Start was pressed', () => {
  const LATE = /started just before you joined\. You’re in the next one/;

  it('tells whoever was not dealt in, until they dismiss it', () => {
    render(tree(room(), { seats: ['ben', 'cy'] }));
    expect(screen.getByText(LATE).textContent).toMatch(/^This game/);
    expect(screen.getByText('The game')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /dismiss/i }));
    expect(screen.queryByText(LATE)).toBeNull();
  });

  it('says round where each round is dealt afresh, and goes once they are in', () => {
    const { rerender } = render(tree(room(), { seats: ['ben', 'cy'], sitsOut: 'round' }));
    expect(screen.getByText(LATE).textContent).toMatch(/^This round/);
    rerender(tree(room(), { seats: ['ana', 'ben', 'cy'], sitsOut: 'round' }));
    expect(screen.queryByText(LATE)).toBeNull();
  });

  it('says nothing to a player, before a deal, in the lobby or over the results', () => {
    for (const opts of [
      { seats: ['ana', 'ben'] }, { seats: null }, { seats: [] },
      { seats: ['ben'], codeInPage: true }, { seats: ['ben'], nextGame: true },
    ]) {
      const { unmount } = render(tree(room(), opts));
      expect(screen.queryByText(LATE)).toBeNull();
      unmount();
    }
  });
});
