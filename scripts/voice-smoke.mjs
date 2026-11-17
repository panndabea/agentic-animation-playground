// Real-engine smoke test for the Voice Director (not run in CI).
// Feeds a WAV file to Chromium's fake microphone and records with the chosen engine.
// usage: node scripts/voice-smoke.mjs <wav> <de-DE|en-US> [whisper-local|native-local] [baseUrl] [chromePath]
import { chromium } from 'playwright';
const [wav, lang = 'en-US', engine = 'whisper-local', base = 'http://localhost:4180/agentic-animation-playground/', exe] = process.argv.slice(2);
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`];
// With a real Chrome (needed for on-device language packs), launch it without Playwright's
// default flags (they disable component updates and mute audio) and attach over CDP.
let ctx; let chrome;
if (exe) {
  const { spawn } = await import('node:child_process');
  chrome = spawn(exe, [...args, `--user-data-dir=${process.env.CHROME_PROFILE || `${process.env.HOME}/chrome-stt`}`, '--remote-debugging-port=29301', '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' });
  for (let i = 0; i < 50 && !ctx; i++) { await new Promise((r) => setTimeout(r, 300)); ctx = await chromium.connectOverCDP('http://localhost:29301').then((b) => b.contexts()[0], () => null); }
  ctx.close = async () => chrome.kill();
} else ctx = await chromium.launchPersistentContext('', { args, permissions: ['microphone'] });
const page = await ctx.newPage();
const hosts = new Set();
page.on('request', (r) => hosts.add(`${r.method()} ${new URL(r.url()).host}`));
page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });
await page.goto(base);
await page.waitForSelector('body[data-ready="true"]', { timeout: 60000 });
await page.selectOption('#demo-select', 'scene90');
await page.click('#btn-director');
await page.selectOption('#voice-engine', engine);
await page.selectOption('#voice-lang', lang);
if (engine === 'native-local' && await page.isDisabled('#voice-mic')) {
  await page.click('#voice-settings summary');
  await page.waitForSelector('#voice-install:not([hidden])', { timeout: 10000 }).catch(() => {});
  if (await page.isVisible('#voice-install')) { await page.click('#voice-install'); console.log('install clicked'); }
}
try { await page.waitForSelector('#voice-mic:not([disabled])', { timeout: 120000 }); } catch {
  console.log('mic disabled:', await page.textContent('#voice-status'));
  console.log('available():', await page.evaluate((l) => SpeechRecognition.available({ langs: [l], processLocally: true }), lang));
  await ctx.close(); process.exit(1);
}
const t0 = Date.now();
await page.click('#voice-mic');
await page.waitForFunction(() => document.querySelector('#voice-mic').textContent.includes('Stop'), null, { timeout: 600000 });
console.log('recording after', ((Date.now() - t0) / 1000).toFixed(1), 's:', await page.textContent('#voice-status'));
await page.waitForTimeout(9000);
await page.click('#voice-mic');
await page.waitForFunction(() => /Transcript from|failed|No speech|error/i.test(document.querySelector('#voice-status').textContent), null, { timeout: 300000 });
console.log('status:', await page.textContent('#voice-status'));
console.log('transcript:', await page.inputValue('#ai-instruction'));
console.log('revision unchanged:', await page.evaluate(() => window.__app.scene.meta.revision));
console.log('hosts:', [...hosts].join(', '));
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
await ctx.close();
