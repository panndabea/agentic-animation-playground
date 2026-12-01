import { test, expect } from '@playwright/test';
import { openApp, clickControl, revealControl } from './helpers.js';

const errorsOf = (page) => {
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  return errs;
};
const frames = (page, n = 3) => page.evaluate((k) => new Promise((res) => {
  let i = 0; const app = window.__app;
  app.on('frame', () => { if (++i === k) res(); });
}), n);
const monitorShots = async (page) => {
  const out = [];
  for (const el of await page.locator('.mon:not(.empty) .mon-frame').all()) out.push(await el.screenshot());
  return out;
};

test('Demo B: Stage/Studio tabs share one scene and one clock; four monitors render', async ({ page }) => {
  const errs = errorsOf(page);
  await openApp(page, { demo: 'group' });
  await expect(page.locator('#tab-stage')).toHaveAttribute('aria-selected', 'true');
  await page.evaluate(() => window.__app.seek(1.3));
  await clickControl(page, '#tab-studio');
  await clickControl(page, '#st-focus-layout'); // Exercise the optional four-monitor layout.
  await expect(page.locator('#studio')).toBeVisible();
  await expect(page.locator('.mon:not(.empty)')).toHaveCount(4);
  await frames(page);
  const st = await page.evaluate(() => ({ t: window.__app.time, views: window.__app.studio.views(), cams: window.__app.scene.cameras.length }));
  expect(st.t).toBeCloseTo(1.3, 5);
  expect(st.cams).toBe(4);
  expect(st.views).toHaveLength(4);
  for (const v of st.views) expect(v.w / v.h).toBeCloseTo(1.5, 1);
  await expect(page.locator('.mon-tc').first()).toHaveText('t 1.30 s');
  await expect(page.locator('.mon').first()).toContainText('CAM 1');
  await expect(page.locator('.mon').first()).toContainText('24 mm');
  await clickControl(page, '#tab-stage');
  expect(await page.evaluate(() => window.__app.time)).toBeCloseTo(1.3, 5);
  expect(errs).toEqual([]);
});

test('one evaluation per frame, then one render per enabled camera; cues fire once', async ({ page }) => {
  await openApp(page, { demo: 'group' });
  await clickControl(page, '#tab-studio');
  await clickControl(page, '#st-focus-layout'); // Exercise the optional four-monitor layout.
  const counts = await page.evaluate(() => new Promise((res) => {
    const app = window.__app; const r = app.stage.renderer;
    let renders = 0; let evals = 0; const per = [];
    const orig = r.render.bind(r); r.render = (...a) => { renders++; return orig(...a); };
    for (const v of app.views.values()) { const o = v.evaluate.bind(v); v.evaluate = (...a) => { evals++; return o(...a); }; }
    let n = 0;
    app.on('frame', () => { per.push([evals, renders]); evals = 0; renders = 0; if (++n === 6) res({ per: per.slice(1), actors: app.scene.actors.length }); });
  }));
  for (const [e, r] of counts.per) { expect(e).toBe(counts.actors); expect(r).toBe(4); }

  const run = (mode) => page.evaluate((m) => new Promise((res) => {
    const app = window.__app;
    app.studio.setMode(m);
    const fired = [];
    app.on('cues', (evs) => { if (app._count) fired.push(...evs.map((e) => `${e.id}@${e.time}`)); });
    app.seek(0); app._count = true; app.play();
    const t = setInterval(() => { if (!app.playing) { clearInterval(t); app._count = false; res(fired); } }, 50);
  }), mode);
  const studio = await run('studio');
  expect(studio.length).toBeGreaterThan(0);
  expect(new Set(studio).size).toBe(studio.length);
  expect(await run('stage')).toEqual(studio);
});

test('create from current view, max four, inspector edits and lens maths', async ({ page }) => {
  await openApp(page, { demo: 'gallery' });
  await clickControl(page, '#tab-cameras');
  await expect(page.locator('#camera-inspector')).toBeVisible();
  await clickControl(page, '#cam-from-view');
  const cam = await page.evaluate(() => ({ data: window.__app.scene.cameras[0], view: window.__app.studio.viewCamera() }));
  expect(cam.data.position).toEqual(cam.view.position);
  expect(cam.data.focalLengthMm).toBeCloseTo(33, 0);
  await page.locator('#cam-camera-inspector, #camera-inspector').getByRole('button', { name: '50 mm' }).click();
  await expect(page.locator('#cam-fov')).toHaveText('39.6° H × 27.0° V');
  expect(await page.evaluate(() => window.__app.studio.rig.camera('camera_01').fov)).toBeCloseTo(26.99, 2);
  await revealControl(page, '#cam-py'); await page.fill('#cam-py', '2.25'); await page.press('#cam-py', 'Enter');
  await revealControl(page, '#cam-ryaw'); await page.fill('#cam-ryaw', '30'); await page.press('#cam-ryaw', 'Enter');
  await revealControl(page, '#cam-name'); await page.fill('#cam-name', 'Hero'); await page.press('#cam-name', 'Enter');
  const c = await page.evaluate(() => window.__app.scene.cameras[0]);
  expect(c.position[1]).toBe(2.25);
  expect(c.rotation[1]).toBeCloseTo(Math.PI / 6, 3);
  expect(c.name).toBe('Hero');
  for (let i = 0; i < 3; i++) await clickControl(page, '#cam-from-view');
  await expect(page.locator('#cam-from-view')).toBeEnabled(); // saved setups are no longer capped at the four monitors
  expect(await page.evaluate(() => window.__app.scene.cameras.length)).toBe(4);
  await page.locator('#camera-inspector').getByRole('button', { name: /^Remove/ }).click();
  await expect(page.locator('#cam-from-view')).toBeEnabled();
  // Stage gizmos: frustum for the selected camera, Move tool attaches the transform gizmo
  await page.evaluate(() => window.__app.studio.selectCamera('camera_01'));
  await clickControl(page, '#btn-gizmos'); // Camera helpers are opt-in in the clean stage.
  expect(await page.evaluate(() => window.__app.studio.rig.frustum.visible)).toBe(true);
  await clickControl(page, '#btn-cam-move');
  await expect(page.locator('#btn-cam-move')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#pip')).toBeVisible();
  // the PiP image is drawn on the canvas below, so the panel itself must be see-through
  expect(await page.locator('#pip').evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el.querySelector('.pip-view')).backgroundColor])).toEqual(['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)']);
  await clickControl(page, '#btn-gizmos');
  expect(await page.evaluate(() => window.__app.studio.rig.root.visible)).toBe(false);
});

test('scrubbing updates every monitor; maximize and back', async ({ page }) => {
  await openApp(page, { demo: 'group' });
  await clickControl(page, '#tab-studio');
  await clickControl(page, '#st-focus-layout'); // Exercise the optional four-monitor layout.
  await page.evaluate(() => window.__app.seek(0.2));
  await frames(page);
  const a = await monitorShots(page);
  await page.evaluate(() => window.__app.seek(2.4));
  await frames(page);
  const b = await monitorShots(page);
  expect(a).toHaveLength(4);
  a.forEach((buf, i) => expect(buf.equals(b[i]), `monitor ${i + 1} changed`).toBe(false));
  await page.locator('.mon').nth(2).getByRole('button', { name: /Maximize/ }).click();
  await expect(page.locator('.mon:visible')).toHaveCount(1);
  await expect(page.locator('.mon:visible .mon-tc')).toHaveText('t 2.40 s'); // paused: rebuilt cells still get the timecode
  await frames(page);
  const v = await page.evaluate(() => window.__app.studio.views());
  expect(v).toHaveLength(1);
  expect(v[0].id).toBe('camera_03');
  await page.getByRole('button', { name: 'Back to 2×2 layout' }).click();
  await expect(page.locator('.mon:not(.empty):visible')).toHaveCount(4);
  await page.locator('.mon').nth(1).locator('.mon-lens').selectOption('85');
  expect(await page.evaluate(() => window.__app.scene.cameras[1].focalLengthMm)).toBe(85);
});

test('PNG capture: per monitor, capture all, contact sheet; gizmos never in the image', async ({ page }) => {
  await openApp(page, { demo: 'group' });
  await page.evaluate(() => { window.__app.seek(1.5); window.__app.studio.selectCamera('camera_02'); });
  await clickControl(page, '#tab-studio');
  await clickControl(page, '#st-focus-layout'); // Exercise the optional four-monitor layout.
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('.mon').first().getByRole('button', { name: /Capture frame/ }).click()]);
  expect(dl.suggestedFilename()).toBe('take-a_cam1_master-wide_t1.50s.png');
  const png = await (await dl.createReadStream()).toArray();
  expect(Buffer.concat(png).subarray(1, 4).toString()).toBe('PNG');
  const names = [];
  page.on('download', (d) => names.push(d.suggestedFilename()));
  await clickControl(page, '#st-capture-all');
  await expect.poll(() => names.length, { timeout: 60_000 }).toBe(4);
  expect(names[3]).toMatch(/^take-a_cam4_close-up-mara_t1\.50s\.png$/);
  await clickControl(page, '#st-contact');
  await expect.poll(() => names.length).toBe(5);
  expect(names[4]).toBe('contact-sheet_t1.50s.png');
  const same = await page.evaluate(() => {
    const s = window.__app.studio;
    const on = s.captureCanvas('camera_02', [300, 200]).toDataURL();
    s.rig.setVisible(false);
    const off = s.captureCanvas('camera_02', [300, 200]).toDataURL();
    s.rig.setVisible(true);
    return on === off;
  });
  expect(same).toBe(true);
});

test('cameras survive export → import and autosave; invalid camera data is rejected', async ({ page }) => {
  await openApp(page, { demo: 'group' });
  await page.evaluate(() => window.__app.edit((s) => { s.cameras[0].focalLengthMm = 18; s.cameras[0].name = 'Wide 18'; }));
  const [dl] = await Promise.all([page.waitForEvent('download'), clickControl(page, '#btn-export')]);
  const json = JSON.parse(Buffer.concat(await (await dl.createReadStream()).toArray()).toString()).scene;
  expect(json.cameras).toHaveLength(4);
  expect(json.cameras[0]).toMatchObject({ name: 'Wide 18', focalLengthMm: 18, sensorWidthMm: 36, sensorHeightMm: 24 });
  json.cameras.push({ id: 'cam_bad', focalLengthMm: 'wide' }, { id: 'cam_5' });
  await revealControl(page, '#demo-select'); await page.selectOption('#demo-select', 'gallery');
  await page.setInputFiles('#file-import', { name: 'scene.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(json)) });
  await expect.poll(() => page.evaluate(() => window.__app.scene.cameras.length)).toBe(6); // bad values fall back to defaults
  expect(await page.evaluate(() => window.__app.scene.cameras[0].name)).toBe('Wide 18');
  await page.waitForTimeout(500);
  await page.reload();
  await page.waitForSelector('body[data-ready="true"]');
  expect(await page.evaluate(() => window.__app.scene.cameras.map((c) => c.focalLengthMm))).toEqual([18, 50, 50, 85, 35, 35]);
});

test('AI Director camera ops are validated, previewed, then applied', async ({ page }) => {
  await openApp(page, { demo: 'group' });
  await clickControl(page, '#btn-director');
  await page.fill('#ai-json', JSON.stringify({ cameras: [{ op: 'update', id: 'camera_01', focalLengthMm: 'wide' }, { op: 'add', preset: 'reaction', actorId: 'tom' }] }));
  await page.getByRole('button', { name: 'Validate & preview' }).click();
  await expect(page.locator('#ai-proposal')).toContainText('rejected');
  await expect(page.locator('#ai-apply')).toBeDisabled();

  await page.fill('#ai-json', JSON.stringify({ cameras: [
    { op: 'update', id: 'camera_01', focalLengthMm: 35 },
    { op: 'remove', id: 'camera_04' },
    { op: 'add', preset: 'reaction', actorId: 'tom' },
  ] }));
  await page.getByRole('button', { name: 'Validate & preview' }).click();
  await expect(page.locator('#ai-proposal')).toContainText('valid');
  expect(await page.evaluate(() => window.__app.scene.cameras[0].focalLengthMm)).toBe(24);
  await clickControl(page, '#ai-apply');
  const cams = await page.evaluate(() => window.__app.scene.cameras.map((c) => [c.id, c.focalLengthMm, c.name]));
  expect(cams).toHaveLength(4);
  expect(cams[0].slice(0, 2)).toEqual(['camera_01', 35]);
  expect(cams[3][1]).toBe(50); // the close-up on Mara (85 mm) was replaced by the reaction shot (50 mm), reusing the free id
  expect(cams[3][2]).toMatch(/Reaction.*Tom/i);
});
