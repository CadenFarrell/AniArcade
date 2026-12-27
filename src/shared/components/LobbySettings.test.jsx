// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('../services/firebase');

import { renderArcade } from '../testing/arcade';
import AniGuessSettings from '../../games/aniguess/components/AniGuessSettings';
import { AXES } from '../../games/anirank/axes';
import { DEFAULT_PREFS } from '../../games/aniguess/prefs';
import { POOLS } from '../showGuess/popularPool';
import LobbySettings from './LobbySettings';

afterEach(cleanup);

const modules = import.meta.glob('../../games/*/components/*Settings.jsx', { eager: true });
const prefsOf = import.meta.glob('../../games/*/prefs.js', { eager: true });
const CARDS = Object.entries(modules).map(([path, mod]) => {
  const game = path.split('/')[3];
  return [game, mod.default, prefsOf[`../../games/${game}/prefs.js`].DEFAULT_PREFS];
});

const room = (over) => ({ isHost: false, hostName: 'Ana', lobbySettings: { value: '{}' }, ...over });
const card = (onChange = vi.fn()) => (
  <AniGuessSettings values={{ ...DEFAULT_PREFS, rounds: 3 }} onChange={onChange} local={false} onReset={vi.fn()} />
);

describe('the settings in a lobby', () => {
  it('shows a guest the host’s card in words, which they can open and not change', () => {
    const { container } = renderArcade(<LobbySettings room={room()}>{card()}</LobbySettings>);
    expect(screen.getByRole('group', { name: 'Only Ana can change these' })).toBeTruthy();
    expect(container.querySelector('input, select, textarea')).toBeNull();
    expect(screen.getByText('Turn timer').parentElement.textContent).toBe('Turn timerOff');
    expect(screen.getByText('Rounds').parentElement.textContent).toBe('Rounds3');
    expect(screen.getByText('Characters from').nextSibling.textContent).toBe(POOLS[0].label);
    // The fold is not a form control, so it still opens.
    const fold = screen.getByText('More settings').closest('details');
    expect(fold.open).toBe(false);
    // The browser's own click: user-event refuses anything inside a disabled
    // fieldset, where a browser stops only the form controls.
    fireEvent.click(screen.getByText('More settings'));
    expect(fold.open).toBe(true);
    // One place a line, never packed into one with commas.
    expect([...container.querySelectorAll('li')].map((li) => li.textContent))
      .toEqual(['1st place: 3', '2nd place: 2', '3rd place: 1', 'Everyone else: 0']);
    // Nothing that only the host can use.
    expect(screen.queryByText(/You're the host/)).toBeNull();
    expect(screen.queryByText(/Reset to defaults/)).toBeNull();
    expect(screen.queryByRole('button', { name: /Detail/ })).toBeNull();
  });

  // Every card, so a control nobody taught to be words shows up here.
  it.each(CARDS)('leaves a guest nothing to press in %s', async (path, Card, prefs) => {
    const players = [{ id: 'a', name: 'Ana', animeList: [] }, { id: 'b', name: 'Ben', animeList: [] }];
    const { container } = renderArcade(
      <LobbySettings room={room()}>
        <Card
          {...prefs} values={prefs} players={players} playerCount={2} online local={false} host onChange={vi.fn()} onReset={vi.fn()}
          poolEntries={[]} customCategories={[]} axis={AXES[0]} noun="characters" remembered={prefs} eligible={0}
        />
      </LobbySettings>,
    );
    expect(container.querySelector('input, select, textarea')).toBeNull();
    // Nor a line about something only the host can do.
    expect(container.textContent).not.toMatch(/Between \d+ and|categories you wrote|OffOff/);
    // Mode buttons stay for LobbySettings.css to draw flat; each is one of a picked set.
    for (const b of container.querySelectorAll('button')) expect(b.matches(':disabled')).toBe(true);
  });

  it('gives the host the live card', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderArcade(<LobbySettings room={room({ isHost: true })}>{card(onChange)}</LobbySettings>);
    await user.click(screen.getByRole('checkbox', { name: /Turn timer/ }));
    expect(onChange).toHaveBeenCalledWith('timerEnabled', true);
    expect(screen.getByText(/You're the host/)).toBeTruthy();
  });

  it('says who is picking until the settings arrive', () => {
    renderArcade(<LobbySettings room={room({ lobbySettings: { value: null } })}>{card()}</LobbySettings>);
    expect(screen.getByText('Ana is the host')).toBeTruthy();
    expect(screen.queryByLabelText('Characters from')).toBeNull();
  });
});
