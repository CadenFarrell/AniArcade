import { useId, useState } from 'react';
import Button from './Button';

// Folds a long list to its first few rows behind a "Show all" button. Results
// recaps listed every round in full, and a match of eight rounds under the
// splash, standings and awards was several phone screens of scrolling before
// the replay.
//
// A hook rather than a wrapper because each list keeps its own markup (an <ol>
// of <li>, a stack of Cards, a grid). The caller puts `hidden={isHidden(i)}` on
// each row and renders `toggle` after the list.
//
// Rows past the limit are `hidden`, not unmounted, for two reasons:
// - testing-library's getByText still finds them, so a test reading a recap's
//   words does not change. getByRole skips them, as a screen reader does.
// - Opening the fold keeps any state a row holds (an Accept toggle, an open
//   detail).
//
// The button stays after it opens and becomes "Show fewer". It never
// disappears from under the focus, and a phone can fold the list again
// without scrolling back up.
//
// Folding exactly one row is pointless, because the button costs about a
// row. A list needs at least two rows past the limit before it folds.
export function useShowMore(count, limit = 3, { noun = '' } = {}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const extra = count - limit;
  const folds = extra >= 2;
  const isHidden = (i) => folds && !open && i >= limit;
  const label = open ? 'Show fewer' : `Show all${noun ? ` ${noun}` : ''} (${extra} more)`;
  const toggle = folds ? (
    <Button
      variant="secondary"
      size="sm"
      className="mt-3"
      aria-expanded={open}
      data-show-more={id}
      onClick={() => setOpen((o) => !o)}
    >
      {label}
    </Button>
  ) : null;
  return { isHidden, toggle, open };
}
