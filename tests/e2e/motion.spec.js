import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { openApp, clickControl } from './helpers.js';

// v10.3 Motion Studio with the deterministic synthetic performance (no webcam in CI).
test.describe.configure({ timeout: 300_000 });

async function studio(page, { scene90 = true } = {}) {
  const errors = await openApp(page);
  await page.goto('./?landing=0&mocapSource=synthetic');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  if (scene90) {
    await clickControl(page, '#btn-scene90');
    await expect.poll(() => page.evaluate(() => window.__app.scene.actors.length)).toBe(10);
  }
  await clickControl(page, '#tab-motion');
  await expect(page.locator('#mocap-actor')).toBeVisible();
  if (scene90) await page.selectOption('#mocap-actor', 'rothier');
  await clickControl(page, '#mocap-start');
  await expect(page.locator('#mocap-status')).toContainText('Calibration needed');
  return errors;
}

async function recordTake(page, { leave = 0 } = {}) {
  await clickControl(page, '#mocap-calibrate');
  await expect.poll(() => page.evaluate(() => !!window.__app.motionUi.state.calibration), { timeout: 30_000 }).toBe(true);
  await expect(page.locator('#mocap-cal')).toContainText('Calibrated (full body)');
  await expect(page.locator('#mocap-status')).toContainText('Body detected');
  await page.uncheck('#mocap-countdown');
  await clickControl(page, '#mocap-record');
  await expect(page.locator('#mocap-status')).toContainText('Recording');
  if (leave) { await page.waitForTimeout(800); await page.evaluate((ms) => window.__app.motionUi.state.source.leaveFrame(ms), leave); }
  await page.waitForTimeout(3000);
  await clickControl(page, '#mocap-stop');
  await expect(page.locator('#mocap-review')).toBeVisible();
}

test('A–E, M: live mirror, record, review markers, save, persist, assign to Rothier, export/import', async ({ page }) => {
  const errors = await studio(page);
  // A: the actor follows the performance live
  const arm = () => page.evaluate(() => window.__app.views.get('rothier').model.getObjectByName('upperarm_r').quaternion.toArray());
  const a1 = await arm(); await page.waitForTimeout(700); const a2 = await arm();
  expect(a1).not.toEqual(a2);
  await recordTake(page);
  await expect(page.locator('#mocap-gaps')).toHaveCount(0);
  // C: trim + smoothing are non-destructive, B: contact marker
  await page.fill('#mocap-trim-start', '0.2'); await page.locator('#mocap-trim-start').dispatchEvent('change');
  await page.selectOption('#mocap-smoothing', 'medium');
  await page.selectOption('#mocap-marker-type', 'contact');
  await page.fill('#mocap-marker-label', 'phone contact'); await page.fill('#mocap-marker-time', '1.5');
  await clickControl(page, '#mocap-marker-add');
  await expect(page.locator('[data-marker="phone_contact"]')).toBeVisible();
  // D: save to library
  await page.fill('#mocap-name', 'Hesitant Phone Reach'); await page.fill('#mocap-descriptors', 'hesitant, nervous');
  await clickControl(page, '#mocap-save');
  await expect(page.locator('#mocap-msg')).toContainText('Saved “Hesitant Phone Reach”');
  const motion = await page.evaluate(() => window.__app.motionUi.library()[0]);
  expect(motion.duration).toBeGreaterThan(2.5);
  expect(motion.raw.times[0]).toBe(0); expect(motion.edit.trimStart).toBe(0.2); expect(motion.edit.smoothing).toBe('medium');
  // E: assign to Rothier at the playhead → an ordinary action with an action-scoped contact event
  await page.evaluate(() => window.__app.seek(4));
  await page.locator('.mocap-assign').first().click();
  await expect(page.locator('#mocap-msg')).toContainText('Rothier performs “Hesitant Phone Reach” at 4.00 s');
  const ev = await page.evaluate((id) => {
    const app = window.__app; const a = app.scene.actions.find((x) => x.clip === `mocap:${id}`);
    const e = app.schedule.events.find((x) => x.segmentId === a.id && x.event === 'phone_contact');
    return { action: a.id, time: e?.time, start: a.start, dur: app.clipDuration(a.clip) };
  }, motion.id);
  expect(ev.time).toBeCloseTo(4 + 1.3, 1);
  // deterministic seek: same pose forward and after scrubbing back
  const poseAt = (t) => page.evaluate((t) => { const app = window.__app; app.seek(t); return app.views.get('rothier').model.getObjectByName('lowerarm_r').quaternion.toArray().map((v) => v.toFixed(4)); }, t);
  await clickControl(page, '[aria-label="Close Motion Studio"]'); // closing the studio stops the live override
  await expect.poll(() => page.evaluate(() => window.__app.mocapLive)).toBe(null);
  const p1 = await poseAt(5); await poseAt(8); const p2 = await poseAt(5);
  expect(p2).toEqual(p1);
  // persistence: library and assignment survive a reload
  await page.reload(); await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  await expect.poll(() => page.evaluate((id) => !!window.__app.lib.clipMap.get(`mocap:${id}`) && window.__app.scene.actions.some((a) => a.clip === `mocap:${id}`), motion.id)).toBe(true);
  // M: export → import
  await clickControl(page, '#tab-motion');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.mocap-export').first().click()]);
  const json = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
  expect(json.format).toBe('aap-motion'); expect(json.markers[0].id).toBe('phone_contact');
  await page.evaluate(async (j) => { j.id = 'imported_copy'; j.name = 'Imported Reach'; await window.__app.motionUi.importMotion(JSON.stringify(j)); }, json);
  await expect(page.locator('#mocap-msg')).toContainText('Imported “Imported Reach”');
  await page.evaluate(() => window.__app.motionUi.importMotion('{"format":"nope"}'));
  await expect(page.locator('#mocap-msg')).toContainText('Import failed');
  expect(errors.filter((e) => !/favicon|503/.test(e))).toEqual([]);
});

test('N: leaving the frame marks a tracking gap and flags the recording for review', async ({ page }) => {
  await studio(page);
  await recordTake(page, { leave: 900 });
  await expect(page.locator('#mocap-gaps')).toContainText('Tracking was lost');
  const m = await page.evaluate(() => window.__app.motionUi.state.review.motion);
  expect(m.meta.needsReview).toBe(true); expect(m.gaps.length).toBeGreaterThan(0);
  await clickControl(page, '#mocap-stop-camera');
  await expect(page.locator('#mocap-status')).toContainText('Camera off');
});

test('Quickstart follows the selected actor, waits for full-body calibration and returns to review without scene edits', async ({ page }) => {
  const errors = await studio(page);
  await clickControl(page, '[aria-label="Close Motion Studio"]');
  await page.selectOption('#actor-select', 'lackner');
  const before = await page.evaluate(() => JSON.stringify(window.__app.scene));
  await page.locator('#actor-motion-quickstart').click();
  const panel = page.locator('#mocap-quickstart-panel');
  await expect(panel).toHaveAttribute('data-phase', 'position');
  await expect(page.locator('#mocap-actor')).toHaveValue('lackner');
  const preview = await page.locator('.mocap-cam').boundingBox();
  const drawer = await page.locator('#motion-drawer').boundingBox();
  expect(preview.y + preview.height).toBeLessThanOrEqual(drawer.y + drawer.height);
  await page.screenshot({ path: 'test-results/motion-quickstart.png', fullPage: true });
  // An upper-body capture is still allowed manually, but Quickstart must wait for legs.
  await page.evaluate(() => {
    const source = window.__app.motionUi.state.source; const onFrame = source.onFrame;
    window.hideLegs = true;
    source.onFrame = (f) => onFrame(f && window.hideLegs ? { ...f, world: f.world.map((p, i) => i >= 25 ? { ...p, visibility: 0 } : p) } : f);
  });
  await expect(panel).toHaveAttribute('data-phase', 'calibrate');
  await expect(panel).toContainText('ganzen Körper');
  await page.waitForTimeout(1800);
  expect(await page.evaluate(() => window.__app.motionUi.state.calibration)).toBe(null);
  expect(await page.evaluate(() => window.__app.motionUi.state.recording)).toBe(null);
  await page.evaluate(() => { window.hideLegs = false; });
  await expect(panel).toHaveAttribute('data-phase', 'ready');
  // Disappearing during the final countdown requires fresh calibration.
  await page.evaluate(() => window.__app.motionUi.state.source.leaveFrame(1500));
  await expect(panel).toHaveAttribute('data-phase', 'calibrate');
  expect(await page.evaluate(() => window.__app.motionUi.state.recording)).toBe(null);
  await expect(panel).toHaveAttribute('data-phase', 'recording');
  await expect(panel).toContainText('Bewege dich jetzt');
  await expect.poll(() => page.evaluate(() => window.__app.motionUi.state.recording?.samples.length || 0)).toBeGreaterThanOrEqual(8);
  await page.locator('#mocap-quick-cancel').click();
  await expect(page.locator('#mocap-review')).toBeVisible();
  await expect(page.locator('#mocap-status')).toContainText('Camera off');
  expect(await page.evaluate(() => window.__app.motionUi.state.review.motion.raw.times.length)).toBeGreaterThan(5);
  expect(await page.evaluate(() => JSON.stringify(window.__app.scene))).toBe(before);
  expect(errors.filter((e) => !/favicon|503/.test(e))).toEqual([]);
});

test('Closing Quickstart cancels its countdown; retrying cannot revive the old run', async ({ page }) => {
  await studio(page);
  await page.locator('#mocap-quickstart').click();
  await expect(page.locator('#mocap-quickstart-panel')).toHaveAttribute('data-phase', 'position');
  await clickControl(page, '[aria-label="Close Motion Studio"]');
  await clickControl(page, '#tab-motion');
  await expect(page.locator('#mocap-status')).toContainText('Camera off');
  await page.locator('#mocap-quickstart').click();
  await expect(page.locator('#mocap-quickstart-panel')).toHaveAttribute('data-phase', 'position');
  await page.locator('#mocap-quick-cancel').click();
  await page.waitForTimeout(9000);
  expect(await page.evaluate(() => {
    const s = window.__app.motionUi.state;
    return [s.quick, s.source, s.recording, s.review, s.calibrating];
  })).toEqual([null, null, null, null, false]);
});

test('Cancelling a pending webcam permission request releases a late stream and leaves Quickstart stopped', async ({ page }) => {
  await studio(page);
  await page.selectOption('#mocap-source', 'webcam');
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () => new Promise((resolve) => { window.resolveCamera = resolve; });
  });
  await page.locator('#mocap-quickstart').click();
  await expect(page.locator('#mocap-quickstart-panel')).toHaveAttribute('data-phase', 'starting');
  await page.locator('#mocap-quick-cancel').click();
  await page.evaluate(() => {
    window.trackStopped = false;
    window.resolveCamera({ getTracks: () => [{ stop: () => { window.trackStopped = true; } }] });
  });
  await expect.poll(() => page.evaluate(() => window.trackStopped)).toBe(true);
  await expect(page.locator('#mocap-status')).toContainText('Camera off');
  expect(await page.evaluate(() => window.__app.motionUi.state.quick)).toBe(null);
  expect(await page.evaluate(() => window.__app.motionUi.state.source)).toBe(null);
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Denied', 'NotAllowedError'); };
  });
  await page.locator('#mocap-quickstart').click();
  await expect(page.locator('#mocap-error')).toContainText('permission was denied');
  expect(await page.evaluate(() => window.__app.motionUi.state.quick)).toBe(null);
});

test('Quickstart stops after 30 seconds even if the performer leaves the frame', async ({ page }) => {
  await studio(page, { scene90: false });
  await page.locator('#mocap-quickstart').click();
  await expect(page.locator('#mocap-quickstart-panel')).toHaveAttribute('data-phase', 'recording');
  // Software WebGL can deliver fewer than five capture frames in one second.
  // Collect a usable recording before testing sustained tracking loss.
  await expect.poll(() => page.evaluate(() => window.__app.motionUi.state.recording?.samples.length || 0)).toBeGreaterThanOrEqual(8);
  await page.evaluate(() => window.__app.motionUi.state.source.leaveFrame(35000));
  await expect(page.locator('#mocap-review')).toBeVisible({ timeout: 35000 });
  await expect(page.locator('#mocap-status')).toContainText('Camera off');
  expect(await page.evaluate(() => window.__app.motionUi.state.recording)).toBe(null);
  expect(await page.evaluate(() => window.__app.motionUi.state.review.motion.meta.needsReview)).toBe(true);
});
