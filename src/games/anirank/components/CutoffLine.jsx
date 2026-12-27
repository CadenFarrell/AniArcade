// The line where a tier ends in Ranking. Its label is the handle: only that
// stops a finger from scrolling, so a swipe across the rest of the line, or
// across the cards, still moves the page. Styles that are not already in the
// hub's startup stylesheet are inline (utils/tierDrop.js says why).

import { Icon } from '../../../shared/ui';

export default function CutoffLine({ label, tone, end, total, grabbed, onGrab, onMove }) {
  const step = (e) => {
    const by = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key];
    const to = by ? end + by : { Home: 0, End: total }[e.key];
    if (to == null) return;
    e.preventDefault(); // or the page scrolls as well
    onMove(to);
  };

  return (
    <div className="flex items-center gap-2">
      <span aria-hidden="true" className={`flex-1 rounded-md ${tone.bg}`} style={{ height: 3 }} />
      <div
        role="slider"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label={`Where ${label} ends`}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={end}
        aria-valuetext={end ? `After number ${end}` : `${label} is empty`}
        onPointerDown={onGrab}
        onKeyDown={step}
        className={`focus-pop select-none rounded-md border-2 px-2 py-0.5 font-display text-sm font-extrabold
          ${tone.bg} ${tone.text} ${grabbed ? 'border-pop-amber shadow-pop' : 'border-ink'}`}
        style={{ cursor: 'ns-resize', touchAction: 'none' }}
      >
        <Icon name="grip" /> {label} ends here
      </div>
      <span aria-hidden="true" className={`flex-1 rounded-md ${tone.bg}`} style={{ height: 3 }} />
    </div>
  );
}
