import { test, expect } from '@playwright/test';
import { openApp, clickControl } from './helpers.js';
import { clickPoint, pairBoard } from './board-helpers.js';

async function emptyStage(page) {
  page.setDefaultTimeout(20000); page.setDefaultNavigationTimeout(60000);
  const errors = await openApp(page);
  await clickControl(page, '#btn-projects'); await clickControl(page, '#start-blank');
  await clickControl(page, '[data-asset="actor_mannequin_m"]');
  await page.evaluate(() => { const a = window.__app; a.pause(); a.seek(0); a.edit((s) => { s.actors[0].position = [-3, 0, 0]; }); });
  return errors;
}
const polygon = (page, id) => page.locator(`[data-piece="${id}"]`).evaluate((el) => Array.from(el.points, (p) => [p.x, p.y]));
async function compareMesh(page, boardPage, id) {
  const actual = await page.evaluate(async (id) => {
    const { Box3 } = await import('three');
    const mesh = window.__app.pieces.object(id); mesh.updateWorldMatrix(true, true);
    const b = new Box3().setFromObject(mesh); return [b.min.x, b.min.z, b.max.x, b.max.z];
  }, id);
  const points = await polygon(boardPage, id);
  const top = [Math.min(...points.map((p) => p[0])), Math.min(...points.map((p) => p[1])), Math.max(...points.map((p) => p[0])), Math.max(...points.map((p) => p[1]))];
  top.forEach((n, i) => expect(n).toBeCloseTo(actual[i], 5));
}

test('empty stage: board shows the actual neutral stage and walks straight through the former phantom table', async ({ page }) => {
  const errors = await emptyStage(page);
  await page.evaluate(() => window.__app.edit((s) => { s.actors[0].position = [-4, 0, -3.2]; }));
  await clickControl(page, '#btn-board');
  await expect(page.locator('#board-map [data-obstacle]')).toHaveCount(0);
  await expect(page.locator('#board-map [data-location]')).toHaveCount(0);
  await expect(page.locator('#board-level option')).toHaveCount(1);
  const radius = await page.evaluate(() => window.__app.stage.ground.geometry.parameters.radius);
  await expect(page.locator('[data-floor="stage-floor"]')).toHaveAttribute('r', String(radius));
  await clickControl(page, '#board-edit'); await clickPoint(page, 5, -3.2);
  await clickControl(page, '#board-preview'); await clickControl(page, '#board-apply');
  const route = await page.evaluate(() => window.__app.schedule.segments.find((s) => s.type === 'walk'));
  expect(route.path).toEqual([[-4, 0, -3.2], [5, 0, -3.2]]);
  expect(route.pathLength).toBe(9);
  await page.evaluate((t) => window.__app.seek(t), route.start + route.duration / 2);
  await expect.poll(() => page.locator('#board-map [data-actor]').getAttribute('transform')).toBe('translate(0.5 -3.2)');
  await clickControl(page, '#board-close');
  const position = await page.evaluate(() => { const v = window.__app.views.values().next().value; return v.model.getWorldPosition(v.group.position.clone()).toArray(); });
  expect(position[0]).toBeCloseTo(.5, 5); expect(position[2]).toBeCloseTo(-3.2, 5);
  expect(errors).toEqual([]);
});

test('custom table: top view matches the real transformed mesh; move/delete/Undo update collision and routes', async ({ page }) => {
  const errors = await emptyStage(page);
  await page.evaluate(() => window.__app.addAsset('set_table', { x: 0, z: 0 }));
  const id = await page.evaluate(() => window.__app.scene.setPieces[0].id);
  await page.evaluate(() => window.__app.edit((s) => { s.setPieces[0].position = [2.3, 0, -1.7]; s.setPieces[0].rotationY = Math.PI / 3; s.setPieces[0].scale = [1.8, 1.2, .7]; }));
  await page.evaluate(() => { const s = window.__app.stage; s.camera.position.set(6, 7, 10); s.controls.target.set(1, 0, 0); s.controls.update(); });
  await page.screenshot({ path: 'test-results/board-custom-stage.png' });
  await clickControl(page, '#btn-board');
  await expect(page.locator('[data-obstacle="table"]')).toHaveCount(0);
  await compareMesh(page, page, id);
  await page.screenshot({ path: 'test-results/board-custom-set.png' });
  await page.evaluate(() => window.__app.edit((s) => { s.setPieces[0].position = [0, 0, 0]; s.setPieces[0].rotationY = 0; s.setPieces[0].scale = [1, 1, 1]; }));
  await clickControl(page, '#board-edit'); await clickPoint(page, 0, 0); await clickControl(page, '#board-preview');
  await expect(page.locator('#board-status')).toContainText('Destination inside');
  await expect(page.locator('#board-apply')).toBeDisabled();
  await clickControl(page, '#board-discard'); await clickControl(page, '#board-edit');
  await clickPoint(page, 3, 0); await clickControl(page, '#board-preview'); await clickControl(page, '#board-apply');
  const length = () => page.evaluate(() => window.__app.schedule.segments.find((s) => s.type === 'walk').pathLength);
  expect(await length()).toBeGreaterThan(6);
  await page.evaluate(() => window.__app.edit((s) => { s.setPieces[0].position = [0, 0, 4]; }));
  expect(await length()).toBe(6); await compareMesh(page, page, id);
  await clickControl(page, '#board-undo'); expect(await length()).toBeGreaterThan(6);
  await compareMesh(page, page, id);
  await page.evaluate(() => window.__app.edit((s) => { s.setPieces = []; }));
  await expect(page.locator(`[data-piece="${id}"]`)).toHaveCount(0);
  expect(await length()).toBe(6);
  expect(errors).toEqual([]);
});

test('companion follows the actual custom set, invalidates previews on geometry edits, and clears objects on project/set changes', async ({ page, browser }) => {
  test.setTimeout(180000);
  const errors = await emptyStage(page);
  await page.evaluate(() => window.__app.addAsset('set_table', { x: 0, z: 0 }));
  const id = await page.evaluate(() => window.__app.scene.setPieces[0].id);
  await clickControl(page, '#btn-board'); const tablet = await pairBoard(page, browser);
  await compareMesh(page, tablet.page, id);
  await clickControl(tablet.page, '#board-edit');
  await expect(tablet.page.locator('#board-reservation')).toContainText('You are editing');
  await clickPoint(tablet.page, 3, 0);
  await expect(tablet.page.locator('#board-points li')).toHaveCount(1);
  await clickControl(tablet.page, '#board-preview');
  await expect(tablet.page.locator('#board-apply')).toBeEnabled();
  await page.evaluate(() => window.__app.edit((s) => { s.setPieces[0].position = [0, 0, 4]; }));
  await expect(tablet.page.locator('#board-apply')).toBeDisabled();
  await expect(tablet.page.locator('#board-points li')).toHaveCount(1);
  await expect.poll(async () => JSON.stringify(await polygon(tablet.page, id))).toBe(JSON.stringify(await polygon(page, id)));
  await compareMesh(page, tablet.page, id);
  await clickControl(tablet.page, '#board-preview'); await clickControl(tablet.page, '#board-apply');
  await expect.poll(() => page.evaluate(() => window.__app.schedule.segments.find((s) => s.type === 'walk')?.pathLength)).toBe(6);
  await clickControl(page, '#btn-scene90');
  await expect(tablet.page.locator('[data-obstacle="table"]')).toBeVisible();
  await expect(tablet.page.locator(`[data-piece="${id}"]`)).toHaveCount(0);
  await expect(tablet.page.locator('.board-gallery')).toBeVisible();
  await clickControl(page, '#btn-projects'); await clickControl(page, '#start-blank');
  await expect(tablet.page.locator('[data-floor="stage-floor"]')).toBeVisible();
  await expect(tablet.page.locator('#board-map [data-obstacle]')).toHaveCount(0);
  await expect(tablet.page.locator('#board-map [data-location]')).toHaveCount(0);
  await expect(tablet.page.locator('.board-gallery')).toHaveCount(0);
  expect(errors).toEqual([]); expect(tablet.errors).toEqual([]);
  await tablet.context.close();
});
