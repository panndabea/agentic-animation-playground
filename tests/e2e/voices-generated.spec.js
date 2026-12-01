import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import { openApp, clickControl } from './helpers.js';

// v10.2 Generated Voice: OpenAI Speech simulated (no key available), local Piper for real when the
// models are present on this machine (skipped otherwise).
const KEY = 'sk-test-tts-0123456789abcdef';
function wavBytes(seconds, sr = 16000) {
  const n = Math.round(seconds * sr); const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 8) * 8000), 44 + i * 2);
  return b;
}
async function scene90(page) {
  const errors = await openApp(page);
  await clickControl(page, '#btn-scene90');
  await expect.poll(() => page.evaluate(() => window.__app.scene.actors.length)).toBe(10);
  return errors;
}
async function useOpenAI(page, requests, { status = 200 } = {}) {
  await page.route('https://api.openai.com/v1/audio/speech', async (r) => {
    const body = JSON.parse(r.request().postData());
    requests.push({ body, auth: r.request().headers().authorization });
    if (status !== 200) return r.fulfill({ status, contentType: 'application/json', body: JSON.stringify({ error: { message: 'Incorrect API key provided', code: 'invalid_api_key' } }) });
    return r.fulfill({ status: 200, contentType: 'audio/wav', body: wavBytes(0.5 + body.input.split(' ').length * 0.3) });
  });
  if (!(await page.locator('#voices-drawer').isVisible())) await clickControl(page, '#tab-voices');
  await page.locator('details:has(#tts-provider)').evaluate((d) => { d.open = true; });
  await page.selectOption('#tts-provider', 'openai');
  await page.locator('details:has(#tts-openai-key)').evaluate((d) => { d.open = true; });
  await page.fill('#tts-openai-key', KEY);
  await clickControl(page, '#tts-key-save');
}

test('B/L/M/N + cue sheet: simulated OpenAI clips generate, play locked to the timeline, survive reload; failures leave the scene untouched', async ({ page }) => {
  const requests = [];
  const errors = await scene90(page);
  const scene0 = await page.evaluate(() => JSON.stringify(window.__app.scene));
  await useOpenAI(page, requests);
  await clickControl(page, '[data-line="l04"] .line-pick');
  page.once('dialog', (d) => d.accept());
  await clickControl(page, '#voice-regen-sel');
  await expect(page.locator('[data-line="l04"] .vstat')).toHaveText('Ready');
  expect(requests).toHaveLength(1);
  expect(requests[0].body).toMatchObject({ model: 'gpt-4o-mini-tts', voice: 'alloy', input: await page.evaluate(() => window.__app.schedule.lines.find((l) => l.id === 'l04').text) });
  expect(requests[0].auth).toBe(`Bearer ${KEY}`);
  expect(await page.evaluate(() => JSON.stringify(window.__app.scene))).toBe(scene0); // generation never mutates the scene

  // B: generated mode plays the clip at the scene offset; seeking restarts it without stacking sources
  await clickControl(page, '#tl-voice [data-mode="generated"]');
  const l04 = await page.evaluate(() => { const l = window.__app.schedule.lines.find((x) => x.id === 'l04'); return { start: l.start, end: l.end }; });
  await clickControl(page, '#tl-play'); // user gesture unlocks audio
  await page.evaluate((t) => window.__app.seek(t), l04.start + 0.2);
  await expect.poll(() => page.evaluate(() => window.__app.generatedVoice.position())).toBeGreaterThan(0.2);
  const drift = await page.evaluate(() => Math.abs(window.__app.generatedVoice.position() - (window.__app.time - window.__app.schedule.lines.find((x) => x.id === 'l04').start)));
  // sync() restarts the clip beyond DRIFT_S; on software-rendered CI one frame (dt capped at 0.1 s) can add more
  expect(drift).toBeLessThan(0.5);
  await page.evaluate((t) => window.__app.seek(t), l04.start + 0.6);
  await page.evaluate((t) => window.__app.seek(t), l04.start + 0.1);
  await expect.poll(() => page.evaluate(() => window.__app.generatedVoice.position())).not.toBeNull();
  expect(await page.evaluate(() => window.__app.generatedVoice.sources())).toBe(1);
  await page.evaluate(() => window.__app.pause());
  await expect.poll(() => page.evaluate(() => window.__app.generatedVoice.position())).toBeNull();
  expect(await page.evaluate(() => window.__app.dialogue.progress(window.__app.schedule.lines.find((x) => x.id === 'l04'), window.__app.time).clip)).toBe(true);

  // L: clip persists in IndexedDB across reloads; the key does not (memory-only)
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  await clickControl(page, '#tab-voices');
  await expect(page.locator('[data-line="l04"] .vstat')).toHaveText('Ready');
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(KEY);

  // M: invalid key → line marked failed with the provider message; scene unchanged; Browser Voice still available (N)
  await page.unroute('https://api.openai.com/v1/audio/speech');
  await useOpenAI(page, requests, { status: 401 });
  const before = await page.evaluate(() => JSON.stringify(window.__app.scene));
  await clickControl(page, '[data-line="l05a"] .line-pick');
  page.once('dialog', (d) => d.accept());
  await clickControl(page, '#voice-regen-sel');
  await expect(page.locator('[data-line="l05a"] .vstat')).toHaveText('Failed');
  await expect(page.locator('[data-line="l05a"] .error')).toContainText(/API key/i);
  await expect(page.locator('[data-line="l05a"] .error')).not.toContainText(KEY);
  expect(await page.evaluate(() => JSON.stringify(window.__app.scene))).toBe(before);
  await clickControl(page, '#tl-voice [data-mode="browser"]');
  await expect(page.locator('#tl-voice [data-mode="browser"]')).toHaveAttribute('aria-pressed', 'true');
  expect(errors.filter((e) => !/401/.test(e))).toEqual([]);
});

test('G: a take with a different voice gets its own clip; the base take keeps its clip', async ({ page }) => {
  const requests = [];
  await scene90(page);
  await useOpenAI(page, requests);
  await clickControl(page, '[data-line="l04"] .line-pick');
  page.once('dialog', (d) => d.accept());
  await clickControl(page, '#voice-regen-sel');
  await expect(page.locator('[data-line="l04"] .vstat')).toHaveText('Ready');
  await page.evaluate(() => { window.__app.createTake({ name: 'Deeper Lackner' }); });
  await expect(page.locator('[data-line="l04"] .vstat')).toHaveText('Ready'); // same voice → same clip
  await page.selectOption('[data-actor="lackner"] select[aria-label^="OpenAI voice"]', 'onyx');
  await expect(page.locator('[data-line="l04"] .vstat')).toHaveText('Outdated');
  page.once('dialog', (d) => d.accept());
  await clickControl(page, '#voice-regen-sel');
  await expect(page.locator('[data-line="l04"] .vstat')).toHaveText('Ready');
  expect(requests.map((r) => r.body.voice)).toEqual(['alloy', 'onyx']);
  const first = await page.evaluate(() => window.__app.takes()[0].id);
  await page.evaluate((id) => window.__app.setActiveTake(id), first);
  await expect(page.locator('[data-line="l04"] .vstat')).toHaveText('Ready');
  expect(requests).toHaveLength(2);
});

const MODELS = '/home/ubuntu/piper-models';
test('local Piper voice generates real speech for Scene 90 lines (needs local models)', async ({ page }) => {
  test.skip(!fs.existsSync(`${MODELS}/en_US-libritts_r-medium.onnx`), 'Piper models not available on this machine');
  test.setTimeout(240_000);
  await page.route('https://models.test/**', (r) => r.fulfill({ body: fs.readFileSync(`${MODELS}/${r.request().url().split('/').pop()}`) }));
  await page.addInitScript(() => { window.__piperModelBase = 'https://models.test/'; });
  await scene90(page);
  await clickControl(page, '#tab-voices');
  await clickControl(page, '[data-line="l04"] .line-pick');
  await clickControl(page, '#voice-regen-sel');
  await expect(page.locator('[data-line="l04"] .vstat')).toHaveText('Ready', { timeout: 180_000 });
  const clip = await page.evaluate(() => window.__app.generatedVoice.clipFor(window.__app.schedule.lines.find((x) => x.id === 'l04')));
  expect(clip.provider).toBe('piper');
  expect(clip.voice).toBe('22');
  expect(clip.duration).toBeGreaterThan(1.2);
  expect(clip.duration).toBeLessThan(6);
});
