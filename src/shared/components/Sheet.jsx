import { useId } from 'react';
import { Modal } from '../ui';

// The arcade's big window: How to play, Settings, Privacy, Credits and Feedback, all one size and
// one look (Caden, 2027-01-01: they were narrow and scrolled for ever). A title line, cards in two
// columns on anything wider than a phone, and the button that closes it always in view. The panel
// is capped to the screen and only the middle scrolls, where it has to.
//
// max-h-full is against Modal's fixed scrim (inset-0, py-8): the panel never runs past the screen,
// and the flex column hands any shortfall to the middle alone.
//
// Not in the ui barrel: nothing the first screen draws uses it.
export default function Sheet({ title, aside = null, label, intro = null, footer, columns = true, onClose, closeOnBackdrop = true, children }) {
  const titleId = useId();
  return (
    <Modal onClose={onClose} closeOnBackdrop={closeOnBackdrop} width="lg" labelledBy={titleId} className="flex max-h-full flex-col">
      {/* One line, name and all: every line up here costs a phone one below. */}
      <div className="mb-2 flex shrink-0 flex-wrap items-baseline justify-between gap-x-3">
        <h2 id={titleId} className="font-display text-2xl font-bold text-fg-strong sm:text-3xl">{title}</h2>
        {aside && <p className="font-display text-base font-bold text-fg-body">{aside}</p>}
      </div>

      {/* Focusable, so a keyboard can scroll it on a screen too short for it. `relative`, or a
          Checkbox's hidden box is placed against the page and focusing it scrolls the wrong thing. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
      <div className="focus-pop relative min-h-0 flex-1 overflow-y-auto" role="region" aria-label={label} tabIndex={0}>
        {intro}
        {columns ? <div className="mt-3 gap-x-6 sm:columns-2">{children}</div> : children}
      </div>

      <div className="mt-3 shrink-0">{footer}</div>
    </Modal>
  );
}

// One section, boxed: a heading alone over plain lines did not read as separate parts (Caden's
// playtest, 2026-12-26).
export function SheetCard({ title, children }) {
  return (
    <section className="mb-3 break-inside-avoid overflow-hidden rounded-pop-sm border border-line-strong bg-surface-2">
      <h3 className="bg-ink px-3 py-1 font-display text-base font-bold text-paper">{title}</h3>
      {children}
    </section>
  );
}

/** A card of short lines. An item is words, or a link and words. */
export function SheetList({ title, items }) {
  return (
    <SheetCard title={title}>
      {/* Bullets drawn by hand: list markers are styles nothing else on the hub's
          first screen uses (.size-limit.js). */}
      <ul className="space-y-2 px-3 py-2 text-sm">
        {items.map((item, i) => (
          <li key={typeof item === 'string' ? item : i} className="flex gap-2 leading-snug text-fg-body">
            <span aria-hidden="true" className="text-pop-pink">•</span>
            <span className="min-w-0">{item}</span>
          </li>
        ))}
      </ul>
    </SheetCard>
  );
}
