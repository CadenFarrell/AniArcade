// @vitest-environment jsdom
// The sounds that go with the short animations round a match: each once, at its moment, and never
// for something you came back to or that reduced motion keeps still.
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('../services/firebase', () => ({ firebaseEnabled: false }));
vi.mock('../services/sound', () => ({ playCue: vi.fn(), playSound: vi.fn(), soundSupported: () => false }));
vi.mock('./AddFriends', () => ({ default: () => null }));
vi.mock('./InviteFriends', () => ({ default: () => null }));
import ProfileProvider from '../context/ProfileProvider';
import { playCue } from '../services/sound';
import { WIN_AT_MS, jingleLeft } from '../services/moments';
import Handoff from './Handoff';
import { PlayerRoster } from './Lobby';
import { GO_MS, callMatch } from './matchCall';
import ResumePrompt from './ResumePrompt';
import { Splash } from './Results';
import RoomShell from './RoomShell';

const game = { title: 'AniGuess', accent: 'pink' };
const heard = (...names) => playCue.mock.calls.map(([n]) => n).filter((n) => names.includes(n));
const wait = (ms) => act(() => vi.advanceTimersByTime(ms));
// The first tick on its own: what it starts is only scheduled once React has drawn it.
const settle = () => { wait(0); wait(5000); };
const still = () => vi.stubGlobal('matchMedia', () => ({ matches: true }));

beforeEach(() => { vi.useFakeTimers(); playCue.mockClear(); });
afterEach(() => { cleanup(); settle(); vi.useRealTimers(); vi.unstubAllGlobals(); document.querySelector('.match-call')?.remove(); });

const ana = { id: 'ana', name: 'Ana' };
const ben = { id: 'ben', name: 'Ben' };
const cat = { id: 'cat', name: 'Cat' };
const room = {
  roomCode: 'AB2CD', myPlayerId: 'ana', isHost: true, hostId: 'ana', players: [ana, ben], dropping: [], syncError: '',
  playerStatuses: { ana: 'active', ben: 'active', cat: 'active' }, leaveRoom: vi.fn(),
};
const shell = (child, opts) => <StrictMode><RoomShell room={room} onExit={() => {}} {...opts}>{child}</RoomShell></StrictMode>;
const won = <Splash celebrate players={[ana]} stamp="Winner" />;

describe('the win jingle', () => {
  it('plays once, just after the stamp, and has the unlock chime wait', () => {
    render(<StrictMode>{won}</StrictMode>);
    wait(0);
    expect(heard('stamp', 'win')).toEqual(['stamp']);
    expect(jingleLeft()).toBeGreaterThan(1400);
    wait(WIN_AT_MS);
    expect(heard('stamp', 'win')).toEqual(['stamp', 'win']);
    settle();
    expect(heard('win')).toHaveLength(1);
    expect(jingleLeft()).toBe(0);
  });

  it('is only for a final winner', () => {
    render(<Splash players={[ana]} stamp="Round winner" />);
    render(<Splash celebrate players={[ana]} stamp="Finished" />);
    settle();
    expect(heard('win')).toEqual([]);
  });

  it('is silent with reduced motion, and holds nothing up', () => {
    still();
    render(won);
    settle();
    expect(heard('win')).toEqual([]);
    expect(jingleLeft()).toBe(0);
  });

  it('is silent on results you rejoin, and plays for the next ones', () => {
    const { rerender } = render(shell(won, { nextGame: true }));
    settle();
    expect(heard('win')).toEqual([]);
    rerender(shell(<p>playing</p>));
    rerender(shell(won, { nextGame: true }));
    settle();
    expect(heard('win')).toHaveLength(1);
  });

  it('plays for a room you have been in since its lobby', () => {
    const { rerender } = render(shell(<p>lobby</p>, { codeInPage: true }));
    rerender(shell(won, { nextGame: true }));
    settle();
    expect(heard('win')).toHaveLength(1);
  });
});

describe('the game\'s name as a match begins', () => {
  it('is two notes, and one pair however fast it is called again', () => {
    callMatch(game);
    expect(heard('ready', 'go')).toEqual(['ready']);
    expect([...document.querySelectorAll('.match-call > span')].map((s) => s.dataset.word)).toEqual(['Ani', 'Guess']);
    wait(GO_MS);
    expect(heard('ready', 'go')).toEqual(['ready', 'go']);
    callMatch(game);
    callMatch(game);
    settle();
    expect(heard('go')).toHaveLength(2);
  });

  it('is silent when the call is not shown', () => {
    still();
    callMatch(game);
    settle();
    expect(heard('ready', 'go')).toEqual([]);
  });

  it('sounds once as a room leaves its lobby, never for a rejoin', () => {
    const { rerender } = render(shell(<p>x</p>, { codeInPage: true }));
    rerender(shell(<p>x</p>));
    settle();
    expect(heard('ready', 'go')).toEqual(['ready', 'go']);
    cleanup();
    render(shell(<p>x</p>));
    settle();
    expect(heard('ready', 'go')).toHaveLength(2);
  });
});

describe('the pass-the-device card', () => {
  const card = (player) => <StrictMode><Handoff player={player} onReady={() => {}} /></StrictMode>;

  it('flips once for each player', () => {
    const { rerender } = render(card(ana));
    rerender(card({ ...ana }));
    expect(heard('flip')).toHaveLength(1);
    rerender(card(ben));
    rerender(card(ana));
    expect(heard('flip')).toHaveLength(3);
  });

  it('is silent with reduced motion, and under the game\'s name', () => {
    callMatch(game);
    render(card(ana));
    cleanup();
    document.querySelector('.match-call').remove();
    still();
    render(card(ana));
    expect(heard('flip')).toEqual([]);
  });

  it('is silent on the game you resumed, and flips for the next player', () => {
    const { rerender } = render(<ResumePrompt onResume={() => rerender(card(ana))} onDiscard={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Resume Game' }));
    screen.getByRole('button', { name: /I'm Ana/ });
    expect(heard('flip')).toEqual([]);
    wait(1);
    rerender(card(ben));
    expect(heard('flip')).toHaveLength(1);
  });
});

describe('the lobby', () => {
  const tree = (players) => (
    <StrictMode>
      <ProfileProvider>
        <PlayerRoster room={room} players={players} active={players} statuses={room.playerStatuses} tone="pink" />
      </ProfileProvider>
    </StrictMode>
  );

  it('dings once for a newcomer, never for who was there, for you, or for somebody back', () => {
    const { rerender } = render(tree([]));
    rerender(tree([ben]));
    rerender(tree([ben, ana]));
    expect(heard('ding')).toEqual([]);
    rerender(tree([ben, ana, cat]));
    rerender(tree([{ ...ben }, ana, cat]));
    expect(heard('ding')).toHaveLength(1);
    rerender(tree([ben, ana]));
    rerender(tree([ben, ana, cat]));
    expect(heard('ding')).toHaveLength(1);
  });

  it('dings for somebody back in the room, in the lobby or mid-game', () => {
    const at = (ben, opts) => shell(<p>x</p>, { room: { ...room, playerStatuses: { ana: 'active', ben } }, ...opts });
    [{ codeInPage: true }, {}].forEach((opts, i) => {
      const { rerender } = render(at('active', opts));
      rerender(at('left', opts));
      expect(heard('ding')).toHaveLength(i);
      rerender(at('active', opts));
      expect(heard('ding')).toHaveLength(i + 1);
      cleanup();
    });
  });

  it('is silent with reduced motion', () => {
    still();
    render(tree([ana])).rerender(tree([ana, ben]));
    expect(heard('ding')).toEqual([]);
  });
});
