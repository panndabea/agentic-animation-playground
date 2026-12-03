import { test, expect } from '@playwright/test';
import { openApp, clickControl, revealControl } from './helpers.js';

const settle = (page, n = 4) => page.evaluate((count) => new Promise((resolve) => {
  const off = window.__app.on('frame', () => { if (--count === 0) { off(); resolve(); } });
}), n);
const cameras = (page) => page.evaluate(() => structuredClone(window.__app.scene.cameras));
const settledPose = (page) => expect.poll(() => page.evaluate(() => {
  const app = window.__app; const c = app.scene.cameras.find((x) => x.id === app.selectedCameraId);
  const rig = c && app.studio.rig.camera(c.id);
  return !rig || c.rotation.every((v, i) => v === [rig.rotation.x, rig.rotation.y, rig.rotation.z][i]);
})).toBe(true);
const operate = async (page, keys) => {
  for (const key of keys) await page.keyboard.down(key);
  await settle(page);
  for (const key of [...keys].reverse()) await page.keyboard.up(key);
  await settledPose(page);
};
const start = async (page) => {
  const errors = await openApp(page, { demo: 'group' });
  await clickControl(page, '#tab-studio');
  await page.locator('#camera-drive').click();
  await expect(page.locator('#camera-drive')).toHaveAttribute('aria-pressed', 'true');
  return errors;
};

test('clicking an image immediately enables keys and the first drag on another camera', async ({ page }) => {
  const errors = await openApp(page, { demo: 'group' });
  await clickControl(page, '#tab-studio');
  const before = await cameras(page);
  const history = await page.evaluate(() => window.__app.history.length);
  await page.locator('.focus-main .mon-view').click();
  await expect(page.locator('#camera-drive')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#camera-drive-help')).toBeHidden();
  expect(await cameras(page)).toEqual(before);
  expect(await page.evaluate(() => window.__app.history.length)).toBe(history);
  await operate(page, ['w']);
  const moved = await cameras(page);
  expect(moved[0].position).not.toEqual(before[0].position);
  expect(moved.slice(1)).toEqual(before.slice(1));

  await page.keyboard.press('Escape');
  const view = await page.locator('.mon[data-id="camera_02"] .mon-view').boundingBox();
  await page.mouse.move(view.x + view.width / 2, view.y + view.height / 2);
  await page.mouse.down();
  await page.mouse.move(view.x + view.width / 2 + 40, view.y + view.height / 2 - 15, { steps: 4 });
  await page.mouse.up();
  const dragged = await cameras(page);
  expect(dragged[1].rotation).not.toEqual(moved[1].rotation);
  expect(dragged[0]).toEqual(moved[0]);
  expect(dragged.slice(2)).toEqual(moved.slice(2));
  await expect(page.locator('.focus-main')).toHaveAttribute('data-id', 'camera_02');
  await expect(page.locator('.focus-main')).toBeFocused();
  await page.keyboard.press('Meta+z');
  expect(await cameras(page)).toEqual(moved);
  expect(errors).toEqual([]);
});

test('camera help and activation preserve monitor bounds in both layouts and narrow windows', async ({ page }, testInfo) => {
  await openApp(page, { demo: 'group' });
  await clickControl(page, '#tab-studio');
  const bounds = () => page.locator('#monitors').boundingBox();
  for (const width of [1440, 1000, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const layout of ['focus', 'wall']) {
      const before = await bounds();
      await page.locator('#camera-drive').click();
      expect(await bounds()).toEqual(before);
      await page.locator('#camera-drive-help-toggle').click();
      await expect(page.locator('#camera-drive-help')).toBeVisible();
      expect(await bounds()).toEqual(before);
      const panel = await page.locator('#camera-drive-help').boundingBox();
      expect(panel.x).toBeGreaterThanOrEqual(0);
      expect(panel.x + panel.width).toBeLessThanOrEqual(width);
      expect(panel.y + panel.height).toBeLessThanOrEqual(900);
      const studio = await page.locator('#studio').boundingBox();
      expect(panel.y + panel.height).toBeLessThanOrEqual(studio.y + studio.height);
      if (layout === 'wall' && width !== 1000) {
        const path = testInfo.outputPath(`camera-help-overlay-${width}.png`);
        await page.screenshot({ path });
        await testInfo.attach('camera-help-overlay', { path, contentType: 'image/png' });
      }
      await page.keyboard.press('Escape');
      await expect(page.locator('#camera-drive-help-toggle')).toBeFocused();
      await expect(page.locator('#camera-drive-help-toggle')).toHaveAttribute('aria-expanded', 'false');
      await expect(page.locator('#camera-drive')).toHaveAttribute('aria-pressed', 'true');
      await page.keyboard.press('Escape');
      expect(await bounds()).toEqual(before);
      await page.locator('#st-focus-layout').click();
    }
  }
});

test('help dismisses on image click; header selection stays passive; keyboard and maximized views can operate', async ({ page }) => {
  await openApp(page, { demo: 'group' });
  await clickControl(page, '#tab-studio');
  await page.locator('.mon[data-id="camera_02"] .mon-head').click();
  await expect(page.locator('#camera-drive')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#camera-drive-help-toggle').click();
  const image = page.locator('.focus-main .mon-view');
  const view = await image.boundingBox();
  await image.click({ position: { x: view.width - 20, y: 200 } });
  await expect(page.locator('#camera-drive-help')).toBeHidden();
  await expect(page.locator('#camera-drive')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#camera-drive-help-toggle').click();
  const reading = await cameras(page);
  await operate(page, ['w', 'ArrowUp']);
  expect(await cameras(page)).toEqual(reading);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.locator('.mon[data-id="camera_03"]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#camera-drive')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.focus-main')).toHaveAttribute('data-id', 'camera_03');
  await page.keyboard.press('Escape');
  await page.locator('.focus-main .mon-max').click();
  await page.locator('.mon.max .mon-view').click();
  const before = await cameras(page);
  await operate(page, ['r']);
  expect((await cameras(page))[2].position[1]).toBeGreaterThan(before[2].position[1]);
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__app.edit((s) => { s.cameras[2].enabled = false; }));
  await page.locator('.mon.max .mon-view').click();
  await expect(page.locator('#camera-drive')).toHaveAttribute('aria-pressed', 'false');
});

test('selected camera previews a key chord, commits once, and supports Mac undo/redo', async ({ page }) => {
  const errors = await start(page);
  const before = await cameras(page);
  const history = await page.evaluate(() => window.__app.history.length);
  const image = await page.locator('.focus-main .mon-frame').screenshot();
  await page.keyboard.down('w'); await page.keyboard.down('d'); await page.keyboard.down('ArrowLeft');
  await settle(page);
  expect(await cameras(page)).toEqual(before); // no per-frame canonical writes
  const live = await page.evaluate(() => window.__app.studio.rig.camera('camera_01').position.toArray());
  expect(live).not.toEqual(before[0].position);
  await page.keyboard.up('ArrowLeft'); await page.keyboard.up('d'); await page.keyboard.up('w');
  await settledPose(page);
  const after = await cameras(page);
  expect(after[0].position).not.toEqual(before[0].position);
  expect(after[0].rotation).not.toEqual(before[0].rotation);
  expect(after.slice(1)).toEqual(before.slice(1));
  expect(await page.evaluate(() => window.__app.history.length)).toBe(history + 1);
  expect(image.equals(await page.locator('.focus-main .mon-frame').screenshot())).toBe(false);
  await page.keyboard.press('Meta+z');
  expect(await cameras(page)).toEqual(before);
  await page.keyboard.press('Meta+Shift+z');
  expect(await cameras(page)).toEqual(after);
  expect(errors).toEqual([]);
});

test('pan/tilt brake into one undo step; Escape and camera changes cancel residual motion', async ({ page }) => {
  await start(page);
  const before = await cameras(page);
  const history = await page.evaluate(() => window.__app.history.length);
  await operate(page, ['ArrowRight']);
  const stopped = await cameras(page);
  expect(stopped[0].rotation[1]).toBeLessThan(before[0].rotation[1]);
  expect(stopped.slice(1)).toEqual(before.slice(1));
  expect(await page.evaluate(() => window.__app.history.length)).toBe(history + 1);
  await settle(page, 8);
  expect(await cameras(page)).toEqual(stopped);
  await page.keyboard.press('Meta+z');
  expect(await cameras(page)).toEqual(before);
  await page.locator('#camera-drive').click();
  await page.keyboard.down('ArrowUp'); await settle(page);
  await page.keyboard.press('Escape'); await page.keyboard.up('ArrowUp');
  const escaped = await cameras(page);
  await settle(page, 8); expect(await cameras(page)).toEqual(escaped);
  await page.locator('#camera-drive').click();
  await page.keyboard.down('ArrowLeft'); await settle(page);
  await page.locator('.mon[data-id="camera_02"] .mon-view').click();
  await page.keyboard.up('ArrowLeft');
  const switched = await cameras(page);
  await settle(page, 8); expect(await cameras(page)).toEqual(switched);
  expect(switched[1]).toEqual(before[1]);
});

test('height, roll, lens, ground/flight and horizon controls operate independently', async ({ page }) => {
  await start(page);
  const before = (await cameras(page))[0];
  await operate(page, ['r', 'q']);
  const lifted = (await cameras(page))[0];
  expect(lifted.position[1]).toBeGreaterThan(before.position[1]);
  expect(lifted.rotation[2]).toBeGreaterThan(before.rotation[2]);
  await page.locator('#camera-drive-help-toggle').click();
  await page.locator('#camera-drive-level').click();
  await page.keyboard.press('Escape');
  expect((await cameras(page))[0].rotation[2]).toBe(0);
  // Return keyboard focus to the monitor after closing help.
  await page.locator('.focus-main').focus();
  await operate(page, ['=']);
  const zoomed = (await cameras(page))[0];
  expect(zoomed.focalLengthMm).toBeGreaterThan(lifted.focalLengthMm);
  expect(zoomed.position).toEqual(lifted.position);
  await expect(page.locator('#camera-lens')).toHaveValue(String(Math.round(zoomed.focalLengthMm * 1000) / 1000));
  await operate(page, ['ArrowUp']);
  const pitched = (await cameras(page))[0];
  await operate(page, ['w']);
  expect((await cameras(page))[0].position[1]).toBe(pitched.position[1]);
  await page.locator('#camera-drive-help-toggle').click();
  await page.locator('#camera-drive-mode').selectOption('flight');
  await page.locator('#camera-drive-speed').selectOption('3');
  await page.keyboard.press('Escape');
  await page.locator('.focus-main').focus();
  const ground = (await cameras(page))[0];
  await operate(page, ['w']);
  expect((await cameras(page))[0].position[1]).not.toBe(ground.position[1]);
});

test('mouse drags look through the selected camera, with one undo step per drag', async ({ page }) => {
  await start(page);
  const before = await cameras(page);
  const history = await page.evaluate(() => window.__app.history.length);
  const view = await page.locator('.focus-main .mon-view').boundingBox();
  await page.mouse.move(view.x + view.width / 2, view.y + view.height / 2);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(view.x + view.width / 2 + 80, view.y + view.height / 2 - 30, { steps: 4 });
  await page.mouse.up({ button: 'right' });
  const after = await cameras(page);
  expect(after[0].rotation[0]).toBeGreaterThan(before[0].rotation[0]);
  expect(after[0].rotation[1]).toBeLessThan(before[0].rotation[1]);
  expect(after[0].position).toEqual(before[0].position);
  expect(after.slice(1)).toEqual(before.slice(1));
  expect(await page.evaluate(() => window.__app.history.length)).toBe(history + 1);
  await page.keyboard.press('Meta+z');
  expect(await cameras(page)).toEqual(before);
  await page.locator('#camera-drive').click();
  await page.locator('.focus-main .mon-max').click();
  await operate(page, ['r']);
  expect((await cameras(page))[0].position[1]).toBeGreaterThan(before[0].position[1]);
});

test('text fields, inactive mode and Escape do not move cameras or steal arrow keys', async ({ page }) => {
  await start(page);
  await revealControl(page, '#cam-name');
  await page.locator('#cam-name').fill('wasd camera');
  const before = await cameras(page);
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('q');
  await settle(page);
  expect(await cameras(page)).toEqual(before);
  await page.keyboard.press('Enter');
  // Editing an inspector field ends camera mode; typing remains ordinary input.
  await expect(page.locator('#camera-drive')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#camera-drive').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#camera-drive-help')).toBeHidden();
  const stopped = await cameras(page);
  await operate(page, ['w', 'ArrowUp']);
  expect(await cameras(page)).toEqual(stopped);
});

test('image selection transfers control while blur and workspace changes stop input', async ({ page }) => {
  await start(page);
  await page.keyboard.down('w'); await settle(page);
  await page.locator('.mon[data-id="camera_02"] .mon-view').click();
  await page.keyboard.up('w');
  await expect(page.locator('#camera-drive')).toHaveAttribute('aria-pressed', 'true');
  const selected = await cameras(page);
  await settle(page); expect(await cameras(page)).toEqual(selected);
  await page.keyboard.down('r'); await settle(page);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.keyboard.up('r');
  const blurred = await cameras(page);
  expect(blurred[1].position[1]).toBeGreaterThan(selected[1].position[1]);
  await settle(page); expect(await cameras(page)).toEqual(blurred);
  await expect(page.locator('#camera-drive')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#camera-drive').click();
  await clickControl(page, '#tab-stage');
  await operate(page, ['w']);
  expect(await cameras(page)).toEqual(blurred);
});

test('movement honors Take camera scope and survives autosave and seeking', async ({ page }) => {
  await start(page);
  await page.keyboard.press('Escape');
  const base = await cameras(page);
  await page.evaluate(() => { window.__app.createTake({ name: 'Camera alternative' }); window.__app.cameraScope = 'take'; });
  await page.locator('#camera-drive').click();
  await operate(page, ['d', 'ArrowDown']);
  const changed = await cameras(page);
  expect(changed[0].position).not.toEqual(base[0].position);
  await page.evaluate(() => { const app = window.__app; app.seek(3); app.seek(0); app.saveProject(); });
  expect(await cameras(page)).toEqual(changed);
  await page.evaluate(() => { const app = window.__app; app.setActiveTake(app.takes()[0].id); });
  expect(await cameras(page)).toEqual(base);
  await page.evaluate(() => { const app = window.__app; app.setActiveTake(app.takes()[1].id); app.saveProject(); });
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  expect(await cameras(page)).toEqual(changed);
});
