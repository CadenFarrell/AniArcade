import { Children } from 'react';
import { useReadOnly } from '../context/readOnlyContext';

// Form controls. These take over the inputClass / selectClass / labelClass
// consts that ListManager had already extracted locally — same idea, now
// shared, and with a real focus ring instead of only a border-colour change.

// A write-in box: paper, an ink rule. `field-lit` is the page's focus signal —
// the border and an underline take the primary accent. It sits UNDER focus-pop
// rather than in place of it: the ink ring is the accessible affordance and
// survives forced-colours mode, while a colour change on its own would not.
const BASE = `w-full rounded-pop-sm border border-ink bg-surface px-4 py-3
  text-fg-strong placeholder-hint focus-pop field-lit`;

export function Input({ className = '', ...rest }) {
  return <input className={`${BASE} ${className}`} {...rest} />;
}

// The same box, several lines tall — the feedback form's message. resize-y
// only, so a drag can never widen it past the dialog.
export function Textarea({ className = '', ...rest }) {
  return <textarea className={`${BASE} resize-y ${className}`} {...rest} />;
}

// What a setting is set to, for a guest reading the host's card
// (components/LobbySettings.jsx). Words and not a greyed control: a box still
// looked like something to press, however faint (Caden, 2026-12-26).
export function SettingValue({ children }) {
  return <strong className="font-display text-lg text-fg-strong">{children}</strong>;
}

// Every choice a setting has, for that same guest: the picked one ticked and
// bold, the rest beside it, so a table on a call can say "try sixty" without
// the host reading the list out (Caden, 2026-12-29). Still plain words, never
// boxes. Choices with a line of their own (`blurb`) get a row each; bare ones
// ("30 seconds") sit in even columns. LobbySettings.css draws both.
export function SettingOptions({ options, value }) {
  const rows = options.some((o) => o.blurb);
  return (
    <ul className={`setting-options ${rows ? 'setting-rows' : ''}`}>
      {options.map((o) => {
        const id = String(o.id ?? o.value);
        const picked = id === String(value);
        return (
          <li key={id} data-picked={picked || undefined}>
            {picked ? <SettingValue>{o.label}</SettingValue> : o.label}
            {picked && <span className="sr-only"> (picked)</span>}
            {o.blurb && <p className="text-sm text-fg-helper">{o.blurb}</p>}
          </li>
        );
      })}
    </ul>
  );
}

// `blurbs` is the option list the choices came from ([{ id or value, blurb }]):
// a native <option> has no room for a line of its own, a guest's list does.
export function Select({ className = '', blurbs, children, ...rest }) {
  if (useReadOnly()) {
    const options = Children.toArray(children).map((o) => ({
      id: o.props.value,
      label: o.props.children,
      blurb: blurbs?.find((b) => String(b.id ?? b.value) === String(o.props.value))?.blurb,
    }));
    return <SettingOptions options={options} value={rest.value} />;
  }
  return (
    <select className={`${BASE} ${className}`} {...rest}>
      {children}
    </select>
  );
}

export function Label({ className = '', children, ...rest }) {
  return (
    <label
      className={`block font-display text-xs font-bold
        text-fg-body mb-1.5 ${className}`}
      {...rest}
    >
      {children}
    </label>
  );
}

// Label + control pair, so callers stop re-typing the wrapper div.
export function Field({ label, htmlFor, className = '', children }) {
  // The control it named is words now, so there is nothing to be a label for.
  // LobbySettings.css spaces every `setting` alike, so the card's margins go.
  if (useReadOnly()) {
    return (
      <div className="setting">
        <span className="setting-name">{label}</span>
        {children}
      </div>
    );
  }
  return (
    <div className={className}>
      {label && <Label htmlFor={htmlFor}>{label}</Label>}
      {children}
    </div>
  );
}

const ON_OFF = [{ id: 'on', label: 'On' }, { id: 'off', label: 'Off' }];

// The settings checkboxes were `w-5 h-5` native boxes, which render as tiny
// pale-blue system controls that look nothing like the rest of the app.
export function Checkbox({ label, className = '', ...rest }) {
  if (useReadOnly()) {
    return (
      <div className="setting">
        <span className="setting-name">{label}</span>
        <SettingOptions options={ON_OFF} value={rest.checked ? 'on' : 'off'} />
      </div>
    );
  }
  return (
    <label className={`flex items-center gap-3 cursor-pointer ${className}`}>
      <input
        type="checkbox"
        className="peer sr-only"
        {...rest}
      />
      {/* The tick lives directly on this span, not in a child: `peer-checked:`
          compiles to a sibling selector, so it cannot reach a descendant. */}
      <span
        aria-hidden="true"
        className="grid h-7 w-7 flex-shrink-0 place-items-center rounded-pop-sm border border-ink
          bg-surface text-transparent text-lg font-black leading-none transition-colors
          peer-checked:bg-pop-lime peer-checked:text-paper
          peer-focus-visible:ring-3 peer-focus-visible:ring-focus
          peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-canvas"
      >
        ✓
      </span>
      <span className="text-fg-strong text-lg">{label}</span>
    </label>
  );
}
