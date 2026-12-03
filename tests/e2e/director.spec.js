import { test, expect } from '@playwright/test';
import { openApp, clickControl, revealControl } from './helpers.js';
import { ROTHIER_DIRECTION, invalidWalkingSteps, duplicateRulesWithInvalidWait } from '../fixtures/director-rothier.js';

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

test('repairing Rothier blocking keeps the system prompt and shows pending, rejected and failed requests', async ({ page }, testInfo) => {
  const errors = await openApp(page, { demo: 'scene90' });
  const requests = [];
  let answer;
  await page.route('https://api.tokenfactory.nebius.com/v1/chat/completions', (route) => {
    requests.push(route.request().postDataJSON());
    return new Promise((resolve) => {
      answer = async (direction, status = 200) => {
        await route.fulfill({ status, json: status === 200
          ? { choices: [{ message: { content: JSON.stringify(direction) } }] }
          : { error: { message: 'Simulated provider failure' } } });
        resolve();
      };
    });
  });
  await clickControl(page, '#btn-director');
  await page.fill('#ai-key', 'sk-test-DIRECTOR-REPAIR-ONLY');
  await page.getByRole('button', { name: 'Save key', exact: true }).click();
  await page.fill('#ai-model', 'qwen-test');
  await page.locator('#ai-model').press('Tab');
  await page.fill('#ai-instruction', ROTHIER_DIRECTION.note.text);
  const before = await page.evaluate(() => JSON.stringify(window.__app.scene));
  await page.locator('#ai-generate').click();
  await expect.poll(() => requests.length).toBe(1);
  const invalid = invalidWalkingSteps();
  await answer(invalid);
  await expect(page.locator('#ai-proposal .errs')).toContainText('type must be one of');
  await expect(page.locator('#ai-proposal-status')).toContainText('Proposal rejected');
  await expect(page.locator('#ai-apply')).toBeDisabled();

  // The pending feedback must be visible beside the clicked button, even at
  // the bottom of a long panel. No second request or scene edit is allowed.
  await page.locator('#ai-fix').click();
  await expect.poll(() => requests.length).toBe(2);
  await expect(page.locator('#ai-fix')).toHaveText('Fixing proposal…');
  await expect(page.locator('#ai-fix')).toBeDisabled();
  await expect(page.locator('#ai-proposal-status')).toContainText('to fix the proposal');
  await expect(page.locator('#ai-proposal-status')).toBeInViewport();
  await expect(page.locator('#ai-fix')).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Discard', exact: true })).toBeDisabled();
  expect(requests[1].messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user']);
  expect(requests[1].messages[0]).toEqual(requests[0].messages[0]);
  expect(requests[1].messages[2].content).toBe(JSON.stringify(invalid));
  expect(requests[1].messages[3].content).toContain('blocking.steps[1]');
  expect(requests[1].temperature).toBe(0);
  await page.screenshot({ path: testInfo.outputPath('director-repair-pending.png') });
  const duplicate = duplicateRulesWithInvalidWait();
  await answer(duplicate);
  await expect(page.locator('#ai-proposal .errs')).toContainText('reaction.type');
  await expect(page.locator('#ai-proposal-status')).toContainText('Proposal rejected');

  await page.locator('#ai-fix').click();
  await expect.poll(() => requests.length).toBe(3);
  expect(requests[2].messages).toHaveLength(4);
  expect(requests[2].messages[0]).toEqual(requests[0].messages[0]);
  expect(requests[2].messages[2].content).toBe(JSON.stringify(duplicate));
  expect(requests[2].messages[3].content).toContain('reaction.type');
  expect(requests[2].messages[3].content).not.toContain('blocking.steps[1]:');
  await answer(null, 503);
  await expect(page.locator('#ai-proposal-status')).toContainText('server error');
  await expect(page.locator('#ai-proposal-status')).toContainText('scene is unchanged');
  await expect(page.locator('#ai-fix')).toBeEnabled();
  expect(await page.evaluate(() => JSON.stringify(window.__app.scene))).toBe(before);

  await page.locator('#ai-fix').click();
  await expect.poll(() => requests.length).toBe(4);
  await answer(ROTHIER_DIRECTION);
  await expect(page.locator('#ai-proposal h3')).toContainText('— valid');
  await expect(page.locator('#ai-proposal-status')).toContainText('Proposal ready');
  await expect(page.locator('#ai-apply')).toBeEnabled();
  expect(await page.evaluate(() => JSON.stringify(window.__app.scene))).toBe(before);
  await page.locator('#ai-apply').click();
  const plan = await page.evaluate(() => {
    const app = window.__app;
    return {
      playing: app.playing,
      actions: app.scene.actions.filter((a) => a.blockingPlanId === 'rothier_blk').map((a) => a.id),
      rules: app.scene.rules.map((r) => r.id),
    };
  });
  expect(plan.playing).toBe(true);
  expect(plan.actions).toHaveLength(6);
  expect(plan.rules).not.toContain('rothier_wait');
  // Verify a visible body move in the real renderer, and that scrubbing back
  // restores it without requesting another model response.
  await page.locator('#director-close').click();
  const movement = await page.evaluate(() => {
    const app = window.__app;
    app.pause();
    const walk = app.schedule.segments.find((s) => s.id === 'rothier_blk_3_moveTo');
    const t = walk.start + walk.duration / 2;
    app.seek(t);
    const forward = [...app.states.get('rothier').position];
    app.seek(walk.end + 1);
    app.seek(t);
    return { forward, backward: app.states.get('rothier').position, initial: app.actor('rothier').position };
  });
  expect(movement.backward).toEqual(movement.forward);
  expect(movement.forward).not.toEqual(movement.initial);
  expect(requests).toHaveLength(4);
  await page.screenshot({ path: testInfo.outputPath('director-rothier-moving.png') });
  expect(errors.filter((e) => !/503/.test(e))).toEqual([]);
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
