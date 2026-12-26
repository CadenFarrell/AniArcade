// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('../services/firebase');

import { renderArcade } from '../testing/arcade';
import AniGuessSettings from '../../games/aniguess/components/AniGuessSettings';
import { DEFAULT_PREFS } from '../../games/aniguess/prefs';
import LobbySettings from './LobbySettings';

afterEach(cleanup);

const room = (over) => ({ isHost: false, hostName: 'Ana', lobbySettings: { value: '{}' }, ...over });
const card = (onChange = vi.fn()) => (
  <AniGuessSettings values={{ ...DEFAULT_PREFS, rounds: 3 }} onChange={onChange} local={false} onReset={vi.fn()} />
);

describe('the settings in a lobby', () => {
  it('shows a guest the host’s card, which they can open and not change', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderArcade(<LobbySettings room={room()}>{card(onChange)}</LobbySettings>);
    expect(screen.getByRole('group', { name: 'Only Ana can change these' })).toBeTruthy();
    const pool = screen.getByLabelText('Characters from');
    expect(pool.matches(':disabled')).toBe(true);
    await user.click(screen.getByRole('checkbox', { name: /Enable Timer/ }));
    expect(onChange).not.toHaveBeenCalled();
    // The fold is not a form control, so it still opens.
    const fold = screen.getByText('More settings').closest('details');
    expect(fold.open).toBe(false);
    // The browser's own click: user-event refuses anything inside a disabled
    // fieldset, where a browser stops only the form controls.
    fireEvent.click(screen.getByText('More settings'));
    expect(fold.open).toBe(true);
    // Nothing that only the host can use.
    expect(screen.queryByText(/You're the host/)).toBeNull();
    expect(screen.queryByText(/Reset to defaults/)).toBeNull();
    expect(screen.queryByRole('button', { name: /Detail/ })).toBeNull();
  });

  it('gives the host the live card', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderArcade(<LobbySettings room={room({ isHost: true })}>{card(onChange)}</LobbySettings>);
    await user.click(screen.getByRole('checkbox', { name: /Enable Timer/ }));
    expect(onChange).toHaveBeenCalledWith('timerEnabled', true);
    expect(screen.getByText(/You're the host/)).toBeTruthy();
  });

  it('says who is picking until the settings arrive', () => {
    renderArcade(<LobbySettings room={room({ lobbySettings: { value: null } })}>{card()}</LobbySettings>);
    expect(screen.getByText('Ana is the host')).toBeTruthy();
    expect(screen.queryByLabelText('Characters from')).toBeNull();
  });
});
