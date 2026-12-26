// @vitest-environment jsdom
//
// The caught fake's guess in the popular pool: a show, then one of its main
// characters, with typing the name always one tap away.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import StealScreen from './StealScreen';
import { loadStillsIndex } from '../../../shared/services/stillsPack';
import { loadPopularCast } from '../../../shared/services/popularCast';
import { renderArcade } from '../../../shared/testing/arcade';

vi.mock('../../../shared/services/firebase');
vi.mock('../../../shared/services/stillsPack', () => ({ loadStillsIndex: vi.fn() }));
vi.mock('../../../shared/services/popularCast', () => ({ loadPopularCast: vi.fn() }));
afterEach(cleanup);

const show = (n, title, alt) => [title, { key: title, file: String(n), title, alt, year: 2015, popularity: n, cover: null }];
const CASTS = { 'Attack on Titan': ['Eren Yeager', 'Mikasa Ackerman'], Frieren: ['Fern'] };
const DIALS = { popularity: 'any', yearFrom: 1960, yearTo: 2100 };

beforeEach(() => {
  loadStillsIndex.mockResolvedValue({
    shows: new Map([show(1, 'Attack on Titan', 'Shingeki no Kyojin'), show(2, 'Frieren', null)]), aliases: new Map(),
  });
  loadPopularCast.mockImplementation(async ([s]) => [{
    title: s.title, characters: CASTS[s.title].map((name) => ({ id: name, name, imageUrl: '' })),
  }]);
});

function mount() {
  const onSteal = vi.fn();
  renderArcade(<StealScreen isMine fakeName="Mika" popular={DIALS} onSteal={onSteal} />);
  return onSteal;
}

// Options answer to mousedown, not click (Combobox says why).
const pickShow = async (user, query, title) => {
  await user.type(screen.getByRole('combobox', { name: /the show you think/i }), query);
  await user.click(await screen.findByRole('option', { name: new RegExp(title) }));
};

describe('PopularSteal', () => {
  it('finds a show by either title, then locks in one of its main characters', async () => {
    const user = userEvent.setup();
    const onSteal = mount();
    expect(screen.getByRole('button', { name: 'Pick a character' }).disabled).toBe(true);
    await pickShow(user, 'shingeki', 'Attack on Titan');
    await user.click(await screen.findByRole('button', { name: 'Mikasa Ackerman' }));
    await user.click(screen.getByRole('button', { name: 'Lock in Mikasa Ackerman' }));
    expect(onSteal).toHaveBeenCalledWith('Mikasa Ackerman', false);
  });

  it('drops the pick when the show changes', async () => {
    const user = userEvent.setup();
    mount();
    await pickShow(user, 'attack', 'Attack on Titan');
    await user.click(await screen.findByRole('button', { name: 'Eren Yeager' }));
    await user.clear(screen.getByRole('combobox'));
    expect(screen.getByRole('button', { name: 'Pick a character' }).disabled).toBe(true);
    await pickShow(user, 'fri', 'Frieren');
    expect(await screen.findByRole('button', { name: 'Fern' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Eren Yeager' })).toBeNull();
  });

  it('says so when a cast will not load, and still takes a typed name', async () => {
    loadPopularCast.mockResolvedValue([]);
    const user = userEvent.setup();
    const onSteal = mount();
    await pickShow(user, 'fri', 'Frieren');
    expect(await screen.findByText(/no characters found/i)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /type it instead/i }));
    await user.type(screen.getByRole('textbox', { name: /the character you think/i }), 'fern');
    await user.click(screen.getByRole('button', { name: 'Lock in fern' }));
    expect(onSteal).toHaveBeenCalledWith('fern', true);
  });

  it('offers typing when the show list itself is out of reach', async () => {
    loadStillsIndex.mockResolvedValue(null);
    mount();
    expect(await screen.findByText(/list of shows didn.t load/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /type it instead/i })).toBeTruthy();
  });
});
