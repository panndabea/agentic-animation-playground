import { test, expect } from '@playwright/test';
import { openApp, clickControl } from './helpers.js';

// v6 Blocking: direct staging tools → proposal → apply → persistent, deterministic replay.
async function loadScene90(page) {
  const errors = await openApp(page);
  await clickControl(page, '#btn-scene90');
  await expect.poll(() => page.evaluate(() => window.__app.scene.actors.length)).toBe(10);
  return errors;
}
/** Client coordinates of a world point (or an actor's chest when `actorId` is given). */
const screenOf = (page, arg) => page.evaluate(({ actorId, point }) => {
  const app = window.__app;
  const v = app.views.values().next().value.model.position.clone();
  if (actorId) { v.copy(app.views.get(actorId).model.position); v.y += 1.0; } else v.set(point[0], point[1], point[2]);
  const p = app.stage.project(v); const r = app.stage.container.getBoundingClientRect();
  return { x: r.left + p.x, y: r.top + p.y };
}, arg);

test('DoD: stand, walk to the screen, wait for Rothier, turn to Lackner — proposed, applied, persistent', async ({ page }) => {
  const errors = await loadScene90(page);
  await page.evaluate(() => { const app = window.__app; app.pause(); app.seek(app.schedule.lines.find((l) => l.id === 'l17').start); app.select('bierpriegl'); });
  await clickControl(page, '#btn-blocking');
  await expect(page.locator('#blocking-panel')).toBeVisible();
  await expect(page.locator('#blk-actor')).toHaveText('Bierpriegl');
  await clickControl(page, '#blk-stand');
  await page.selectOption('#blk-loc', 'screen_pace_south');
  await page.selectOption('#blk-wait-line', 'l17');
  await page.selectOption('#blk-face', 'lackner');
  await expect(page.locator('#blk-draft li')).toHaveCount(4);
  await expect(page.locator('#blk-draft-info')).toContainText('Route');
  await page.selectOption('#blk-start', 'l12');
  await page.selectOption('#blk-style', 'slowly');
  await clickControl(page, '#blk-propose');
  await expect(page.locator('#ai-proposal h3')).toContainText('valid');
  await expect(page.locator('#ai-blocking li')).toHaveCount(4);
  await page.screenshot({ path: 'test-results/blocking-proposal.png' });
  await clickControl(page, '#ai-apply');
  const check = () => page.evaluate(() => {
    const app = window.__app;
    const turn = app.schedule.segments.find((s) => s.type === 'turn' && s.actorId === 'bierpriegl');
    const walk = app.schedule.segments.find((s) => s.type === 'walk' && s.actorId === 'bierpriegl' && s.semantic === 'move_to');
    const l17 = app.schedule.lines.find((l) => l.id === 'l17');
    return { turnAtL17: turn && Math.abs(turn.start - l17.end) < 1e-6, speed: walk?.walkSpeed, plans: app.scene.actions.filter((a) => a.blockingPlanId).length, turnEnd: turn?.end };
  });
  const a = await check();
  expect(a.turnAtL17).toBe(true);
  expect(a.speed).toBe(0.8);
  // deterministic: same state when reached by seeking forward and backward
  const pose = (t) => page.evaluate((t) => { const app = window.__app; app.pause(); app.seek(t); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const s = app.sceneState?.actors?.bierpriegl; r(s ? { p: s.position.map((v) => Math.round(v * 1000)), f: Math.round(s.facing * 1000) } : null); }))); }, t);
  const mid = a.turnEnd - 0.2;
  const fwd = await pose(mid); await pose(400); const back = await pose(mid);
  expect(back).toEqual(fwd);
  // persists across reload (project storage)
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  const b = await check();
  expect(b.plans).toBe(a.plans);
  expect(b.turnAtL17).toBe(true);
  expect(errors).toEqual([]);
});

test('Move To on the floor shows a planned route; overlays are hidden from camera monitors', async ({ page }) => {
  await loadScene90(page);
  await page.evaluate(() => { window.__app.pause(); window.__app.select('lackner'); });
  await clickControl(page, '#btn-blocking');
  await clickControl(page, '#blk-moveTo');
  const p = await screenOf(page, { point: [2, 0, 2] });
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('#blk-draft li')).toHaveCount(1);
  await expect(page.locator('#blk-draft-info')).toContainText(/Route \d/);
  expect(await page.evaluate(() => window.__app.editorExtras.some((o) => o.name === 'blocking-overlays' && o.visible))).toBe(true);
  await clickControl(page, '#btn-blocking');
  await expect(page.locator('#blocking-panel')).toBeHidden();
});

test('Move near another actor previews and applies a deterministic actor-relative walk', async ({ page }) => {
  const errors = await loadScene90(page);
  await page.evaluate(() => { window.__app.pause(); window.__app.seek(0); window.__app.select('falk'); });
  await clickControl(page, '#btn-blocking');
  await page.selectOption('#blk-approach', 'lackner');
  await expect(page.locator('#blk-draft')).toContainText('move near Lackner (1 m)');
  await expect(page.locator('#blk-draft-info')).toContainText('Route');
  await page.screenshot({ path: 'test-results/blocking-approach.png', fullPage: true });
  await clickControl(page, '#blk-propose');
  await expect(page.locator('#ai-proposal h3')).toContainText('valid');
  await expect(page.locator('#ai-blocking')).toContainText('approachActor → Lackner');
  await clickControl(page, '#ai-apply');
  const result = await page.evaluate(() => {
    const app = window.__app;
    const walk = app.schedule.segments.find((s) => s.actorId === 'falk' && s.semantic === 'approach_actor');
    const action = app.scene.actions.find((a) => a.id === walk?.id);
    const end = walk?.path.at(-1);
    return {
      targetActorId: walk?.targetActorId,
      sceneTargetActorId: action?.targetActorId,
      sceneHasPoint: Object.hasOwn(action || {}, 'to'),
      distance: end ? Math.hypot(end[0] - walk.targetStartPosition[0], end[2] - walk.targetStartPosition[2]) : null,
    };
  });
  expect(result.targetActorId).toBe('lackner');
  expect(result.sceneTargetActorId).toBe('lackner');
  expect(result.sceneHasPoint).toBe(false);
  expect(result.distance).toBeGreaterThanOrEqual(0.95);
  expect(result.distance).toBeLessThanOrEqual(1.3);
  expect(errors).toEqual([]);
});

test('Scene Health lists a seat conflict with resolutions that go through the proposal flow', async ({ page }) => {
  await loadScene90(page);
  await page.evaluate(() => window.__app.select('technician'));
  await clickControl(page, '#btn-blocking');
  await page.selectOption('#blk-seat', 'chair_r1');
  await page.selectOption('#blk-start', 'l04');
  await clickControl(page, '#blk-propose');
  await expect(page.locator('#ai-health')).toContainText('Seat already occupied');
  await clickControl(page, '#ai-apply');
  await expect(page.locator('#blk-health')).toContainText('Seat already occupied');
  await page.locator('#blk-health button', { hasText: 'Use chair_' }).first().click();
  await expect(page.locator('#ai-proposal h3')).toContainText('Scene Health');
});
