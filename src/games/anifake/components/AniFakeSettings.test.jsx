// @vitest-environment jsdom
//
// The card both AniFake setup screens render: "Any popular show" swaps the
// list-only controls for the pool's own dials, and drops the warnings about
// lists that pool never reads.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AniFakeSettings from './AniFakeSettings';
import { DEFAULT_PREFS } from '../prefs';
import { openMoreSettings, renderArcade } from '../../../shared/testing/arcade';

vi.mock('../../../shared/services/firebase');
afterEach(cleanup);

// No favourites anywhere, so the lists pool warns that the fame level is blind.
const POOL = [{ id: 'a', name: 'A', favourites: 0 }, { id: 'b', name: 'B', favourites: 0 }];

function mount(values) {
  const onChange = vi.fn();
  renderArcade(
    <AniFakeSettings values={{ ...DEFAULT_PREFS, ...values }} poolEntries={POOL} local onChange={onChange} onReset={() => {}} />
  );
  return onChange;
}

describe('AniFakeSettings', () => {
  it('starts on the table’s lists, and reports the switch to any popular show', async () => {
    const user = userEvent.setup();
    const onChange = mount({});
    await openMoreSettings(user);
    expect(screen.getByRole('checkbox', { name: /shared characters only/i })).toBeTruthy();
    expect(screen.getByText(/no popularity data on these lists/i)).toBeTruthy();
    expect(screen.queryByLabelText(/earliest release year/i)).toBeNull();
    await user.selectOptions(screen.getByLabelText(/characters from/i), 'popular');
    expect(onChange).toHaveBeenCalledWith('pool', 'popular');
  });

  it('shows the popular pool’s dials, on Well-known, in place of the list controls', async () => {
    const user = userEvent.setup();
    const onChange = mount({ pool: 'popular' });
    await openMoreSettings(user);
    const known = screen.getByLabelText(/how well known/i);
    expect(known.value).toBe('known');
    await user.selectOptions(known, 'iconic');
    expect(onChange).toHaveBeenCalledWith('popularity', 'iconic');
    expect(screen.getAllByLabelText(/earliest release year/i).length).toBeGreaterThan(0);
    expect(screen.queryByRole('checkbox', { name: /shared characters only/i })).toBeNull();
    expect(screen.queryByText(/no popularity data/i)).toBeNull();
  });
});
