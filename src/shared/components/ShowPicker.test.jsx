// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { useState } from 'react';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('../services/firebase', () => ({ firebaseEnabled: false }));

const { default: ShowPicker } = await import('./ShowPicker');

const show = (title) => ({ id: title, title, characters: [] });
const players = [
  { id: 'mia', name: 'Mia', animeList: [show('Frieren'), show('Gundam Wing'), show('Gundam SEED')] },
  { id: 'leo', name: 'Leo', animeList: [show('Frieren'), show('Bocchi the Rock!')] },
];

// The card's side of it: one settings value, replaced on every change.
function Harness({ initial = [], onPick = () => {}, onlyShows = null }) {
  const [off, setOff] = useState(initial);
  return (
    <ShowPicker
      players={players}
      showsOff={off}
      onChange={(v) => { setOff(v); onPick(v); }}
      onlyShows={onlyShows}
    />
  );
}

afterEach(cleanup);

const dialog = () => screen.getByRole('dialog');
const box = (title) => within(dialog()).getByRole('checkbox', { name: new RegExp(title) });

describe('ShowPicker', () => {
  it('starts with every show on, and says so', () => {
    render(<Harness />);
    expect(screen.getByText('All 4 shows on this table\'s lists.')).toBeTruthy();
  });

  it('unticks a show into the pick, and ticks it back out', async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    render(<Harness onPick={onPick} />);
    await user.click(screen.getByRole('button', { name: 'Choose shows' }));
    expect(box('Frieren').checked).toBe(true);

    await user.click(box('Frieren'));
    expect(onPick).toHaveBeenLastCalledWith(['frieren']);
    expect(box('Frieren').checked).toBe(false);
    expect(within(dialog()).getByText('3 of 4 on')).toBeTruthy();

    await user.click(box('Frieren'));
    expect(onPick).toHaveBeenLastCalledWith([]);
  });

  it('applies Clear and Select all to the filtered rows only', async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    render(<Harness onPick={onPick} />);
    await user.click(screen.getByRole('button', { name: 'Choose shows' }));

    await user.type(within(dialog()).getByRole('textbox', { name: 'Filter shows' }), 'gundam');
    await user.click(within(dialog()).getByRole('button', { name: 'Clear' }));
    expect(new Set(onPick.mock.lastCall[0])).toEqual(new Set(['gundam wing', 'gundam seed']));

    await user.clear(within(dialog()).getByRole('textbox', { name: 'Filter shows' }));
    expect(box('Frieren').checked).toBe(true);
    expect(box('Gundam Wing').checked).toBe(false);

    await user.type(within(dialog()).getByRole('textbox', { name: 'Filter shows' }), 'wing');
    await user.click(within(dialog()).getByRole('button', { name: 'Select all' }));
    expect(onPick.mock.lastCall[0]).toEqual(['gundam seed']);
  });

  it('filters by a player as well as a title', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Choose shows' }));
    await user.type(within(dialog()).getByRole('textbox', { name: 'Filter shows' }), 'leo');
    expect(within(dialog()).getAllByRole('checkbox').map((c) => c.closest('label').textContent))
      .toEqual([expect.stringContaining('Bocchi'), expect.stringContaining('Frieren')]);
  });

  it('keeps a remembered pick for a show nobody here has', async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    render(<Harness initial={['a show from last week']} onPick={onPick} />);
    await user.click(screen.getByRole('button', { name: 'Choose shows' }));
    await user.click(box('Frieren'));
    expect(onPick.mock.lastCall[0]).toEqual(['a show from last week', 'frieren']);
  });

  it('lists only the shared shows while a shared setting is on', async () => {
    const user = userEvent.setup();
    render(<Harness onlyShows={['frieren']} />);
    expect(screen.getByText('All 1 shared show.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Choose shows' }));
    expect(within(dialog()).getAllByRole('checkbox')).toHaveLength(1);
    expect(box('Frieren')).toBeTruthy();
    expect(within(dialog()).getByText(/only shared shows are listed/)).toBeTruthy();
  });

  it('keeps picks on shows the shared setting hides', async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    render(<Harness initial={['bocchi the rock!']} onlyShows={['frieren', 'gundam wing']} onPick={onPick} />);
    expect(screen.getByText('All 2 shared shows.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Choose shows' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Clear' }));
    expect(onPick.mock.lastCall[0].sort()).toEqual(['bocchi the rock!', 'frieren', 'gundam wing']);
    await user.click(within(dialog()).getByRole('button', { name: 'Select all' }));
    expect(onPick.mock.lastCall[0]).toEqual(['bocchi the rock!']);
  });

  it('says so, and cannot open, when nothing is shared', () => {
    render(<Harness onlyShows={[]} />);
    expect(screen.getByText(/No shared shows at this table/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Choose shows' }).disabled).toBe(true);
  });

  it('carries the game\'s shared switch in the block and in the list, as one control', async () => {
    const user = userEvent.setup();
    function Card() {
      const [on, setOn] = useState(true);
      return (
        <ShowPicker
          players={players}
          showsOff={[]}
          onChange={() => {}}
          shared={{ label: 'Shared shows only', checked: on, onChange: setOn, help: 'Only shows you all have.' }}
          onlyShows={on ? ['frieren'] : null}
        />
      );
    }
    render(<Card />);
    expect(screen.getByText('Only shows you all have.')).toBeTruthy();
    expect(screen.getByText('All 1 shared show.')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Choose shows' }));
    expect(within(dialog()).getAllByRole('checkbox')).toHaveLength(2); // the switch + Frieren
    await user.click(within(dialog()).getByRole('checkbox', { name: 'Shared shows only' }));
    // Flipped from inside the list, the list in view widens to every show.
    expect(within(dialog()).getAllByRole('checkbox')).toHaveLength(5);
    expect(within(dialog()).queryByText(/only shared shows are listed/)).toBeNull();
  });

  it('shows a guest the summary and switch, but nothing to change', () => {
    render(
      <ShowPicker
        players={players}
        showsOff={[]}
        onChange={() => {}}
        disabled
        shared={{ label: 'Shared shows only', checked: true, onChange: () => {} }}
        onlyShows={['frieren']}
      />,
    );
    expect(screen.getByRole('checkbox', { name: 'Shared shows only' }).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Choose shows' })).toBeNull();
  });

  it('cannot open with no lists seated', () => {
    render(<ShowPicker players={[]} showsOff={[]} onChange={() => {}} />);
    expect(screen.getByRole('button', { name: 'Choose shows' }).disabled).toBe(true);
  });
});
