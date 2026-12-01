import { test, expect } from '@playwright/test';
import { openApp, clickControl } from './helpers.js';

// v7 Smart Props: inspector, contextual proposals, ownership at secured, beam from the pointer tip.
async function loadScene90(page) {
  const errors = await openApp(page);
  await clickControl(page, '#btn-scene90');
  await expect.poll(() => page.evaluate(() => window.__app.scene.actors.length)).toBe(10);
  return errors;
}
const at = (page, t) => page.evaluate((t) => new Promise((r) => { const app = window.__app; app.pause(); app.seek(t); requestAnimationFrame(() => requestAnimationFrame(() => r())); }), t);

test('A–C: pointer pickup owns at secured, beam starts at the tip, phones stay on the table before contact', async ({ page }) => {
  const errors = await loadScene90(page);
  const ev = await page.evaluate(() => Object.fromEntries(window.__app.schedule.events.filter((e) => /falk_take_laser@|falk_point_map@|police_reach_phone@/.test(e.id)).map((e) => [e.id, e.time])));
  await at(page, (ev['falk_take_laser@contact'] + ev['falk_take_laser@secured']) / 2);
  expect(await page.evaluate(() => window.__app.sceneState.props.laser_pointer.owner)).toBeNull();
  await at(page, ev['falk_take_laser@secured'] + 0.05);
  expect(await page.evaluate(() => window.__app.sceneState.props.laser_pointer.owner)).toBe('falk');
  await at(page, ev['falk_point_map@on_target'] + 0.5);
  const beam = await page.evaluate(() => { const v = window.__app.propsView; const a = v.beam.geometry.attributes.position.array; const m = v.meshes.get('laser_pointer').position;
    return { visible: v.beam.visible, d: Math.hypot(a[0] - m.x, a[1] - m.y, a[2] - m.z) }; });
  expect(beam.visible).toBe(true); expect(beam.d).toBeGreaterThan(0.05); expect(beam.d).toBeLessThan(0.1);
  await at(page, ev['police_reach_phone@start'] + 0.1);
  const ph = await page.evaluate(() => { const app = window.__app; const m = app.propsView.meshes.get('phone_police').position; const p = app.scene.props.find((x) => x.id === 'phone_police').position; return Math.hypot(m.x - p[0], m.y - p[1], m.z - p[2]); });
  expect(ph).toBeLessThan(1e-3);
  expect(errors).toEqual([]);
});

test('Prop inspector offers only supported actions and proposes a put-down through the Director', async ({ page }) => {
  const errors = await loadScene90(page);
  await page.evaluate(() => { window.__app.selectPiece('laptop'); });
  await expect(page.locator('#piece-panel')).toContainText('typeLaptop');
  await expect(page.locator('#prop-pickUp')).toHaveCount(0);
  const sec = await page.evaluate(() => window.__app.schedule.events.find((e) => e.id === 'falk_take_laser@secured').time);
  await at(page, sec + 1);
  await page.evaluate(() => { window.__app.selectPiece(null); window.__app.selectPiece('laser_pointer'); });
  await expect(page.locator('#piece-panel')).toContainText('held by Falk');
  await clickControl(page, '#prop-putDown');
  await expect(page.locator('#ai-proposal h3')).toContainText('valid');
  await clickControl(page, '#ai-apply');
  const owner = await page.evaluate(() => { const app = window.__app; const e = app.schedule.events.find((x) => x.id.endsWith('_putDown@released') && x.actorId === 'falk');
    return e ? (app.seek(e.time + 0.05), app.sceneState?.props?.laser_pointer?.owner ?? 'n/a') : 'missing'; });
  expect(owner === null || owner === 'n/a').toBe(true);
  expect(errors).toEqual([]);
});
