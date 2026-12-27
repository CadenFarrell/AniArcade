// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/firebase', () => ({ firebaseEnabled: false }));

import HostNext from './HostNext';
import { RoomTurnContext } from '../context/roomTurnContext';

afterEach(cleanup);

const players = [{ id: 'sam', name: 'Sam' }, { id: 'ben', name: 'Ben' }, { id: 'kai', name: 'Kai' }];
const all = { sam: 'active', ben: 'active', kai: 'active' };
const mount = (turn, onClick = vi.fn()) => {
  const value = turn && {
    hostId: 'sam', hostName: 'Sam', players, statuses: all, ready: {}, markReady: vi.fn(), ...turn, isHost: turn.myId === 'sam',
  };
  render(<RoomTurnContext.Provider value={value}><HostNext readyKey={2} onClick={onClick}>Next round</HostNext></RoomTurnContext.Provider>);
  return { onClick, markReady: value?.markReady };
};
const button = (name) => screen.queryByRole('button', { name });

describe('HostNext', () => {
  it('is the plain button in local play', async () => {
    const { onClick } = mount(null);
    await userEvent.click(button('Next round'));
    expect(onClick).toHaveBeenCalledOnce();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('lets the host move on at any time, and says who is still reading', async () => {
    // Kai's is from the round before, so it does not count.
    const { onClick } = mount({ myId: 'sam', ready: { ben: '2', kai: '1' } });
    expect(screen.getByRole('status').textContent).toBe('1 of 2 ready. Waiting for Kai.');
    await userEvent.click(button('Next round'));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('does not wait for someone who left', () => {
    mount({ myId: 'sam', ready: { ben: '2' }, statuses: { ...all, kai: 'left' } });
    expect(screen.getByRole('status').textContent).toBe('They’re ready.');
  });

  it('gives a guest Ready, never Next', async () => {
    const { onClick, markReady } = mount({ myId: 'ben' });
    expect(button('Next round')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('Waiting for Sam to continue.');
    await userEvent.click(button('Ready'));
    expect(markReady).toHaveBeenCalledWith('2');
    expect(onClick).not.toHaveBeenCalled();
  });

  it('gives a guest Ready from Enter too, never Next', () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
    const { onClick, markReady } = mount({ myId: 'ben' });
    clock.mockReturnValue(1000);
    fireEvent.keyDown(document.body, { key: 'Enter' });
    clock.mockRestore();
    expect(markReady).toHaveBeenCalledWith('2');
    expect(onClick).not.toHaveBeenCalled();
  });

  it('shows a guest who has said so', () => {
    mount({ myId: 'ben', ready: { ben: '2' } });
    expect(button('Ready ✓').disabled).toBe(true);
  });
});
