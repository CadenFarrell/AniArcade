// @vitest-environment jsdom
// The short celebrations round a match: the call as it begins, the winner's lights, and a lobby
// seat lighting up. Each is decoration, so what matters is when it does NOT show.
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('../services/firebase', () => ({ firebaseEnabled: false }));
vi.mock('./AddFriends', () => ({ default: () => null }));
vi.mock('./InviteFriends', () => ({ default: () => null }));
import ProfileProvider from '../context/ProfileProvider';
import { LAND_MS, TAKEOVER_MS, arrive } from '../services/moments';
import { CONFETTI_MS } from './Celebrate';
import { PlayerRoster } from './Lobby';
import { CALL_MS } from '../utils/matchOpening';
import { Splash } from './Results';
import RoomShell from './RoomShell';

beforeEach(() => vi.useFakeTimers());
// The timers run out first: `arrive` is undone by one, and would say so to every later test.
afterEach(() => { cleanup(); vi.runOnlyPendingTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); document.querySelector('.match-call')?.remove(); });

const ana = { id: 'ana', name: 'Ana' };
const ben = { id: 'ben', name: 'Ben' };
const room = {
  roomCode: 'AB2CD', myPlayerId: 'ana', isHost: true, hostId: 'ana', players: [ana, ben], dropping: [], syncError: '',
  playerStatuses: { ana: 'active', ben: 'active' }, leaveRoom: vi.fn(),
};

describe('the game\'s name online', () => {
  const tree = (opts) => <StrictMode><RoomShell room={room} onExit={() => {}} {...opts}><p>x</p></RoomShell></StrictMode>;
  const call = () => document.querySelectorAll('.match-call').length;

  it('shows once as the room leaves its lobby, then goes', () => {
    const { rerender } = render(tree({ codeInPage: true }));
    expect(call()).toBe(0);
    rerender(tree());
    expect(call()).toBe(1);
    act(() => vi.advanceTimersByTime(CALL_MS));
    rerender(tree({ sitsOut: 'round' }));
    expect(call()).toBe(0);
  });

  it('stays away from somebody who comes back mid-game', () => {
    render(tree()).rerender(tree({ sitsOut: 'round' }));
    expect(call()).toBe(0);
  });

  it('waits for the first round to be on screen, and is never late for the results', () => {
    const { rerender } = render(tree({ codeInPage: true }));
    rerender(tree({ matchCall: false }));
    expect(call()).toBe(0);
    rerender(tree({ matchCall: false, nextGame: true }));
    rerender(tree());
    expect(call()).toBe(0);
  });
});

describe('the winner', () => {
  const lights = () => document.querySelectorAll('[data-celebrate]').length;
  it('is celebrated on a final result only, and never for a table of one', () => {
    render(<Splash players={[ana]} stamp="Round winner" />);
    render(<Splash celebrate players={[]} stamp="Winner" />);
    render(<Splash celebrate players={[ana]} stamp="Finished" />);
    expect(lights()).toBe(0);
    render(<Splash celebrate players={[ana, ben]} stamp="Draw" />);
    expect(lights()).toBe(1);
  });

  const phase = () => document.querySelector('.confetti')?.dataset.phase ?? null;
  const wait = (ms) => act(() => vi.advanceTimersByTime(ms));

  it('takes over the screen, drops back into the panel, then gets confetti, then it is gone', () => {
    render(<StrictMode><Splash celebrate players={[ana, ben]} stamp="Draw" /></StrictMode>);
    wait(1);
    expect(phase()).toBe('takeover');
    expect(document.querySelectorAll('.takeover-face')).toHaveLength(2);
    // Drawn by the stylesheet: the page says the name once.
    expect(document.querySelector('.takeover-name').dataset.word).toBe('Ana & Ben');
    expect(screen.getAllByText('Ana & Ben')).toHaveLength(1);
    wait(TAKEOVER_MS);
    expect(phase()).toBe('landing');
    wait(LAND_MS);
    expect(phase()).toBe('falling');
    expect(document.querySelector('.takeover')).toBeNull();
    wait(CONFETTI_MS);
    expect(phase()).toBeNull();
  });

  it.each([['a press', () => fireEvent.pointerDown(document.querySelector('.takeover'))], ['a key', () => fireEvent.keyDown(document.body, { key: 'a' })]])(
    'gives the page back at %s', (_, press) => {
      render(<Splash celebrate players={[ana]} stamp="Winner" />);
      wait(1);
      press();
      expect(phase()).toBe('landing');
      wait(LAND_MS);
      expect(document.querySelector('.takeover')).toBeNull();
    },
  );

  it('does not take over results you came back to', () => {
    arrive();
    render(<Splash celebrate players={[ana]} stamp="Winner" />);
    wait(1);
    expect(phase()).toBe('falling');
    expect(document.querySelector('.takeover')).toBeNull();
  });

  it('gets no confetti under reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    render(<Splash celebrate players={[ana]} stamp="Winner" />);
    act(() => vi.advanceTimersByTime(10));
    expect(document.querySelector('.confetti, .takeover')).toBeNull();
  });
});

describe('a lobby seat', () => {
  const tree = (players) => (
    <ProfileProvider>
      <PlayerRoster room={room} players={players} active={players} statuses={room.playerStatuses} tone="pink" />
    </ProfileProvider>
  );
  it('lights up for a newcomer, not for who was already there', () => {
    const { rerender } = render(tree([]));
    rerender(tree([ana]));
    expect(document.querySelectorAll('.seat-taken')).toHaveLength(0);
    rerender(tree([ana, ben]));
    const lit = [...document.querySelectorAll('.seat-taken')];
    expect(lit).toHaveLength(1);
    expect(lit[0].textContent).toContain('Ben');
  });
});
