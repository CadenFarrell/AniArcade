import { describe, expect, it } from 'vitest';
import { bubbleWidth, isStacked, overlaps, tourLayout } from './tourLayout';

const SCREENS = [[320, 568], [375, 667], [430, 932], [667, 375], [844, 390], [768, 1024], [1024, 768], [1280, 800], [1920, 1080]];
const at = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h });

// What each step lights, roughly where the menu has it at that width.
function targets(vw) {
  const phone = vw < 640;
  const inset = Math.max(14, (vw - 1100) / 2);
  const bar = Math.min(vw, vw - inset) - (phone ? 130 : 200);
  return {
    tile: at(inset, 72, phone ? (vw - 40) / 2 : 180, phone ? (vw < 360 ? 225 : 270) : 262),
    friends: at(bar - 120, 2, phone ? 54 : 100, 52),
    trophy: at(bar - 50, 2, 52, 52),
    profile: at(bar - 60, 2, 125, 52),
    nothing: null,
  };
}

// Her body and arm, as drawn: the fractions of her picture each pose fills.
const INK = { rest: [0.335, 0.805], side: [0.129, 0.805], up: [0.283, 0.805] };
function inkOf(f) {
  const [a, b] = INK[f.pose];
  const [l, r] = f.flip ? [1 - b, 1 - a] : [a, b];
  return at(f.left + l * f.width, f.top, (r - l) * f.width, f.height);
}

const cases = SCREENS.flatMap(([vw, vh]) => Object.entries(targets(vw)).map(([name, target]) => ({ vw, vh, name, target })));

describe('tourLayout', () => {
  it.each(cases)('$vw x $vh, $name: covers neither the lit thing nor her own words', ({ vw, vh, target }) => {
    const bubbleHeight = isStacked({ vw, vh }) ? 215 : 212;
    const { bubble, figure } = tourLayout({ vw, vh, target, bubbleHeight });
    expect(bubble.width).toBe(bubbleWidth({ vw, vh }));
    expect(bubble.left).toBeGreaterThanOrEqual(0);
    expect(bubble.top).toBeGreaterThanOrEqual(0);
    expect(bubble.right).toBeLessThanOrEqual(vw);
    expect(bubble.bottom).toBeLessThanOrEqual(vh);
    expect(overlaps(bubble, target)).toBe(false);

    expect(figure).toBeTruthy();
    const ink = inkOf(figure);
    expect(overlaps(ink, target)).toBe(false);
    // She stands behind the top edge of the box on a phone: the 2px that hide her cut edge.
    expect(Math.min(ink.right, bubble.right) - Math.max(ink.left, bubble.left) > 0
      && ink.bottom - bubble.top > 2 && bubble.bottom > ink.top).toBe(false);
    // Nothing but the end of her hair past the side, and never floating: her feet are
    // behind the box or the bottom of the screen.
    expect(ink.left).toBeGreaterThanOrEqual(-0.06 * figure.width);
    expect(ink.right).toBeLessThanOrEqual(vw + 0.06 * figure.width);
    expect(figure.top + figure.height).toBeCloseTo(isStacked({ vw, vh }) ? bubble.top + 2 : vh, 5);
    // Nor does the cut edge at her hips show beside the box.
    if (isStacked({ vw, vh })) {
      const hips = (figure.flip ? [1 - 0.736, 1 - 0.445] : [0.445, 0.736]).map((f) => figure.left + f * figure.width);
      expect(hips[0]).toBeGreaterThanOrEqual(bubble.left - 0.01);
      expect(hips[1]).toBeLessThanOrEqual(bubble.right + 0.01);
    }
    if (!target) expect(figure.pose).toBe('rest');
  });

  it.each(cases.filter((c) => c.target && c.vh > 500))('$vw x $vh, $name: points towards it', ({ vw, vh, target }) => {
    const { figure } = tourLayout({ vw, vh, target, bubbleHeight: 215 });
    expect(figure.pose).not.toBe('rest');
    const ink = inkOf(figure);
    const body = (ink.left + ink.right) / 2;
    const middle = (target.left + target.right) / 2;
    expect(figure.flip ? middle > body : middle < body).toBe(true);
  });

  // The left tail curls out under her arm, past her fingertip: [left, right, top, bottom] of the picture.
  it.each(cases.filter((c) => c.target))('$vw x $vh, $name: her scarf is off the lit thing', ({ vw, vh, target }) => {
    const { figure: f } = tourLayout({ vw, vh, target, bubbleHeight: 212 });
    for (const [a, b, c, d] of f.tails ? [[0.104, 0.25, 0.723, 0.922], [0.7, 0.955, 0.422, 0.959]] : []) {
      const [l, r] = f.flip ? [1 - b, 1 - a] : [a, b];
      expect(overlaps(at(f.left + l * f.width, f.top + c * f.height, (r - l) * f.width, (d - c) * f.height), target)).toBe(false);
    }
  });

  // index.css makes the rem bigger on tablets and monitors, and the top bar with it.
  it.each([[820, 1180, 18.4], [1024, 1366, 20.8], [1920, 1080, 19.2], [3840, 2160, 33.6]])('%i x %i at a %ipx rem: still clear of everything', (vw, vh, rem) => {
    const k = rem / 16;
    const bubbleHeight = 212 * k;
    for (const t of [at(40, 72 * k, 180 * k, 262 * k), at(vw - 400 * k, 2, 100 * k, 52 * k), null]) {
      const { bubble, figure } = tourLayout({ vw, vh, rem, target: t, bubbleHeight });
      expect(figure.top).toBeGreaterThanOrEqual(56 * k);
      expect(figure.height).toBeGreaterThan(400);
      expect(overlaps(bubble, t)).toBe(false);
      expect(overlaps(inkOf(figure), t)).toBe(false);
      expect(bubble.bottom).toBeLessThanOrEqual(vh);
    }
  });

  it('is big where there is room', () => {
    expect(tourLayout({ vw: 1280, vh: 800, target: targets(1280).tile, bubbleHeight: 212 }).figure.height).toBeGreaterThan(500);
    expect(tourLayout({ vw: 375, vh: 667, target: targets(375).friends, bubbleHeight: 215 }).figure.height).toBeGreaterThan(330);
  });

  it('keeps the words and lets her go when the lit thing fills the screen', () => {
    const { bubble, figure } = tourLayout({ vw: 375, vh: 667, target: at(10, 300, 355, 340), bubbleHeight: 215 });
    expect(figure).toBeNull();
    expect(bubble.bottom).toBeLessThanOrEqual(300);
  });
});
