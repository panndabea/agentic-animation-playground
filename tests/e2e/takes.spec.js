import { test, expect } from '@playwright/test';
import { openApp, clickControl } from './helpers.js';

// v8 Takes & Rehearsal Variations on Scene 90 (acceptance tests A–K).
async function loadScene90(page) {
  const errors = await openApp(page);
  await clickControl(page, '#btn-scene90');
  await expect.poll(() => page.evaluate(() => window.__app.scene.actors.length)).toBe(10);
  return errors;
}
const impact = (page) => page.evaluate(() => window.__app.schedule.events.find((e) => e.name === 'lackner.table_slam.impact').time);
const answer = (page, ...replies) => { const q = [...replies]; page.on('dialog', (d) => (d.type() === 'confirm' ? d.accept() : d.accept(q.length ? q.shift() : ''))); };
async function newTakeB(page) {
  await clickControl(page, '#tab-takes');
  await clickControl(page, '#take-new');
  await expect(page.locator('#take-indicator')).toHaveText('Scene 90 / Take B — Delayed Tension');
}
const SLAM = { summary: 'Lackner waits longer before the slam', note: { text: 'Take B: Lackner should wait longer before hitting the table.' }, patches: [{ actionId: 'lackner_table_slam', set: { phases: [{ id: 'raise', duration: 2.6 }] } }] };
async function direct(page, obj, { scope } = {}) {
  await page.evaluate((o) => window.__app.proposeDirection(o, 'json'), obj);
  if (scope) await page.check(`#ai-scope input[value="${scope}"]`);
  await clickControl(page, '#ai-apply');
  await page.evaluate(() => window.__app.pause());
}

test('A/B/H: Take B from Take A, delayed slam only in B, persistent after reload', async ({ page }) => {
  answer(page, 'Delayed Tension');
  const errors = await loadScene90(page);
  const t0 = await impact(page);
  const sA = await page.evaluate(() => JSON.stringify(window.__app.scene.actions));
  await newTakeB(page);
  expect(await page.evaluate(() => JSON.stringify(window.__app.scene.actions))).toBe(sA);
  await expect(page.locator('#ai-scope-label')).toHaveCount(0);
  await page.evaluate((o) => window.__app.proposeDirection(o, 'json'), SLAM);
  await expect(page.locator('#ai-scope-label')).toHaveText('Take B — Delayed Tension only');
  await clickControl(page, '#ai-apply');
  expect(await impact(page) - t0).toBeCloseTo(2, 5);
  await clickControl(page, '#take-list [data-take="take_a"] .take-activate');
  await expect(page.locator('#take-indicator')).toHaveText('Scene 90 / Take A — Original');
  expect(await impact(page)).toBeCloseTo(t0, 5);
  expect(await page.evaluate(() => JSON.stringify(window.__app.scene.actions))).toBe(sA);
  await clickControl(page, '#take-list [data-take="take_b"] .take-activate');
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  await expect(page.locator('#take-indicator')).toHaveText('Scene 90 / Take B — Delayed Tension');
  expect(await impact(page) - t0).toBeCloseTo(2, 5);
  const takes = await page.evaluate(() => window.__app.project.takes.list.map((t) => [t.id, t.name, t.operations.length, t.log.length]));
  expect(takes).toEqual([['take_a', 'Original', 0, 0], ['take_b', 'Delayed Tension', 1, 1]]);
  expect(errors).toEqual([]);
});

test('C/G: Falk\'s point target and a laser put-down only in Take B; props reconstruct when scrubbing back', async ({ page }) => {
  answer(page, 'Delayed Tension');
  const errors = await loadScene90(page);
  await newTakeB(page);
  await page.evaluate(() => window.__app.edit((s) => {
    s.actions.find((a) => a.id === 'falk_point_map').target = [5, 1.6, -3.6];
    s.actions.push({ id: 'falk_put_laser', actorId: 'falk', type: 'gesture', gesture: 'putDown', propId: 'laser_pointer', target: s.props.find((p) => p.id === 'laser_pointer').position, anchor: { lineId: 'l05a', edge: 'start', offsetMs: 0 } });
  }));
  const rel = await page.evaluate(() => window.__app.schedule.events.find((e) => e.id === 'falk_put_laser@released').time);
  const owner = (t) => page.evaluate((t) => { const app = window.__app; app.seek(t); return app.sceneState.props.laser_pointer.owner; }, t);
  expect(await owner(rel + 0.2)).toBeNull();
  expect(await owner(rel - 0.6)).toBe('falk');
  expect(await owner(rel + 0.2)).toBeNull();
  await clickControl(page, '#take-list [data-take="take_a"] .take-activate');
  expect(await owner(rel + 0.2)).toBe('falk');
  expect(await page.evaluate(() => window.__app.scene.actions.find((a) => a.id === 'falk_point_map').target)).toEqual([6.25, 1.75, -3.6]);
  expect(errors).toEqual([]);
});

test('D/E/F: compare view — event sync aligns both impacts, timecode sync shows both takes at one time', async ({ page }) => {
  answer(page, 'Delayed Tension');
  const errors = await loadScene90(page);
  await newTakeB(page);
  await direct(page, SLAM);
  await clickControl(page, '#take-compare');
  await expect(page.locator('#compare')).toBeVisible();
  await expect(page.locator('#cmp-event')).toHaveValue('lackner_table_slam@impact');
  await clickControl(page, '.cmp-ticks [data-rel="0"]');
  for (const h of await page.locator('.cmp-view').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))) expect(h).toBeGreaterThan(100);
  const caps = page.locator('.cmp-cap');
  await expect(caps.nth(0)).toContainText('Take A · scene time');
  const t = await page.evaluate(() => { const ev = window.__app.takesUi.evaluated; const a = ev('take_a').schedule.events.find((e) => e.id === 'lackner_table_slam@impact').time; const b = ev('take_b').schedule.events.find((e) => e.id === 'lackner_table_slam@impact').time; return { a, b }; });
  await expect(caps.nth(0)).toContainText(`scene time ${t.a.toFixed(2)} s`);
  await expect(caps.nth(1)).toContainText(`scene time ${t.b.toFixed(2)} s`);
  expect(t.b - t.a).toBeCloseTo(2, 5);
  await clickControl(page, '.cmp-ticks [data-rel="1"]');
  const frozen = await page.evaluate(() => {
    const app = window.__app; const ev = app.takesUi.evaluated; const out = {};
    for (const id of ['take_a', 'take_b']) { const e = ev(id); const ti = e.schedule.events.find((x) => x.id === 'lackner_table_slam@impact').time; const st = app.poseAt(e.scene, e.schedule, ti + 1); out[id] = Object.values(st.actors).filter((a) => a.frozenBy).length; }
    return out;
  });
  expect(frozen.take_a).toBeGreaterThan(0); expect(frozen.take_b).toBeGreaterThan(0);
  await expect(page.locator('#cmp-diff')).toContainText('note “Take B: Lackner should wait longer');
  await expect(page.locator('#cmp-diff')).toContainText('2.0 s later');
  await page.selectOption('#cmp-sync', 'timecode');
  await page.locator('#cmp-scrub').fill(String(t.a + 0.5));
  await expect(caps.nth(0)).toContainText(`scene time ${(t.a + 0.5).toFixed(2)} s`);
  await expect(caps.nth(1)).toContainText(`scene time ${(t.a + 0.5).toFixed(2)} s`);
  const iso = await page.evaluate((tt) => { const app = window.__app; const ev = app.takesUi.evaluated; const a = ev('take_a'); const b = ev('take_b');
    const x = JSON.stringify(app.poseAt(a.scene, a.schedule, tt).actors.lackner); app.poseAt(b.scene, b.schedule, tt); return x === JSON.stringify(app.poseAt(a.scene, a.schedule, tt).actors.lackner); }, t.a + 0.5);
  expect(iso).toBe(true);
  await page.selectOption('#cmp-sync', 'event');
  await page.evaluate(() => window.__app.compare.set({ eventId: 'missing@impact' }));
  await expect(page.locator('#cmp-missing')).toContainText('is missing in Take A and B');
  await clickControl(page, '#cmp-close');
  await expect(page.locator('#compare')).toBeHidden();
  expect(errors).toEqual([]);
});

test('I/J: deleting Take B keeps Take A; switching takes with Camera Studio open keeps four monitors in sync', async ({ page }) => {
  answer(page, 'Delayed Tension');
  const errors = await loadScene90(page);
  const t0 = await impact(page);
  await newTakeB(page);
  await direct(page, SLAM);
  await clickControl(page, '#tab-studio');
  await expect(page.locator('#monitors .mon:not(.empty)')).toHaveCount(4);
  await clickControl(page, '#take-indicator');
  await clickControl(page, '#take-list [data-take="take_a"] .take-activate');
  expect(await impact(page)).toBeCloseTo(t0, 5);
  await clickControl(page, '#tab-studio');
  await expect(page.locator('#monitors .mon:not(.empty)')).toHaveCount(4);
  const sameState = await page.evaluate(() => { const app = window.__app; app.seek(app.schedule.events.find((e) => e.name === 'lackner.table_slam.impact').time + 0.5); return Object.values(app.sceneState.actors).some((a) => a.frozenBy); });
  expect(sameState).toBe(true);
  await clickControl(page, '#take-indicator');
  await clickControl(page, '#take-list [data-take="take_b"] .take-delete');
  await expect(page.locator('#take-list .take-card')).toHaveCount(1);
  const st = await page.evaluate(() => ({ active: window.__app.project.takes.activeId, actors: window.__app.scene.actors.length, props: window.__app.scene.props.length }));
  expect(st).toEqual({ active: 'take_a', actors: 10, props: 10 });
  expect(errors).toEqual([]);
});

test('K: a director proposal for a new variation creates Take C with provenance; Undo stays within the take', async ({ page }) => {
  answer(page, 'Delayed Tension');
  const errors = await loadScene90(page);
  await newTakeB(page);
  const seg = 'rx:room_looks_at_lackner~rothier';
  const startOf = (id) => page.evaluate(([id, seg]) => { const ev = window.__app.takesUi.evaluated(id); return ev.schedule.segById.get(seg)?.start; }, [id, seg]);
  const bStart = await startOf('take_b');
  await page.evaluate(() => window.__app.proposeDirection({ summary: 'Rothier later', note: { text: 'Rothier reacts later in a new take.' }, newTake: { name: 'Late Rothier' },
    patches: [{ ruleId: 'room_looks_at_lackner', actorId: 'rothier', set: { delayMs: 700 } }] }, 'json'));
  await expect(page.locator('#ai-scope-label')).toHaveText('New take “Late Rothier” from Take B');
  await clickControl(page, '#ai-apply');
  await expect(page.locator('#take-indicator')).toHaveText('Scene 90 / Take C — Late Rothier');
  const c = await page.evaluate(() => { const t = window.__app.take(); return { id: t.id, from: t.baseTakeId, prov: t.log.at(-1).provenance }; });
  expect(c).toMatchObject({ id: 'take_c', from: 'take_b', prov: { takeId: 'take_c', fromTakeId: 'take_b', scope: 'take' } });
  expect(await startOf('take_c') - bStart).toBeGreaterThan(0.3); // Rothier's reaction moves later, only in Take C
  expect(await startOf('take_b')).toBeCloseTo(bStart, 5);
  await clickControl(page, '#btn-undo');
  expect(await startOf('take_c')).toBeCloseTo(bStart, 5);
  expect(await page.evaluate(() => window.__app.project.takes.list.length)).toBe(3);
  expect(errors).toEqual([]);
});
