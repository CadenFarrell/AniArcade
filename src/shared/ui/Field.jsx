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

export function Select({ className = '', children, ...rest }) {
  if (useReadOnly()) {
    const picked = Children.toArray(children).find((o) => String(o.props?.value) === String(rest.value));
    return <SettingValue>{picked?.props.children ?? rest.value}</SettingValue>;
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
  if (useReadOnly()) {
    return (
      <div className={`flex flex-wrap items-baseline justify-between gap-x-3 ${className}`}>
        {label && <span className="text-fg-body">{label}</span>}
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

// The settings checkboxes were `w-5 h-5` native boxes, which render as tiny
// pale-blue system controls that look nothing like the rest of the app.
export function Checkbox({ label, className = '', ...rest }) {
  if (useReadOnly()) {
    return (
      <div className={`flex items-baseline justify-between gap-3 ${className}`}>
        <span className="text-fg-body">{label}</span>
        <SettingValue>{rest.checked ? 'On' : 'Off'}</SettingValue>
      </div>
    );
  }
  return (
    <label className={`flex items-center gap-3 cursor-pointer group ${className}`}>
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
      <span className="text-fg-strong text-lg group-hover:text-fg-strong transition-colors">{label}</span>
    </label>
  );
}
