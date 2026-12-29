import { Field, Select } from '../ui';
import SettingHelp from './SettingHelp';

/**
 * A clock that can be off: one list, "Off, 30 seconds, 60 seconds…". It was a
 * tick box and a seconds box that appeared once ticked, so nobody saw what the
 * clock could be set to until it was on, a lobby's guests least of all (Caden,
 * 2026-12-29).
 *
 * The two stored settings stay as they were (`onKey` a boolean, `secondsKey` a
 * number), so rooms and rules read what they always read. A saved time that is
 * not one of `times` joins the list rather than being changed for the player.
 */
export default function ClockSetting({
  id, label, values, onKey, secondsKey, times, onChange, more, className = 'mb-5', children,
}) {
  const on = values[onKey];
  const seconds = values[secondsKey];
  const list = on && !times.includes(seconds) ? [...times, seconds].sort((a, b) => a - b) : times;

  const pick = (n) => {
    if (n) onChange(secondsKey, n);
    if (Boolean(n) !== on) onChange(onKey, Boolean(n));
  };

  return (
    <>
      <Field label={label} htmlFor={id} className="mb-2">
        <Select id={id} value={on ? seconds : 0} onChange={(e) => pick(Number(e.target.value))}>
          <option value={0}>Off</option>
          {list.map((n) => <option key={n} value={n}>{`${n} seconds`}</option>)}
        </Select>
      </Field>
      <SettingHelp className={className} more={more}>{children}</SettingHelp>
    </>
  );
}
