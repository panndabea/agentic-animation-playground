import { clickControl } from './helpers.js';
import { test, expect } from '@playwright/test';

const ready = (page) => page.waitForSelector('body[data-ready="true"]', { timeout: 60_000 });

test('Home Screen manifest resolves a permanent phone entry and real icons under the Pages sub-path', async ({ request, baseURL }) => {
  const url = new URL('assets/viewfinder.webmanifest', baseURL);
  const response = await request.get(url.href);
  expect(response.ok()).toBe(true);
  const manifest = await response.json();
  const start = new URL(manifest.start_url, url);
  expect(start.pathname).toBe(new URL(baseURL).pathname);
  expect(start.search).toBe('?viewfinder=phone'); expect(start.hash).toBe('');
  expect(manifest.display).toBe('standalone');
  expect(new URL(manifest.scope, url).pathname).toBe(start.pathname);
  for (const icon of manifest.icons) {
    const png = await request.get(new URL(icon.src, url).href);
    expect(png.ok()).toBe(true);
    const bytes = await png.body(); expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    const size = Number(icon.sizes.split('x')[0]);
    expect(bytes.readUInt32BE(16)).toBe(size); expect(bytes.readUInt32BE(20)).toBe(size);
  }
  const html = await (await request.get(baseURL)).text();
  expect(html).toContain('name="apple-mobile-web-app-capable" content="yes"');
  const apple = await request.get(new URL('assets/icons/viewfinder-180.png', baseURL).href);
  expect(apple.ok()).toBe(true);
});

test('small phone UI keeps the frame clear, reveals controls on demand and handles camera denial', async ({ browser }, testInfo) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });
  const page = await context.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./?viewfinder=phone'); await ready(page);
  await expect(page.locator('#vfp-pairing')).toBeVisible();
  await expect(page.locator('.topbar')).toBeHidden();
  await expect(page.locator('#vfp-drop')).toBeDisabled();
  await page.locator('#vfp-offer').fill('https://example.test/?board=companion#O1.not_a_viewfinder');
  await clickControl(page, '#vfp-use-offer'); await expect(page.locator('#vfp-detail')).toContainText('Use the Viewfinder link');
  await page.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Permission denied', 'NotAllowedError'); }; });
  await clickControl(page, '#vfp-scan'); await expect(page.locator('#vfp-detail')).toContainText('Paste the desktop link');
  // Closing while iOS's permission prompt is pending must stop a late stream.
  await page.evaluate(() => { navigator.mediaDevices.getUserMedia = () => new Promise((resolve) => { window.__cameraResolve = resolve; }); });
  await clickControl(page, '#vfp-scan');
  await expect.poll(() => page.evaluate(() => typeof window.__cameraResolve)).toBe('function');
  await clickControl(page, '#vfp-pair-close');
  await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 16, height: 16 }); canvas.getContext('2d').fillRect(0, 0, 16, 16);
    const stream = canvas.captureStream(1); window.__cancelTrack = stream.getVideoTracks()[0]; window.__cameraResolve(stream);
  });
  await expect.poll(() => page.evaluate(() => window.__cancelTrack.readyState)).toBe('ended');
  await expect(page.locator('#vf-pad')).toBeHidden(); await expect(page.locator('#vf-panel')).toBeHidden();
  await expect(page.locator('#vf-mode')).toBeHidden();
  await page.selectOption('#vf-phone-lens', '85');
  expect(await page.evaluate(() => window.__app.viewfinder.pose().focalLengthMm)).toBe(85);
  await clickControl(page, '#vf-movement'); await expect(page.locator('#vf-pad')).toBeVisible();
  await clickControl(page, '#vf-movement'); await expect(page.locator('#vf-pad')).toBeHidden();
  await clickControl(page, '#vf-settings'); await expect(page.locator('#vf-mode')).toBeVisible();
  await page.getByLabel('Custom focal length (mm)').fill('73');
  await page.getByLabel('Custom focal length (mm)').dispatchEvent('change');
  await page.getByRole('button', { name: 'Close camera settings', exact: true }).click();
  await expect(page.locator('#vf-phone-lens')).toHaveValue('73');
  const withinViewport = async () => {
    const boxes = [];
    for (const id of ['vfp-open-pair', 'vf-phone-lens', 'vf-settings', 'vf-movement', 'vfp-drop']) {
      const box = await page.locator(`#${id}`).boundingBox(); expect(box).toBeTruthy();
      const viewport = page.viewportSize();
      expect(box.x).toBeGreaterThanOrEqual(0); expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
      expect(box.height).toBeGreaterThanOrEqual(44); boxes.push(box);
    }
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]; const b = boxes[j];
      expect(a.x >= b.x + b.width || b.x >= a.x + a.width || a.y >= b.y + b.height || b.y >= a.y + a.height).toBe(true);
    }
  };
  await withinViewport(); await page.screenshot({ path: testInfo.outputPath('phone-portrait.png') });
  await page.setViewportSize({ width: 667, height: 375 });
  await withinViewport(); await page.screenshot({ path: testInfo.outputPath('phone-landscape.png') });
  expect(await page.locator('.stage').boundingBox()).toMatchObject({ x: 0, y: 0, width: 667, height: 375 });
  expect(errors).toEqual([]); await context.close();
});

test('installed phone entry scans a QR with the real decoder, releases the camera and can pair again after reload', async ({ browser }, testInfo) => {
  test.setTimeout(180_000);
  const deskContext = await browser.newContext(); const desk = await deskContext.newPage();
  await desk.goto('./?landing=0'); await ready(desk); await clickControl(desk, '#btn-vf-link');
  await desk.uncheck('#vf-link-stun'); await clickControl(desk, '#vf-link-new');
  await expect(desk.locator('#vf-link-qr svg')).toBeVisible();
  const svg = await desk.locator('#vf-link-qr svg').evaluate((el) => new XMLSerializer().serializeToString(el));
  const context = await browser.newContext({ viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true });
  await context.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
  const phone = await context.newPage(); const errors = []; phone.on('pageerror', (e) => errors.push(e.message));
  await phone.goto('./?viewfinder=phone'); await ready(phone);
  await expect(phone.getByText('Add to Home Screen', { exact: true })).toHaveCount(0);
  await phone.evaluate(async (source) => {
    const vector = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement;
    vector.setAttribute('width', '512'); vector.setAttribute('height', '512');
    const image = new Image(); image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(vector))}`; await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 480 }); const ctx = canvas.getContext('2d');
    const draw = () => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 640, 480); ctx.drawImage(image, 80, 0, 480, 480); }; draw();
    const stream = canvas.captureStream(10); window.__scanTrack = stream.getVideoTracks()[0];
    const timer = setInterval(() => { if (window.__scanTrack.readyState === 'ended') clearInterval(timer); else draw(); }, 100);
    navigator.mediaDevices.getUserMedia = async (constraints) => { window.__scanConstraints = constraints; return stream; };
  }, svg);
  await phone.click('#vfp-scan');
  const answer = await phone.locator('#vfp-answer').inputValue({ timeout: 20_000 }); expect(answer).toMatch(/^A1\./);
  expect(await phone.evaluate(() => window.__scanTrack.readyState)).toBe('ended');
  expect(await phone.evaluate(() => window.__scanConstraints.audio)).toBe(false);
  expect(await phone.evaluate(() => window.__scanConstraints.video.facingMode.ideal)).toBe('environment');
  await desk.fill('#vf-link-answer', answer); await desk.locator('#vf-link-answer').dispatchEvent('change');
  await expect(phone.locator('#vfp-state')).toHaveText('Connected', { timeout: 20_000 });
  await expect(phone.locator('#vfp-pairing')).toBeHidden(); await expect(phone.locator('#vfp-drop')).toBeEnabled();
  await expect(phone.locator('#toast')).not.toHaveClass(/show/);
  await phone.screenshot({ path: testInfo.outputPath('phone-connected.png') });
  await phone.reload(); await ready(phone);
  await expect(phone.locator('#vfp-pairing')).toBeVisible(); await expect(phone.locator('#vfp-answer')).toHaveCount(0);
  expect(new URL(phone.url()).hash).toBe('');
  await clickControl(desk, '#vf-link-new');
  const freshLink = await desk.locator('#vf-link-offer').inputValue({ timeout: 15_000 });
  await phone.fill('#vfp-offer', freshLink); await phone.click('#vfp-use-offer');
  const freshAnswer = await phone.locator('#vfp-answer').inputValue({ timeout: 15_000 });
  await desk.fill('#vf-link-answer', freshAnswer); await desk.locator('#vf-link-answer').dispatchEvent('change');
  await expect(phone.locator('#vfp-state')).toHaveText('Connected', { timeout: 20_000 });
  expect(await phone.evaluate((value) => JSON.stringify(localStorage).includes(value), freshLink)).toBe(false);
  expect(errors).toEqual([]); await context.close(); await deskContext.close();
});
