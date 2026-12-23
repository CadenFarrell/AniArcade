// The drawing itself: the palette, the pen sizes, and the stroke format that
// travels through the room. Pure — the canvas (components/SketchCanvas.jsx)
// and both sketch hooks (hooks/useSketch.js) are built on it.
//
// **Coordinates are integers in one fixed 4:3 space (VIEW), never pixels.**
// A phone and a laptop draw the same picture from the same numbers, and an
// integer under four digits is the cheapest thing RTDB can carry: a point is
// "123,456," — eight characters.
//
// **A stroke travels in chunks**, `p/{0,1,2…}`, each a string of points
// ("x,y,x,y"). The drawer's device sends the points it has every
// FLUSH_MS while the pen is down, so the guessers watch the line grow; a chunk
// is appended, never rewritten, so a slow write never sends the same points
// twice. The caps here are also in database.rules.json, so a hand-made write
// cannot grow a turn past them.
//
// **A stroke is drawn as a brush, not a line** (perfect-freehand, MIT): its
// outline swells where the pen moved slowly and thins where it moved fast,
// and tapers at both ends. The outline is computed from the points alone, so
// every device paints the same shape from the same numbers and nothing about
// the brush travels through the room.
import { getStroke } from 'perfect-freehand';

/** The drawing space: 4:3, so every screen frames the drawing the same way. */
export const VIEW = { w: 1000, h: 750 };

/**
 * The drawing inks. Content colours, not UI accents — they paint a character's
 * hair and eyes, which is how most anime characters are recognised, so they
 * are picked for hair: black, brown, blonde, red, blue, pink. Each carries its
 * name, which is the swatch's accessible name.
 */
export const INKS = [
  { name: 'Black', value: '#141414' },
  { name: 'Brown', value: '#7a4a24' },
  { name: 'Yellow', value: '#e5b820' },
  { name: 'Red', value: '#c42222' },
  { name: 'Blue', value: '#2160c4' },
  { name: 'Pink', value: '#e86fa0' },
];
/** The eraser is a stroke in the paper colour: undo still takes it back whole. */
export const ERASER = INKS.length;
/** The paper the drawing is on, and what the eraser paints. Light on purpose, and not a
 * theme colour: the pens are chosen for white paper, and a saved drawing must not change
 * with the page. */
export const PAPER = '#faf8f3';
export const inkOf = (c) => (c === ERASER ? PAPER : INKS[c]?.value ?? INKS[0].value);

/**
 * Pen sizes, as stroke widths in VIEW units, small to large. The eraser is
 * twice as wide. Small is 8, not the 6 it was as a plain line: the brush thins
 * a fast stroke to about two thirds of its width, and 6 thinned that way is a
 * hairline on a phone.
 */
export const SIZES = [
  { name: 'Small', width: 8 },
  { name: 'Medium', width: 14 },
  { name: 'Large', width: 28 },
];
export const widthOf = (c, w) => (SIZES[w]?.width ?? SIZES[1].width) * (c === ERASER ? 2 : 1);

/** How often a drawing pen's new points go out. */
export const FLUSH_MS = 250;
/** A turn's caps, kept in database.rules.json too. */
export const MAX_STROKES = 300;
export const MAX_POINTS = 20000;
/** Points in one chunk: at most 9 characters each, inside the rules' 1200. */
export const CHUNK_POINTS = 120;
/** Points closer than this to the last one are dropped: they add bytes, not shape. */
const MIN_STEP = 4;

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/** A pointer position inside `rect` (the canvas's box) as a VIEW point. */
export function toView(clientX, clientY, rect) {
  const x = rect.width ? ((clientX - rect.left) / rect.width) * VIEW.w : 0;
  const y = rect.height ? ((clientY - rect.top) / rect.height) * VIEW.h : 0;
  return [Math.round(clamp(x, 0, VIEW.w)), Math.round(clamp(y, 0, VIEW.h))];
}

/** Whether `pt` is far enough from the stroke's last point to keep. */
export function keepPoint(pts, pt) {
  if (pts.length < 2) return true;
  const dx = pt[0] - pts[pts.length - 2];
  const dy = pt[1] - pts[pts.length - 1];
  return dx * dx + dy * dy >= MIN_STEP * MIN_STEP;
}

/** A flat [x, y, x, y…] list as a chunk string, and back. */
export const encodePoints = (pts) => pts.join(',');
export function decodePoints(text) {
  if (typeof text !== 'string' || !text) return [];
  const out = [];
  for (const part of text.split(',')) {
    const n = Number(part);
    if (!Number.isFinite(n)) return out.length % 2 ? out.slice(0, -1) : out;
    out.push(n);
  }
  return out.length % 2 ? out.slice(0, -1) : out;
}

/** A stroke's key in the room: `s0`, `s1`… so they sort, and the rules can match them. */
export const strokeKey = (i) => `s${i}`;
const strokeIndex = (key) => (/^s\d{1,3}$/.test(key) ? Number(key.slice(1)) : -1);

/**
 * A turn's strokes as stored (`{ s0: { c, w, p: { 0: "…", 1: "…" } } }`, any
 * part of which RTDB may hand back as an array or drop when empty) as
 * `[{ i, c, w, pts }]` in drawing order. Anything malformed is skipped.
 */
export function parseStrokes(raw) {
  if (!raw || typeof raw !== 'object') return [];
  const out = [];
  for (const [key, s] of Object.entries(raw)) {
    const i = strokeIndex(key);
    if (i < 0 || !s || typeof s !== 'object') continue;
    const chunks = s.p && typeof s.p === 'object'
      ? Object.keys(s.p).filter((k) => /^\d+$/.test(k)).sort((a, b) => a - b).map((k) => s.p[k])
      : [];
    const pts = chunks.flatMap(decodePoints);
    out.push({ i, c: Number.isInteger(s.c) ? s.c : 0, w: Number.isInteger(s.w) ? s.w : 1, pts });
  }
  return out.sort((a, b) => a.i - b.i);
}

// The brush. Measured (2026-12-01) on straight lines in VIEW units: with
// simulated pressure, a pen whose points land 16+ units apart (a finger at an
// ordinary pace on a phone) draws at its thinnest and one crawling at 4 at its
// widest, so `thinning` sets that spread and BRUSH_SCALE lifts the whole range
// back round the named width — 0.35 and 1.15 put a Medium stroke between ~11
// and ~20, against the plain line's flat 14. A higher `streamline` would
// smooth more, but the drawer's own line is painted from these same points and
// would visibly trail the finger.
const BRUSH = { thinning: 0.35, smoothing: 0.5, streamline: 0.3, simulatePressure: true, last: true };
const BRUSH_SCALE = 1.15;
// Each end tapers to a point over a few widths, eased so the point is a curve
// rather than a wedge — at one width the ends read as blunt slanted cuts. A
// taper needs room: on a stroke shorter than both tapers it would thin the
// whole mark to a sliver, and on a single point it leaves nothing at all, so
// short strokes and dots keep round caps.
const TAPER_START = 2;
const TAPER_END = 3;
const TAPER_MIN_LENGTH = 8;
const easeOut = (t) => t * (2 - t);

function strokeLength(pairs) {
  let len = 0;
  for (let i = 1; i < pairs.length; i++) len += Math.hypot(pairs[i][0] - pairs[i - 1][0], pairs[i][1] - pairs[i - 1][1]);
  return len;
}

// From perfect-freehand's README: an outline polygon as a closed SVG path of
// quadratic curves through the midpoints of its edges.
const avg = (a, b) => (a + b) / 2;
const fix = (n) => Number(n.toFixed(1));
function svgPathFromOutline(points) {
  if (points.length < 4) return '';
  const [a, b, c] = points;
  let d = `M${fix(a[0])},${fix(a[1])} Q${fix(b[0])},${fix(b[1])} ${fix(avg(b[0], c[0]))},${fix(avg(b[1], c[1]))} T`;
  for (let i = 2; i < points.length - 1; i++) {
    d += `${fix(avg(points[i][0], points[i + 1][0]))},${fix(avg(points[i][1], points[i + 1][1]))} `;
  }
  return `${d}Z`;
}

/**
 * A stroke's outline as a filled SVG path: `pts` the flat [x, y…] list, `c`
 * its ink and `w` its size. A single point is a round dot. The eraser has no
 * thinning and no taper — rubbing out has to cover exactly where it went.
 */
export function outlineFor(pts, c, w) {
  if (pts.length < 2) return '';
  const pairs = [];
  for (let i = 0; i + 1 < pts.length; i += 2) pairs.push([pts[i], pts[i + 1]]);
  const erasing = c === ERASER;
  const size = widthOf(c, w) * (erasing ? 1 : BRUSH_SCALE);
  const taper = !erasing && strokeLength(pairs) >= size * TAPER_MIN_LENGTH;
  return svgPathFromOutline(getStroke(pairs, {
    ...BRUSH,
    size,
    thinning: erasing ? 0 : BRUSH.thinning,
    start: { taper: taper ? size * TAPER_START : 0, easing: easeOut },
    end: { taper: taper ? size * TAPER_END : 0, easing: easeOut },
  }));
}

/** Points drawn so far this turn, for the caps. */
export const pointCount = (strokes) => strokes.reduce((n, s) => n + s.pts.length / 2, 0);

/** Whether the turn may take another stroke. */
export const roomForStroke = (strokes) => strokes.length < MAX_STROKES && pointCount(strokes) < MAX_POINTS;
