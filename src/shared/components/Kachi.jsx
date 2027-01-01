// Kachi, the arcade's guide: the girl on the logo, with a name (Japanese for "a
// win") and a manner — an arcade regular who is sure she'd beat you. Caden's pick,
// 2026-12-31, and a big character who stands in the screen and talks since the same
// week: she was a small face beside text. The pictures are FALLiNG_AiR's own drawings,
// cut and joined (ui/credits.js, LOGO); none is generated.
//
// She stands beside a line that has a job already: the welcome, an empty page, a tip.
// How she talks is in .claude/rules/copy.md: the instruction first and plain, then at
// most one short cocky sentence. Not a mascot for every screen: she is a treat while
// she is rare.
//
// Her legs stop at the picture's bottom edge, so she always stands BEHIND something: a
// panel's edge or the screen's. Never place her where that edge shows.
//
// Her styles are Kachi.css and not utilities on purpose: a new Tailwind class in any
// .jsx lands in the hub's startup stylesheet, which has a budget (.size-limit.js),
// while a .css file imported here arrives with the screen that needs it. So nothing the
// hub loads at the start may import this file. ErrorBoundary draws her itself: it
// renders with as little as it can.
//
// Not SpeechBubble.jsx: that is a question to the whole table, centred in large type
// with its tail at one fixed corner, and four games' screens are laid out around it.
import './Kachi.css';

/**
 * `look` is a file in public/kachi/ (`-2`: the second drawing of them, 2026-12-31): rest-wink, rest-grin, rest-happy (hands on hips;
 * rest-worry and rest-surprise are the error screens'), side-grin (arm straight out),
 * up-grin, up-happy, up-wink (arm raised). She points to the LEFT; `flip` turns her.
 * `tails` is the rest of her scarf, one picture behind any of them, left out where it
 * would cover something. Decoration: the words carry it.
 */
export function KachiFigure({ look, flip = false, tails = true, className = '', style }) {
  return (
    <div aria-hidden="true" className={`kachi-figure ${flip ? 'kachi-flip' : ''} ${className}`} style={style}>
      {tails && <img src="/kachi/tails-2.webp" alt="" width="814" height="640" className="kachi-tails" />}
      <img src={`/kachi/${look}-2.webp`} alt="" width="814" height="640" />
    </div>
  );
}

/**
 * Her and what she says. `place`:
 * - 'stage' (the default): a panel of her own inside a page or a card, which she stands
 *   behind the edge of, with her hair over the top.
 * - 'dialog': in a Modal. Looking over the panel's top edge with her words beside her, or,
 *   where the window is wide enough, standing next to the panel from the screen's bottom.
 * - 'sheet': the same when wide, for a wider panel; a small stage when not, so that on a
 *   phone she scrolls away with the rules.
 */
export default function Kachi({ look, flip = false, tails = true, place = 'stage', className = '', children }) {
  return (
    <div className={`kachi kachi-${place} ${flip ? 'kachi-right' : ''} ${className}`}>
      <KachiFigure look={look} flip={flip} tails={tails} />
      <div className="kachi-bubble">
        <p className="kachi-name">Kachi</p>
        {children}
      </div>
    </div>
  );
}
