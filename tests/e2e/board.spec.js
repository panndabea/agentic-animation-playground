import { test, expect } from '@playwright/test';
import { openApp } from './helpers.js';

const ready = (p) => expect(p.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
const routeActions = (p, actor = 'falk') => p.evaluate((id) => window.__app.scene.actions.filter((a) => a.actorId === id && a.blockingPlanId?.startsWith('board_')), actor);
async function sceneBoard(page) {
  page.setDefaultTimeout(20000);
  page.setDefaultNavigationTimeout(60000);
  const errors = await openApp(page);
  await page.click('#btn-scene90');
  await expect.poll(() => page.evaluate(() => window.__app.scene.meta.demo)).toBe('scene90');
  await page.click('#btn-board');
  await page.selectOption('#board-actor', 'falk');
  return errors;
}
async function mapPoint(page, x, z) {
  return page.locator('#board-map').evaluate((el, { x, z }) => {
    const p = el.createSVGPoint(); p.x = x; p.y = z; const q = p.matrixTransform(el.getScreenCTM()); return { x: q.x, y: q.y };
  }, { x, z });
}
async function clickPoint(page, x, z) { const p = await mapPoint(page, x, z); await page.mouse.click(p.x, p.y); }
async function draft(page, actor = 'falk') {
  await page.selectOption('#board-actor', actor);
  await page.click('#board-edit');
  await expect(page.locator('#board-reservation')).toContainText('You are editing');
  await clickPoint(page, 3, 1);
  await clickPoint(page, 5, 0);
  await expect(page.locator('#board-points li')).toHaveCount(2);
}
async function pair(host, browser, { width = 1024, height = 768 } = {}) {
  await host.click('#board-connect');
  const stun = host.locator('#board-stun'); if (await stun.isChecked()) await stun.uncheck();
  await host.click('#board-add-device');
  const peer = host.locator('.board-peer').last();
  const url = await peer.locator('.board-offer').inputValue({ timeout: 15000 });
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.setDefaultNavigationTimeout(60000);
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' }); await ready(page);
  await expect(page.locator('#landing')).toBeHidden();
  const answer = await page.locator('#board-answer').inputValue({ timeout: 15000 });
  await peer.locator('.board-answer-input').fill(answer); await peer.locator('.board-answer-input').dispatchEvent('change');
  await expect(peer.locator('.board-peer-state')).toHaveText('connected', { timeout: 20000 });
  await expect(page.locator('#board-presence')).toContainText('Connected', { timeout: 20000 });
  await expect.poll(() => page.evaluate(() => window.__app.scene.meta.demo)).toBe('scene90');
  await host.click('#board-devices-close');
  return { page, context, errors };
}

test('board: drag and insert waypoints, preview, apply, edit, Undo and reload', async ({ page }) => {
  const errors = await sceneBoard(page);
  await draft(page);
  const start = await mapPoint(page, 3, 1); const end = await mapPoint(page, 3.6, 1.5);
  await page.mouse.move(start.x, start.y); await page.mouse.down(); await page.mouse.move(end.x, end.y, { steps: 5 }); await page.mouse.up();
  await expect(page.locator('#board-point-x')).toHaveValue('3.6');
  await page.click('#board-insert'); await clickPoint(page, 4.3, 1);
  await expect(page.locator('#board-points li')).toHaveCount(3);
  await page.check('#board-face-enabled'); await page.fill('#board-facing', '90'); await page.locator('#board-facing').dispatchEvent('change');
  await page.click('#board-preview');
  await expect(page.locator('#board-preview-info')).toContainText('Route');
  expect(await routeActions(page)).toHaveLength(0);
  await page.screenshot({ path: 'test-results/board-desktop.png', fullPage: true });
  await page.click('#board-apply');
  await expect.poll(async () => (await routeActions(page)).length).toBe(5);
  const actions = await routeActions(page); expect(actions.find((a) => a.type === 'walk').to).toEqual([3.6, 0, 1.5]);
  await page.click('#board-edit');
  await page.locator('#board-points li').first().locator('button').first().click();
  await page.fill('#board-point-x', '3.9'); await page.locator('#board-point-x').dispatchEvent('change');
  await page.click('#board-preview'); await page.click('#board-apply');
  expect((await routeActions(page)).find((a) => a.type === 'walk').to).toEqual([3.9, 0, 1.5]);
  await page.click('#board-undo'); expect(await routeActions(page)).toEqual(actions);
  await page.reload(); await ready(page); expect(await routeActions(page)).toEqual(actions);
  expect(errors).toEqual([]);
});

test('board: spatial errors are visible, locations stay named, Take B leaves A unchanged', async ({ page }) => {
  await sceneBoard(page);
  await page.click('#board-edit'); await clickPoint(page, 0, -3.2);
  await page.click('#board-preview');
  await expect(page.locator('#board-status')).toContainText('Destination inside');
  await expect(page.locator('#board-apply')).toBeDisabled();
  await page.click('#board-discard');
  await page.click('#board-tool-location'); await clickPoint(page, 3, 1);
  await page.fill('#board-location-name', 'Window mark'); await page.click('#board-location-save');
  await expect(page.locator('#board-status')).toContainText('Named location saved');
  await page.evaluate(() => window.__app.createTake({ name: 'Board alternate' }));
  await expect(page.locator('#board-take')).toContainText('Take B');
  await page.click('#board-tool-route'); await page.click('#board-edit');
  const id = await page.evaluate(() => window.__app.scene.locations.find((l) => l.label === 'Window mark').id);
  await page.selectOption('#board-destination', id);
  await page.selectOption('#board-start-cue', 'l04');
  await page.click('#board-preview'); await page.click('#board-apply');
  expect((await routeActions(page)).find((a) => a.type === 'walk').to).toBe(id);
  expect((await routeActions(page))[0].anchor).toMatchObject({ lineId: 'l04', edge: 'end' });
  await page.evaluate(() => window.__app.setActiveTake(window.__app.takes()[0].id));
  expect(await routeActions(page)).toHaveLength(0);
});

test('two board devices: independent actors, reservations, broadcast, stale drafts, Take changes and disconnect', async ({ page, browser }) => {
  test.setTimeout(240000);
  await sceneBoard(page);
  const a = await pair(page, browser);
  const b = await pair(page, browser, { width: 844, height: 390 });
  await draft(a.page, 'falk');
  const stale = await a.page.evaluate(() => window.__app.board.session.request('edit', 'actor:falk', { signature: 'stale', command: { kind: 'route' }, reviewedHealth: [] }));
  expect(stale.ok).toBe(false);
  expect(stale.error).toContain('changed');
  const wrongTake = await a.page.evaluate(() => window.__app.board.session.request('reserve', 'actor:falk', { context: 'another/take' }));
  expect(wrongTake.ok).toBe(false);
  expect(await routeActions(page)).toHaveLength(0);
  await b.page.selectOption('#board-actor', 'falk');
  await expect(b.page.locator('#board-reservation')).toContainText('Device 1 is editing');
  await expect(b.page.locator('#board-edit')).toBeDisabled();
  await draft(b.page, 'technician');
  await a.page.click('#board-preview'); await b.page.click('#board-preview');
  await a.page.click('#board-apply');
  await expect.poll(async () => (await routeActions(page)).length).toBe(3);
  // Device B's already reviewed draft stays applicable after another actor changed.
  await expect(b.page.locator('#board-apply')).toBeEnabled();
  await b.page.click('#board-apply');
  await expect.poll(async () => (await routeActions(page, 'technician')).length).toBe(2);
  await expect.poll(async () => (await routeActions(a.page, 'technician')).length).toBe(2);
  await expect.poll(async () => (await routeActions(b.page)).length).toBe(3);
  await a.page.screenshot({ path: 'test-results/board-ipad.png', fullPage: true });
  await b.page.screenshot({ path: 'test-results/board-iphone.png' });
  // A desktop edit invalidates the reviewed form without destroying its points.
  await a.page.click('#board-edit'); await a.page.click('#board-preview');
  await page.evaluate(() => window.__app.edit((s) => { s.actors.find((a) => a.id === 'falk').position[0] += .1; }));
  await expect(a.page.locator('#board-apply')).toBeDisabled();
  await expect(a.page.locator('#board-points li')).toHaveCount(2);
  // Take switch releases reservations; old drafts cannot land in the new Take.
  await page.evaluate(() => window.__app.createTake({ name: 'Remote alternate' }));
  await expect(a.page.locator('#board-take')).toContainText('Take B');
  await expect(a.page.locator('#board-points li')).toHaveCount(0);
  await expect(a.page.locator('#board-edit')).toBeEnabled();
  await a.page.click('#board-edit'); await expect(a.page.locator('#board-reservation')).toContainText('You are editing');
  await clickPoint(a.page, 6, 0);
  await expect(a.page.locator('#board-points li')).toHaveCount(3);
  await a.page.click('#board-connect'); await a.page.click('#board-disconnect');
  await expect.poll(() => page.evaluate(() => window.__app.board.session.locks.some((l) => l.owner === 'device_1'))).toBe(false);
  await expect(a.page.locator('#board-edit')).toBeDisabled();
  // Pair a new channel into the same tab: unsaved points survive without a reload.
  const oldAnswer = await a.page.locator('#board-answer').inputValue();
  await page.click('#board-connect'); await page.click('#board-add-device');
  const newPeer = page.locator('.board-peer').last();
  const newUrl = await newPeer.locator('.board-offer').inputValue({ timeout: 15000 });
  await a.page.fill('#board-reconnect-link', newUrl); await a.page.click('#board-reconnect');
  await expect(a.page.locator('#board-answer')).not.toHaveValue(oldAnswer);
  const newAnswer = await a.page.locator('#board-answer').inputValue();
  await newPeer.locator('.board-answer-input').fill(newAnswer); await newPeer.locator('.board-answer-input').dispatchEvent('change');
  await expect(a.page.locator('#board-presence')).toContainText('Connected');
  await expect(a.page.locator('#board-points li')).toHaveCount(3);
  await a.page.click('#board-edit');
  await expect(a.page.locator('#board-apply')).toBeDisabled();
  await a.page.click('#board-preview'); await a.page.click('#board-apply');
  await expect.poll(async () => (await routeActions(page)).length).toBe(4);
  expect(await page.evaluate(() => window.__app.takes().map((t) => window.__app.sceneOfTake(t.id).actions.filter((a) => a.actorId === 'falk' && a.blockingPlanId?.startsWith('board_')).length))).toEqual([3, 4]);
  expect(await a.page.evaluate(() => localStorage.getItem('aap.scene.v1'))).toBeNull();
  expect(a.errors).toEqual([]); expect(b.errors).toEqual([]);
  await a.context.close(); await b.context.close();
});
