// "This month" or "All time", as two pressed-or-not buttons: a choice of view,
// not a setting, so no radio group to arrow through.
export default function PeriodToggle({ allTime, onChange, monthly = 'By month' }) {
  const option = (on, label, value) => (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onChange(value)}
      className={`focus-pop flex-1 rounded-pop border border-ink px-3 py-2 font-display text-sm font-bold
        ${on ? 'bg-ink text-paper' : 'bg-surface text-fg-strong hover:bg-surface-2'}`}
    >
      {label}
    </button>
  );
  return (
    <div className="flex">
      {option(!allTime, monthly, false)}
      {option(allTime, 'All time', true)}
    </div>
  );
}
