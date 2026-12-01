// Marker 6DoF pipeline with a synthetic camera: a canvas stream showing the printed
// ArUco marker stands in for the rear camera (real hardware is still required for acceptance).
import { test, expect } from '@playwright/test';
import { openApp, clickControl } from './helpers.js';

test('marker tracking: calibration required → tracking → translation from marker size → marker lost holds position', async ({ page }) => {
  const errors = await openApp(page);
  await clickControl(page, '#btn-scene90');
  await page.evaluate(async () => {
    const { loadAruco } = await import(new URL('js/net/vendor.js', location.href).href);
    const { AR } = await loadAruco();
    const svg = new AR.Dictionary('ARUCO_MIP_36h12').generateSVG(0);
    const img = new Image(); img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; await img.decode();
    const cv = Object.assign(document.createElement('canvas'), { width: 640, height: 480 }); const g = cv.getContext('2d');
    window.__marker = { blackPx: 160, visible: true };
    setInterval(() => {
      g.fillStyle = '#fff'; g.fillRect(0, 0, 640, 480);
      const m = window.__marker; const total = (m.blackPx * 10) / 8;
      if (m.visible) { g.imageSmoothingEnabled = false; g.drawImage(img, 320 - total / 2, 240 - total / 2, total, total); }
    }, 33);
    const stream = cv.captureStream(30);
    navigator.mediaDevices.getUserMedia = async () => stream;
  });
  await clickControl(page, '#btn-viewfinder');
  await page.selectOption('#vf-mode', 'marker');
  await expect(page.locator('#vf-track')).toContainText('Calibration required');
  await clickControl(page, '#vf-settings');
  await expect(page.locator('#vf-diag')).toContainText(/marker image size: 1[56]\d px/, { timeout: 15_000 });
  await expect.poll(() => page.evaluate(() => window.__app.viewfinder.tracker.getPose().trackingState), { timeout: 15_000 }).toBe('tracking');
  const p0 = await page.evaluate(() => window.__app.viewfinder.pose());
  await clickControl(page, '#vf-origin');
  await expect(page.locator('#vf-track')).toContainText(/Tracking|Limited/);
  await page.waitForTimeout(800);
  const p1 = await page.evaluate(() => window.__app.viewfinder.pose());
  expect(Math.hypot(...p1.position.map((v, i) => v - p0.position[i]))).toBeLessThan(0.05); // calibration does not jump

  // marker half as big in the image → device twice as far away (≈0.49 m → 0.98 m with the assumed 63° FOV)
  await page.evaluate(() => { window.__marker.blackPx = 80; });
  await expect.poll(() => page.evaluate(() => window.__app.viewfinder.tracker.getPose().diagnostics.markerPx), { timeout: 15_000 }).toBeLessThan(90);
  // low-pass filter settles (slower on CI runners with software rendering)
  const movedNow = async () => { const p = await page.evaluate(() => window.__app.viewfinder.pose()); return Math.hypot(...p.position.map((v, i) => v - p1.position[i])); };
  await expect.poll(movedNow, { timeout: 15_000 }).toBeGreaterThan(0.35);
  const p2 = await page.evaluate(() => window.__app.viewfinder.pose());
  const moved = Math.hypot(...p2.position.map((v, i) => v - p1.position[i]));
  expect(moved).toBeGreaterThan(0.35); expect(moved).toBeLessThan(0.65);
  expect(Math.abs(p2.position[1] - p1.position[1])).toBeLessThan(0.08);

  await page.evaluate(() => { window.__marker.visible = false; });
  await expect(page.locator('#vf-track')).toContainText('Marker lost', { timeout: 15_000 });
  const p3 = await page.evaluate(() => window.__app.viewfinder.pose());
  await page.waitForTimeout(800);
  const p4 = await page.evaluate(() => window.__app.viewfinder.pose());
  expect(p4.position).toEqual(p3.position); // no invented translation after loss
  await expect(page.locator('#vf-diag')).toContainText('last valid pose');
  expect(errors).toEqual([]);
});
