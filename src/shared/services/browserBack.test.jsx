// @vitest-environment jsdom
//
// The browser's back button, through the real history: which way back it presses, and how many
// spare entries are kept above the page. Chrome's rule about presses in a row is not in jsdom.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('./firebase', () => ({ firebaseEnabled: false }));
import RoomShell from '../components/RoomShell';
import ResumePrompt from '../components/ResumePrompt';
import { BACK, useBrowserBack } from '../hooks/useBrowserBack';
import { HubButton, Modal, Screen } from '../ui';
import { SPARES, startBrowserBack } from './browserBack';

const spares = () => window.history.state?.aniBack ?? 0;
const settled = () => act(() => new Promise((r) => { setTimeout(r, 120); }));
const pressBack = async () => {
  await act(() => new Promise((r) => {
    window.addEventListener('popstate', () => r(), { once: true });
    window.history.back();
  }));
  await settled();
};
const touch = async () => { fireEvent.pointerUp(document.body); await settled(); };

function Way({ run, level = BACK.STEP }) {
  useBrowserBack(run, level);
  return null;
}

let stop;
beforeEach(() => { stop = startBrowserBack(); });
afterEach(async () => {
  cleanup();
  await settled(); // the spares go with the last way back
  stop();
  expect(spares()).toBe(0);
});

describe('which way back it presses', () => {
  it('takes the highest level, then the newest', async () => {
    const [home, step, ask, older, newer] = Array.from({ length: 5 }, () => vi.fn());
    const { rerender } = render(<><Way run={ask} level={BACK.ASK} /><Way run={step} /><Way run={home} level={BACK.HOME} /></>);
    await touch();
    await pressBack();
    expect([ask, step, home].map((f) => f.mock.calls.length)).toEqual([1, 0, 0]);

    rerender(<><Way key="a" run={older} /><Way key="b" run={newer} /></>);
    await touch();
    await pressBack();
    expect([older, newer].map((f) => f.mock.calls.length)).toEqual([0, 1]);
  });

  it('ignores a press while the scene is changing', async () => {
    const run = vi.fn();
    render(<><Way run={run} /><div data-wipe="" /></>);
    await touch();
    await pressBack();
    expect(run).not.toHaveBeenCalled();
  });

  it('closes a dialog a stray tap would close, and no other', async () => {
    const close = vi.fn();
    const under = vi.fn();
    const { rerender } = render(<><Way run={under} level={BACK.ASK} /><Modal onClose={close}>Hi</Modal></>);
    await touch();
    await pressBack();
    expect(close).toHaveBeenCalledTimes(1);
    rerender(<><Way run={under} level={BACK.ASK} /><Modal onClose={close} closeOnBackdrop={false}>Hi</Modal></>);
    await pressBack();
    rerender(<><Way run={under} level={BACK.ASK} /><Modal onClose={close} dismissible={false}>Hi</Modal></>);
    await pressBack();
    expect(close).toHaveBeenCalledTimes(1);
    expect(under).not.toHaveBeenCalled();
  });

  it('leaves the setup screen under "Resume Game?" rather than throw the game away', async () => {
    const [discard, back] = [vi.fn(), vi.fn()];
    render(<Screen onBack={back}><ResumePrompt onResume={() => {}} onDiscard={discard} /></Screen>);
    await touch();
    await pressBack();
    expect(back).toHaveBeenCalledTimes(1);
    expect(discard).not.toHaveBeenCalled();
  });

  it('asks before leaving a room, and a second press leaves for the hub', async () => {
    const [leaveRoom, step, onExit] = [vi.fn(), vi.fn(), vi.fn()];
    const room = {
      roomCode: 'AB2CD', myPlayerId: 'ana', isHost: true, players: [{ id: 'ana', name: 'Ana' }], dropping: [],
      syncError: '', playerStatuses: { ana: 'active' }, leaveRoom,
    };
    render(<RoomShell room={room} onExit={onExit} codeInPage><Screen onBack={step}>Lobby</Screen></RoomShell>);
    await touch();
    await pressBack();
    expect(screen.getByRole('heading', { name: 'Leave the room?' })).toBeTruthy();
    expect(leaveRoom).not.toHaveBeenCalled();
    await pressBack();
    expect(screen.queryByRole('heading', { name: 'Leave the room?' })).toBeNull();
    expect([leaveRoom, onExit, step].map((f) => f.mock.calls.length)).toEqual([1, 1, 0]);
  });

  it('only closes a question that a tap asked', async () => {
    const onExit = vi.fn();
    render(<HubButton onClick={onExit} confirm="Your game is saved." />);
    fireEvent.click(screen.getByRole('button', { name: 'Hub' }));
    await touch();
    await pressBack();
    expect(screen.queryByRole('heading', { name: 'Leave the game?' })).toBeNull();
    expect(onExit).not.toHaveBeenCalled();
  });
});

describe('the spare entries', () => {
  it('waits for a touch, and tops up only on the next one', async () => {
    render(<Way run={() => {}} />);
    await settled();
    expect(spares()).toBe(0);
    await touch();
    expect(spares()).toBe(SPARES);
    await pressBack();
    await pressBack();
    expect(spares()).toBe(SPARES - 2);
    await touch();
    expect(spares()).toBe(SPARES);
  });

  it('goes when there is nothing to go back to, without pressing anything', async () => {
    const run = vi.fn();
    const { rerender } = render(<Way run={run} />);
    await touch();
    rerender(<Way run={null} />);
    await waitFor(() => expect(spares()).toBe(0));
    expect(run).not.toHaveBeenCalled();
    // Forward onto a spare that is still ahead is not somewhere to be.
    await act(async () => { window.history.forward(); });
    await settled();
    await waitFor(() => expect(spares()).toBe(0));
  });

  it('stays while one screen replaces another', async () => {
    const { rerender } = render(<Way key="a" run={() => {}} />);
    await touch();
    const go = vi.spyOn(window.history, 'go');
    rerender(<Way key="b" run={() => {}} />);
    await settled();
    expect(go).not.toHaveBeenCalled();
    go.mockRestore();
  });

  it('carries on after a refresh', async () => {
    const run = vi.fn();
    render(<Way run={run} />);
    await touch();
    stop();
    stop = startBrowserBack();
    await pressBack();
    expect(run).toHaveBeenCalledTimes(1);
    expect(spares()).toBe(SPARES - 1);
  });
});
