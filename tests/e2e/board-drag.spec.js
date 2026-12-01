import { test, expect } from '@playwright/test';
import { openApp, clickControl } from './helpers.js';
import { mapPoint, pairBoard } from './board-helpers.js';

async function setup(page) {
  page.setDefaultTimeout(20000);
  const errors = await openApp(page);
  await clickControl(page, '#btn-projects'); await clickControl(page, '#start-blank');
  await clickControl(page, '[data-asset="actor_mannequin_m"]');
  const id = await page.evaluate(() => {
    const app = window.__app; app.pause(); app.seek(0);
    app.edit((s) => { s.actors[0].position = [-3, 0, 0]; });
    return app.scene.actors[0].id;
  });
  await clickControl(page, '#btn-board');
  return { errors, id };
}
const position = (page, id) => page.evaluate((id) => window.__app.actor(id).position, id);
async function beginDrag(page, from, to) {
  const a = await mapPoint(page, ...from); const b = await mapPoint(page, ...to);
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 5 });
}
async function drag(page, from, to) { await beginDrag(page, from, to); await page.mouse.up(); }

test('drag actors directly: live local feedback, one Undo, Take isolation, 3D correspondence and persistence', async ({ page }) => {
  const { id, errors } = await setup(page);
  await page.evaluate(() => window.__app.createTake({ name: 'New positions' }));
  const before = await page.evaluate(() => window.__app.history.length);
  await beginDrag(page, [-3, 0], [2, 1]);
  await expect(page.locator(`#board-map [data-actor="${id}"]`)).toHaveAttribute('transform', 'translate(2 1)');
  await page.waitForTimeout(150); // include the board's periodic actor redraw
  await expect(page.locator(`#board-map [data-actor="${id}"]`)).toHaveAttribute('transform', 'translate(2 1)');
  expect(await position(page, id)).toEqual([-3, 0, 0]);
  await page.screenshot({ path: 'test-results/board-actor-drag.png' });
  await page.mouse.up();
  await expect.poll(() => position(page, id)).toEqual([2, 0, 1]);
  await expect(page.locator('#board-status')).toContainText('Starting position saved');
  expect(await page.evaluate(() => window.__app.history.length)).toBe(before + 1);
  await clickControl(page, '#board-close');
  const world = await page.evaluate((id) => { const v = window.__app.views.get(id); return v.model.getWorldPosition(v.group.position.clone()).toArray(); }, id);
  expect(world[0]).toBeCloseTo(2, 5); expect(world[2]).toBeCloseTo(1, 5);
  await clickControl(page, '#btn-board'); await clickControl(page, '#board-undo');
  await expect.poll(() => position(page, id)).toEqual([-3, 0, 0]);
  await page.evaluate(() => window.__app.redo());
  await page.evaluate(() => window.__app.setActiveTake(window.__app.takes()[0].id));
  expect(await position(page, id)).toEqual([-3, 0, 0]);
  await page.evaluate(() => window.__app.setActiveTake(window.__app.takes()[1].id));
  expect(await position(page, id)).toEqual([2, 0, 1]);
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  expect(await position(page, id)).toEqual([2, 0, 1]);
  expect(errors).toEqual([]);
});

test('actor click, Pan, Escape and blocked drops do not move the saved actor; keyboard placement works', async ({ page }) => {
  const { id, errors } = await setup(page);
  const baseline = await page.evaluate(() => window.__app.history.length);
  const actor = page.locator(`#board-map [data-actor="${id}"]`);
  const p = await mapPoint(page, -3, 0); await page.mouse.click(p.x, p.y);
  expect(await page.evaluate(() => window.__app.board.session.locks)).toEqual([]);
  await beginDrag(page, [-3, 0], [2, 1]); await page.keyboard.press('Escape'); await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.__app.board.session.locks.length)).toBe(0);
  expect(await position(page, id)).toEqual([-3, 0, 0]);
  await page.evaluate(() => window.__app.addAsset('set_table', { x: 0, z: 0 }));
  const afterTable = await page.evaluate(() => window.__app.history.length);
  await drag(page, [-3, 0], [0, 0]);
  await expect(page.locator('#board-status')).toContainText('Destination inside');
  expect(await position(page, id)).toEqual([-3, 0, 0]);
  expect(await page.evaluate(() => window.__app.history.length)).toBe(afterTable);
  await clickControl(page, '#board-tool-pan'); await drag(page, [-3, 0], [-2, 1]);
  expect(await position(page, id)).toEqual([-3, 0, 0]);
  await clickControl(page, '#board-tool-route'); await actor.focus(); await page.keyboard.press('ArrowRight');
  await expect.poll(() => position(page, id)).toEqual([-2.9, 0, 0]);
  expect(afterTable).toBe(baseline + 1);
  expect(errors).toEqual([]);
});

test('touch companion can place actors with host acknowledgement, reservations, Undo and clock reset', async ({ page, browser }) => {
  test.setTimeout(180000);
  const { id, errors } = await setup(page);
  const tablet = await pairBoard(page, browser);
  const r = `actor:${id}`;
  await page.evaluate((r) => window.__app.board.session.request('reserve', r), r);
  await drag(tablet.page, [-3, 0], [2, 1]);
  await expect(tablet.page.locator('#board-status')).toContainText('being edited');
  expect(await position(page, id)).toEqual([-3, 0, 0]);
  await page.evaluate((r) => window.__app.board.session.request('release', r), r);
  await expect(tablet.page.locator('#board-edit')).toBeEnabled();
  await page.evaluate(() => { window.__app.seek(3); window.__app.play(); });
  const cdp = await tablet.context.newCDPSession(tablet.page);
  const a = await mapPoint(tablet.page, -3, 0); const b = await mapPoint(tablet.page, 2, 1);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y, id: 0 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: b.x, y: b.y, id: 0 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(() => position(page, id)).toEqual([2, 0, 1]);
  await expect.poll(() => position(tablet.page, id)).toEqual([2, 0, 1]);
  await expect.poll(() => page.evaluate(() => [window.__app.time, window.__app.playing])).toEqual([0, false]);
  await expect(tablet.page.locator('#board-status')).toContainText('Starting position saved');
  await clickControl(page, '#board-undo');
  await expect.poll(() => position(tablet.page, id)).toEqual([-3, 0, 0]);
  await page.evaluate(() => window.__app.addAsset('set_table', { x: 0, z: 4 }));
  const tableId = await page.evaluate(() => window.__app.scene.setPieces[0].id);
  await expect(tablet.page.locator(`[data-piece="${tableId}"]`)).toBeVisible();
  await clickControl(tablet.page, '#board-tool-set');
  await page.evaluate(() => window.__app.board.session.request('reserve', 'set'));
  await drag(tablet.page, [0, 4], [2, 4]);
  await expect(tablet.page.locator('#board-status')).toContainText('being edited');
  expect(await page.evaluate(() => window.__app.scene.setPieces[0].position)).toEqual([0, 0, 4]);
  await page.evaluate(() => window.__app.board.session.request('release', 'set'));
  await expect.poll(() => tablet.page.evaluate(() => window.__app.board.session.locks.some((l) => l.resource === 'set'))).toBe(false);
  await drag(tablet.page, [0, 4], [2, 4]);
  await expect.poll(() => page.evaluate(() => window.__app.scene.setPieces[0].position)).toEqual([2, 0, 4]);
  await expect(tablet.page.locator('#board-status')).toContainText('Furniture position saved');
  await clickControl(page, '#board-undo');
  await expect.poll(() => tablet.page.evaluate(() => window.__app.scene.setPieces[0].position)).toEqual([0, 0, 4]);
  const wrongResource = await tablet.page.evaluate(async ({ id, tableId }) => {
    const { boardSignature } = await import('./js/core/board.js'); const app = window.__app;
    const resource = `actor:${id}`; await app.board.session.request('reserve', resource);
    const res = await app.board.session.request('edit', resource, { signature: boardSignature(app.scene, resource),
      command: { kind: 'objectPosition', collection: 'setPieces', id: tableId, position: [2, 0, 4] }, reviewedHealth: [] });
    await app.board.session.request('release', resource); return res;
  }, { id, tableId });
  expect(wrongResource.ok).toBe(false); expect(wrongResource.error).toContain('does not match');
  expect(errors).toEqual([]); expect(tablet.errors).toEqual([]);
  await tablet.context.close();
});

async function meshBounds(page, preset = false, id = '') {
  return page.evaluate(async ({ preset, id }) => {
    const { Box3 } = await import('three'); const app = window.__app;
    const mesh = preset ? app.setView.getObjectByName('table-top') : app.pieces.object(id);
    mesh.updateWorldMatrix(true, true); const b = new Box3().setFromObject(mesh);
    return [b.min.x, b.min.z, b.max.x, b.max.z];
  }, { preset, id });
}

test('drag library furniture: transformed 3D mesh, collision routes, Undo and reload follow the board', async ({ page }) => {
  const { id, errors } = await setup(page);
  const tableId = await page.evaluate((id) => {
    const a = window.__app; a.addAsset('set_table', { x: 0, z: 0 });
    a.edit((s) => { s.setPieces[0].rotationY = .7; s.setPieces[0].scale = [1.4, 1, .8]; s.actions.push({ id: 'walk', actorId: id, type: 'walk', to: [3, 0, 0], start: 1 }); });
    return a.scene.setPieces[0].id;
  }, id);
  const length = () => page.evaluate(() => window.__app.schedule.segments.find((s) => s.id === 'walk').pathLength);
  expect(await length()).toBeGreaterThan(6);
  const before = await meshBounds(page, false, tableId);
  await clickControl(page, '#board-tool-set'); await drag(page, [0, 0], [0, 4]);
  await expect(page.locator('#board-status')).toContainText('Furniture position saved');
  expect(await page.evaluate(() => window.__app.scene.setPieces[0].position)).toEqual([0, 0, 4]);
  const after = await meshBounds(page, false, tableId);
  after.forEach((v, i) => expect(v).toBeCloseTo(before[i] + (i % 2 ? 4 : 0), 5));
  expect(await length()).toBe(6);
  await clickControl(page, '#board-undo'); expect(await length()).toBeGreaterThan(6);
  await page.evaluate(() => window.__app.redo()); await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  expect(await page.evaluate(() => window.__app.scene.setPieces[0].position)).toEqual([0, 0, 4]);
  expect(errors).toEqual([]);
});

test('drag Scene 90 table and occupied chair: original meshes, footprints, props and seat coordinates move together', async ({ page }) => {
  const errors = await openApp(page); await clickControl(page, '#btn-scene90');
  await page.evaluate(() => { window.__app.pause(); window.__app.seek(0); });
  const before = await meshBounds(page, true);
  const geometry = await page.evaluate(() => window.__app.setView.getObjectByName('table-top').geometry.uuid);
  await clickControl(page, '#btn-board'); await clickControl(page, '#board-tool-set');
  await drag(page, [.4, -3.2], [.4, 0]);
  await expect(page.locator('#board-status')).toContainText('Furniture position saved');
  const after = await meshBounds(page, true);
  after.forEach((v, i) => expect(v).toBeCloseTo(before[i] + (i % 2 ? 3.2 : 0), 5));
  expect(await page.evaluate(() => window.__app.setView.getObjectByName('table-top').geometry.uuid)).toBe(geometry);
  const rect = page.locator('[data-obstacle="table"]');
  expect(Number(await rect.getAttribute('y'))).toBeCloseTo(-.7, 5);
  await page.screenshot({ path: 'test-results/board-furniture-moved.png' });
  await drag(page, [-2.4, -4.45], [-5, -4.45]);
  await expect.poll(() => page.evaluate(() => window.__app.scene.setPieces.find((p) => p.presetId === 'chair_w1')?.position)).toEqual([-5, 0, -4.45]);
  const chairWorld = await page.evaluate(() => { const m = window.__app.setView.getObjectByName('chair_w1'); return m.getWorldPosition(m.position.clone()).toArray(); });
  expect(chairWorld[0]).toBeCloseTo(-5, 5);
  await clickControl(page, '#board-undo');
  await clickControl(page, '#board-undo'); expect(await meshBounds(page, true)).toEqual(before);
  expect(errors).toEqual([]);
});
