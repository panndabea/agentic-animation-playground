import { test, expect } from '@playwright/test';
import { openApp, clickControl, revealControl } from './helpers.js';

test('gallery lists the real clips from the loaded GLBs and plays them', async ({ page }) => {
  const errors = await openApp(page, { demo: 'gallery' });
  const clips = await page.evaluate(() => window.__app.lib.clips.map((c) => c.name));
  expect(clips.length).toBe(85); // 84 motions + A_TPose, from UAL1 + UAL2 Standard
  expect(new Set(clips).size).toBe(clips.length);
  for (const name of ['Idle_Loop', 'Punch_Cross', 'Hit_Chest', 'Sword_Attack', 'Dance_Loop']) expect(clips).toContain(name);
  await expect(page.locator('#clip-count')).toContainText('84');
  await expect(page.locator('#clip-list .clip-item')).toHaveCount(85);

  await revealControl(page, '#clip-search'); await page.fill('#clip-search', 'sword');
  const shown = await page.locator('#clip-list .clip-item').evaluateAll((els) => els.map((e) => e.dataset.clip));
  expect(shown.length).toBeGreaterThan(0);
  for (const n of shown) expect(n.toLowerCase()).toContain('sword');

  await page.locator('#clip-list .clip-item[data-clip="Sword_Attack"]').click();
  await expect(page.locator('#cp-clip')).toContainText('Sword_Attack');
  const actorId = await page.evaluate(() => window.__app.selectedId);
  expect(await page.evaluate((id) => window.__app.actor(id).currentAnimation, actorId)).toBe('Sword_Attack');

  await page.locator('#cp-speed').fill('0.5');
  await expect(page.locator('#cp-speed-out')).toContainText('0.50');
  await page.locator('#cp-loop').setChecked(false);
  expect(await page.evaluate((id) => window.__app.actor(id).loop, actorId)).toBe(false);

  await clickControl(page, '#btn-skeleton');
  await expect(page.locator('#btn-skeleton')).toHaveAttribute('aria-pressed', 'true');
  await clickControl(page, '#btn-camera');
  expect(errors).toEqual([]);
});

test('switching clips in the gallery cross-fades instead of snapping', async ({ page }) => {
  const errors = await openApp(page);
  const samples = await page.evaluate(() => new Promise((resolve) => {
    const app = window.__app;
    const v = app.views.get(app.selectedId);
    const out = [];
    let done = false;
    app.on('frame', () => {
      if (done) return;
      const s = v.mixer._actions.filter((x) => x.isRunning()).map((x) => [x.getClip().name, x.getEffectiveWeight()]);
      out.push(s);
      if ((s.length === 1 && out.length > 1) || out.length > 120) { done = true; resolve(out); }
    });
    // click in the same task as the frame hook, so slow CI frames cannot skip past the fade
    document.querySelector('#clip-list .clip-item[data-clip="Punch_Cross"]').click();
  }));
  const blended = samples.filter((s) => s.length === 2 && s.some(([n]) => n === 'Punch_Cross'));
  expect(blended.length).toBeGreaterThan(0);
  const [last] = samples.at(-1);
  expect(samples.at(-1)).toHaveLength(1);
  expect(last[0]).toBe('Punch_Cross');
  expect(last[1]).toBeCloseTo(1, 2); // the fade can end a float step below 1
  expect(errors).toEqual([]);
});

test('changing speed keeps the current base frame', async ({ page }) => {
  const errors = await openApp(page);
  const r = await page.evaluate(async () => {
    const app = window.__app;
    const id = app.selectedId;
    app.seek(2);
    app.runtime(id).paused = true;
    const frames = () => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
    const out = [];
    for (const playing of [false, true]) { // also while the scene runs and only the clip is paused
      if (playing) app.play();
      await frames();
      const before = app.baseLocalTime(id);
      app.edit((s) => { const a = s.actors.find((x) => x.id === id); a.speed = a.speed === 2 ? 0.25 : 2; });
      await frames();
      out.push([before, app.baseLocalTime(id)]);
    }
    app.pause();
    return out;
  });
  for (const [before, after] of r) expect(after).toBeCloseTo(before, 6);
  expect(errors).toEqual([]);
});
