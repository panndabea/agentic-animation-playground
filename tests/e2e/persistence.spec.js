import { test, expect } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import { openApp, clickControl, revealControl } from './helpers.js';

test('export / import / autosave / reset', async ({ page }, testInfo) => {
  const errors = await openApp(page, { demo: 'group' });
  await page.evaluate(() => sessionStorage.setItem('aap.nebius.key', 'sk-test-SHOULD-NOT-LEAK'));
  await revealControl(page, '#in-name'); await page.fill('#in-name', 'Lena Export');
  await page.locator('#in-name').press('Enter');

  const [dl] = await Promise.all([page.waitForEvent('download'), clickControl(page, '#btn-export')]);
  const file = testInfo.outputPath('scene.json');
  await dl.saveAs(file);
  const text = await readFile(file, 'utf8');
  expect(text).not.toContain('sk-test');
  expect(text.toLowerCase()).not.toContain('authorization');
  const project = JSON.parse(text);
  expect(project.format).toBe("agentic-animation-playground/project");
  expect(text).not.toContain("sk-test");
  const data = project.scene;
  expect(data.format).toBe('agentic-animation-playground/scene');
  expect(data.actors.map((a) => a.name)).toContain('Lena Export');
  expect(data.actions[0].markers[0].id).toBe('impact');
  expect(data.rules.length).toBeGreaterThanOrEqual(3);
  for (const k of ['id', 'name', 'position', 'currentAnimation', 'emotion']) expect(data.actors[0]).toHaveProperty(k);

  // autosave survives reload
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  expect(await page.evaluate(() => window.__app.scene.actors[0].name)).toBe('Lena Export');

  // import a modified scene, including a smuggled key that must be dropped
  data.actors[1].name = 'Imported Tom';
  data.apiKey = 'sk-test-SHOULD-NOT-LEAK';
  const mod = testInfo.outputPath('mod.json');
  await writeFile(mod, JSON.stringify(data));
  await page.setInputFiles('#file-import', mod);
  await expect(page.locator('.actor-tab').nth(1)).toHaveText('Imported Tom');
  expect(await page.evaluate(() => JSON.stringify(window.__app.scene))).not.toContain('sk-test');

  // unknown clips are dropped with a warning, never invented
  const odd = testInfo.outputPath('odd.json');
  await writeFile(odd, JSON.stringify({ ...data, actions: [...data.actions, { id: 'x', actorId: 'lena', clip: 'Moonwalk_Invented', start: 0 }] }));
  await page.setInputFiles('#file-import', odd);
  await expect(page.locator('#toast')).toContainText('warning');
  expect(await page.evaluate(() => window.__app.scene.actions.map((a) => a.clip))).not.toContain('Moonwalk_Invented');

  // a file that is not a scene is rejected without changing the current scene
  const bad = testInfo.outputPath('bad.json');
  await writeFile(bad, JSON.stringify({ hello: 'world' }));
  await page.setInputFiles('#file-import', bad);
  await expect(page.locator('#toast')).toContainText('Import failed');
  expect(await page.evaluate(() => window.__app.scene.actors[1].name)).toBe('Imported Tom');

  page.once('dialog', (d) => d.accept());
  await clickControl(page, '#btn-reset');
  await expect(page.locator('.actor-tab').nth(1)).toHaveText('Tom');
  expect(errors).toEqual([]);
});
