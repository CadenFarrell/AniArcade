// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ProfileProvider from './ProfileProvider';
import { useProfileStore } from './profileContext';

vi.mock('../services/firebase', () => ({ firebaseEnabled: false }));
afterEach(() => { cleanup(); localStorage.clear(); });

function Names() {
  const { profiles, nameStyle, setNameStyle } = useProfileStore();
  return (
    <>
      <p>{profiles.ann.animeList[0].characters.map((c) => c.name).join(', ')}</p>
      <button type="button" onClick={() => setNameStyle(nameStyle === 'english' ? 'japanese' : 'english')}>switch</button>
    </>
  );
}

// A list saved before dub names existed: nothing is imported again.
it('hands a saved list out in the names this device reads, and remembers the switch', async () => {
  localStorage.setItem('aniguess_profiles', JSON.stringify({
    ann: {
      id: 'ann',
      name: 'Ann',
      animeList: [{ id: 'anilist_anime_527', title: 'Pokémon', characters: [{ id: 'anilist_2473', name: 'Satoshi' }, { id: 'anilist_80', name: 'Light Yagami' }] }],
    },
  }));
  const view = render(<ProfileProvider><Names /></ProfileProvider>);
  await waitFor(() => expect(screen.getByText('Ash Ketchum, Light Yagami')).toBeTruthy());
  await userEvent.click(screen.getByRole('button', { name: 'switch' }));
  // The family-first list downloads on the switch.
  await waitFor(() => expect(screen.getByText('Satoshi, Yagami Light')).toBeTruthy());
  view.unmount();
  render(<ProfileProvider><Names /></ProfileProvider>);
  await waitFor(() => expect(screen.getByText('Satoshi, Yagami Light')).toBeTruthy());
});
