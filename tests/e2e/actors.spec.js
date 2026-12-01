import { test, expect } from '@playwright/test';
import { openApp, clickControl, revealControl } from './helpers.js';

test('independent actors with their own mixers, capped at MAX_ACTORS', async ({ page }) => {
  const errors = await openApp(page, { demo: 'gallery' });
  for (let i = 0; i < 4; i++) await clickControl(page, '#btn-add-actor');
  await expect(page.locator('.actor-tab')).toHaveCount(5);
  await expect(page.locator('#btn-add-actor')).toBeEnabled();

  const mixers = await page.evaluate(() => {
    const vs = [...window.__app.views.values()];
    return { n: vs.length, unique: new Set(vs.map((v) => v.mixer)).size, models: new Set(vs.map((v) => v.model)).size };
  });
  expect(mixers).toEqual({ n: 5, unique: 5, models: 5 });

  // different clips per actor
  const ids = await page.evaluate(() => window.__app.scene.actors.map((a) => a.id));
  await revealControl(page, '#actor-properties .actor-tab');
  await page.locator('.actor-tab').nth(1).click();
  await revealControl(page, '#clip-list');
  await page.locator('#clip-list .clip-item[data-clip="Dance_Loop"]').click();
  await page.locator('.actor-tab').nth(2).click();
  await page.locator('#clip-list .clip-item[data-clip="Jog_Fwd_Loop"]').click();
  const anims = await page.evaluate(() => window.__app.scene.actors.map((a) => a.currentAnimation));
  expect(anims[1]).toBe('Dance_Loop');
  expect(anims[2]).toBe('Jog_Fwd_Loop');
  expect(anims[0]).not.toBe('Dance_Loop');

  await revealControl(page, '#in-name'); await page.fill('#in-name', 'Rex');
  await page.locator('#in-name').press('Enter');
  await expect(page.locator('.actor-tab').nth(2)).toHaveText('Rex');

  await revealControl(page, '#in-x'); await page.fill('#in-x', '2.5');
  await page.locator('#in-x').press('Enter');
  expect(await page.evaluate((id) => window.__app.views.get(id).model.parent.position.x, ids[2])).toBeCloseTo(2.5, 2);

  await page.getByRole('button', { name: 'Remove Rex' }).click();
  await expect(page.locator('.actor-tab')).toHaveCount(4);
  expect(await page.evaluate(() => window.__app.views.size)).toBe(4);

  for (let i = 0; i < 8; i++) await clickControl(page, '#btn-add-actor');
  await expect(page.locator('.actor-tab')).toHaveCount(12);
  await expect(page.locator('#btn-add-actor')).toBeDisabled();
  expect(errors).toEqual([]);
});
