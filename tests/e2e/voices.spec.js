import { test, expect } from '@playwright/test';
import { openApp, clickControl } from './helpers.js';

// v10.2 Actor Voices: Browser Voice (fake speechSynthesis recorder), overlay, mode switching, seeking.
async function fakeSpeech(page, { boundaries = false } = {}) {
  await page.addInitScript((cfg) => {
    const log = window.__speech = { spoken: [], cancels: 0 };
    class U { constructor(text) { this.text = text; this.rate = 1; this.pitch = 1; this.volume = 1; this.voice = null; this.lang = ''; } }
    const voices = [{ voiceURI: 'test-en', name: 'Test English', lang: 'en-US' }, { voiceURI: 'test-de', name: 'Test Deutsch', lang: 'de-DE' }];
    const synth = { speaking: false, pending: false, getVoices: () => voices, addEventListener() {},
      speak(u) { log.spoken.push({ text: u.text, rate: u.rate, pitch: u.pitch, voice: u.voice?.voiceURI || null, at: window.__app?.time }); this.speaking = true; this.cur = u;
        if (cfg.boundaries) { let c = 0; u.text.split(' ').forEach((w, i) => { const ci = c; setTimeout(() => this.cur === u && u.onboundary?.({ name: 'word', charIndex: ci }), 150 * i); c += w.length + 1; }); } },
      cancel() { log.cancels++; this.speaking = false; const u = this.cur; this.cur = null; u?.onend?.(); } };
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    window.SpeechSynthesisUtterance = U;
  }, { boundaries });
}
async function scene90(page) {
  const errors = await openApp(page);
  await clickControl(page, '#btn-scene90');
  await expect.poll(() => page.evaluate(() => window.__app.scene.actors.length)).toBe(10);
  return errors;
}
const line = (page, id) => page.evaluate((id) => { const l = window.__app.schedule.lines.find((x) => x.id === id); return { start: l.start, end: l.end, text: l.text }; }, id);

test('A/C/D/E/F: browser voice speaks once per line, pause/seek stop speech, estimated highlighting follows the timeline, mode switch keeps state', async ({ page }) => {
  await fakeSpeech(page);
  const errors = await scene90(page);
  const l02 = await line(page, 'l02');
  await page.evaluate((t) => { window.__app.select('falk'); window.__app.seek(t); window.__app.play(); }, l02.start - 0.1);
  await expect.poll(() => page.evaluate(() => window.__speech.spoken.length)).toBe(1);
  const u = await page.evaluate(() => window.__speech.spoken[0]);
  expect(u.text).toBe(l02.text);
  expect([u.pitch, u.rate]).toEqual([0.8, 1]); // Lackner's cast voice
  await expect(page.locator('#subtitles [data-line="l02"] .w.cur')).toHaveCount(1);
  await expect(page.locator('#subtitles [data-line="l02"]')).toHaveAttribute('data-quality', 'estimated');
  await page.waitForTimeout(700);
  expect(await page.evaluate(() => window.__speech.spoken.length)).toBe(1); // no duplicate utterances

  // D: pause cancels speech, nothing new while paused
  const c0 = await page.evaluate(() => window.__speech.cancels);
  await page.evaluate(() => window.__app.pause());
  await expect.poll(() => page.evaluate(() => window.__speech.cancels)).toBeGreaterThan(c0);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.__speech.spoken.length)).toBe(1);

  // F: backward scrub while paused updates the highlight immediately, no speech
  const spokenAt = async (t) => { await page.evaluate((t) => window.__app.seek(t), t); await page.waitForTimeout(120); return page.locator('#subtitles [data-line="l02"] .w.sp').count(); };
  const late = await spokenAt(l02.end - 0.2);
  const early = await spokenAt(l02.start + 0.3);
  expect(late).toBeGreaterThan(early);
  expect(await page.evaluate(() => window.__speech.spoken.length)).toBe(1);

  // E: playing from mid-line restarts at the nearest word and says so
  await page.evaluate((t) => { window.__app.seek(t); window.__app.play(); }, (l02.start + l02.end) / 2);
  await expect.poll(() => page.evaluate(() => window.__speech.spoken.length)).toBe(2);
  const mid = await page.evaluate(() => window.__speech.spoken[1].text);
  expect(l02.text.endsWith(mid)).toBe(true);
  expect(mid.length).toBeLessThan(l02.text.length);
  await expect(page.locator('#tl-voice')).toHaveAttribute('title', /nearest word/);

  // C: switching to Generated Voice stops browser speech; time, selection and take are untouched
  const before = await page.evaluate(() => ({ sel: window.__app.selectedId, take: window.__app.take()?.id || null }));
  const c1 = await page.evaluate(() => window.__speech.cancels);
  await clickControl(page, '#tl-voice [data-mode="generated"]');
  await expect(page.locator('#tl-voice [data-mode="generated"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => window.__speech.cancels)).toBeGreaterThan(c1);
  await expect(page.locator('#tl-voice')).toHaveAttribute('title', /No generated audio/);
  const after = await page.evaluate(() => ({ sel: window.__app.selectedId, take: window.__app.take()?.id || null, playing: window.__app.playing }));
  expect(after).toEqual({ ...before, playing: true });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__speech.spoken.length)).toBe(2);
  await page.evaluate(() => window.__app.pause());
  expect(errors).toEqual([]);
});

test('boundary events drive word highlighting when the browser provides them; mute silences speech', async ({ page }) => {
  await fakeSpeech(page, { boundaries: true });
  await scene90(page);
  const l02 = await line(page, 'l02');
  await page.evaluate((t) => { window.__app.seek(t); window.__app.play(); }, l02.start - 0.05);
  await expect(page.locator('#subtitles [data-line="l02"]')).toHaveAttribute('data-quality', 'word');
  await clickControl(page, '#tl-mute');
  await expect(page.locator('#tl-mute')).toHaveAttribute('aria-pressed', 'true');
  const n = await page.evaluate(() => window.__speech.spoken.length);
  const l03 = await line(page, 'l03');
  await page.evaluate((t) => window.__app.seek(t), l03.start - 0.05);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__speech.spoken.length)).toBe(n);
  await expect(page.locator('#subtitles [data-line="l03"] .w')).not.toHaveCount(0);
});
