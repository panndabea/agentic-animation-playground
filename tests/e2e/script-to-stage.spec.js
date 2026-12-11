import { clickControl } from './helpers.js';
import { test, expect } from '@playwright/test';

async function fresh(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('./?landing=0');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.goto('./');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  return errors;
}
const app = (page, fn) => page.evaluate(fn);

test('Flow A/C: example → script → prepared breakdown → findings → assemble → play', async ({ page }) => {
  const errors = await fresh(page);
  await expect(page.locator('#landing')).toBeVisible();
  await expect(page.locator('#landing h1')).toHaveText('Eine Szene. Ein klarer Anfang.');
  await page.evaluate(() => { const a = window.__app; a.openExample({ assembled: false }); a.workspace.closeLanding(); a.showDrawer('script'); });
  await expect(page.locator('#landing')).toBeHidden();
  await expect(page.locator('#script-drawer')).toBeVisible();
  await expect(page.locator('#script-page')).toContainText("Lackner signals the measured stop");
  expect(await app(page, () => window.__app.scene.actors.length)).toBe(0);
  await clickControl(page, '#script-analyze');
  await expect(page.locator('#bd-error')).toContainText('API key');
  await clickControl(page, '#bd-prepared');
  await expect(page.locator('#bd-origin')).toContainText('not AI output');
  const f = page.locator('[data-finding="cast_count"]');
  await expect(f).toContainText('Seven officials, six roles listed');
  await f.getByRole('button', { name: 'View evidence' }).click();
  await expect(page.locator('mark.ev.on').first()).toContainText('SEVEN officials');
  await f.getByRole('button', { name: 'Keep unresolved' }).click();
  await expect(page.locator('[data-finding="cast_count"] .f-status')).toHaveText('Kept unresolved');
  await expect(page.locator('#bd-findings-summary')).toContainText('You may continue');
  await expect(page.locator('[data-finding="asset_remote"]')).toContainText('Asset not found');
  await clickControl(page, '#bd-assemble');
  expect(await app(page, () => window.__app.scene.actors.length)).toBe(10);
  expect(await app(page, () => window.__app.scene.setPieces.some((p) => p.kind === 'placeholder' && p.sourceId === 'remote'))).toBe(true);
  await clickControl(page, '#tab-breakdown');
  await page.screenshot({ path: 'test-results/v4-assembled.png' });
  expect(await app(page, () => window.__app.project.review.cast_count.status)).toBe('unresolved');
  expect(errors).toEqual([]);
});

test('Flow B: empty stage → library room + two actors → animation, camera, cue → reload', async ({ page }) => {
  const errors = await fresh(page);
  await clickControl(page, '#start-blank');
  await expect(page.locator('#left-library')).toBeVisible();
  await expect(page.locator('#inspector-empty')).toBeVisible();
  expect(await app(page, () => [window.__app.scene.actors.length, window.__app.scene.cameras.length])).toEqual([0, 1]);
  await page.fill('#asset-search', 'room');
  await clickControl(page, '[data-asset="arch_room"]');
  await expect(page.locator('#piece-panel')).toContainText('Basic room');
  await page.fill('#asset-search', '');
  await clickControl(page, '[data-asset="actor_mannequin_f"]');
  await clickControl(page, '[data-asset="actor_mannequin_m"]');
  const ids = await app(page, () => window.__app.scene.actors.map((a) => a.id));
  expect(ids).toHaveLength(2);
  await page.evaluate(([a, b]) => {
    const A = window.__app;
    A.edit((s) => { s.actors[0].position = [-1, 0, 0]; s.actors[1].position = [1, 0, 0]; });
    A.select(a); A.setBaseClip(a, 'Idle_Talking_Loop');
    A.edit((s) => {
      s.actions.push({ id: 'strike', actorId: a, clip: 'Punch_Cross', start: 1, speed: 1, repeats: 1, markers: [{ id: 'impact', label: 'impact', normalizedTime: 0.4 }] });
      s.rules.push({ id: 'flinch', trigger: { actorId: a, actionId: 'strike', event: 'impact' }, targetActorId: b, reaction: { type: 'playAnimation', animation: 'Hit_Knockback' }, delayMs: 0, source: 'manual', enabled: true });
    });
  }, ids);
  await clickControl(page, '#btn-cam-add');
  expect(await app(page, () => window.__app.scene.cameras.length)).toBe(2);
  expect(await app(page, () => window.__app.schedule.segments.some((s) => s.ruleId === 'flinch'))).toBe(true);
  await clickControl(page, '#tl-play');
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/v4-blank-stage.png' });
  await page.waitForTimeout(400);
  await page.goto('./');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  await expect(page.locator('#landing .recent-open').first()).toContainText('Empty stage');
  await page.locator('#landing .recent-open').first().click();
  expect(await app(page, () => [window.__app.scene.actors.length, window.__app.scene.setPieces.length, window.__app.scene.rules.length, window.__app.scene.cameras.length])).toEqual([2, 1, 1, 2]);
  expect(errors).toEqual([]);
});

test('Flow D: revise the screenplay → outdated breakdown → mocked AI re-analysis → select changes; stage edits kept', async ({ page }) => {
  const { BREAKDOWN90_RAW } = await import('../../js/core/breakdown90.js');
  const errors = await fresh(page);
  const requests = [];
  await page.route('https://api.tokenfactory.nebius.com/**', async (route) => {
    const body = route.request().postDataJSON();
    requests.push(body);
    const raw = structuredClone(BREAKDOWN90_RAW);
    raw.characters.push({ id: 'waiter', name: 'Waiter', kind: 'individual', speaking: false, classification: 'explicit', evidence: [{ excerpt: 'A WAITER brings coffee.' }] });
    raw.characters.push({ id: 'ghost', name: 'Ghost', kind: 'individual', speaking: false, classification: 'inferred', evidence: [{ excerpt: 'This sentence is not in the script.' }] });
    await route.fulfill({ json: { choices: [{ message: { content: '```json\n' + JSON.stringify(raw) + '\n```' } }] } });
  });
  await page.evaluate(() => { const a = window.__app; a.openExample({ assembled: false }); a.workspace.closeLanding(); a.showDrawer('script'); });
  await clickControl(page, '#script-analyze');
  await clickControl(page, '#bd-prepared');
  await clickControl(page, '#bd-assemble');
  await page.evaluate(() => window.__app.edit((s) => { s.actors.find((a) => a.id === 'falk').position = [3.3, 0, 2.2]; }));
  await clickControl(page, '#tab-script');
  await clickControl(page, '#script-edit-btn');
  const ta = page.locator('#script-edit');
  await ta.fill((await ta.inputValue()).replace('a cable before the rehearsal.', 'a cable before the rehearsal. A WAITER brings coffee.'));
  await page.fill('#script-rev-note', 'waiter added');
  await clickControl(page, '#script-save');
  await expect(page.locator('#outdated-notice')).toContainText('outdated');
  expect(await app(page, () => window.__app.project.script.revisions.map((r) => r.id))).toEqual(['r1', 'r2']);
  expect(await app(page, () => window.__app.project.script.revisions[0].text.includes('WAITER'))).toBe(false);
  await page.evaluate(() => sessionStorage.setItem('aap.nebius.key', 'sk-test-SHOULD-NOT-LEAK'));
  await page.locator('#outdated-notice button').click();
  await expect(page.locator('#bd-diff')).toContainText('Waiter');
  expect(requests).toHaveLength(1);
  expect(JSON.stringify(requests[0])).toContain('A WAITER brings coffee.');
  await page.locator('#bd-diff label', { hasText: 'Ghost' }).locator('input').uncheck();
  await clickControl(page, '#bd-apply-diff');
  const names = await app(page, () => window.__app.project.breakdown.characters.map((c) => c.name));
  expect(names).toContain('Waiter');
  expect(names).not.toContain('Ghost');
  await expect(page.locator('#bd-outdated')).toHaveCount(0);
  await page.locator('[data-item="waiter"] .bd-open').click();
  await expect(page.locator('mark.ev.on')).toHaveText('A WAITER brings coffee.');
  expect(await app(page, () => window.__app.scene.actors.find((a) => a.id === 'falk').position)).toEqual([3.3, 0, 2.2]);
  expect(await app(page, () => window.__app.project.script.currentId)).toBe('r2');
  expect(errors).toEqual([]);
});

test('analysis failure keeps the screenplay and offers retry/manual; malformed AI output is rejected', async ({ page }) => {
  const errors = await fresh(page);
  let n = 0;
  await page.route('https://api.tokenfactory.nebius.com/**', (route) => (n++ === 0 ? route.fulfill({ status: 500, body: 'boom' }) : route.fulfill({ json: { choices: [{ message: { content: '{"characters": "not a list"}' } }] } })));
  await page.evaluate(() => { const a = window.__app; a.openExample({ assembled: false }); a.workspace.closeLanding(); a.showDrawer('script'); });
  await page.evaluate(() => sessionStorage.setItem('aap.nebius.key', 'sk-test-x'));
  await clickControl(page, '#script-analyze');
  await expect(page.locator('#bd-error')).toContainText('Analysis failed');
  await clickControl(page, '#bd-analyze');
  await expect(page.locator('#bd-error')).toContainText('did not match');
  expect(await app(page, () => window.__app.project.breakdown)).toBeNull();
  await clickControl(page, '#bd-manual');
  expect(await app(page, () => window.__app.project.breakdown.origin)).toBe('director');
  expect(await app(page, () => window.__app.project.breakdown.characters.map((c) => c.name))).toContain('Lackner');
  const { SCRIPT90 } = await import('../../js/core/script90.js');
  expect(await app(page, () => window.__app.project.script.revisions[0].text)).toBe(SCRIPT90);
  expect(errors.filter((e) => !/500/.test(e))).toEqual([]);
});

test('Director uses the actor selected on stage as context (and can be switched off)', async ({ page }) => {
  const errors = await fresh(page);
  const users = [];
  await page.route('https://api.tokenfactory.nebius.com/**', async (route) => {
    users.push(route.request().postDataJSON().messages.at(-1).content);
    await route.fulfill({ json: { choices: [{ message: { content: JSON.stringify({ summary: 'none', rules: [] }) } }] } });
  });
  await page.evaluate(() => { const a = window.__app; a.openExample({ assembled: false }); a.workspace.closeLanding(); a.showDrawer('script'); });
  await clickControl(page, '#script-analyze');
  await clickControl(page, '#bd-prepared');
  await clickControl(page, '#bd-assemble');
  await page.evaluate(() => { sessionStorage.setItem('aap.nebius.key', 'sk-test-x'); localStorage.setItem('aap.nebius.settings', JSON.stringify({ model: 'm' })); });
  await page.evaluate(() => window.__app.select('falk'));
  await clickControl(page, '#btn-director');
  await expect(page.locator('#dir-context')).toContainText('Falk');
  await page.evaluate(() => window.__app.select('rothier'));
  await expect(page.locator('#dir-context')).toContainText('Rothier');
  await page.fill('#ai-instruction', 'look at the screen when the phones ring');
  await clickControl(page, '#ai-generate');
  await expect.poll(() => users.length).toBe(1);
  expect(users[0]).toContain('Selected actor: Rothier');
  expect(errors).toEqual([]);
});
