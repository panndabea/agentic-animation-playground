import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { openApp, clickControl } from './helpers.js';

// v10 Shot Planning on Scene 90 (tests A, C, D, G, H, I, J, K, L of the addendum).
const IMPACT = 'lackner.table_slam.impact';
async function loadScene90(page) {
  const errors = await openApp(page);
  await clickControl(page, '#btn-scene90');
  await expect.poll(() => page.evaluate(() => window.__app.scene.actors.length)).toBe(10);
  return errors;
}
const dl = async (page, sel) => { const [d] = await Promise.all([page.waitForEvent('download'), clickControl(page, sel)]); return { name: d.suggestedFilename(), path: await d.path() }; };

test('A/C/G/L: master shot from a camera, event-anchored range, three real frames, survives reload', async ({ page }) => {
  const errors = await loadScene90(page);
  await clickControl(page, '#tab-shots');
  await page.evaluate(() => window.__app.shotsUi.create({ cameraSetupId: window.__app.scene.cameras[0].id, name: 'Master Wide', shotType: 'Master' }));
  await expect(page.locator('#shot-table tbody tr')).toHaveCount(1);
  const ins = page.locator('#shot-inspector');
  for (const which of ['start', 'end']) {
    await ins.locator(`.shot-bound[data-bound="${which}"] .b-type`).selectOption('event');
    await ins.locator(`.shot-bound[data-bound="${which}"] .b-event`).selectOption(IMPACT);
  }
  await ins.locator('.shot-bound[data-bound="start"] .b-offset').fill('-2'); await ins.locator('.shot-bound[data-bound="start"] .b-offset').dispatchEvent('change');
  await page.locator('#shot-inspector .shot-bound[data-bound="end"] .b-offset').fill('2'); await page.locator('#shot-inspector .shot-bound[data-bound="end"] .b-offset').dispatchEvent('change');
  const impact = await page.evaluate((n) => window.__app.schedule.events.find((e) => e.name === n).time, IMPACT);
  await expect(page.locator('#shot-range')).toContainText(`${(impact - 2).toFixed(2)} s → ${(impact + 2).toFixed(2)} s · 4.00 s`);
  for (const k of ['start', 'middle', 'end']) { await clickControl(page, `#shot-inspector .cap-btn[data-kind="${k}"]`); await expect(page.locator('#shot-inspector .sb-panel')).toHaveCount(['start', 'middle', 'end'].indexOf(k) + 1); }
  // real renders: non-trivial, differing images
  const sizes = await page.evaluate(async () => Promise.all(window.__app.shotsUi.list()[0].frames.map((f) => [f.width, f.height, f.time])));
  expect(sizes[0][0]).toBeGreaterThan(600); expect(new Set(sizes.map((s) => s[2])).size).toBe(3);
  await expect(page.locator('#shot-inspector .sb-panel img').first()).toHaveJSProperty('complete', true);
  const w = await page.locator('#shot-inspector .sb-panel img').first().evaluate((i) => i.naturalWidth); expect(w).toBeGreaterThan(600);
  await expect(page.locator('#tl-ruler .shot-range')).toHaveCount(1);
  await page.reload();
  await expect.poll(() => page.evaluate(() => window.__app?.shotsUi?.list().length)).toBe(1);
  await clickControl(page, '#tab-shots'); await clickControl(page, '#shot-table tbody tr td.mono');
  await expect(page.locator('#shot-inspector .sb-panel')).toHaveCount(3);
  await expect.poll(() => page.locator('#shot-inspector .sb-panel img').first().evaluate((i) => i.naturalWidth)).toBeGreaterThan(600);
  await expect(page.locator('#shot-inspector .sb-panel.outdated')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('D/H: in Take B the impact moves later — anchored shot follows, absolute stays, frame marked outdated', async ({ page }) => {
  const errors = await loadScene90(page);
  await clickControl(page, '#tab-takes'); await clickControl(page, '#take-new');
  const ids = await page.evaluate((n) => {
    const app = window.__app; const cam = app.scene.cameras[0].id;
    const a = app.shotsUi.create({ cameraSetupId: cam, name: 'Impact', start: { type: 'event', event: n, offset: -1 }, end: { type: 'event', event: n, offset: 1 } });
    const b = app.shotsUi.create({ cameraSetupId: cam, name: 'Fixed', start: { type: 'time', t: 10 }, end: { type: 'time', t: 12 } });
    return [a.id, b.id];
  }, IMPACT);
  await page.locator(`#shot-table tr[data-shot="${ids[0]}"] td.mono`).first().click();
  await clickControl(page, '#shot-inspector .cap-btn[data-kind="start"]');
  await expect(page.locator('#shot-inspector .sb-panel')).toHaveCount(1);
  const before = await page.locator('#shot-range').textContent();
  await page.evaluate(() => window.__app.edit((s) => { s.actions.find((a) => a.id === 'lackner_table_slam').phases = [{ id: 'raise', duration: 2.6 }]; }));
  await clickControl(page, '#tab-shots'); if (await page.locator('#shots-drawer').isHidden()) await clickControl(page, '#tab-shots');
  await page.locator(`#shot-table tr[data-shot="${ids[0]}"] td.mono`).first().click();
  const after = await page.locator('#shot-range').textContent();
  expect(parseFloat(after) - parseFloat(before)).toBeCloseTo(2, 1);
  await expect(page.locator('#shot-inspector .sb-panel.outdated')).toHaveCount(1);
  await expect(page.locator('#shot-inspector .sb-panel')).toContainText('captured from an earlier scene state');
  const fixed = await page.evaluate((id) => window.__app.shotsUi.list().find((s) => s.id === id).start, ids[1]); expect(fixed).toEqual({ type: 'time', t: 10 });
  // Take A is untouched by the shot and by the edit
  expect(await page.evaluate(() => window.__app.takes().find((t) => t.id === 'take_a').operations.length)).toBe(0);
  expect(errors).toEqual([]);
});

test('I/J/K: CSV, storyboard PDF, shot-list PDF and production package open and are consistent', async ({ page }) => {
  const errors = await loadScene90(page);
  await clickControl(page, '#tab-shots');
  await page.evaluate(() => { const app = window.__app; app.shotsUi.create({ cameraSetupId: app.scene.cameras[0].id, name: '=Lackner, "close"', shotType: 'CU', subjectIds: ['lackner'] }); });
  await clickControl(page, '#shot-inspector .cap-btn[data-kind="middle"]');
  await expect(page.locator('#shot-inspector .sb-panel')).toHaveCount(1);
  await clickControl(page, '#shots-tabs [data-view="export"]');
  const csv = await dl(page, '#export-csv'); const text = await readFile(csv.path, 'utf8');
  expect(text.startsWith('\ufeffScene,Shot Number,Shot Name')).toBe(true); expect(text).toContain(`"'=Lackner, ""close"""`);
  const sb = await dl(page, '#export-sb-pdf'); expect(sb.name).toMatch(/storyboard\.pdf$/);
  if (process.env.KEEP_EXPORTS) await (await import('node:fs/promises')).copyFile(sb.path, '/home/ubuntu/notes/storyboard.pdf');
  expect(execFileSync('pdfinfo', [sb.path]).toString()).toMatch(/Pages:\s+1/);
  expect(execFileSync('pdftotext', [sb.path, '-']).toString()).toContain('Storyboard');
  expect(execFileSync('pdfimages', ['-list', sb.path]).toString()).toMatch(/jpeg/);
  const sl = await dl(page, '#export-list-pdf'); expect(execFileSync('pdftotext', [sl.path, '-']).toString()).toContain('Shot list');
  const z = await dl(page, '#export-zip');
  const list = execFileSync('unzip', ['-l', z.path]).toString();
  for (const f of ['shot-list.csv', 'shots.json', 'storyboard.pdf', 'shot-list.pdf', 'manifest.json', 'README.txt']) expect(list).toContain(f);
  expect(list).toMatch(/storyboard\/.*\.jpg/);
  const manifest = JSON.parse(execFileSync('unzip', ['-p', z.path, 'manifest.json']).toString());
  for (const f of manifest.shots[0].frames) expect(list).toContain(f);
  const all = execFileSync('unzip', ['-p', z.path]).toString('latin1');
  expect(all).not.toMatch(/apiKey|nebius_key|Bearer /i);
  expect(errors).toEqual([]);
});
