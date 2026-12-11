import { test, expect } from '@playwright/test';
import { clickControl } from './helpers.js';

async function openScene90(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  await page.evaluate(() => { const app = window.__app; app.openExample(); app.workspace.closeLanding(); app.workflow.setStep('scene'); });
  await expect(page.locator('body')).toHaveAttribute('data-workspace', 'scene');
  return errors;
}

test('Scene 90: preparation → stage → moments uses the real schedule and preserves deterministic poses', async ({ page }) => {
  const errors = await openScene90(page);
  await expect(page.locator('#scene-overview')).toContainText('10 Figuren · 4 Kameras');
  await expect(page.locator('#tools-menu')).not.toHaveAttribute('open', '');
  await expect(page.locator('#toast')).not.toHaveClass(/show/);
  await page.screenshot({ path: 'test-results/workflow-scene.png' });
  await page.click('#overview-open-stage');
  await expect(page.locator('#scene-library')).toBeHidden();
  await expect(page.locator('#tl-body')).toBeHidden();
  await page.click('#workflow-next');
  await page.getByRole('button', { name: 'Tischschlag', exact: true }).click();
  await expect(page.locator('#selected-moment')).toContainText('Rothier');
  const initial = await page.evaluate(() => {
    const a = window.__app; const impact = a.schedule.events.find((e) => e.id === 'lackner_table_slam@impact');
    return { time: a.time, impact: impact.time, selected: a.selectedId, anchor: structuredClone(a.scene.actions.find((x) => x.id === 'lackner_table_slam').anchor) };
  });
  expect(initial.time).toBeCloseTo(initial.impact, 5);
  expect(initial.selected).toBe('lackner');
  await page.locator('#act-offset').fill('1.2'); await page.locator('#act-offset').press('Enter');
  const changed = await page.evaluate(() => window.__app.scene.actions.find((x) => x.id === 'lackner_table_slam').anchor);
  expect(changed).toEqual({ ...initial.anchor, offsetMs: 1200 });
  // The moment follows recompilation rather than retaining its old time.
  await page.getByRole('button', { name: 'Tischschlag', exact: true }).click();
  expect(await page.evaluate(() => window.__app.time)).toBeCloseTo(initial.impact + .3, 5);
  const pose = await page.evaluate(() => JSON.stringify(window.__app.sceneState));
  await page.locator('#scene-scrub').fill('0');
  await page.getByRole('button', { name: 'Tischschlag', exact: true }).click();
  expect(await page.evaluate(() => JSON.stringify(window.__app.sceneState))).toBe(pose);
  await page.screenshot({ path: 'test-results/workflow-direct.png' });
  await page.click('#timeline-expand');
  await expect(page.locator('#tl-body')).toBeVisible();
  await expect(page.locator('.track')).toHaveCount(10);
  await page.click('#timeline-expand');
  await expect(page.locator('#tl-body')).toBeHidden();
  await page.click('#moment-play');
  await expect.poll(() => page.evaluate(() => window.__app.playing)).toBe(true);
  await page.waitForFunction(() => !window.__app.playing, null, { timeout: 30000 });
  expect(await page.evaluate(() => window.__app.time)).toBeGreaterThan(initial.impact);
  expect(errors).toEqual([]);
});

test('Scene 90: moment retiming stays in Take B and undo restores its event time', async ({ page }) => {
  const errors = await openScene90(page);
  await page.click('#workflow-direct');
  await page.getByRole('button', { name: 'Tischschlag', exact: true }).click();
  const original = await page.evaluate(() => window.__app.time);
  page.on('dialog', (d) => d.accept('Späterer Tischschlag'));
  await page.click('#take-indicator');
  await page.click('#take-new');
  await page.click('#workflow-direct');
  await page.getByRole('button', { name: 'Tischschlag', exact: true }).click();
  await page.locator('#act-offset').fill('1.9'); await page.locator('#act-offset').press('Enter');
  await page.getByRole('button', { name: 'Tischschlag', exact: true }).click();
  expect(await page.evaluate(() => window.__app.time)).toBeCloseTo(original + 1, 5);
  await clickControl(page, '#btn-undo');
  await page.getByRole('button', { name: 'Tischschlag', exact: true }).click();
  expect(await page.evaluate(() => window.__app.time)).toBeCloseTo(original, 5);
  await clickControl(page, '#btn-redo');
  await page.click('#take-indicator');
  await page.click('[data-take="take_a"] .take-activate');
  await page.click('#workflow-direct');
  await page.getByRole('button', { name: 'Tischschlag', exact: true }).click();
  expect(await page.evaluate(() => window.__app.time)).toBeCloseTo(original, 5);
  expect(await page.evaluate(() => window.__app.scene.actions.find((a) => a.id === 'lackner_table_slam').anchor.offsetMs)).toBe(900);
  // Keyboard navigation follows the same workspaces and retains the clock.
  await page.locator('#workflow-direct').focus(); await page.keyboard.press('ArrowRight');
  await expect(page.locator('body')).toHaveAttribute('data-workspace', 'camera');
  expect(await page.evaluate(() => window.__app.time)).toBeCloseTo(original, 5);
  await page.click('#workflow-script');
  await expect(page.locator('#script-drawer')).toBeVisible();
  await expect(page.locator('.workflow-nav [aria-selected="true"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('Scene 90: camera selection, lens edits and shot creation use the active take and one clock', async ({ page }) => {
  const errors = await openScene90(page);
  await page.click('#tab-studio');
  await page.locator('.mon[data-id="camera_02"]').click();
  await expect(page.locator('.focus-main')).toHaveAttribute('data-id', 'camera_02');
  await expect(page.locator('.mon:not(.empty)')).toHaveCount(4);
  await expect(page.locator('#camera-lens')).toHaveValue('85');
  await page.getByRole('button', { name: 'Tischschlag', exact: true }).click();
  const before = await page.evaluate(() => window.__app.time);
  await page.screenshot({ path: 'test-results/workflow-camera.png' });
  await page.locator('#camera-lens').fill('50'); await page.locator('#camera-lens').press('Enter');
  expect(await page.evaluate(() => window.__app.scene.cameras[1].focalLengthMm)).toBe(50);
  expect(await page.evaluate(() => window.__app.time)).toBeCloseTo(before, 5);
  await page.click('#st-focus-layout');
  await expect(page.locator('.focus-main')).toHaveCount(0);
  await expect(page.locator('.mon:not(.empty)')).toHaveCount(4);
  await page.click('#st-focus-layout');
  await page.click('#cam-create-shot');
  await expect(page.locator('body')).toHaveAttribute('data-workspace', 'camera');
  const shot = await page.evaluate(() => window.__app.project.shots.list.at(-1));
  expect(shot.cameraSetupId).toBe('camera_02');
  expect(shot.takeId).toBe(await page.evaluate(() => window.__app.take().id));
  expect(errors).toEqual([]);
});

test('Scene 90: tablet navigation, library and project menu remain usable without horizontal page overflow', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  const errors = await openScene90(page);
  await page.click('#overview-open-stage');
  await page.click('#workflow-library');
  await expect(page.locator('#scene-library')).toBeVisible();
  await page.click('#workflow-library');
  await expect(page.locator('#scene-library')).toBeHidden();
  await page.locator('#tools-menu > summary').focus();
  await page.keyboard.press('Space');
  await expect(page.locator('#btn-export')).toBeVisible();
  expect(await page.evaluate(() => window.__app.playing)).toBe(false);
  await page.keyboard.press('Escape');
  await expect(page.locator('#btn-export')).toBeHidden();
  await page.click('#workflow-direct');
  await page.getByRole('button', { name: 'Tischschlag', exact: true }).click();
  await expect(page.locator('#moment-play')).toBeVisible();
  await page.screenshot({ path: 'test-results/workflow-tablet.png' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('#tab-studio');
  await expect(page.locator('#camera-lens')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
