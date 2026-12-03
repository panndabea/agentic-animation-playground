// Two browser pages pair over a real WebRTC data channel (manual code transfer),
// mirror Scene 90 and save a dropped camera only after the desktop's ack.
import { test, expect } from '@playwright/test';
import { clickControl } from './helpers.js';

const ready = (page) => page.waitForSelector('body[data-ready="true"]', { timeout: 60_000 });

test('main viewport offers pairing without a phone and returns to the previous camera workspace', async ({ page }) => {
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./?landing=0'); await ready(page);
  await page.click('#workflow-viewfinder');
  await expect(page.locator('#vf-live')).toBeVisible();
  await expect(page.locator('#vf-live-status')).toHaveText('Kein iPhone verbunden');
  await page.click('#vf-live-connect');
  await expect(page.locator('#vf-link')).toBeVisible();
  await page.click('#vf-link-close');
  await page.keyboard.press('Escape');
  await expect(page.locator('#vf-live')).toBeHidden();
  await expect(page.locator('#workflow-viewfinder')).toBeFocused();
  await page.click('#tab-studio');
  const scene = await page.evaluate(() => JSON.stringify(window.__app.scene));
  await page.click('#workflow-viewfinder');
  await expect(page.locator('#studio')).toBeHidden();
  await page.click('#workflow-viewfinder');
  await expect(page.locator('#studio')).toBeVisible();
  expect(await page.evaluate(() => window.__app.stage.controls.enabled)).toBe(false);
  expect(await page.evaluate(() => JSON.stringify(window.__app.scene))).toBe(scene);
  await page.click('#workflow-viewfinder');
  await page.click('#workflow-direct');
  await expect(page.locator('#vf-live')).toBeHidden();
  expect(await page.evaluate(() => window.__app.stage.controls.enabled)).toBe(true);
  expect(errors).toEqual([]);
});

test('desktop ↔ phone pairing, scene sync, drop camera with ack, disconnect', async ({ browser }, testInfo) => {
  test.setTimeout(240_000); // two full Scene 90 renderers plus live camera checks under software GL
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const desk = await ctx.newPage();
  await desk.goto('./?landing=0'); await ready(desk);
  await clickControl(desk, '#btn-scene90');
  await expect.poll(() => desk.evaluate(() => window.__app.scene.meta.demo)).toBe('scene90');
  const before = await desk.evaluate(() => window.__app.scene.cameras.length);

  await clickControl(desk, '#btn-vf-link');
  await expect(desk.locator('#vf-link-state')).toContainText('Not connected');
  await expect(desk.locator('#vf-install')).toHaveJSProperty('open', true);
  const appLink = await desk.locator('#vf-install-url').inputValue();
  expect(new URL(appLink).search).toBe('?viewfinder=phone'); expect(new URL(appLink).hash).toBe('');
  expect(new URL(appLink).pathname).toBe(new URL(desk.url()).pathname);
  await expect(desk.locator('#vf-install-qr svg')).toBeVisible();
  await expect(desk.locator('#vf-install')).toContainText('Share → Add to Home Screen');
  expect(await desk.evaluate(() => window.__app.vfLink.pc)).toBeNull();
  await desk.evaluate(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (value) => { window.__copiedAppLink = value; } } }));
  await clickControl(desk, '#vf-copy-app-link');
  expect(await desk.evaluate(() => window.__copiedAppLink)).toBe(appLink);
  await desk.screenshot({ path: testInfo.outputPath('viewfinder-desktop-setup.png') });
  await desk.uncheck('#vf-link-stun');
  await clickControl(desk, '#vf-link-new');
  await expect(desk.locator('#vf-install')).toHaveJSProperty('open', false);
  const url = await desk.locator('#vf-link-offer').inputValue({ timeout: 15_000 });
  expect(url).toMatch(/\?viewfinder=phone#O1\./);
  await expect(desk.locator('#vf-link-qr svg')).toBeVisible();
  await expect(desk.locator('#vf-link-state')).toContainText('Pairing');
  // Installation remains available without replacing the active session URL.
  await desk.locator('#vf-install summary').click();
  await expect(desk.locator('#vf-install-qr svg')).toBeVisible();
  expect(await desk.locator('#vf-install-url').inputValue()).toBe(appLink);
  expect(await desk.locator('#vf-link-offer').inputValue()).toBe(url);
  await desk.locator('#vf-install summary').click();

  const phoneCtx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const phone = await phoneCtx.newPage();
  // Safari 15 needs the vendored import-map shim. Force that path on the phone
  // while the desktop uses native modules; this is not an iOS hardware test.
  await phone.route((u) => u.searchParams.get('viewfinder') === 'phone', async (route) => {
    const response = await route.fetch();
    const html = (await response.text())
      .replace('type="importmap"', 'type="importmap-shim"')
      .replace('type="module" src="js/main.js"', 'type="module-shim" src="js/main.js"');
    await route.fulfill({ response, body: html });
  });
  await phone.goto(url); await ready(phone);
  const answer = await phone.locator('#vfp-answer').inputValue({ timeout: 15_000 });
  expect(answer).toMatch(/^A1\./);
  await expect(phone.locator('#vfp-state')).not.toContainText('Connected');

  await desk.fill('#vf-link-answer', answer); await desk.locator('#vf-link-answer').dispatchEvent('change');
  await expect(desk.locator('#vf-link-state')).toContainText('Connected', { timeout: 20_000 });
  await expect(phone.locator('#vfp-state')).toHaveText('Connected', { timeout: 20_000 });
  await expect.poll(() => phone.evaluate(() => window.__app.scene.meta.demo)).toBe('scene90');
  expect(await phone.evaluate(() => window.__app.scene.actors.length)).toBe(10);

  // The main viewport follows the phone without editing any scene camera.
  await desk.click('#vf-link-close');
  await desk.click('#workflow-direct');
  const sceneBeforeLive = await desk.evaluate(() => JSON.stringify(window.__app.scene));
  const orbitBeforeLive = await desk.evaluate(() => window.__app.stage.camera.position.toArray());
  await desk.click('#workflow-viewfinder');
  await expect(desk.locator('#vf-live')).toBeVisible();
  await expect(desk.locator('#vf-live')).toHaveAttribute('data-state', 'live');
  await expect(desk.locator('#workflow-viewfinder')).toHaveAttribute('aria-pressed', 'true');
  await expect(desk.locator('.workflow-toolbar')).toBeVisible();
  await desk.screenshot({ path: testInfo.outputPath('viewfinder-desktop-live.png') });
  await phone.selectOption('#vf-phone-lens', '85');
  await phone.evaluate(() => window.__app.viewfinder.goTo('in_front_of_screen'));
  await expect(desk.locator('#vf-live-lens')).toContainText('85 mm');
  const phonePosition = await phone.evaluate(() => window.__app.viewfinder.camera.position.toArray());
  await expect.poll(() => desk.evaluate((p) => window.__app.vflinkUi.live.camera.position.distanceTo({ x: p[0], y: p[1], z: p[2] }), phonePosition)).toBeLessThan(0.01);
  const phoneRotation = await phone.evaluate(() => window.__app.viewfinder.camera.quaternion.toArray());
  await expect.poll(() => desk.evaluate((q) => Math.abs(window.__app.vflinkUi.live.camera.quaternion.toArray().reduce((sum, v, i) => sum + v * q[i], 0)), phoneRotation)).toBeCloseTo(1, 4);
  expect(await desk.evaluate(() => JSON.stringify(window.__app.scene))).toBe(sceneBeforeLive);
  expect(await desk.evaluate(() => window.__app.stage.controls.enabled)).toBe(false);
  await phone.click('#vf-settings');
  await phone.selectOption('#vf-sensor', 's35');
  await phone.getByRole('button', { name: 'Close camera settings', exact: true }).click();
  await expect(desk.locator('#vf-live-lens')).toContainText('27.99 × 19.22 mm');
  await expect.poll(() => desk.evaluate(() => window.__app.vflinkUi.live.camera.aspect)).toBeCloseTo(27.99 / 19.22, 5);
  const phoneFov = await phone.evaluate(() => window.__app.viewfinder.camera.fov);
  await expect.poll(() => desk.evaluate(() => window.__app.vflinkUi.live.camera.fov)).toBeCloseTo(phoneFov, 5);

  // Missing camera samples must become visibly stale even if ping/pong is alive.
  await phone.evaluate(() => { const link = window.__app.phoneLink; window.__sendBeforeLiveTest = link.send.bind(link); link.send = (type, payload) => type === 'pose' ? false : window.__sendBeforeLiveTest(type, payload); });
  await expect(desk.locator('#vf-live')).toHaveAttribute('data-state', 'stale');
  const heldPose = await desk.evaluate(() => window.__app.vflinkUi.live.camera.position.toArray());
  await phone.evaluate(() => window.__sendBeforeLiveTest('pose', { revision: 'old-scene@1', position: [99, 99, 99], quaternion: [0, 0, 0, 1], focalLengthMm: 35, sensorWidthMm: 36, sensorHeightMm: 24 }));
  await expect(desk.locator('#vf-live-status')).toContainText('letzte Perspektive');
  expect(await desk.evaluate(() => window.__app.vflinkUi.live.camera.position.toArray())).toEqual(heldPose);
  await phone.evaluate(() => { window.__app.phoneLink.send = window.__sendBeforeLiveTest; });
  await expect(desk.locator('#vf-live')).toHaveAttribute('data-state', 'live');
  await desk.click('#workflow-viewfinder');
  await expect(desk.locator('#vf-live')).toBeHidden();
  expect(await desk.evaluate(() => window.__app.stage.camera.position.toArray())).toEqual(orbitBeforeLive);
  expect(await desk.evaluate(() => window.__app.stage.controls.enabled)).toBe(true);

  await desk.evaluate(() => { window.__app.pause(); window.__app.seek(187.8); }); // paused: a playing clock moves on while the sync message is in flight
  await expect.poll(() => phone.evaluate(() => window.__app.time), { timeout: 15_000 }).toBeCloseTo(187.8, 1);

  await phone.click('#vfp-drop');
  await expect(phone.locator('#toast')).toContainText('Camera 90E saved', { timeout: 10_000 });
  const cams = await desk.evaluate(() => window.__app.scene.cameras.map((c) => ({ setupId: c.setupId, source: c.source, sceneTime: c.sceneTime })));
  expect(cams.length).toBe(before + 1);
  expect(cams.at(-1)).toMatchObject({ setupId: '90E', source: 'viewfinder' });
  expect(cams.at(-1).sceneTime).toBeCloseTo(187.8, 1);

  // A repeated drop message (e.g. resent after a reconnect) must not create a second camera.
  const dup = await desk.evaluate(() => { const c = window.__app.scene.cameras.at(-1); return window.__app.vflinkUi.saveDrop({ dropId: c.dropId, revision: 'x', setup: {} }); });
  expect(dup).toMatchObject({ ok: true, duplicate: true, setupId: '90E' });

  await phone.click('#vfp-open-pair');
  await desk.click('#workflow-viewfinder');
  await phone.click('#vfp-disconnect');
  await expect(desk.locator('#vf-live-status')).toHaveText('Kein iPhone verbunden');
  await desk.click('#vf-live-connect');
  await expect(desk.locator('#vf-link-state')).toContainText('Not connected', { timeout: 10_000 });
  await ctx.close(); await phoneCtx.close();
});
