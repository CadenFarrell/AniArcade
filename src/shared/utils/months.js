// Calendar months in this device's own time, for every scoreboard with a "this month".

/** The local-time calendar month holding `date`: `{ from, to }` in ms, `to` exclusive. */
export function monthRange(date) {
  const d = new Date(date);
  return {
    from: new Date(d.getFullYear(), d.getMonth(), 1).getTime(),
    to: new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime(),
  };
}

/** The first moment of the month `by` months from the one holding `date` (negative is earlier). */
export function shiftMonth(date, by) {
  const d = new Date(date);
  return new Date(d.getFullYear(), d.getMonth() + by, 1).getTime();
}

/** "December 2026". */
export function monthLabel(date, locale) {
  return new Date(date).toLocaleDateString(locale, { month: 'long', year: 'numeric' });
}
