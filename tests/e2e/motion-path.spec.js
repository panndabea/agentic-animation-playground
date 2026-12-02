import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { openApp, clickControl } from './helpers.js';

// Real video frames, ArUco decoder and POSIT worker. Only body inference is stubbed;
// this is not a real webcam or MediaPipe hardware acceptance test.
test.describe.configure({ timeout: 180_000 });
const sequence = JSON.parse(fs.readFileSync('data/mocap/synthetic-sequence.json', 'utf8'));
const world = sequence.frames[0].map(([x, y, z, visibility]) => ({ x, y, z, visibility }));

async function setup(page) {
  const errors = await openApp(page, { demo: 'gallery' });
  await page.evaluate(async (world) => {
    const module = `export class FilesetResolver { static async forVisionTasks(){return {}} }
      export class PoseLandmarker { static async createFromOptions(){return new PoseLandmarker()}
      detectForVideo(frame){window.__poseInputCanvas=frame instanceof HTMLCanvasElement;const world=${JSON.stringify(world)};return {worldLandmarks:[world],landmarks:[world.map(p=>({x:.5+p.x/3.2,y:.5+(p.y+.25)/2.4,z:p.z,visibility:p.visibility}))]}} }`;
    window.__mediapipeModuleUrl = URL.createObjectURL(new Blob([module], { type: 'text/javascript' }));
    const { loadAruco } = await import(new URL('js/net/vendor.js', location.href));
    const { AR } = await loadAruco(); const svg = new AR.Dictionary('ARUCO_MIP_36h12').generateSVG(0);
    const image = new Image(); image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 480 }); const ctx = canvas.getContext('2d');
    window.__bodyMarker = { x: 320, size: 160, visible: true };
    const paint = () => {
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 640, 480);
      const m = window.__bodyMarker; const size = m.size * 10 / 8;
      if (m.visible) { ctx.imageSmoothingEnabled = false; ctx.drawImage(image, m.x - size / 2, 240 - size / 2, size, size); }
      requestAnimationFrame(paint);
    }; paint();
    navigator.mediaDevices.getUserMedia = async () => { const stream = canvas.captureStream(30); window.__captureStream = stream; return stream; };
  }, world);
  await clickControl(page, '#tab-motion');
  const [sheet] = await Promise.all([page.waitForEvent('download'), clickControl(page, '#mocap-print-marker')]);
  const markup = fs.readFileSync(await sheet.path(), 'utf8');
  expect(markup).toContain('@page{size:A4;margin:10mm}'); expect(markup).toContain('150 mm');
  await page.check('#mocap-track-path');
  await clickControl(page, '#mocap-start');
  try { await expect(page.locator('#mocap-status')).toContainText('Marker erkannt', { timeout: 30000 }); }
  catch (error) {
    console.log(await page.evaluate(() => { const s = window.__app.motionUi.state; return { marker: s.markerLast, age: performance.now() - (s.markerLast?.timestamp || 0), sourceError: s.source?.error, busy: s.source?.marker?.busy, inferenceMs: s.source?.inferenceMs }; }));
    throw error;
  }
  expect(await page.evaluate(() => window.__poseInputCanvas)).toBe(true);
  await page.locator('#mocap-calibrate').click();
  await expect.poll(() => page.evaluate(() => !!window.__app.motionUi.state.calibration), { timeout: 30000 }).toBe(true);
  await page.uncheck('#mocap-countdown');
  await page.locator('#mocap-record').click();
  await expect.poll(() => page.evaluate(() => window.__app.motionUi.state.recording?.rootSamples.length || 0)).toBeGreaterThan(3);
  return errors;
}

test('marker travel records with the pose, maps onto an editable timed path, and survives Take isolation, undo, export and reload', async ({ page }) => {
  const errors = await setup(page);
  await page.evaluate(() => { window.__bodyMarker.x = 420; });
  await expect.poll(() => page.evaluate(() => window.__app.motionUi.state.recording.rootSamples.at(-1)?.position?.[0] || 0)).toBeGreaterThan(0.06);
  await expect.poll(() => page.evaluate(() => window.__app.motionUi.state.recording.samples.length)).toBeGreaterThan(8);
  await page.locator('#mocap-stop').click();
  await expect(page.locator('#mocap-path-review')).toBeVisible();
  await expect(page.locator('#mocap-path-error')).toHaveCount(0);
  await page.locator('#mocap-path-scale').fill('2'); await page.locator('#mocap-path-scale').dispatchEvent('change');
  await page.locator('#mocap-path-offsetX').fill('1'); await page.locator('#mocap-path-offsetX').dispatchEvent('change');
  await page.locator('#mocap-path-scale').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/motion-marker-path.png' });
  await page.locator('#mocap-preview').click();
  await expect.poll(() => page.evaluate(() => window.__app.views.get('a1').group.position.x)).toBeGreaterThan(0.9);
  await expect.poll(() => page.evaluate(() => window.__app.mocapPlay)).toBe(null);
  await expect.poll(() => page.evaluate(() => window.__app.views.get('a1').group.position.x)).toBe(0);
  await page.fill('#mocap-name', 'Marker Walk');
  await page.locator('#mocap-save').click();
  await expect(page.locator('#mocap-msg')).toContainText('Saved');
  const motion = await page.evaluate(() => window.__app.motionUi.library()[0]);
  expect(motion.version).toBe(2); expect(motion.root.samples.some((s) => s.position?.[0] > 0.06)).toBe(true);
  const raw = JSON.stringify(motion.root);
  const base = await page.evaluate(() => JSON.stringify(window.__app.scene.actions));
  await page.evaluate(() => window.__app.createTake({ name: 'Marker Walk' }));
  await page.locator('.mocap-assign').first().click();
  const action = await page.evaluate(() => window.__app.scene.actions.find((a) => a.trajectory));
  expect(action.type).toBe('walk'); expect(action.trajectory[0].position[0]).toBeCloseTo(1);
  expect(action.trajectory.at(-1).position[0]).toBeGreaterThan(1.12);
  await clickControl(page, '[aria-label="Close Motion Studio"]');
  const sample = (t) => page.evaluate((t) => { const app = window.__app; app.seek(t); return app.states.get('a1').position; }, t);
  const a = await sample(action.trajectory.at(-1).time / 2); await sample(0); expect(await sample(action.trajectory.at(-1).time / 2)).toEqual(a);
  await page.evaluate(() => window.__app.undo()); expect(await page.evaluate(() => window.__app.scene.actions.some((a) => a.trajectory))).toBe(false);
  await page.evaluate(() => window.__app.redo());
  await page.evaluate(() => window.__app.setActiveTake(window.__app.takes()[0].id));
  expect(await page.evaluate(() => JSON.stringify(window.__app.scene.actions))).toBe(base);
  await page.evaluate(() => window.__app.setActiveTake(window.__app.takes()[1].id));
  await page.reload(); await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  expect(await page.evaluate(() => window.__app.scene.actions.some((a) => a.trajectory))).toBe(true);
  await clickControl(page, '#tab-motion');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.mocap-export').first().click()]);
  const exported = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
  expect(JSON.stringify(exported.root)).toBe(raw);
  await page.evaluate(async (m) => { await window.__app.motionUi.importMotion(JSON.stringify(m)); }, exported);
  await expect(page.locator('#mocap-msg')).toContainText('Imported');
  expect(await page.evaluate(() => window.__app.motionUi.library().length)).toBe(2);
  const actions = await page.evaluate(() => JSON.stringify(window.__app.scene.actions));
  await page.locator(`[data-motion="${motion.id}"]`).getByRole('button', { name: 'Edit', exact: true }).click();
  await page.fill('#mocap-speed', '2'); await page.locator('#mocap-speed').dispatchEvent('change');
  await page.locator('#mocap-save').click();
  await expect(page.locator('#mocap-msg')).toContainText('(Kopie)');
  expect(await page.evaluate(() => JSON.stringify(window.__app.scene.actions))).toBe(actions);
  const original = await page.evaluate((id) => window.__app.motionUi.library().find((m) => m.id === id), motion.id);
  expect(original.edit.speed).toBe(1); expect(JSON.stringify(original.root)).toBe(raw);
  expect(await page.evaluate(() => window.__app.motionUi.library().length)).toBe(3);
  expect(errors.filter((e) => !/favicon/.test(e))).toEqual([]);
});

test('a hidden marker stays a reported gap; pose-only assignment remains possible and closing stops the shared camera', async ({ page }) => {
  await setup(page);
  await page.evaluate(() => { window.__bodyMarker.visible = false; });
  await expect.poll(() => page.evaluate(() => window.__app.motionUi.state.recording.rootSamples.some((p) => p.position === null))).toBe(true);
  await page.evaluate(() => { window.__bodyMarker.visible = true; });
  await expect(page.locator('#mocap-status')).toContainText('Marker erkannt');
  await expect.poll(() => page.evaluate(() => window.__app.motionUi.state.recording.samples.length)).toBeGreaterThan(8);
  await page.locator('#mocap-stop').click();
  await expect(page.locator('#mocap-path-error')).toContainText('Marker-Lücken');
  await page.uncheck('#mocap-path-enabled');
  await page.locator('#mocap-save').click(); await expect(page.locator('#mocap-msg')).toContainText('Saved');
  await page.locator('.mocap-assign').first().click();
  expect(await page.evaluate(() => window.__app.scene.actions.every((a) => !a.trajectory))).toBe(true);
  await clickControl(page, '[aria-label="Close Motion Studio"]');
  expect(await page.evaluate(() => window.__captureStream.getTracks().every((t) => t.readyState === 'ended'))).toBe(true);
});
