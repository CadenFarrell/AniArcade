// Where Kachi, her words and the light go for one step of the tour. Pure, so every screen
// size is a test (tourLayout.test.js) rather than something to drag a window about for.
//
// Two arrangements:
// - STACKED (a phone or tablet upright, a narrow window): her words are a box along the bottom of the
//   screen, which keeps Next under the same thumb on every step, and she stands behind it.
// - BESIDE (a computer, a phone on its side): she rises from the bottom of the screen and
//   her words are at her shoulder, on the side away from her arm.
//
// The rule that outranks the rest: nothing may cover what she points at. So she is tried at
// her largest and shrunk, pointing either way, until she fits; if she never does, her words
// go without her (or, beside them, with her hands on her hips). Her hair and the end of her scarf may run off the screen's side, which is
// how a character stands in a visual novel; her face and hand may not.

const GAP = 12;
const BAR = 56; // the top bar, which nothing of hers may cover; like the widths, at a 16px rem
const ASPECT = 2200 / 1730;
// Fractions of her picture: what each pose covers across, and where its fingertip is.
const POSES = {
  rest: { left: 0.335, right: 0.805 },
  side: { left: 0.129, right: 0.805, tip: { x: 0.129, y: 0.475 } },
  up: { left: 0.283, right: 0.805, tip: { x: 0.285, y: 0.198 } },
};
const HAIR_OFF = 0.045; // how much of her may pass the side of the screen
const HIPS = [0.445, 0.736]; // where her drawing stops, along its bottom edge
// Her scarf's tails: left to right, then top to bottom. Three boxes, because the one on her arm's side
// curls out past her fingertip lower down, and one box round it all would take in what she points at.
const CURL = [0.102, 0.25, 0.72, 0.93];
const TAILS = [CURL, [0.25, 0.56, 0.45, 0.79], [0.7, 0.96, 0.42, 0.97]];
const SIZES = { most: 620, least: 110 };

export const isStacked = ({ vw, vh }) => (vw < 900 || vw < vh) && vh >= 500;
// `rem` is the page's: its type and its bar grow on tablets and big monitors (index.css).
export const bubbleWidth = ({ vw, vh, rem = 16 }) => (isStacked({ vw, vh })
  ? Math.min(vw - 2 * GAP, 35 * rem)
  : Math.min(21.25 * rem, Math.round(vw * 0.46)));

export const overlaps = (a, b) => Boolean(a && b)
  && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const box = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });
const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));

/** A pose's own box, `a` and `b` being fractions across an unflipped picture. */
const across = (fig, flip, a, b, top = 0, bottom = 1) => {
  const [l, r] = flip ? [1 - b, 1 - a] : [a, b];
  return box(fig.left + l * fig.width, fig.top + top * fig.height, (r - l) * fig.width, (bottom - top) * fig.height);
};

function figureAt({ h, flip, target, floor, vw, room, ledge = null }) {
  const w = h * ASPECT;
  const top = floor - h;
  const midY = target && (target.top + target.bottom) / 2;
  // Arm straight out only when her hand is level with the thing; otherwise raised.
  const sideTip = top + POSES.side.tip.y * h;
  const pose = !target ? 'rest' : sideTip > target.top && sideTip < target.bottom + 0.06 * h && midY > top ? 'side' : 'up';
  const p = POSES[pose];
  const edge = (f) => (flip ? 1 - f : f) * w;
  let left;
  if (!target) {
    left = room.left + (room.right - room.left) / 2 - edge((p.left + p.right) / 2);
  } else {
    // Beside it if they share any height, else with her fingertip under its middle.
    const level = target.bottom + GAP > top;
    const reach = level ? (flip ? target.left - GAP : target.right + GAP) : (target.left + target.right) / 2;
    // The curl of her scarf reaches a little past a hand held straight out. Where the thing comes
    // down as far as the curl, that is what stands clear of it, and her hand a few pixels back.
    const curled = pose === 'side' && target.bottom + GAP > top + CURL[2] * h;
    left = reach - edge(curled ? CURL[0] : p.tip.x);
  }
  // Onto the screen: all of her, less a little hair.
  const ends = [edge(p.left), edge(p.right)].sort((a, b) => a - b);
  let lo = -HAIR_OFF * w - ends[0];
  let hi = vw + HAIR_OFF * w - ends[1];
  // And the cut edge at her hips behind the box she stands on, where there is one.
  if (ledge) {
    const hips = HIPS.map(edge).sort((a, b) => a - b);
    lo = Math.max(lo, ledge.left - hips[0]);
    hi = Math.min(hi, ledge.right - hips[1]);
  }
  if (lo > hi) return null;
  const fig = box(clamp(left, lo, hi), top, w, h);
  const ink = across(fig, flip, p.left, p.right);
  // A hand off the screen points at nothing.
  const tip = p.tip && { x: fig.left + edge(p.tip.x), y: top + p.tip.y * h };
  if (tip && (tip.x < 4 || tip.x > vw - 4)) return null;
  return { fig, ink, pose, flip, tip };
}

/**
 * `target` is the lit box in viewport pixels, or null. `bubbleHeight` is measured.
 * Returns `{ bubble, figure }`; figure is null when there is no room for her, else
 * `{ left, top, width, height, pose, flip, tails }`. `bubble.tail` says which edge her
 * bubble's tail is on and how far along.
 */
export function tourLayout({ vw, vh, rem = 16, target = null, bubbleHeight }) {
  const bar = BAR * rem / 16;
  const biggest = SIZES.most * rem / 16;
  const stacked = isStacked({ vw, vh });
  const bw = bubbleWidth({ vw, vh, rem });
  const bh = bubbleHeight;
  const near = target && { left: target.left - 4, right: target.right + 4, top: target.top - 4, bottom: target.bottom + 4 };
  const center = (vw - bw) / 2;

  if (stacked) {
    const low = box(center, vh - GAP - bh, bw, bh);
    // The page could not scroll the thing clear of the bottom: her words go over it instead.
    if (overlaps(low, near)) return { bubble: box(center, Math.max(bar + GAP, near.top - GAP - bh), bw, bh), figure: null };
    const ceiling = bar + 4;
    const most = Math.min(biggest, low.top - ceiling);
    const prefer = target ? (target.left + target.right) / 2 > vw / 2 : false;
    for (let h = most; h >= SIZES.least; h -= 8) {
      for (const flip of [prefer, !prefer]) {
        const at = figureAt({ h, flip, target, floor: low.top + 2, vw, room: { left: 0, right: vw }, ledge: low });
        if (!at || overlaps(at.ink, near)) continue;
        return { bubble: { ...low, tail: tailOn(at, low, 'top') }, figure: dress(at, near) };
      }
    }
    return { bubble: low, figure: null };
  }

  const most = Math.min(biggest, vh * 0.72);
  const prefer = target ? (target.left + target.right) / 2 > vw / 2 : false;
  // Pointing if she can at any size. If not, hands on hips and out of its way: a target in the
  // middle of a short, wide screen leaves no room on either side of her arm for the words.
  for (const aim of target ? [target, null] : [null]) for (let h = most; h >= SIZES.least; h -= 8) {
    for (const flip of aim ? [prefer, !prefer] : [false]) {
      // With nothing to point at, she and her words are centred as one.
      const group = (POSES.rest.right - POSES.rest.left) * h * ASPECT + GAP + bw;
      const start = (vw - group) / 2;
      const room = { left: start, right: start + group - GAP - bw };
      const at = figureAt({ h, flip, target: aim, floor: vh, vw, room });
      if (!at || at.fig.top < bar || overlaps(at.ink, near)) continue;
      const left = at.flip ? at.ink.left - GAP - bw : at.ink.right + GAP;
      if (left < GAP || left + bw > vw - GAP) continue;
      const bubble = box(left, clamp(at.fig.top + 0.3 * h - bh / 3, bar + GAP, vh - GAP - bh), bw, bh);
      if (bubble.top < 0 || overlaps(bubble, near)) continue;
      return { bubble: { ...bubble, tail: tailOn(at, bubble, at.flip ? 'right' : 'left') }, figure: dress(at, near) };
    }
  }
  // No room for her: the words alone, wherever they leave the thing in sight.
  const spots = [[center, vh - GAP - bh], [vw - GAP - bw, vh - GAP - bh], [GAP, vh - GAP - bh], [vw - GAP - bw, bar + GAP], [GAP, bar + GAP]]
    .map(([x, y]) => box(x, Math.max(0, y), bw, bh));
  return { bubble: spots.find((b) => !overlaps(b, near)) ?? spots[0], figure: null };
}

// At her chin when beside her, under her when she stands behind the box.
function tailOn({ fig, flip }, bubble, edge) {
  if (edge === 'top') {
    const x = fig.left + (flip ? 0.425 : 0.575) * fig.width;
    return { edge, at: clamp(x - bubble.left, 28, bubble.width - 28) };
  }
  return { edge, at: clamp(fig.top + 0.36 * fig.height - bubble.top, 24, bubble.height - 24) };
}

// Her scarf's tails, unless they would cover what she points at.
function dress({ fig, pose, flip }, near) {
  const tails = !TAILS.some((t) => overlaps(across(fig, flip, ...t), near));
  return { left: fig.left, top: fig.top, width: fig.width, height: fig.height, pose, flip, tails };
}
