import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { openApp, clickControl } from './helpers.js';

const KEY = 'sk-test-OPENAI-SHOULD-NOT-LEAK-42';
const DIRECTION = {
  summary: 'Tom flinches on impact.',
  rules: [{ id: 'tom_flinch', trigger: { actorId: 'lena', actionId: 'lena_strike', event: 'impact' }, targetActorId: 'tom', reaction: { type: 'playAnimation', animation: 'Hit_Chest' } }],
};
const sceneJson = (page) => page.evaluate(() => JSON.stringify(window.__app.scene));

test('provider profiles: add OpenAI (simulated), test, switch, generate, errors, security', async ({ page }, testInfo) => {
  const errors = await openApp(page, { demo: 'director' });
  const consoleText = [];
  page.on('console', (m) => consoleText.push(m.text()));
  const calls = []; const nebiusCalls = [];
  let mode = 'ok';
  await page.route('https://api.tokenfactory.nebius.com/**', (route) => { nebiusCalls.push(route.request().url()); return route.fulfill({ status: 500, body: '{}' }); });
  await page.route('https://api.openai.com/**', async (route) => {
    const req = route.request();
    calls.push({ url: req.url(), auth: req.headers().authorization, body: req.postDataJSON?.() ?? null });
    const cors = { 'access-control-allow-origin': '*' };
    if (mode === 'badkey') return route.fulfill({ status: 401, headers: cors, json: { error: { message: `Incorrect API key provided: ${KEY}`, code: 'invalid_api_key' } } });
    if (req.url().endsWith('/models')) return route.fulfill({ headers: cors, json: { data: [{ id: 'gpt-test-mini' }, { id: 'gpt-test' }] } });
    const content = mode === 'garbage' ? 'I cannot do that, sorry.' : req.postDataJSON().messages.some((m) => /connection test/.test(m.content)) ? '{"ok": true}' : JSON.stringify(DIRECTION);
    return route.fulfill({ headers: cors, json: { choices: [{ message: { content } }], usage: { prompt_tokens: 120, completion_tokens: 30, total_tokens: 150 } } });
  });
  const before = await sceneJson(page);

  await clickControl(page, '#tab-ai');
  await expect(page.locator('#ai-profiles li')).toHaveCount(1);
  await expect(page.locator('#ai-profiles')).toContainText('Nebius Token Factory');
  await clickControl(page, '#aip-add');
  await page.selectOption('#aip-provider', 'openai');
  await expect(page.locator('#aip-url')).toHaveValue('https://api.openai.com/v1');
  await expect(page.locator('#aip-url')).toHaveAttribute('readonly', '');
  await page.fill('#aip-key', KEY);
  await expect(page.locator('#aip-key')).toHaveAttribute('type', 'password');
  await page.getByRole('button', { name: 'Show' }).click();
  await expect(page.locator('#aip-key')).toHaveAttribute('type', 'text');
  await page.getByRole('button', { name: 'Hide' }).click();
  await page.getByRole('button', { name: 'Load models' }).click();
  await expect(page.locator('#aip-status')).toContainText('2 models available');
  await page.fill('#aip-model-search', 'mini');
  await expect(page.locator('#aip-models option')).toHaveCount(1);
  await page.selectOption('#aip-models', 'gpt-test-mini');
  await page.fill('#aip-model', 'gpt-test'); // manual model ID wins
  await page.getByRole('button', { name: 'Save & test connection' }).click();
  await expect(page.locator('#aip-status')).toContainText('valid JSON');
  await page.getByRole('button', { name: 'Save & use' }).click();
  await expect(page.locator('#ai-profiles li.on')).toContainText('OpenAI');
  await expect(page.locator('#ai-profiles li.on .ai-key-status')).toContainText('in memory');
  await expect(page.locator('#ai-profiles li.on')).toContainText('not live-verified');
  expect(await sceneJson(page)).toBe(before); // switching providers changes no scene data
  expect(calls.every((c) => c.auth === `Bearer ${KEY}`)).toBe(true);

  // Director now uses OpenAI through the shared service
  await clickControl(page, '#tab-ai');
  await clickControl(page, '#btn-director');
  await expect(page.locator('#ai-profile')).toHaveValue(/.+/);
  await expect(page.locator('#ai-key-note')).toContainText('api.openai.com');
  await page.fill('#ai-instruction', 'Tom flinches when Lena hits.');
  await clickControl(page, '#ai-generate');
  await expect(page.locator('#ai-proposal')).toContainText(/openai · gpt-test/i);
  await expect(page.locator('#ai-usage')).toContainText('150');
  expect(calls.at(-1).url).toBe('https://api.openai.com/v1/chat/completions');
  expect(calls.at(-1).body.model).toBe('gpt-test');
  await clickControl(page, '#ai-apply');
  const rules = await page.evaluate(() => window.__app.scene.rules.map((r) => r.source));
  expect(rules).toEqual(['ai']);
  const afterApply = await sceneJson(page);
  expect(afterApply).toContain('"provider":"OpenAI"');

  // invalid JSON: rejected, nothing applied
  mode = 'garbage';
  await page.fill('#ai-instruction', 'Mara looks at Tom.');
  await clickControl(page, '#ai-generate');
  await expect(page.locator('#ai-proposal')).toContainText('no JSON object');
  await expect(page.locator('#ai-apply')).toBeDisabled();
  expect(await sceneJson(page)).toBe(afterApply);

  // invalid key: clear error, key redacted, scene preserved
  mode = 'badkey';
  await clickControl(page, '#ai-generate');
  await expect(page.locator('#ai-status')).toContainText('rejected');
  await expect(page.locator('#ai-status')).toContainText('scene is unchanged');
  await expect(page.locator('#ai-status')).not.toContainText(KEY);
  expect(await sceneJson(page)).toBe(afterApply);
  expect(nebiusCalls).toEqual([]); // never falls back to another provider

  // switch back to Nebius: scene identical
  await page.selectOption('#ai-profile', 'nebius');
  expect(await sceneJson(page)).toBe(afterApply);

  // security: export, storage and console never contain the key
  await clickControl(page, '#director-close');
  const [dl] = await Promise.all([page.waitForEvent('download'), clickControl(page, '#btn-export')]);
  const file = testInfo.outputPath('project.json');
  await dl.saveAs(file);
  const exported = await readFile(file, 'utf8');
  expect(exported).not.toContain(KEY);
  expect(exported).not.toMatch(/Bearer |authorization/i);
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  expect(stored).not.toContain(KEY);
  expect(stored).toContain('aap.ai.profiles');
  expect(consoleText.join('\n')).not.toContain(KEY);

  // memory-only by default: gone after reload, profiles (non-secret) stay
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  await clickControl(page, '#tab-ai');
  await expect(page.locator('#ai-profiles li')).toHaveCount(2);
  await expect(page.locator('#ai-profiles li', { hasText: 'OpenAI' }).locator('.ai-key-status')).toHaveText('no key');
  expect(errors.filter((e) => !/401|500|WebGL/.test(e))).toEqual([]);
});

test('remembering a key requires opt-in and shows a warning; custom endpoint needs HTTPS', async ({ page }) => {
  const errors = await openApp(page);
  await clickControl(page, '#tab-ai');
  await clickControl(page, '#aip-add');
  await page.selectOption('#aip-provider', 'custom');
  await page.fill('#aip-url', 'http://llm.example.com/v1');
  await page.locator('#aip-url').press('Tab');
  await expect(page.locator('#ai-body')).toContainText('Use HTTPS');
  await page.fill('#aip-url', 'https://llm.example.com/v1');
  await page.fill('#aip-model', 'my-model');
  await page.fill('#aip-key', 'sk-custom-remember-me-123');
  await expect(page.locator('#ai-body')).not.toContainText('stored unencrypted');
  await page.check('#aip-remember');
  await expect(page.locator('#ai-body')).toContainText('stored unencrypted');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('#ai-profiles li', { hasText: 'Custom' }).locator('.ai-key-status')).toContainText('remembered on this device');
  await page.getByRole('button', { name: 'Forget key' }).click();
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain('sk-custom-remember-me');
  expect(errors).toEqual([]);
});
