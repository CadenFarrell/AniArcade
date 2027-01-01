import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { KachiFigure } from '../shared/components/Kachi';
import { useDialogLayer } from '../shared/hooks/useDialogLayer';
import { onlineAvailable } from '../shared/services/onlineAvailable';
import { Button } from '../shared/ui';
import './KachiTour.css';
import { bubbleWidth, tourLayout } from './tourLayout';

// The tour: Kachi walks the real menu, dimmed, with a light on whatever she is talking
// about. From "Show me the tutorial" on the welcome or "Tutorial" in the hub's banner, never by
// itself: a tour nobody asked for was turned down (2026-12-27, players skip long
// directions), and this one exists because it is only ever a press away.
//
// The menu behind is real but inert (useDialogLayer), so the light is a picture of a
// press and not a press: tapping the lit thing is Next (Caden, 2026-12-31), because she
// has just said to tap it, and opening a game would lose the tour. Taps anywhere else
// do nothing. Not a Modal, whose scrim blurs the page this is about.
//
// `target` finds what a step lights, and each step reads well without it: the trophy is
// not there until there is a profile, so that step lights the button that makes one.
const first = (selector) => document.querySelector(selector);
const STEPS = [
  {
    face: 'grin',
    title: 'Pick a game',
    text: 'Tap any game to open it. The rules come up the first time, so you don’t need to know them already.',
    target: () => first('[data-tile]'),
  },
  {
    face: 'wink',
    title: 'One device or one each',
    text: 'You can all share this device, or play online with a phone each. You choose after you open a game.',
  },
  {
    face: 'happy',
    title: 'Bring your friends',
    text: 'Press “Friends” up top to add people, see who’s online and join their room. I need someone to beat.',
    target: () => first('[data-tour="friends"]'),
    online: true,
  },
  {
    face: 'wink',
    title: 'Keep your wins',
    text: 'This trophy keeps your wins and achievements. Mine wouldn’t fit.',
    target: () => first('[data-tour="trophy"]'),
    without: {
      text: 'Once you’ve set your profile, a trophy shows up here. It keeps your wins and achievements. Mine wouldn’t fit.',
      target: () => first('[data-tour="profile"]'),
    },
  },
];

const PAD = 6; // the light's margin round what it lights
const TOP = 4.5; // rem: where a tile is scrolled to, clear of the fixed top bar
const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

function lit(el) {
  const r = el?.getBoundingClientRect();
  if (!r?.width || !r.height) return null;
  return { left: r.left - PAD, top: r.top - PAD, right: r.right + PAD, bottom: r.bottom + PAD };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export default function KachiTour({ onClose }) {
  const [at, setAt] = useState(0);
  // No Friends button in a build with no database, so no step about it.
  const steps = STEPS.filter((s) => onlineAvailable || !s.online);
  const last = at === steps.length - 1;
  const base = steps[at];
  // Read while drawing, because the menu is already on the page under this.
  const step = base.without && !base.target() ? { ...base, ...base.without } : base;
  const next = last ? onClose : () => setAt(at + 1);

  const { rootRef, panelRef } = useDialogLayer({ onEscape: onClose });
  const [view, setView] = useState({ vw: window.innerWidth, vh: window.innerHeight, rem: 16, target: null, bubbleHeight: 200 });
  const findTarget = useRef(null);

  // Everything is measured against the screen, so it is measured again whenever anything
  // could have moved: a scroll, a turned phone, a tile growing as its picture lands.
  const measure = useCallback(() => {
    const now = {
      vw: document.documentElement.clientWidth || window.innerWidth,
      vh: window.innerHeight,
      rem: rem(),
      target: lit(findTarget.current?.()),
      bubbleHeight: panelRef.current?.offsetHeight || 200,
    };
    setView((was) => (same(was, now) ? was : now));
  }, [panelRef]);

  useLayoutEffect(() => {
    findTarget.current = step.target ?? null;
    const box = lit(step.target?.());
    // Up under the top bar, at once rather than smoothly: a glide would have her growing
    // and shrinking all the way. A target in the fixed bar never moves.
    if (box && !step.target().closest('header')) {
      const by = box.top - TOP * rem();
      if (Math.abs(by) > 1) window.scrollBy({ top: by, behavior: 'instant' });
    }
    measure();
    // `step` is a fresh object for the last step; `at` is what changes it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, measure]);

  useEffect(() => {
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, { passive: true, capture: true });
    document.fonts?.ready.then(measure);
    const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    sizes?.observe(document.body);
    if (panelRef.current) sizes?.observe(panelRef.current);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, { capture: true });
      sizes?.disconnect();
    };
  }, [measure, panelRef]);

  // The page goes back to where it was, so the banner's "Tutorial" is under the same finger.
  // Read in the first draw, before the first step has scrolled anything.
  const [was] = useState(() => window.scrollY);
  useEffect(() => () => {
    if (Math.abs(window.scrollY - was) > 1) window.scrollTo({ top: was, behavior: 'instant' });
  }, [was]);

  const { target } = view;
  const { bubble, figure } = tourLayout(view);

  const onTap = (e) => {
    if (!target || panelRef.current?.contains(e.target)) return;
    if (e.clientX >= target.left && e.clientX <= target.right && e.clientY >= target.top && e.clientY <= target.bottom) next();
  };

  return (
    // The tap is a pointer's shortcut for Next, which is a button; the keyboard has that
    // and Escape (useDialogLayer).
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <div ref={rootRef} className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-title" onClick={onTap}>
      {target ? (
        <div
          className="tour-light"
          style={{ left: target.left, top: target.top, width: target.right - target.left, height: target.bottom - target.top }}
        />
      ) : <div className="tour-dark" />}
      {figure && (
        <KachiFigure
          // A new pose arrives; the same one only moves.
          key={`${at}-${figure.pose}`}
          look={`${figure.pose}-${figure.pose === 'side' ? 'grin' : step.face}`}
          flip={figure.flip}
          tails={figure.tails}
          style={{ left: figure.left, top: figure.top, '--kachi-h': `${figure.height}px` }}
        />
      )}
      <div
        ref={panelRef}
        tabIndex={-1}
        className="kachi-bubble"
        data-tail={bubble.tail?.edge}
        style={{ left: bubble.left, top: bubble.top, width: bubbleWidth(view), '--tail-at': `${bubble.tail?.at ?? 0}px` }}
      >
        {/* Spoken as it changes: Next keeps the focus, so nothing else would say so. */}
        <div aria-live="polite">
          <p className="kachi-name">Kachi</p>
          <h2 id="tour-title" className="mb-1 font-display text-xl font-bold text-fg-strong">{step.title}</h2>
          <p className="text-fg-body">{step.text}</p>
        </div>
        <div className="tour-foot">
          {/* Hidden rather than gone on the last step, so Done is where Next was. */}
          <button
            type="button"
            onClick={onClose}
            style={{ visibility: last ? 'hidden' : 'visible' }}
            className="focus-pop min-h-11 rounded-pop-sm px-1 text-sm text-fg-body hover:text-fg-strong"
          >
            Skip
          </button>
          <p className="text-sm text-fg-subtle">{at + 1} of {steps.length}</p>
          <Button variant="primary" onClick={next}>{last ? 'Done' : 'Next'}</Button>
        </div>
      </div>
    </div>
  );
}
