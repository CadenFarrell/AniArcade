// @vitest-environment jsdom
//
// The hand-picking list's show posters. What must hold: a show with a cover
// gets its poster beside the title, a show without one (seed, hand-made) gets
// NO image rather than a grey box, a cover that fails to load hides itself,
// and the words the playtest bots press ("Pick <name>", the titles) do not move.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AnimeBrowser from './AnimeBrowser';
import { renderArcade } from '../../../shared/testing/arcade';

vi.mock('../../../shared/services/firebase', () => ({ firebaseEnabled: false }));

afterEach(cleanup);

const char = (id, name) => ({ id, name, role: 'MAIN', gender: 'Female', imageUrl: '' });

const LIST = [
  { id: 'a1', title: 'Frieren', coverImageUrl: 'https://img.example/frieren.jpg', characters: [char('c1', 'Fern')] },
  { id: 'a2', title: 'Hand Made Show', characters: [char('c2', 'Nobody')] },
];

function mount() {
  const onSelect = vi.fn();
  const { container } = renderArcade(
    <AnimeBrowser
      animeList={LIST}
      guesserName="Mika"
      actionLabel="Pick"
      onSelect={onSelect}
      onBack={() => {}}
      emptyMessage="none"
    />
  );
  return { container, onSelect };
}

// The posters are alt="" (the title names the show), so they are found by src.
const posters = (container) => [...container.querySelectorAll('img[src*="img.example"]')];

describe('AnimeBrowser over the popular pool', () => {
  const SHOWS = [
    { id: 's1', title: 'Attack on Titan', alt: 'Shingeki no Kyojin', characters: null },
    { id: 's2', title: 'Frieren', alt: null, characters: null },
  ];
  const browse = (animeList, onOpenShow = vi.fn(), onSelect = vi.fn()) => ({
    onOpenShow, onSelect,
    ui: <AnimeBrowser animeList={animeList} guesserName="Mika" actionLabel="Pick" onOpenShow={onOpenShow} onSelect={onSelect} onBack={() => {}} emptyMessage="none" />,
  });

  it('asks for a cast only when its show is opened, then offers it', async () => {
    const first = browse(SHOWS);
    const { unmount } = renderArcade(first.ui);
    expect(first.onOpenShow).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: /Frieren/ }));
    expect(first.onOpenShow).toHaveBeenCalledWith(SHOWS[1]);
    expect(screen.getByText(/loading characters/i)).toBeTruthy();
    unmount();

    const loaded = browse([SHOWS[0], { ...SHOWS[1], characters: [char('c1', 'Fern')] }]);
    renderArcade(loaded.ui);
    await userEvent.click(screen.getByRole('button', { name: /Frieren/ }));
    await userEvent.click(screen.getByRole('button', { name: /^Pick\s*Fern$/ }));
    expect(loaded.onSelect).toHaveBeenCalledWith(expect.objectContaining({ name: 'Fern', series: 'Frieren' }));
  });

  it('searches show titles, the other title included, and fetches nothing by itself', async () => {
    const { ui, onOpenShow } = browse(SHOWS);
    renderArcade(ui);
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search shows' }), 'shingeki');
    expect(screen.getByRole('button', { name: /Attack on Titan/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Frieren/ })).toBeNull();
    expect(onOpenShow).not.toHaveBeenCalled();
  });

  it('says so when a show has nobody to offer', async () => {
    renderArcade(browse([{ ...SHOWS[0], characters: [] }]).ui);
    await userEvent.click(screen.getByRole('button', { name: /Attack on Titan/ }));
    expect(screen.getByText(/no characters loaded/i)).toBeTruthy();
  });
});

describe('AnimeBrowser posters', () => {
  it('draws a poster only for a show that has a cover', () => {
    const { container } = mount();
    const shown = posters(container);
    expect(shown).toHaveLength(1);
    expect(shown[0].getAttribute('src')).toBe('https://img.example/frieren.jpg');
    expect(shown[0].closest('button').textContent).toContain('Frieren');
    expect(screen.getByRole('button', { name: /Hand Made Show/ })).toBeTruthy();
  });

  it('hides a poster that fails to load, keeping the title', () => {
    const { container } = mount();
    fireEvent.error(posters(container)[0]);
    expect(posters(container)).toHaveLength(0);
    expect(screen.getByRole('button', { name: /Frieren/ })).toBeTruthy();
  });

  it('keeps the posters while searching, and the Pick buttons unchanged', async () => {
    const { container, onSelect } = mount();
    await userEvent.type(screen.getByRole('searchbox', { name: /search shows/i }), 'fern');
    expect(posters(container)).toHaveLength(1);
    // \s* because jsdom's name computation drops the sr-only span's leading
    // space ("PickFern"); a browser reads "Pick Fern".
    await userEvent.click(screen.getByRole('button', { name: /^Pick\s*Fern$/ }));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ name: 'Fern', series: 'Frieren' }));
  });
});
