// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('../services/firebase');

import { renderArcade } from '../testing/arcade';
import { ListBadge, LobbyImport, PlayerRoster } from './Lobby';
import OnlineIdentityCard from './OnlineIdentityCard';

const SHOW = { id: 'a1', title: 'Naruto', characters: [] };
const profile = (animeList) => ({ id: 'ann', name: 'Ann', animeList });
const save = (p) => {
  localStorage.setItem('aniguess_profiles', JSON.stringify({ [p.id]: p }));
  localStorage.setItem('aniarcade_active_profile', p.id);
};
const roster = (p, badgeFor) => (
  <PlayerRoster
    room={{ myPlayerId: 'ann', hostId: 'ann' }}
    players={[p]}
    active={[p]}
    statuses={{}}
    tone="pink"
    badgeFor={badgeFor}
  />
);
const badge = () => <ListBadge count={0} />;

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('where a list is added', () => {
  it('asks a player with no list, in the lobby and before it', () => {
    const p = profile([]);
    save(p);
    renderArcade(<LobbyImport />);
    expect(screen.getByRole('button', { name: 'Add my list' })).toBeTruthy();
    cleanup();
    renderArcade(<OnlineIdentityCard profile={p} stat="0 characters" />);
    expect(screen.getByRole('button', { name: 'Add my list' })).toBeTruthy();
  });

  it('asks nobody whose list is in, or whose game reads none', () => {
    save(profile([SHOW]));
    renderArcade(<LobbyImport />);
    expect(screen.queryByRole('button')).toBeNull();
    cleanup();
    save(profile([]));
    renderArcade(<LobbyImport needed={false} />);
    expect(screen.queryByRole('button')).toBeNull();
    cleanup();
    renderArcade(<OnlineIdentityCard profile={profile([])} stat={null} />);
    expect(screen.queryByRole('button', { name: 'Add my list' })).toBeNull();
  });

  it('keeps updating a list behind your own face', async () => {
    const user = userEvent.setup();
    const p = profile([SHOW]);
    save(p);
    renderArcade(roster(p, badge));
    await user.click(screen.getByRole('button', { name: 'Options for Ann' }));
    await user.click(screen.getByRole('button', { name: 'Update my list' }));
    expect(screen.getByRole('heading', { name: 'Update your anime list' })).toBeTruthy();
  });

  it('offers no list where the lobby reads none', () => {
    const p = profile([SHOW]);
    save(p);
    renderArcade(roster(p, undefined));
    expect(screen.getByRole('button', { name: "Choose Ann's character" })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Options for Ann' })).toBeNull();
  });
});
