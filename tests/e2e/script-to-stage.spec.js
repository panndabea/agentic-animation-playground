import { test, expect } from '@playwright/test';

async function fresh(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('./?landing=0');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.goto('./');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  return errors;
}
const app = (page, fn) => page.evaluate(fn);

test('Flow A/C: example → script → prepared breakdown → findings → assemble → play', async ({ page }) => {
  const errors = await fresh(page);
  await expect(page.locator('#landing')).toBeVisible();
  await expect(page.locator('#landing h1')).toHaveText('Start with a scene.');
  await page.click('#start-example');
  await expect(page.locator('#landing')).toBeHidden();
  await expect(page.locator('#script-drawer')).toBeVisible();
  await expect(page.locator('#script-page')).toContainText("Lackner's palm hits the table");
  expect(await app(page, () => window.__app.scene.actors.length)).toBe(0);
  await page.click('#script-analyze');
  await expect(page.locator('#bd-error')).toContainText('API key');
  await page.click('#bd-prepared');
  await expect(page.locator('#bd-origin')).toContainText('not AI output');
  const f = page.locator('[data-finding="cast_count"]');
  await expect(f).toContainText('Seven officials, six roles listed');
  await f.getByRole('button', { name: 'View evidence' }).click();
  await expect(page.locator('mark.ev.on').first()).toContainText('SEVEN officials');
  await f.getByRole('button', { name: 'Keep unresolved' }).click();
  await expect(page.locator('[data-finding="cast_count"] .f-status')).toHaveText('Kept unresolved');
  await expect(page.locator('#bd-findings-summary')).toContainText('You may continue');
  await expect(page.locator('[data-finding="asset_remote"]')).toContainText('Asset not found');
  await page.click('#bd-assemble');
  expect(await app(page, () => window.__app.scene.actors.length)).toBe(10);
  expect(await app(page, () => window.__app.scene.setPieces.some((p) => p.kind === 'placeholder' && p.sourceId === 'remote'))).toBe(true);
  await page.click('#tab-breakdown');
  await page.screenshot({ path: 'test-results/v4-assembled.png' });
  expect(await app(page, () => window.__app.project.review.cast_count.status)).toBe('unresolved');
  expect(errors).toEqual([]);
});
