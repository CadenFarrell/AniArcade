// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('../services/firebase');

import { renderArcade } from '../testing/arcade';
import AniGuessSettings from '../../games/aniguess/components/AniGuessSettings';
import { AXES } from '../../games/anirank/axes';
import { CHARACTER_POOLS, DEFAULT_PREFS, TIMER_SECONDS } from '../../games/aniguess/prefs';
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
    expect(screen.getByRole('group', { name: /^Only Ana can change these/ })).toBeTruthy();
    expect(container.querySelector('input, select, textarea')).toBeNull();
    // Every choice, the host's one marked.
    const choices = (name) => [...screen.getByText(name).nextSibling.children];
    expect(choices('Turn timer').map((li) => li.textContent)).toEqual(
      ['Off (picked)', ...TIMER_SECONDS.map((n) => `${n} seconds`)],
    );
    expect(screen.getByText('Rounds').parentElement.textContent).toBe('Rounds31 to 20, or Endless');
    // With a line of its own where the name is not enough.
    expect(choices('Characters from').map((li) => li.textContent)).toEqual(
      CHARACTER_POOLS.map((p, i) => `${p.label}${i ? '' : ' (picked)'}${p.blurb}`),
    );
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
    expect(container.textContent).not.toMatch(/Between \d+ and|categories you wrote/);
    // Every list of choices says which one the host picked, and only one.
    for (const list of container.querySelectorAll('.setting-options')) {
      expect(list.querySelectorAll('[data-picked]'), list.textContent).toHaveLength(1);
    }
    // Mode buttons stay for LobbySettings.css to draw flat; each is one of a picked set.
    for (const b of container.querySelectorAll('button')) expect(b.matches(':disabled')).toBe(true);
  });

  it('gives the host the live card', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderArcade(<LobbySettings room={room({ isHost: true })}>{card(onChange)}</LobbySettings>);
    await user.selectOptions(screen.getByLabelText('Turn timer'), '60 seconds');
    expect(onChange).toHaveBeenCalledWith('timerEnabled', true);
    expect(screen.getByText(/You're the host/)).toBeTruthy();
  });

  it('offers a guest every choice the host has, in every card', () => {
    const players = [{ id: 'a', name: 'Ana', animeList: [] }, { id: 'b', name: 'Ben', animeList: [] }];
    for (const [game, Card, prefs] of CARDS) {
      const props = {
        ...prefs, values: prefs, players, playerCount: 2, online: true, local: false, host: true, onChange: vi.fn(), onReset: vi.fn(),
        poolEntries: [], customCategories: [], axis: AXES[0], noun: 'characters', remembered: prefs, eligible: 0,
      };
      const host = renderArcade(<Card {...props} />);
      const lists = [...host.container.querySelectorAll('select')].map((s) => s.options.length);
      host.unmount();
      const guest = renderArcade(<LobbySettings room={room()}><Card {...props} /></LobbySettings>);
      const read = [...guest.container.querySelectorAll('.setting-options')].map((l) => l.children.length);
      for (const n of lists) expect(read, game).toContain(n);
      guest.unmount();
    }
  });

  it('says who is picking until the settings arrive', () => {
    renderArcade(<LobbySettings room={room({ lobbySettings: { value: null } })}>{card()}</LobbySettings>);
    expect(screen.getByText('Ana is the host')).toBeTruthy();
    expect(screen.queryByLabelText('Characters from')).toBeNull();
  });
});
