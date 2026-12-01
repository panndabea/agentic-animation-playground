import { test, expect } from '@playwright/test';
import { openApp, clickControl, revealControl } from './helpers.js';

const DIRECTION = {
  summary: 'Tom flinches on impact, then stares; Mara looks over.',
  rules: [
    { id: 'tom_flinch', trigger: { actorId: 'lena', actionId: 'lena_strike', event: 'impact' }, targetActorId: 'tom', reaction: { type: 'playAnimation', animation: 'Hit_Chest' } },
    { id: 'tom_stare', trigger: { actorId: 'tom', actionId: 'rx:tom_flinch', event: 'complete' }, targetActorId: 'tom', reaction: { type: 'lookAt', targetActorId: 'lena', durationMs: 2000 } },
    { id: 'mara_look', trigger: { actorId: 'lena', actionId: 'lena_strike', event: 'impact' }, targetActorId: 'mara', reaction: { type: 'lookAt', targetActorId: 'lena', durationMs: 2500 }, delayMs: 500 },
  ],
  emotions: [{ actorId: 'tom', emotion: 'nervous' }],
};

test('AI Director examples follow the loaded scene', async ({ page }) => {
  const errors = await openApp(page, { demo: 'scene90' });
  await clickControl(page, '#btn-director');
  const examples = page.locator('#director .examples button');
  await expect(examples).toHaveCount(4);
  await expect(examples.first()).toContainText('Rothier');
  await examples.first().click();
  await expect(page.locator('#ai-instruction')).toHaveValue(/Rothier/);
  await expect(page.locator('#ai-generate')).toHaveText('Preview example');
  await expect(page.locator('#ai-generate')).toBeEnabled();

  await clickControl(page, '#director-close');
  await revealControl(page, '#demo-select'); await page.selectOption('#demo-select', 'director');
  await clickControl(page, '#btn-director');
  await expect(page.locator('#director .examples button').first()).toContainText('When Lena hits the impact moment');
  expect(errors).toEqual([]);
});

test('prepared examples apply without a key in the order 1 → 3 → 2 → 4', async ({ page }) => {
  const errors = await openApp(page, { demo: 'director' });
  await clickControl(page, '#btn-director');
  await expect(page.locator('#ai-generate')).toBeDisabled();

  const order = ['trio_tom_reaction', 'trio_lena_hold', 'trio_mara_reaction', 'trio_cameras'];
  for (const id of order) {
    const button = page.locator(`[data-example-id="${id}"]`);
    await expect(button).toBeEnabled();
    await button.click();
    await page.locator('#ai-generate').click();
    await expect(page.locator('#ai-proposal')).toContainText('prepared example');
    await expect(page.locator('#ai-proposal')).toContainText('valid');
    await page.locator('#ai-apply').click();
    await expect(page.locator(`[data-example-id="${id}"]`)).toBeDisabled();
  }

  const state = await page.evaluate(() => ({
    notes: window.__app.scene.notes.map((n) => n.id),
    rules: window.__app.scene.rules.map((r) => r.id),
    cameras: window.__app.scene.cameras.map((c) => [c.id, c.focalLengthMm, c.name]),
  }));
  expect(new Set(state.notes)).toEqual(new Set(['example_trio_tom', 'example_trio_lena', 'example_trio_mara', 'example_trio_cameras']));
  expect(new Set(state.rules)).toEqual(new Set(['example_tom_flinch', 'example_tom_stare', 'example_lena_hold', 'example_lena_look', 'example_mara_look', 'example_mara_shake']));
  expect(state.cameras.find(([id]) => id === 'camera_01')[1]).toBe(35);
  expect(state.cameras.find(([id]) => id === 'camera_04').slice(1)).toEqual([50, 'Tom reaction']);
  expect(errors).toEqual([]);
});

test('AI Director JSON fallback: validate → preview → apply → replay', async ({ page }) => {
  const errors = await openApp(page, { demo: 'director' });
  await clickControl(page, '#btn-director');
  await expect(page.locator('#director')).toBeVisible();
  await expect(page.locator('#ai-generate')).toBeDisabled(); // no key

  // invented clip is rejected, nothing applied
  const bad = structuredClone(DIRECTION);
  bad.rules[0].reaction.animation = 'Backflip_Invented';
  await page.fill('#ai-json', JSON.stringify(bad));
  await page.getByRole('button', { name: 'Validate & preview' }).click();
  await expect(page.locator('#ai-proposal')).toContainText('rejected');
  await expect(page.locator('#ai-proposal')).toContainText('Backflip_Invented');
  await expect(page.locator('#ai-apply')).toBeDisabled();

  // JavaScript-looking payloads are just data and fail validation
  await page.fill('#ai-json', JSON.stringify({ rules: [{ trigger: { actorId: 'lena', actionId: 'lena_strike', event: 'impact' }, targetActorId: 'tom', reaction: { type: 'eval', code: 'alert(1)' } }] }));
  await page.getByRole('button', { name: 'Validate & preview' }).click();
  await expect(page.locator('#ai-apply')).toBeDisabled();

  await page.fill('#ai-json', JSON.stringify(DIRECTION));
  await page.getByRole('button', { name: 'Validate & preview' }).click();
  await expect(page.locator('#ai-proposal')).toContainText('valid');
  await expect(page.locator('#ai-proposal .changes li')).toHaveCount(4);
  expect(await page.evaluate(() => window.__app.scene.rules.length)).toBe(0); // preview only

  await clickControl(page, '#ai-apply');
  const rules = await page.evaluate(() => window.__app.scene.rules.map((r) => [r.id, r.source]));
  expect(rules).toEqual([['tom_flinch', 'json'], ['tom_stare', 'json'], ['mara_look', 'json']]);
  expect(await page.evaluate(() => window.__app.playing)).toBe(true);
  await expect(page.locator('.seg.reaction')).toHaveCount(3);
  await clickControl(page, '#director-close');
  await revealControl(page, '.badge.ai');
  await expect(page.locator('.badge.ai').first()).toBeVisible();
  expect(await page.evaluate(() => window.__app.actor('tom').emotion)).toBe('nervous');

  await clickControl(page, '#btn-undo');
  expect(await page.evaluate(() => window.__app.scene.rules.length)).toBe(0);
  expect(errors).toEqual([]);
});

test('live Nebius round trip (only with NEBIUS_API_KEY)', async ({ page }) => {
  const key = process.env.NEBIUS_API_KEY;
  test.skip(!key, 'set NEBIUS_API_KEY to run against the real API');
  test.setTimeout(180_000);
  const errors = await openApp(page, { demo: 'director' });
  await clickControl(page, '#btn-director');
  await page.fill('#ai-key', key);
  await page.getByRole('button', { name: 'Save key' }).click();
  await page.getByRole('button', { name: 'Load models' }).click();
  await expect(page.locator('#ai-status')).toContainText('models available');
  await page.fill('#ai-model', process.env.NEBIUS_MODEL || 'Qwen/Qwen3-235B-A22B-Instruct-2507');
  await page.fill('#ai-instruction', 'When Lena hits the impact moment, Tom should flinch immediately and then stare at her. Mara should calmly turn her head toward Lena and shake her head half a second later.');
  await clickControl(page, '#ai-generate');
  await expect(page.locator('#ai-proposal')).toBeVisible({ timeout: 150_000 });
  const text = await page.locator('#ai-proposal').innerText();
  console.log(text.split('Raw response')[0]);
  if (await page.locator('#ai-apply').isDisabled()) {
    await page.getByRole('button', { name: 'Ask model to fix' }).click();
    await expect(page.locator('#ai-proposal')).toContainText('valid', { timeout: 150_000 });
  }
  await clickControl(page, '#ai-apply');
  const rules = await page.evaluate(() => window.__app.scene.rules);
  expect(rules.length).toBeGreaterThan(0);
  expect(rules.every((r) => r.source === 'ai')).toBe(true);
  expect(new Set(rules.map((r) => r.targetActorId))).toEqual(new Set(['tom', 'mara']));
  await clickControl(page, '#director-close');
  await page.waitForTimeout(3000);
  await page.screenshot({ path: test.info().outputPath('live-director.png') });
  await clickControl(page, '#btn-director');
  await page.getByRole('button', { name: 'Forget key' }).click();
  expect(await page.evaluate(() => sessionStorage.getItem('aap.nebius.key') || localStorage.getItem('aap.nebius.key'))).toBeNull();
  expect(errors.filter((e) => !e.includes('WebGL'))).toEqual([]);
});
