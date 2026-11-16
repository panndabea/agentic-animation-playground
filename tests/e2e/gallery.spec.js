import { test, expect } from '@playwright/test';
import { openApp } from './helpers.js';

test('gallery lists the real clips from the loaded GLBs and plays them', async ({ page }) => {
  const errors = await openApp(page, { demo: 'gallery' });
  const clips = await page.evaluate(() => window.__app.lib.clips.map((c) => c.name));
  expect(clips.length).toBe(85); // 84 motions + A_TPose, from UAL1 + UAL2 Standard
  expect(new Set(clips).size).toBe(clips.length);
  for (const name of ['Idle_Loop', 'Punch_Cross', 'Hit_Chest', 'Sword_Attack', 'Dance_Loop']) expect(clips).toContain(name);
  await expect(page.locator('#clip-count')).toContainText('84');
  await expect(page.locator('#clip-list .clip-item')).toHaveCount(85);

  await page.fill('#clip-search', 'sword');
  const shown = await page.locator('#clip-list .clip-item').evaluateAll((els) => els.map((e) => e.dataset.clip));
  expect(shown.length).toBeGreaterThan(0);
  for (const n of shown) expect(n.toLowerCase()).toContain('sword');

  await page.locator('#clip-list .clip-item[data-clip="Sword_Attack"]').click();
  await expect(page.locator('#cp-clip')).toContainText('Sword_Attack');
  const actorId = await page.evaluate(() => window.__app.selectedId);
  expect(await page.evaluate((id) => window.__app.actor(id).currentAnimation, actorId)).toBe('Sword_Attack');

  await page.locator('#cp-speed').fill('0.5');
  await expect(page.locator('#cp-speed-out')).toContainText('0.50');
  await page.locator('#cp-loop').setChecked(false);
  expect(await page.evaluate((id) => window.__app.actor(id).loop, actorId)).toBe(false);

  await page.click('#btn-skeleton');
  await expect(page.locator('#btn-skeleton')).toHaveAttribute('aria-pressed', 'true');
  await page.click('#btn-camera');
  expect(errors).toEqual([]);
});
