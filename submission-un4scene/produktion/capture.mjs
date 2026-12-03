// Recreates neutral submission media from the real, locally served application.
// Run from the repository root: node submission-un4scene/produktion/capture.mjs
// Optional base URL: node submission-un4scene/produktion/capture.mjs http://localhost:8080/
import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { clickControl } from '../../tests/e2e/helpers.js';

const root = new URL('../', import.meta.url);
const screenshots = new URL('screenshots/', root);
const videoDir = new URL('video/', root);
const temporaryVideo = new URL('.aufnahme/', videoDir);
const base = process.argv[2] || 'http://localhost:8080/';
await mkdir(screenshots, { recursive: true });
await mkdir(temporaryVideo, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const failedRequests = [];
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: fileURLToPath(temporaryVideo), size: { width: 1440, height: 900 } } });
// No external AI, speech or pose-model request is needed for these media.
await context.route('**/*', (route) => new URL(route.request().url()).origin === new URL(base).origin
  ? route.continue() : route.abort('blockedbyclient'));
const page = await context.newPage();
page.setDefaultTimeout(30_000);
page.on('pageerror', (error) => errors.push(error.message));
page.on('requestfailed', (request) => failedRequests.push({ url: request.url(), error: request.failure()?.errorText }));
const startedAt = Date.now();
const chapters = [];
const mark = (text) => { const at = (Date.now() - startedAt) / 1000; chapters.push({ at, text }); console.log(`${at.toFixed(1)}s: ${text}`); };
const hold = (ms) => page.waitForTimeout(ms);
async function neutral() {
  const state = await page.evaluate(() => ({
    demo: window.__app.scene.meta.demo,
    names: window.__app.scene.actors.map((a) => a.name),
    dialogue: window.__app.scene.dialogue?.length || 0,
  }));
  expect(state).toEqual({ demo: 'group', names: ['Lena', 'Tom', 'Mara'], dialogue: 0 });
}
async function shot(name) {
  await neutral();
  await expect(page.locator('#toast')).not.toHaveClass(/show/);
  await page.screenshot({ path: fileURLToPath(new URL(name, screenshots)) });
  console.log(`Screenshot: ${name}`);
}

try {
  await page.goto(`${base}?landing=0`);
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  await neutral();
  await expect(page.locator('#toast')).not.toHaveClass(/show/, { timeout: 15_000 });
  mark('un4scene: Szenen im Browser gemeinsam erproben. Neutrale Demo mit drei Figuren.');
  await shot('01-buehne.png');
  await hold(5000);

  await page.click('#tl-play');
  mark('Lenas Aktion löst zeitlich verknüpfte Reaktionen von Tom und Mara aus.');
  await hold(6000);
  await page.locator('#scene-scrub').fill('0');
  await page.click('#tl-play');
  await hold(5000);
  await page.locator('#scene-scrub').fill('1.7');
  await page.click('#workflow-direct');
  await page.click('#timeline-expand');
  mark('Aktionen und abgeleitete Reaktionen werden über dieselbe Timeline geprüft.');
  await hold(1500);
  await shot('02-timeline.png');
  for (const t of ['0.4', '1.3', '2.1', '3.2', '1.7']) {
    await page.locator('#scene-scrub').fill(t);
    await hold(1800);
  }
  await page.click('#timeline-expand');

  await page.locator('#scene-scrub').fill('0.2');
  await page.click('#tab-studio');
  mark('Kameraeinstellungen zeigen denselben Moment aus verschiedenen Perspektiven.');
  await page.locator('.mon[data-id="camera_02"]').click();
  await hold(3000);
  await page.locator('#camera-lens').fill('50');
  await page.locator('#camera-lens').press('Enter');
  await hold(3000);
  await shot('03-kameras.png');
  await page.locator('.mon[data-id="camera_03"]').click();
  await hold(3000);
  await page.click('#st-focus-layout');
  await hold(3000);

  await page.click('#tab-stage');
  await page.click('#take-indicator');
  page.once('dialog', (dialog) => dialog.accept('Alternative'));
  await page.click('#take-new');
  await expect(page.locator('#take-indicator')).toContainText('Take B');
  mark('Ein eigener Take bewahrt die Ausgangsfassung für alternative Inszenierungen.');
  await expect(page.locator('#toast')).not.toHaveClass(/show/);
  await shot('04-takes.png');
  await hold(5000);
  if (await page.locator('#takes-drawer').isVisible()) await page.getByRole('button', { name: 'Close Takes', exact: true }).click();
  await expect(page.locator('#takes-drawer')).toBeHidden();

  await clickControl(page, '#btn-director');
  await page.locator('[data-example-id="trio_lena_hold"]').click();
  await page.click('#ai-generate');
  await expect(page.locator('#ai-proposal')).toContainText('prepared example');
  await expect(page.locator('#ai-apply')).toBeEnabled();
  await page.locator('#ai-proposal').scrollIntoViewIfNeeded();
  await expect(page.locator('#ai-apply')).toBeInViewport();
  mark('Vorbereitetes Regiebeispiel ohne Live-KI: prüfen, Vorschau ansehen, bewusst übernehmen.');
  await hold(2000);
  await shot('05-regievorschau.png');
  await hold(6000);
  await page.click('#ai-apply');
  await hold(5000);
  await page.click('#director-close');

  await page.click('#tab-stage');
  await page.locator('#scene-scrub').fill('0');
  await page.click('#tl-play');
  mark('Prototyp mit Mannequins und vorhandenen Clips. Kamerafahrten und integrierter Videoexport fehlen noch.');
  await hold(6000);
  await page.locator('#scene-scrub').fill('1.7');
  mark('Team un4scene: Henrike Wiemann · AI Expert | Omio Horo · Software Developer | Peer · Director');
  await hold(6000);
  expect(errors).toEqual([]);
  expect(failedRequests).toEqual([]);
  await neutral();
  const endedAt = (Date.now() - startedAt) / 1000;
  expect(endedAt).toBeLessThan(175);
  const video = page.video();
  await page.close();
  await context.close();
  await video.saveAs(fileURLToPath(new URL('demo-un4scene.webm', videoDir)));
  await video.delete();
  await rm(temporaryVideo, { recursive: true });
  const stamp = (s) => new Date(Math.round(s * 1000)).toISOString().slice(11, 23);
  const vtt = 'WEBVTT\n\n' + chapters.map((chapter, i) => `${i + 1}\n${stamp(chapter.at)} --> ${stamp(chapters[i + 1]?.at ?? endedAt)}\n${chapter.text}\n`).join('\n');
  await writeFile(new URL('demo-un4scene.de.vtt', videoDir), vtt);
  await writeFile(new URL('aufnahme-pruefung.json', import.meta.url), JSON.stringify({
    created: '2026-12-03', viewport: { width: 1440, height: 900 },
    durationApproxSeconds: endedAt, chapters, runtimeErrors: errors,
    failedRequests, scene: 'group', actors: ['Lena', 'Tom', 'Mara'],
    liveAIRequests: false,
  }, null, 2) + '\n');
  console.log(`Done: ${endedAt.toFixed(1)}s recording, five screenshots, no runtime errors.`);
} finally {
  await browser.close();
}
