import { test, expect } from '@playwright/test';
import { openApp, snapshot, clickControl, revealControl } from './helpers.js';

test('Demo B: one marker, two different reactions that follow the source', async ({ page }) => {
  const errors = await openApp(page, { demo: 'group' });
  const info = await page.evaluate(() => {
    const s = window.__app.schedule;
    const impact = s.events.find((e) => e.kind === 'marker' && e.actorId === 'lena');
    const rx = s.segments.filter((x) => x.kind === 'reaction');
    return { impact: impact.time, rx: rx.map((x) => ({ id: x.id, actor: x.actorId, type: x.type, clip: x.clip, start: x.start, cause: x.cause })) };
  });
  const tomBody = info.rx.find((r) => r.actor === 'tom' && r.type === 'playAnimation');
  const maraBody = info.rx.find((r) => r.actor === 'mara' && r.type === 'playAnimation');
  expect(tomBody.clip).not.toBe(maraBody.clip); // two different reactions
  expect(tomBody.start).toBeCloseTo(info.impact, 3);
  await expect(page.locator('#tl-links path')).not.toHaveCount(0);

  // Move the source action by +1 s: every reaction moves with it.
  await page.evaluate(() => window.__app.edit((s) => { s.actions.find((a) => a.id === 'lena_strike').start += 1; }));
  const moved = await page.evaluate(() => window.__app.schedule.segments.filter((x) => x.kind === 'reaction').map((x) => ({ id: x.id, start: x.start })));
  for (const r of info.rx) expect(moved.find((m) => m.id === r.id).start).toBeCloseTo(r.start + 1, 3);

  // Retime the marker: reactions follow the marker, not a hard-coded time.
  await page.evaluate(() => window.__app.edit((s) => { s.actions.find((a) => a.id === 'lena_strike').speed = 0.5; }));
  const slow = await page.evaluate(() => ({
    impact: window.__app.schedule.events.find((e) => e.kind === 'marker' && e.actorId === 'lena').time,
    tom: window.__app.schedule.segments.find((x) => x.kind === 'reaction' && x.actorId === 'tom' && x.type === 'playAnimation').start,
  }));
  expect(slow.tom).toBeCloseTo(slow.impact, 3);
  expect(errors).toEqual([]);
});

test('seeking directly reconstructs the same state as playing through', async ({ page }) => {
  const errors = await openApp(page, { demo: 'group' });
  const target = await page.evaluate(() => {
    const s = window.__app.schedule;
    const rx = s.segments.find((x) => x.kind === 'reaction' && x.actorId === 'tom' && x.type === 'playAnimation');
    return Math.round((rx.start + 0.3) * 100) / 100;
  });
  // play through until just past target, then pause and seek exactly to target
  await page.evaluate(() => { window.__app.seek(0); window.__app.play(); });
  await page.waitForFunction((t) => window.__app.time >= t, target, { timeout: 30_000 });
  await page.evaluate((t) => { window.__app.pause(); window.__app.seek(t); }, target);
  const viaPlay = await snapshot(page);
  // scrub somewhere far away, then jump straight back
  await page.evaluate(() => window.__app.seek(9));
  await page.evaluate(() => window.__app.seek(0.1));
  await page.evaluate((t) => window.__app.seek(t), target);
  const viaSeek = await snapshot(page);
  expect(viaSeek).toEqual(viaPlay);
  expect(viaSeek.tom.segment).toMatch(/^rx:/);
  expect(viaSeek.mara.lookAt).toBe('lena');

  // the ruler is a real scrubber
  const ruler = page.locator('#tl-ruler');
  await revealControl(page, '#tl-ruler');
  const box = await ruler.boundingBox();
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height / 2);
  expect(await page.evaluate(() => window.__app.time)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('manual rule via inspector creates a derived reaction', async ({ page }) => {
  const errors = await openApp(page, { demo: 'director' });
  expect(await page.evaluate(() => window.__app.scene.rules.length)).toBe(0);
  await page.selectOption('#actor-select', 'tom');
  await revealControl(page, 'details.add summary');
  await page.locator('details.add summary').click();
  await page.selectOption('#nr-src', 'lena_strike');
  await page.selectOption('#nr-ev', 'impact');
  await page.selectOption('#nr-type', 'playAnimation');
  await page.selectOption('#nr-anim', 'Hit_Knockback');
  await page.getByRole('button', { name: 'Add rule' }).click();
  await expect(page.locator('.seg.reaction')).toHaveCount(1);
  const rule = await page.evaluate(() => window.__app.scene.rules[0]);
  expect(rule).toMatchObject({ targetActorId: 'tom', source: 'manual', reaction: { type: 'playAnimation', animation: 'Hit_Knockback' } });
  await clickControl(page, '#btn-undo');
  expect(await page.evaluate(() => window.__app.scene.rules.length)).toBe(0);
  expect(errors).toEqual([]);
});

test('play-through and direct seek give identical bone poses', async ({ page }) => {
  const errors = await openApp(page, { demo: 'group' });
  await page.waitForTimeout(1500); // the paused scene lets the gallery preview run freely
  await page.evaluate(() => window.__app.play());
  await page.waitForFunction(() => window.__app.time >= 2.4, null, { timeout: 30_000 });
  const delta = await page.evaluate(() => new Promise((resolve) => {
    const app = window.__app;
    const pose = () => {
      const out = [];
      for (const v of app.views.values()) v.model.traverse((o) => { if (o.isBone) out.push(...o.quaternion.toArray()); });
      return out;
    };
    let done = false;
    app.on('frame', () => {
      if (done) return;
      done = true;
      app.pause();
      const played = pose();
      app.seek(app.time);
      const seeked = pose();
      resolve(Math.max(...played.map((q, i) => Math.abs(q - seeked[i]))));
    });
  }));
  expect(delta).toBeLessThan(1e-4);
  expect(errors).toEqual([]);
});

test('overlapping freezes pause the base clock only once', async ({ page }) => {
  const errors = await openApp(page, { demo: 'group' });
  const r = await page.evaluate(() => {
    const app = window.__app;
    app.edit((s) => {
      s.rules = [1000, 2000].map((ms, i) => ({
        id: `fz${i}`, trigger: { actorId: 'lena', actionId: 'lena_strike', event: 'impact' },
        targetActorId: 'tom', reaction: { type: 'freeze', durationMs: ms },
      }));
    });
    const fz = app.schedule.segments.filter((x) => x.type === 'freeze');
    const at = (t) => { app.seek(t); return app.runtime('tom').clock; };
    const t0 = fz[0].start;
    return { start: at(t0), end: at(t0 + 3), rate: at(t0) / t0, n: fz.length };
  });
  expect(r.n).toBe(2);
  // 3 s later with a 2 s freeze union: the base clock advanced by 1 s of playback
  expect(r.end - r.start).toBeCloseTo(r.rate, 6);
  expect(errors).toEqual([]);
});
