import { test, expect } from '@playwright/test';
import { openApp, clickControl } from './helpers.js';

// Scene 90 (KREUZZUG) acceptance: table slam, freeze, deterministic seeking, cameras, viewfinder.
const IMPACT = 'lackner.table_slam.impact';

async function loadScene90(page) {
  const errors = await openApp(page);
  await clickControl(page, '#btn-scene90');
  await expect.poll(() => page.evaluate(() => window.__app.scene.actors.length)).toBe(10);
  return errors;
}
const impactTime = (page) => page.evaluate((n) => window.__app.schedule.events.find((e) => e.name === n).time, IMPACT);

/** Seek, wait two frames, and return bone rotations + prop transforms for the given actors/props. */
const poseAt = (page, t, actors, props = []) => page.evaluate(({ t, actors, props }) => new Promise((res) => {
  const app = window.__app; app.pause?.(); app.seek(t);
  let n = 0;
  const off = app.on('frame', () => {
    if (++n < 2) return;
    off?.();
    const r = (v) => Math.round(v * 1e5) / 1e5;
    const out = { bones: {}, props: {} };
    for (const id of actors) {
      const v = app.views.get(id);
      out.bones[id] = Object.entries(v.bones).filter(([, b]) => b).map(([k, b]) => [k, b.quaternion.toArray().map(r)]);
    }
    for (const id of props) {
      const m = app.propsView.meshes.get(id); m.updateWorldMatrix(true, false);
      const p = m.getWorldPosition(m.position.clone()); const q = m.getWorldQuaternion(m.quaternion.clone());
      out.props[id] = [...p.toArray(), ...q.toArray()].map(r);
    }
    res(out);
  });
}), { t, actors, props });

const maxDiff = (a, b) => {
  let d = 0;
  for (const id of Object.keys(a.bones)) a.bones[id].forEach(([, q], i) => q.forEach((x, j) => { d = Math.max(d, Math.abs(Math.abs(x) - Math.abs(b.bones[id][i][1][j]))); }));
  for (const id of Object.keys(a.props)) a.props[id].forEach((x, j) => { d = Math.max(d, Math.abs(x - b.props[id][j])); });
  return d;
};

test('Scene 90: Lackner’s palm reaches the real tabletop at lackner.table_slam.impact', async ({ page }) => {
  const errors = await loadScene90(page);
  const evs = await page.evaluate((n) => window.__app.schedule.events.filter((e) => e.name === n).length, IMPACT);
  expect(evs).toBe(1);
  const t = await impactTime(page);
  await poseAt(page, t, ['lackner']);
  const palm = await page.evaluate(() => window.__app.views.get('lackner').palmWorld('r').toArray());
  expect(palm[1]).toBeGreaterThan(0.75);
  expect(palm[1]).toBeLessThan(0.82); // tabletop at 0.76 m + palm thickness
  expect(palm[0]).toBeGreaterThan(-3.2); expect(palm[0]).toBeLessThan(4.0);
  expect(palm[2]).toBeGreaterThan(-3.9); expect(palm[2]).toBeLessThan(-2.5);
  await poseAt(page, t + 0.3, ['lackner']); // the STOP line starts just after the impact
  await expect(page.locator('#subtitles')).toContainText('Keep your current pose for the measurement.');
  expect(errors).toEqual([]);
});

test('Scene 90: the slam freezes the reaching officials, technician and paper sorter in their real poses', async ({ page }) => {
  const errors = await loadScene90(page);
  const t = await impactTime(page);
  const frozenIds = ['technician', 'coordinator', 'police', 'redcross', 'rothier'];
  const a = await poseAt(page, t + 0.5, frozenIds, ['phone_redcross', 'radio_rothier']);
  const states = await page.evaluate((ids) => ids.map((id) => window.__app.sceneState.actors[id].frozenBy || null), frozenIds);
  for (const s of states) expect(s).not.toBeNull();
  const b = await poseAt(page, t + 2.5, frozenIds, ['phone_redcross', 'radio_rothier']);
  expect(maxDiff(a, b)).toBeLessThan(1e-4); // no blend back to idle, held props keep their place
  // the technician was still moving just before the slam: the freeze holds a real mid-motion pose
  const before = await poseAt(page, t - 0.4, ['technician']);
  expect(maxDiff(before, { bones: { technician: a.bones.technician }, props: {} })).toBeGreaterThan(0.01);
  expect(errors).toEqual([]);
});

test('Scene 90: seeking forward and backward reconstructs the same poses and prop ownership', async ({ page }) => {
  const errors = await loadScene90(page);
  const t = await impactTime(page);
  const ids = ['lackner', 'police', 'fire', 'technician', 'falk'];
  const props = ['phone_police', 'phone_fire', 'radio_rothier', 'laser_pointer'];
  const known = await page.evaluate((p) => p.filter((id) => window.__app.propsView?.meshes.has(id)), props);
  for (const probe of [t - 3, t + 0.8, t + 12]) {
    await poseAt(page, 5, ids, known);
    const fwd = await poseAt(page, probe, ids, known);
    await poseAt(page, 235, ids, known);
    const back = await poseAt(page, probe, ids, known);
    expect(maxDiff(fwd, back)).toBeLessThan(1e-3);
  }
  expect(errors).toEqual([]);
});

test('Scene 90: cameras 90A–90D carry setup metadata; the viewfinder saves a setup into Camera Studio', async ({ page }) => {
  const errors = await loadScene90(page);
  const cams = await page.evaluate(() => window.__app.scene.cameras.map((c) => [c.setupId, c.focalLengthMm, !!c.note, !!c.inPoint, !!c.outPoint]));
  expect(cams.map((c) => c[0])).toEqual(['90A', '90B', '90C', '90D']);
  for (const c of cams) expect(c.slice(2)).toEqual([true, true, true]);
  const t = await impactTime(page);
  await page.evaluate((x) => window.__app.seek(x), t + 0.2);
  await clickControl(page, '#tab-studio');
  await expect(page.locator('.mon .mon-live')).toHaveText(['● IN', '● IN', 'out', '● IN']);
  await clickControl(page, '#tab-stage');
  // viewfinder: drag fallback, lens, move pad, save (adds a fifth saved setup; monitors keep showing four)
  await page.evaluate(() => window.__app.studio.selectCamera('camera_04'));
  await clickControl(page, '#btn-viewfinder');
  await expect(page.locator('#vf')).toBeVisible();
  const p0 = await page.evaluate(() => window.__app.viewfinder.pose());
  await clickControl(page, '#vf-lenses button:has-text("50")');
  const box = await page.locator('#vf-view').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 80, box.y + box.height / 2, { steps: 4 }); await page.mouse.up();
  await page.locator('.pad-fwd').dispatchEvent('pointerdown'); await page.waitForTimeout(400); await page.locator('.pad-fwd').dispatchEvent('pointerup');
  const p1 = await page.evaluate(() => window.__app.viewfinder.pose());
  expect(p1.focalLengthMm).toBe(50);
  expect(p1.rotation[1]).not.toBeCloseTo(p0.rotation[1], 2);
  expect(p1.position).not.toEqual(p0.position);
  await clickControl(page, '#vf-save');
  await clickControl(page, '#vf-close');
  const saved = await page.evaluate(() => window.__app.scene.cameras.find((c) => c.setupId === 'VF1'));
  expect(await page.evaluate(() => window.__app.scene.cameras.length)).toBe(5);
  expect(saved.setupId).toBe('VF1');
  expect(saved.focalLengthMm).toBe(50);
  await clickControl(page, '#tab-studio');
  await expect(page.locator('.mon')).toHaveCount(4);
  await expect(page.locator('.cam-tab').last()).toContainText('VF1');
  expect(errors).toEqual([]);
});
