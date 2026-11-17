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

test('Flow B: empty stage → library room + two actors → animation, camera, cue → reload', async ({ page }) => {
  const errors = await fresh(page);
  await page.click('#start-blank');
  await expect(page.locator('#left-library')).toBeVisible();
  await expect(page.locator('#inspector-empty')).toBeVisible();
  expect(await app(page, () => [window.__app.scene.actors.length, window.__app.scene.cameras.length])).toEqual([0, 1]);
  await page.fill('#asset-search', 'room');
  await page.click('[data-asset="arch_room"]');
  await expect(page.locator('#piece-panel')).toContainText('Basic room');
  await page.fill('#asset-search', '');
  await page.click('[data-asset="actor_mannequin_f"]');
  await page.click('[data-asset="actor_mannequin_m"]');
  const ids = await app(page, () => window.__app.scene.actors.map((a) => a.id));
  expect(ids).toHaveLength(2);
  await page.evaluate(([a, b]) => {
    const A = window.__app;
    A.edit((s) => { s.actors[0].position = [-1, 0, 0]; s.actors[1].position = [1, 0, 0]; });
    A.select(a); A.setBaseClip(a, 'Idle_Talking_Loop');
    A.edit((s) => {
      s.actions.push({ id: 'strike', actorId: a, clip: 'Punch_Cross', start: 1, speed: 1, repeats: 1, markers: [{ id: 'impact', label: 'impact', normalizedTime: 0.4 }] });
      s.rules.push({ id: 'flinch', trigger: { actorId: a, actionId: 'strike', event: 'impact' }, targetActorId: b, reaction: { type: 'playAnimation', animation: 'Hit_Knockback' }, delayMs: 0, source: 'manual', enabled: true });
    });
  }, ids);
  await page.click('#btn-cam-add');
  expect(await app(page, () => window.__app.scene.cameras.length)).toBe(2);
  expect(await app(page, () => window.__app.schedule.segments.some((s) => s.ruleId === 'flinch'))).toBe(true);
  await page.click('#tl-play');
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/v4-blank-stage.png' });
  await page.waitForTimeout(400);
  await page.goto('./');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  await expect(page.locator('#landing .recent-open').first()).toContainText('Empty stage');
  await page.locator('#landing .recent-open').first().click();
  expect(await app(page, () => [window.__app.scene.actors.length, window.__app.scene.setPieces.length, window.__app.scene.rules.length, window.__app.scene.cameras.length])).toEqual([2, 1, 1, 2]);
  expect(errors).toEqual([]);
});
