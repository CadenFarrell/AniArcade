// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderArcade } from '../testing/arcade';
import ClockSetting from './ClockSetting';

vi.mock('../services/firebase');
afterEach(cleanup);

function mount(values) {
  const onChange = vi.fn();
  renderArcade(
    <ClockSetting id="c" label="Clock" values={values} onKey="on" secondsKey="secs" times={[30, 60]} onChange={onChange} />,
  );
  return { onChange, clock: screen.getByLabelText('Clock') };
}
const labels = (clock) => [...clock.options].map((o) => o.textContent);

it('turns on at a listed time, and off without losing it', async () => {
  const user = userEvent.setup();
  const { onChange, clock } = mount({ on: false, secs: 45 });
  // Off, a stray stored time is nobody's choice, so it is not offered.
  expect(labels(clock)).toEqual(['Off', '30 seconds', '60 seconds']);
  await user.selectOptions(clock, '60 seconds');
  expect(onChange.mock.calls).toEqual([['secs', 60], ['on', true]]);
  cleanup();
  const running = mount({ on: true, secs: 30 });
  await user.selectOptions(running.clock, 'Off');
  expect(running.onChange.mock.calls).toEqual([['on', false]]);
});

it('keeps a saved time that is not on the list', () => {
  const { clock } = mount({ on: true, secs: 45 });
  expect(labels(clock)).toEqual(['Off', '30 seconds', '45 seconds', '60 seconds']);
  expect(clock.value).toBe('45');
});
