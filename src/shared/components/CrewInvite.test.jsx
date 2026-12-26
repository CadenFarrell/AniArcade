// @vitest-environment jsdom
//
// The room's crew invite on each device: nothing is joined, and nothing is
// written, until its own press. smoke/crew.smoke.test.js runs the writes.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { storage } from '../services/storage';
import { CREWS_KEY } from '../utils/crew';

const crew = vi.hoisted(() => ({ joinCrew: null, createCrew: null }));
vi.mock('../services/firebase', () => ({ firebaseEnabled: false }));
vi.mock('../services/crew', async (original) => ({
  ...await original(),
  joinCrew: (...a) => crew.joinCrew(...a),
  createCrew: (...a) => crew.createCrew(...a),
}));
const { default: CrewInvite } = await import('./CrewInvite');

const FRIDAY = { code: 'FRDAY', name: 'Friday Crew' };
const invite = { ...FRIDAY, by: 'ana', byName: 'Ana', joined: ['ana'] };
const inviteCrew = vi.fn(async () => {});
const markCrewJoined = vi.fn(async () => {});
const room = (over = {}, roomCode = 'AAAAA') => ({
  roomCode,
  myPlayerId: 'ben',
  players: [{ id: 'ana', name: 'Ana' }, { id: 'ben', name: 'Ben' }, { id: 'cat', name: 'Cat' }],
  playerStatuses: { cat: 'left' },
  handoff: { crew: { invite: null, inviteCrew, markCrewJoined, ...over } },
});
const remember = (c) => { storage.setItem(CREWS_KEY, [c]); return c; };
const press = (user, name) => user.click(screen.getByRole('button', { name }));

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  crew.joinCrew = vi.fn(async () => remember(FRIDAY));
  crew.createCrew = vi.fn(async (name) => remember({ code: 'NEWCR', name }));
});
afterEach(cleanup);

describe('being invited', () => {
  it('joins on this device’s press, then tells the table', async () => {
    const user = userEvent.setup();
    render(<CrewInvite room={room({ invite })} />);
    expect(screen.getByRole('heading', { name: 'Ana invited you to Friday Crew' })).toBeTruthy();
    expect(crew.joinCrew).not.toHaveBeenCalled();
    await press(user, 'Join');
    expect(crew.joinCrew).toHaveBeenCalledWith('FRDAY');
    await waitFor(() => expect(markCrewJoined).toHaveBeenCalledWith('FRDAY'));
    // Cat left the room, so the two still here are everyone.
    expect(screen.getByRole('status').textContent).toContain('Everyone here is in.');
  });

  it('writes nothing on Not now, stays answered, and can still be joined', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<CrewInvite room={room({ invite }, 'BBBBB')} />);
    await press(user, 'Not now');
    unmount();
    render(<CrewInvite room={room({ invite }, 'BBBBB')} />);
    expect(screen.queryByRole('heading')).toBe(null);
    expect(crew.joinCrew).not.toHaveBeenCalled();
    expect(markCrewJoined).not.toHaveBeenCalled();
    await press(user, 'Join Friday Crew');
    expect(crew.joinCrew).toHaveBeenCalledWith('FRDAY');
  });

  it('says why a join failed, and offers it again', async () => {
    const user = userEvent.setup();
    crew.joinCrew = vi.fn(async () => { throw new Error('There is no crew FRDAY.'); });
    render(<CrewInvite room={room({ invite }, 'CCCCC')} />);
    await press(user, 'Join');
    expect(await screen.findByText('There is no crew FRDAY.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Join' }).disabled).toBe(false);
    expect(markCrewJoined).not.toHaveBeenCalled();
  });

  it('is not asked by a device already in the crew, which says so', async () => {
    remember(FRIDAY);
    render(<CrewInvite room={room({ invite })} />);
    expect(screen.queryByRole('button', { name: 'Join' })).toBe(null);
    await waitFor(() => expect(markCrewJoined).toHaveBeenCalledWith('FRDAY'));
  });
});

describe('inviting', () => {
  it('offers a crew this device is in', async () => {
    const user = userEvent.setup();
    remember(FRIDAY);
    render(<CrewInvite room={room()} />);
    await press(user, 'Invite everyone to a crew');
    await press(user, 'Invite to Friday Crew');
    expect(inviteCrew).toHaveBeenCalledWith(FRIDAY);
  });

  it('starts one on the spot, named after the player by default', async () => {
    const user = userEvent.setup();
    render(<CrewInvite room={room()} />);
    await press(user, 'Invite everyone to a crew');
    await press(user, 'Start a crew and invite');
    expect(crew.createCrew).toHaveBeenCalledWith('Ben’s crew');
    await waitFor(() => expect(inviteCrew).toHaveBeenCalledWith({ code: 'NEWCR', name: 'Ben’s crew' }));
  });

  it('has nobody to invite in a room of one', () => {
    const { container } = render(<CrewInvite room={{ ...room(), players: [{ id: 'ben', name: 'Ben' }] }} />);
    expect(container.textContent).toBe('');
  });
});
