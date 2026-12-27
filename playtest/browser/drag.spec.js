// The one interaction the jsdom bots cannot perform: a real drag on AniRank's
// tier board. The bots play its tap twin everywhere else, so this checks the
// drag itself: that a gap opens where the card will land, that it lands there,
// and that a phone tells a hold from a swipe.
//
// A miss is a failure, first try. This used to allow a second one, because the
// first drag sometimes did nothing, "automation timing". It was the board: a
// quick flick was dropped (hooks/useTierDrag.js).
import { test, expect } from '@playwright/test';
import { seedContext, routeNetwork } from './harness.js';
import { FIXTURE_PROFILES } from '../core/scenarios.js';

const offsite = [];

test.beforeEach(async ({ page, context }, info) => {
  const profile = FIXTURE_PROFILES[0];
  await seedContext(context, {
    seed: 1,
    storage: {
      aniguess_profiles: { [profile.id]: profile },
      aniarcade_active_profile: profile.id,
      aniarcade_game_prefs: { anirank: { format: 'tiers', axisId: 'best', sharedOnly: true, scoring: false, blind: false } },
      // The rules sheet opens by itself over a game's first cover
      // (hub/howToSeen.js) and swallows the press below it. Not this test's subject.
      aniarcade_howto_seen: ['anirank'],
    },
  });
  offsite.length = 0;
  await routeNetwork(context, { origin: info.project.use.baseURL, offsite });
  await page.goto('/');
  await page.getByRole('button', { name: /press start/i }).click({ timeout: 5000 }).catch(() => {});
  await page.locator('button', { hasText: 'AniRank' }).first().click();
  await page.getByRole('button', { name: /play on this device/i }).click();
  await page.getByRole('button', { name: /open tier lists/i }).click();
  await page.getByRole('button', { name: /new list for/i }).first().click();
  await page.getByRole('textbox', { name: /^name$/i }).fill('Drag check');
  await page.getByRole('button', { name: /^create$/i }).click();
  await page.getByText(/0 \/ \d+ placed/i).waitFor();
});

test.afterEach(() => { expect(offsite).toEqual([]); });

const lane = (page, i) => page.locator('[data-lane]').nth(i);
const strip = (page) => page.locator('[data-strip]');
const tile = (page, id) => page.locator(`[data-card=${JSON.stringify(id)}]`);
const stripIds = (page, n) => strip(page).locator('[data-card]')
  .evaluateAll((els, count) => els.slice(0, count).map((e) => e.dataset.card), n);

/** The cards of each row by where they are DRAWN, so a gap mid-drag counts. */
const drawn = (page) => page.locator('[data-lane]').evaluateAll((lanes) => lanes.map((l) => (
  [...l.querySelectorAll('[data-card]')]
    .map((e) => ({ id: e.dataset.card, box: e.getBoundingClientRect() }))
    .sort((a, b) => Math.round(a.box.top - b.box.top) || a.box.left - b.box.left)
    .map((c) => c.id)
)));

async function centre(target) {
  const box = await target.boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function lift(page, target) {
  const { x, y } = await centre(target);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 10, y + 10, { steps: 3 });
}

test('AniRank tier board: cards move apart, and a card lands in the gap', async ({ page }) => {
  const [a, b, c, d] = await stripIds(page, 4);

  // The very first drag on a fresh board, let go at once.
  await lift(page, tile(page, a));
  const s = await centre(lane(page, 0));
  await page.mouse.move(s.x, s.y);
  await page.mouse.up();
  await expect.poll(() => drawn(page)).toEqual([[a], [], [], [], []]);

  await lift(page, tile(page, b));
  await page.mouse.move(s.x, s.y, { steps: 15 });
  await page.mouse.up();
  await expect.poll(() => drawn(page)).toEqual([[a, b], [], [], [], []]);

  // From the strip, between two cards: the gap is there before letting go.
  await lift(page, tile(page, c));
  const second = await centre(tile(page, b));
  await page.mouse.move(second.x, second.y, { steps: 15 });
  await expect.poll(() => drawn(page)).toEqual([[a, c, b], [], [], [], []]);
  await page.mouse.up();
  await expect.poll(() => drawn(page)).toEqual([[a, c, b], [], [], [], []]);

  // Row to row, into an empty one, and the old row closes up.
  await lift(page, tile(page, a));
  const row = await centre(lane(page, 1));
  await page.mouse.move(row.x, row.y, { steps: 15 });
  await expect.poll(() => drawn(page)).toEqual([[c, b], [a], [], [], []]);
  await page.mouse.up();
  // dnd-kit swallows clicks for 50ms after a drop, so the drop is not a tap too.
  await page.waitForTimeout(150);

  // Ranking: last to first. S still holds two, so b is pushed into A.
  await page.getByRole('button', { name: 'Ranking', exact: true }).click();
  await expect.poll(() => drawn(page)).toEqual([[c, b, a]]);
  await lift(page, tile(page, a));
  const top = await centre(tile(page, c));
  await page.mouse.move(top.x, top.y, { steps: 15 });
  await expect.poll(() => drawn(page)).toEqual([[a, c, b]]);
  await page.mouse.up();
  await page.waitForTimeout(150);

  // The line where S ends, up past one card and back down again.
  const line = page.getByRole('slider', { name: 'Where S ends' });
  await expect(line).toHaveAttribute('aria-valuetext', 'After number 2');
  for (const [past, text, by] of [[c, 'After number 1', -10], [c, 'After number 2', 10]]) {
    const from = await centre(line);
    const to = await centre(tile(page, past));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y + by, { steps: 10 });
    await expect(line).toHaveAttribute('aria-valuetext', text);
    await page.mouse.up();
    await expect(line).toHaveAttribute('aria-valuetext', text);
  }
  await page.getByRole('button', { name: 'Tiers', exact: true }).click();
  await expect.poll(() => drawn(page)).toEqual([[a, c], [b], [], [], []]);

  // Back to the strip, and a drag let go up in the top bar changes nothing.
  await lift(page, tile(page, b));
  const home = await centre(tile(page, d));
  await page.mouse.move(home.x, home.y, { steps: 15 });
  await page.mouse.up();
  await expect.poll(() => drawn(page)).toEqual([[a, c], [], [], [], []]);
  await lift(page, tile(page, a));
  await page.mouse.move(200, 10, { steps: 15 });
  await page.mouse.up();
  await expect.poll(() => drawn(page)).toEqual([[a, c], [], [], [], []]);
});

// Here because only a real browser sends the press on: Enter moves focus to
// "Cancel", and without care the same keypress then clicks it.
test('AniRank tier board: search, Enter, click a row, search again', async ({ page }) => {
  const box = page.getByRole('searchbox');
  for (const [i, id] of (await stripIds(page, 2)).entries()) {
    const title = await tile(page, id).getByRole('button').getAttribute('title');
    await box.pressSequentially(title);
    await page.keyboard.press('Enter');
    await expect(page.getByText(`Holding ${title}`)).toBeVisible();
    await page.getByRole('button', { name: 'Place in S' }).click();
    await expect(box).toBeFocused();
    await expect(box).toHaveValue('');
    await expect.poll(async () => (await drawn(page))[0].length).toBe(i + 1);
  }
});

test('AniRank tier board: the strip drags wider, and a card still drops from it', async ({ page }) => {
  const handle = page.getByRole('slider', { name: 'Width of the unplaced cards' });
  const wide = async () => (await strip(page).boundingBox()).width;
  const before = await wide();
  const from = await centre(handle);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x - 150, from.y, { steps: 10 });
  await page.mouse.up();
  expect(Math.round(await wide() - before)).toBe(150);

  const [a] = await stripIds(page, 1);
  await lift(page, tile(page, a));
  const s = await centre(lane(page, 0));
  await page.mouse.move(s.x, s.y, { steps: 10 });
  await page.mouse.up();
  await expect.poll(() => drawn(page)).toEqual([[a], [], [], [], []]);
});

// Every row whole, and unplaced cards beside or under them, with no scrolling.
const allInView = (page) => page.evaluate(() => {
  const box = (el) => el.getBoundingClientRect();
  const strip = document.querySelector('[data-strip]');
  const floor = strip.dataset.strip === 'side' ? window.innerHeight : box(strip).top;
  const rows = [...document.querySelectorAll('[data-lane]')];
  const card = box(strip.querySelector('[data-card]'));
  return { last: Math.round(box(rows.at(-1)).bottom - floor), card: card.bottom <= window.innerHeight };
});

for (const [width, height] of [[1280, 720], [1536, 730], [1920, 950]]) {
  test(`AniRank tier board: the whole board and some cards at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const fits = async () => { const v = await allInView(page); return v.last <= 0 && v.card; };
    await expect.poll(fits).toBe(true);
    // Unplaced cards are one size in both views.
    const size = async () => (await page.locator('[data-strip] [data-card]').first().boundingBox()).height;
    const inTiers = await size();
    await page.getByRole('button', { name: 'Ranking', exact: true }).click();
    await expect.poll(size).toBe(inTiers);
    await page.getByRole('button', { name: 'Tiers', exact: true }).click();
    // Sixteen in one row is a second line, which the cards shrink to make room for.
    await page.getByRole('button', { name: 'Edit rows' }).click();
    await page.getByRole('button', { name: 'Fill from tray into row S' }).click();
    await page.getByRole('button', { name: 'Done editing' }).click();
    await page.locator('[data-lane] [data-card]').first().getByRole('button', { name: /^Return/ }).click();
    await expect.poll(fits).toBe(true);
  });
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 412, height: 839 }, hasTouch: true, isMobile: true });

  test('AniRank tier board: a hold picks a card up, a swipe scrolls', async ({ page, context }) => {
    const cdp = await context.newCDPSession(page);
    const touch = (type, at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] });
    // By hand: CDP's own synthesizeScrollGesture moved nothing here, on or off a card.
    const swipe = async (at, dx, dy) => {
      await touch('touchStart', at);
      for (let i = 1; i <= 12; i++) {
        await touch('touchMove', { x: at.x + dx * (i / 12), y: at.y + dy * (i / 12) });
        await page.waitForTimeout(16);
      }
      // Still before lifting, or it is a flick: the page or strip glides on, and
      // Chrome spends the next tap on stopping it.
      await page.waitForTimeout(200);
      await touch('touchEnd');
      await page.waitForTimeout(300);
    };
    await expect.poll(async () => (await allInView(page)).last).toBeLessThanOrEqual(0);
    const [a] = await stripIds(page, 1);

    const from = await centre(tile(page, a));
    await touch('touchStart', from);
    await page.waitForTimeout(400);
    const target = await centre(lane(page, 0));
    for (let i = 1; i <= 15; i++) {
      await touch('touchMove', { x: from.x + (target.x - from.x) * (i / 15), y: from.y + (target.y - from.y) * (i / 15) });
      await page.waitForTimeout(60);
    }
    // Slowly, and the board stayed put under it.
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await expect.poll(() => drawn(page)).toEqual([[a], [], [], [], []]);
    await touch('touchEnd');
    await expect.poll(() => drawn(page)).toEqual([[a], [], [], [], []]);

    // A swipe that starts on that same card moves the page, not the card.
    const card = await centre(tile(page, a));
    const before = await page.evaluate(() => window.scrollY);
    await swipe(card, 0, -200);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(before + 100);
    expect(await drawn(page)).toEqual([[a], [], [], [], []]);

    // And one along the strip slides the strip.
    const next = await centre(strip(page).locator('[data-card]').nth(2));
    await swipe(next, -200, 0);
    const slid = await strip(page).locator('[data-card]').first().evaluate((e) => e.parentElement.scrollLeft);
    expect(slid).toBeGreaterThan(100);
    expect(await drawn(page)).toEqual([[a], [], [], [], []]);

    // A tier's line follows a finger at once, with no hold.
    await page.getByRole('button', { name: 'Ranking', exact: true }).tap();
    const line = page.getByRole('slider', { name: 'Where S ends' });
    await line.scrollIntoViewIfNeeded();
    await expect(line).toHaveAttribute('aria-valuetext', 'After number 1');
    await swipe(await centre(line), 0, -70);
    await expect(line).toHaveAttribute('aria-valuetext', 'S is empty');
  });
});
