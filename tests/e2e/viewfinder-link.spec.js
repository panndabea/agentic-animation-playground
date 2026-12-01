// Two browser pages pair over a real WebRTC data channel (manual code transfer),
// mirror Scene 90 and save a dropped camera only after the desktop's ack.
import { test, expect } from '@playwright/test';

const ready = (page) => page.waitForSelector('body[data-ready="true"]', { timeout: 60_000 });

test('desktop ↔ phone pairing, scene sync, drop camera with ack, disconnect', async ({ browser }) => {
  test.setTimeout(180_000); // two full Scene 90 renderers under CI software GL already take 1.2–1.4 min on main
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const desk = await ctx.newPage();
  await desk.goto('./?landing=0'); await ready(desk);
  await desk.click('#btn-scene90');
  await expect.poll(() => desk.evaluate(() => window.__app.scene.meta.demo)).toBe('scene90');
  const before = await desk.evaluate(() => window.__app.scene.cameras.length);

  await desk.click('#btn-vf-link');
  await expect(desk.locator('#vf-link-state')).toContainText('Not connected');
  await desk.uncheck('#vf-link-stun');
  await desk.click('#vf-link-new');
  const url = await desk.locator('#vf-link-offer').inputValue({ timeout: 15_000 });
  expect(url).toMatch(/\?viewfinder=phone#O1\./);
  await expect(desk.locator('#vf-link-qr svg')).toBeVisible();
  await expect(desk.locator('#vf-link-state')).toContainText('Pairing');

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
  await phone.click('#vfp-disconnect');
  await expect(desk.locator('#vf-link-state')).toContainText('Not connected', { timeout: 10_000 });
  await ctx.close(); await phoneCtx.close();
});
