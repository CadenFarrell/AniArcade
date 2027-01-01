// The browser's back button (shared/services/browserBack.js) on real history: a screen at a time
// inside a game, then off the site from the menu.
//
// What this cannot check is Chrome skipping entries added without a touch: that rule is for a
// person's press, and a scripted one goes round it.
import { test, expect } from '@playwright/test';

test('back goes through the arcade, and leaves it from the menu', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('aniarcade_welcome_seen', '1');
    localStorage.setItem('aniarcade_howto_seen', JSON.stringify(['aniquiz']));
  });
  const spares = () => page.evaluate(() => window.history.state?.aniBack ?? 0);
  const local = page.getByRole('button', { name: /play on this device/i });
  const addPlayer = page.getByRole('button', { name: /add player/i }).first();
  const tile = page.getByRole('button', { name: /AniQuiz/ }).first();
  const still = () => expect(page.locator('[data-wipe]')).toHaveCount(0);

  await page.goto('/');
  await page.getByRole('button', { name: /press start/i }).click();
  await still();
  await tile.click();
  await local.click();
  await expect(addPlayer).toBeVisible();
  await expect.poll(spares).toBeGreaterThan(0);

  await page.evaluate(() => window.history.back());
  await expect(local).toBeVisible();
  await still();
  await page.evaluate(() => window.history.back());
  await expect(tile).toBeVisible();
  await still();
  await expect.poll(spares).toBe(0);

  expect(errors).toEqual([]); // before leaving: the script above cannot run on a blank page
  await page.goBack();
  expect(page.url()).toBe('about:blank');
});
