// @vitest-environment jsdom
//
// The card both AniGuess setup screens render. What it must get right is the
// split between them — the timer and talk mode exist only on a shared device,
// and the lobby carries the host note instead — plus reporting every change as
// one (key, value) the screens can spread into the settings they start with.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AniGuessSettings from './AniGuessSettings';
import { DEFAULT_PREFS } from '../prefs';
import { openMoreSettings, renderArcade } from '../../../shared/testing/arcade';

afterEach(cleanup);

// The timer runs online too now (each guesser's own device); talk mode cannot.
const LOCAL_ONLY = [/talk it out/i];

function mount(props) {
  const onChange = vi.fn();
  renderArcade(
    <AniGuessSettings values={DEFAULT_PREFS} onChange={onChange} onReset={() => {}} {...props} />
  );
  return onChange;
}

describe('AniGuessSettings', () => {
  it('offers the timer and talk mode on a shared device, with no host note', () => {
    mount({ local: true });
    for (const label of LOCAL_ONLY) expect(screen.getByRole('checkbox', { name: label })).toBeTruthy();
    expect(screen.queryByText(/you're the host/i)).toBeNull();
  });

  it('drops them online and tells the host their settings apply to everyone', () => {
    mount({ local: false });
    for (const label of LOCAL_ONLY) expect(screen.queryByRole('checkbox', { name: label })).toBeNull();
    expect(screen.getByLabelText('Turn timer')).toBeTruthy();
    expect(screen.getByText(/you're the host/i)).toBeTruthy();
  });

  it('sets the timer in one list, off or a length of time', async () => {
    const user = userEvent.setup();
    const onChange = mount({ local: true });
    const timer = screen.getByLabelText('Turn timer');
    expect(timer.selectedOptions[0].textContent).toBe('Off');
    await user.selectOptions(timer, '90 seconds');
    expect(onChange.mock.calls).toEqual([['timerSeconds', 90], ['timerEnabled', true]]);
  });

  it('reports each option as one key and value', async () => {
    const user = userEvent.setup();
    const onChange = mount({ local: false });
    // It lives under the fold (shared/components/MoreSettings).
    await openMoreSettings(user);
    await user.click(screen.getByRole('checkbox', { name: /shared shows only/i }));
    expect(onChange).toHaveBeenLastCalledWith('sharedShowsOnly', !DEFAULT_PREFS.sharedShowsOnly);
  });

  it('offers "Any popular show", which swaps the list pickers for how well known and the years', async () => {
    const user = userEvent.setup();
    const onChange = mount({ local: true });
    await user.selectOptions(screen.getByLabelText(/characters from/i), 'popular');
    expect(onChange).toHaveBeenCalledWith('pool', 'popular');

    cleanup();
    mount({ local: true, values: { ...DEFAULT_PREFS, pool: 'popular' } });
    await openMoreSettings(user);
    expect(screen.getByLabelText(/how well known/i)).toBeTruthy();
    expect(screen.getAllByLabelText(/earliest release year/i).length).toBeGreaterThan(0);
    expect(screen.queryByRole('checkbox', { name: /shared shows only/i })).toBeNull();
  });
});
