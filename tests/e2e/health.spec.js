import { test, expect } from '@playwright/test';
import { openApp, clickControl } from './helpers.js';

// v9 Scene Health & Production Readiness on Scene 90.
async function loadScene90(page) {
  const errors = await openApp(page);
  await clickControl(page, '#btn-scene90');
  await expect.poll(() => page.evaluate(() => window.__app.scene.actors.length)).toBe(10);
  return errors;
}
const openHealth = async (page) => { await clickControl(page, '#tab-health'); await expect(page.locator('#health-readiness')).toBeVisible(); };

test('J/G: full check — every check has a status, occlusion stays unverified, Scene 90 needs review', async ({ page }) => {
  const errors = await loadScene90(page);
  await openHealth(page);
  await clickControl(page, '#health-full');
  await expect(page.locator('#health-checks li.hcheck[data-check="playback.determinism"]')).toHaveAttribute('data-status', 'passed');
  await expect(page.locator('#health-checks li.hcheck[data-check="cameras.occlusion"]')).toHaveAttribute('data-status', 'unverified');
  await expect(page.locator('#health-readiness')).toHaveText('Needs Review');
  const st = await page.locator('#health-checks li.hcheck').evaluateAll((els) => els.map((e) => e.dataset.status));
  expect(st.every((s) => ['passed', 'warning', 'error', 'unverified', 'notChecked'].includes(s))).toBe(true);
  expect(errors).toEqual([]);
});

test('A/K: a blocked walk makes the scene Not Ready, links to the actor, and the report goes stale after edits', async ({ page }) => {
  const errors = await loadScene90(page);
  await openHealth(page);
  await page.evaluate(async () => {
    const { createNavigation } = await import('./js/core/nav.js');
    const { obstacleAt } = createNavigation(window.__app.scene);
    let p = null; for (let x = -6; x <= 6 && !p; x += 0.25) for (let z = -6; z <= 6 && !p; z += 0.25) if (obstacleAt(x, z)?.id === 'table') p = [x, 0, z];
    window.__app.edit((s) => { s.actions.find((a) => a.id === 'lackner_enter').to = p; });
  });
  await expect(page.locator('#health-readiness')).toHaveText('Not Ready');
  const f = page.locator('#health-checks li.hcheck[data-check="blocking.paths"] .hf').first();
  await f.locator('.hf-head').click();
  expect(await page.evaluate(() => window.__app.selectedId)).toBe('lackner');
  await expect(f.locator('.hf-detail')).toContainText('lackner_enter');
  await page.evaluate(() => window.__app.undo());
  await expect(page.locator('#health-readiness')).toHaveText('Needs Review');
  expect(errors).toEqual([]);
});

test('F: a broken reaction rule offers a replacement marker that only applies after confirmation', async ({ page }) => {
  const errors = await loadScene90(page);
  await openHealth(page);
  await page.evaluate(() => window.__app.edit((s) => { s.rules.find((r) => r.id === 'freeze_technician').trigger.event = 'impactt'; }));
  const f = page.locator('#health-checks li.hcheck[data-check="timeline.references"] .hf').first();
  await f.locator('.hf-head').click();
  await f.locator('.hf-fix', { hasText: '“impact”' }).click();
  await expect(page.locator('#ai-apply')).toBeEnabled();
  expect(await page.evaluate(() => window.__app.scene.rules.find((r) => r.id === 'freeze_technician').trigger.event)).toBe('impactt');
  await clickControl(page, '#ai-apply');
  await expect.poll(() => page.evaluate(() => window.__app.scene.rules.find((r) => r.id === 'freeze_technician').trigger.event)).toBe('impact');
  await clickControl(page, '#tab-health');
  await expect(page.locator('#health-checks li.hcheck[data-check="timeline.references"]')).toHaveAttribute('data-status', 'passed');
  expect(errors).toEqual([]);
});

test('H/I: cameras turned away only in Take B — coverage warning in B, introduced vs Take A; export report', async ({ page }) => {
  page.on('dialog', (d) => d.accept('Wide miss'));
  const errors = await loadScene90(page);
  await clickControl(page, '#tab-takes'); await clickControl(page, '#take-new');
  await page.selectOption('#take-camscope', 'take');
  await page.evaluate(() => window.__app.edit((s) => { for (const c of s.cameras) c.rotation = [c.rotation[0], c.rotation[1] + Math.PI, c.rotation[2]]; }));
  await openHealth(page);
  await clickControl(page, '#health-full');
  await expect(page.locator('#health-checks li.hcheck[data-check="cameras.coverage"]')).toHaveAttribute('data-status', 'warning');
  await page.selectOption('#health-compare-take', 'take_a');
  await expect(page.locator('#health-compare .hc-new')).toContainText('Critical event not covered');
  const [dl] = await Promise.all([page.waitForEvent('download'), clickControl(page, '#health-export')]);
  expect(dl.suggestedFilename()).toMatch(/^readiness_.*_take-b\.json$/);
  const rep = JSON.parse(await (await import('node:fs/promises')).readFile(await dl.path(), 'utf8'));
  expect(rep.take.label).toBe('B'); expect(rep.readiness).toBe('Needs Review');
  expect(rep.unverified.some((c) => c.id === 'cameras.occlusion')).toBe(true);
  await clickControl(page, '#take-indicator'); await clickControl(page, '#take-list [data-take="take_a"] .take-activate');
  await clickControl(page, '#tab-health'); await clickControl(page, '#health-full');
  await expect(page.locator('#health-checks li.hcheck[data-check="cameras.coverage"]')).toHaveAttribute('data-status', 'passed');
  expect(errors).toEqual([]);
});
