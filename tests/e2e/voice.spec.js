import { test, expect } from '@playwright/test';
import { openApp, clickControl } from './helpers.js';

// Voice Director with deterministic stand-ins for the two engines: a fake Whisper
// worker (same message protocol as js/voice/whisper-worker.js) and a fake
// on-device SpeechRecognition. The microphone is Chromium's fake device.
test.use({
  permissions: ['microphone'],
  launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
});

const TEXT = {
  german: 'Lackner, hau mit der Hand auf den Tisch. Im Moment des Aufpralls erstarren alle, die nach einem Telefon greifen.',
  english: 'Rothier should react half a second later.',
};

async function mockVoice(page, cfg = {}) {
  await page.addInitScript((cfg) => {
    const src = `const cfg = ${JSON.stringify(cfg)};
      onmessage = ({ data }) => {
        const { id, type } = data;
        if (type === 'probe') return postMessage({ type: 'probe', id, webgpu: !!cfg.webgpu });
        if (type === 'load') {
          if (cfg.fail) return postMessage({ type: 'error', id, message: cfg.fail });
          postMessage({ type: 'progress', status: 'progress', file: 'onnx/encoder_model_quantized.onnx', progress: 50, total: 1e7 });
          return setTimeout(() => postMessage({ type: 'ready', id }), cfg.slowLoad || 50);
        }
        if (type === 'transcribe') postMessage({ type: 'result', id, text: cfg.text[data.language] + (data.audio.length > 1000 ? '' : ' [no audio]'), ms: 120 });
      };`;
    window.__voiceWhisperWorkerUrl = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    if (cfg.holdLoad) {
      const RealWorker = window.Worker;
      window.Worker = class extends RealWorker {
        postMessage(message, ...args) {
          if (message.type === 'load') {
            window.__completeWhisperLoad = () => this.dispatchEvent(new MessageEvent('message', { data: { type: 'ready', id: message.id } }));
            return;
          }
          super.postMessage(message, ...args);
        }
      };
    }
    window.__streams = [];
    const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => {
      if (cfg.denyMic) throw new DOMException('denied', 'NotAllowedError');
      const s = await gum(c); window.__streams.push(s); return s;
    };
    if (cfg.native === 'none') { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; return; }
    window.__srPack = { 'de-DE': 'available', 'en-US': 'available', ...(cfg.packs || {}) };
    window.__srStarts = [];
    class FakeSR {
      static async available({ langs, processLocally }) { return processLocally ? window.__srPack[langs[0]] : 'available'; }
      static async install({ langs }) { window.__srPack[langs[0]] = 'available'; return true; }
      start(track) {
        window.__srStarts.push({ processLocally: this.processLocally, lang: this.lang, track: track?.kind || null });
        setTimeout(() => this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: 'Falk, when' }], { isFinal: false })] }), 100);
      }
      stop() { setTimeout(() => { this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: cfg.nativeText || 'Falk, when Lackner hits the table, turn your head toward him but stay seated.' }], { isFinal: true })] }); this.onend?.(); }, 50); }
      abort() { setTimeout(() => this.onend?.(), 0); }
    }
    let local = false;
    Object.defineProperty(FakeSR.prototype, 'processLocally', { get() { return local; }, set(v) { local = v; }, configurable: true });
    window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
  }, { text: TEXT, ...cfg });
}

const micReleased = (page) => page.evaluate(() => window.__streams.length > 0 && window.__streams.every((s) => s.getTracks().every((t) => t.readyState === 'ended')));

async function record(page, ms = 1200) {
  await clickControl(page, '#voice-mic');
  await expect(page.locator('#voice-mic')).toHaveText(/Stop/);
  await page.waitForTimeout(ms);
  await clickControl(page, '#voice-mic');
}

test('Whisper transcript lands in the editable direction box; nothing is applied or uploaded', async ({ page }) => {
  await mockVoice(page);
  const errors = await openApp(page, { demo: 'scene90' });
  const hosts = new Set();
  page.on('request', (r) => { const u = new URL(r.url()); if (u.protocol.startsWith('http')) hosts.add(u.host); });
  await clickControl(page, '#btn-director');
  await expect(page.locator('#voice-engine')).toHaveValue('whisper-local');
  await expect(page.locator('#voice-lang')).toHaveValue('de-DE');
  const before = await page.evaluate(() => JSON.stringify(window.__app.scene));

  await clickControl(page, '#voice-mic');
  await expect(page.locator('#voice-mic')).toHaveText(/Stop/);
  await expect(page.locator('#voice-engine')).toBeDisabled(); // no switching mid-recording
  await expect(page.locator('#voice-time')).toContainText('/ 30 s');
  await page.waitForTimeout(1200);
  await clickControl(page, '#voice-mic');
  await expect(page.locator('#ai-instruction')).toHaveValue(TEXT.german);
  await expect(page.locator('#voice-status')).toContainText('nothing has been applied');
  await expect(page.locator('#voice-audio')).toBeVisible();
  expect(await micReleased(page)).toBe(true);
  expect(await page.evaluate(() => JSON.stringify(window.__app.scene))).toBe(before);
  expect([...hosts].every((h) => h.startsWith('localhost'))).toBe(true);

  // editable, survives engine switch and panel re-render
  await page.fill('#ai-instruction', 'Lackner, slam your hand on the table.');
  await page.selectOption('#voice-engine', 'native-local');
  await clickControl(page, '#ai-mode-ask'); await clickControl(page, '#ai-mode-direct');
  await expect(page.locator('#ai-instruction')).toHaveValue('Lackner, slam your hand on the table.');
  await expect(page.locator('#ai-generate')).toHaveText('Apply direction');
  await expect(page.locator('#ai-generate')).toBeDisabled(); // no key: cannot be sent anywhere
  expect(await page.evaluate(() => localStorage.getItem('aap.voice.v1'))).toContain('native-local');
  expect(JSON.stringify(await page.evaluate(() => ({ ...localStorage })))).not.toContain('slam your hand');
  expect(errors).toEqual([]);
});

test('Cancel discards the take and releases the microphone; Clear empties the transcript', async ({ page }) => {
  await mockVoice(page);
  await openApp(page, { demo: 'scene90' });
  await clickControl(page, '#btn-director');
  await page.fill('#ai-instruction', 'keep me');
  await clickControl(page, '#voice-mic');
  await expect(page.locator('#voice-cancel')).toBeEnabled();
  await clickControl(page, '#voice-cancel');
  await expect(page.locator('#voice-status')).toContainText('cancelled');
  await expect(page.locator('#ai-instruction')).toHaveValue('keep me');
  await expect(page.locator('#voice-engine')).toBeEnabled();
  expect(await micReleased(page)).toBe(true);
  await clickControl(page, '#voice-clear');
  await expect(page.locator('#ai-instruction')).toHaveValue('');
});

test('Browser Native Local forces on-device recognition and handles language packs', async ({ page }) => {
  await mockVoice(page, { packs: { 'en-US': 'downloadable' } });
  await openApp(page, { demo: 'scene90' });
  await clickControl(page, '#btn-director');
  await page.selectOption('#voice-engine', 'native-local');
  await page.selectOption('#voice-lang', 'en-US');
  await expect(page.locator('#voice-status')).toContainText('download required');
  await expect(page.locator('#voice-mic')).toBeDisabled();
  await clickControl(page, '#voice-settings summary');
  await clickControl(page, '#voice-install');
  await expect(page.locator('#voice-pack')).toContainText('Installed');
  await expect(page.locator('#voice-mic')).toBeEnabled();
  await clickControl(page, '#voice-mic');
  await expect(page.locator('#voice-interim')).toContainText('Falk, when');
  await clickControl(page, '#voice-mic');
  await expect(page.locator('#ai-instruction')).toHaveValue(/turn your head toward him but stay seated/);
  expect(await page.evaluate(() => window.__srStarts)).toEqual([{ processLocally: true, lang: 'en-US', track: 'audio' }]);
  expect(await micReleased(page)).toBe(true);
});

test('Comparison records one take with both engines and labels it', async ({ page }) => {
  await mockVoice(page, { nativeText: 'Rothier should react a half second later' });
  await openApp(page, { demo: 'scene90' });
  await clickControl(page, '#btn-director');
  await page.selectOption('#voice-lang', 'en-US');
  await clickControl(page, '#voice-compare summary');
  await clickControl(page, '#voice-compare-both');
  await expect(page.locator('#voice-mic')).toHaveText(/Stop/);
  await page.waitForTimeout(1200);
  await clickControl(page, '#voice-mic');
  await expect(page.locator('#voice-compare-take')).toHaveText('Same live take for both engines.');
  await expect(page.locator('.voice-compare li')).toHaveCount(2);
  await expect(page.locator('#ai-instruction')).toHaveValue(TEXT.english); // the selected engine's transcript
  await page.locator('.voice-compare li[data-engine="native-local"] button').click();
  await expect(page.locator('#ai-instruction')).toHaveValue('Rothier should react a half second later');
  expect(await micReleased(page)).toBe(true);
});

test('Clear errors: unsupported native API, denied microphone, model download failure, missing WebGPU', async ({ browser }) => {
  const run = async (cfg, fn) => { const ctx = await browser.newContext({ permissions: ['microphone'] }); const page = await ctx.newPage(); await mockVoice(page, cfg); await openApp(page, { demo: 'scene90' }); await clickControl(page, '#btn-director'); await fn(page); await ctx.close(); };
  await run({ native: 'none' }, async (page) => {
    await page.selectOption('#voice-engine', 'native-local');
    await expect(page.locator('#voice-status')).toContainText('no Web Speech recognition');
    await expect(page.locator('#voice-mic')).toBeDisabled();
  });
  await run({ denyMic: true }, async (page) => {
    await clickControl(page, '#voice-mic');
    await expect(page.locator('#voice-status')).toContainText('Microphone permission denied');
    await expect(page.locator('#voice-mic')).toHaveText(/Record/);
  });
  await run({ fail: 'Failed to fetch' }, async (page) => {
    await clickControl(page, '#voice-mic');
    await expect(page.locator('#voice-status')).toContainText('Model download failed');
  });
  await run({}, async (page) => {
    await clickControl(page, '#voice-settings summary');
    await page.selectOption('#voice-device', 'webgpu');
    await clickControl(page, '#voice-mic');
    await expect(page.locator('#voice-status')).toContainText('WebGPU is unavailable');
  });
});

test('Scene 90 by voice: table-slam freeze, Rothier +0.5 s, and actor Q&A without mutation', async ({ page }) => {
  await mockVoice(page);
  const bodies = [];
  await page.route('https://api.tokenfactory.nebius.com/**', async (route) => {
    const body = route.request().postDataJSON();
    bodies.push(JSON.stringify(body));
    const sys = body.messages[0].content; const user = body.messages.at(-1).content;
    let content;
    if (sys.startsWith('You are Falk')) content = 'When Lackner hits the table I flinch, turn my head toward him and stay in my chair.';
    else {
      content = JSON.stringify(user.includes('Rothier should react')
        ? { summary: 'Rothier reacts later', note: { text: 'Rothier should react half a second later.' }, patches: [{ ruleId: 'room_looks_at_lackner', actorId: 'rothier', set: { delayMs: 750 } }] }
        : { summary: 'slam freezes reaching officials', note: { text: user.slice(0, 200) }, rules: [{ id: 'voice_freeze', trigger: { actorId: 'lackner', actionId: 'lackner_table_slam', event: 'impact' }, targetGroup: 'officials', onlyIf: 'reaching', reaction: { type: 'freeze' } }] });
    }
    await route.fulfill({ json: { choices: [{ message: { content } }] } });
  });
  await openApp(page, { demo: 'scene90' });
  await page.evaluate(() => sessionStorage.setItem('aap.nebius.key', 'sk-test-voice'));
  await clickControl(page, '#btn-director');
  await clickControl(page, '#director-close'); await clickControl(page, '#btn-director'); // re-render with key

  const rothierStart = () => page.evaluate(() => window.__app.schedule.segments.find((s) => s.ruleId === 'room_looks_at_lackner' && s.actorId === 'rothier').start);
  const t0 = await rothierStart();

  // A — German voice note → proposal → explicit apply
  await record(page);
  await expect(page.locator('#ai-instruction')).toHaveValue(TEXT.german);
  expect(bodies).toHaveLength(0); // transcription alone never calls Nebius
  await clickControl(page, '#ai-generate');
  await expect(page.locator('#ai-proposal')).toContainText('valid');
  expect(bodies[0]).toContain('Im Moment des Aufpralls');
  expect(bodies.join('')).not.toMatch(/audio|base64/i);
  await clickControl(page, '#ai-apply');
  expect(await page.evaluate(() => window.__app.scene.rules.some((r) => r.id === 'voice_freeze'))).toBe(true);

  // C — English: Rothier half a second later, still following the slam
  await page.selectOption('#voice-lang', 'en-US');
  await record(page);
  await expect(page.locator('#ai-instruction')).toHaveValue(TEXT.english);
  await clickControl(page, '#ai-generate');
  await expect(page.locator('#ai-proposal')).toContainText('valid');
  await clickControl(page, '#ai-apply');
  expect((await rothierStart()) - t0).toBeCloseTo(0.5, 5);
  const slamDelta = await page.evaluate(() => {
    const app = window.__app; const ev = (s) => s.events.find((e) => e.name === 'lackner.table_slam.impact').time;
    const seg = (s) => s.segments.find((x) => x.ruleId === 'room_looks_at_lackner' && x.actorId === 'rothier').start;
    return seg(app.schedule) - ev(app.schedule);
  });
  expect(slamDelta).toBeCloseTo(0.75, 5);

  // D — Q&A answers without changing the scene
  const before = await page.evaluate(() => JSON.stringify(window.__app.scene));
  await clickControl(page, '#ai-mode-ask');
  await page.selectOption('#qa-actor', 'falk');
  await page.fill('#ai-instruction', 'What are you doing when Lackner hits the table?');
  await clickControl(page, '#qa-ask');
  await expect(page.locator('#qa-answer')).toContainText('stay in my chair');
  expect(bodies.at(-1)).toContain('You are Falk');
  expect(await page.evaluate(() => JSON.stringify(window.__app.scene))).toBe(before);
});

test('Cancel while the model is still loading never opens the microphone', async ({ page }) => {
  await mockVoice(page, { holdLoad: true });
  await openApp(page, { demo: 'scene90' });
  await clickControl(page, '#btn-director');
  await clickControl(page, '#voice-mic');
  await page.waitForFunction(() => typeof window.__completeWhisperLoad === 'function');
  await clickControl(page, '#voice-cancel');
  await page.evaluate(async () => { window.__completeWhisperLoad(); await new Promise(requestAnimationFrame); });
  expect(await page.evaluate(() => window.__streams.length)).toBe(0);
  await expect(page.locator('#voice-mic')).toHaveText(/Record/);
  await expect(page.locator('#voice-status')).toContainText('cancelled');
});
