import { test, expect } from '@playwright/test';
import { MACBETH_SOURCE } from '../../js/core/macbeth-source.js';
import { openApp, clickControl } from './helpers.js';

test('Macbeth starts with original text, builds Take A, then creates a separate staging in Take B', async ({ page }) => {
  const errors = await openApp(page);
  await clickControl(page, '#btn-macbeth');
  await expect(page.locator('body')).toHaveAttribute('data-workspace', 'scene');
  expect(await page.evaluate(() => window.__app.scene.actors.length)).toBe(0);
  await page.screenshot({ path: 'test-results/macbeth-preparation.png' });
  await page.getByRole('button', { name: 'Drehbuch ansehen', exact: true }).click();
  expect(await page.locator('#macbeth-original').textContent()).toBe(MACBETH_SOURCE);
  await expect(page.locator('#script-page')).toContainText('You know your own degrees');
  await page.screenshot({ path: 'test-results/macbeth-original.png' });
  // Freely navigating to directing early still offers the required stage step.
  await page.click('#workflow-direct');
  await expect(page.locator('#workflow-next')).toHaveText('3D-Szene aufbauen →');
  await page.click('#workflow-next');
  await expect(page.locator('body')).toHaveAttribute('data-workspace', 'stage');
  expect(await page.evaluate(() => ({ actors: window.__app.scene.actors.length, actions: window.__app.scene.actions.length, lines: window.__app.scene.dialogue.length })))
    .toEqual({ actors: 9, actions: 0, lines: 56 });
  const base = await page.evaluate(() => JSON.stringify(window.__app.base));
  await expect(page.locator('#workflow-next')).toHaveText('Eigene Inszenierung anlegen →');
  await page.screenshot({ path: 'test-results/macbeth-base.png' });
  await page.click('#workflow-next');
  await expect(page.locator('body')).toHaveAttribute('data-workspace', 'direct');
  expect(await page.evaluate(() => JSON.stringify(window.__app.base))).toBe(base);
  expect(await page.evaluate(() => window.__app.schedule.warnings)).toEqual([]);
  expect(await page.evaluate(() => window.__app.scene.cameras.length)).toBe(4);
  await page.getByRole('button', { name: 'Banquo erscheint', exact: true }).click();
  expect(await page.evaluate(() => window.__app.views.get('banquo_ghost').group.visible)).toBe(true);
  const pose = await page.evaluate(() => JSON.stringify(window.__app.sceneState));
  await page.locator('#scene-scrub').fill('0');
  expect(await page.evaluate(() => window.__app.views.get('banquo_ghost').group.visible)).toBe(false);
  await page.getByRole('button', { name: 'Banquo erscheint', exact: true }).click();
  expect(await page.evaluate(() => JSON.stringify(window.__app.sceneState))).toBe(pose);
  await page.screenshot({ path: 'test-results/macbeth-ghost.png' });
  // Every disappearance must also affect the real Three.js graph on a direct jump.
  const states = await page.evaluate(() => {
    const app = window.__app;
    return ['mb_ghost_disappears', 'mb_ghost_returns', 'mb_ghost_leaves'].map((id) => {
      app.seek(app.schedule.segById.get(id).start);
      return app.views.get('banquo_ghost').group.visible;
    });
  });
  expect(states).toEqual([false, true, false]);
  await page.click('#tab-studio');
  await expect(page.locator('.mon:not(.empty)')).toHaveCount(4);
  await page.screenshot({ path: 'test-results/macbeth-cameras.png' });
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  expect(await page.evaluate(() => window.__app.project.script.revisions[0].text)).toBe(MACBETH_SOURCE);
  expect(await page.evaluate(() => window.__app.take().label)).toBe('B');
  expect(await page.evaluate(() => window.__app.scene.actions.length)).toBeGreaterThan(20);
  const root = await page.evaluate(() => {
    const a = window.__app; a.setActiveTake(a.takes()[0].id); return { actions: a.scene.actions.length, cameras: a.scene.cameras.length };
  });
  expect(root).toEqual({ actions: 0, cameras: 1 });
  expect(errors).toEqual([]);
});

test('Macbeth landing opens source first and its curated evidence is verified without an API key', async ({ page }) => {
  await openApp(page);
  await page.click('#btn-projects');
  await expect(page.locator('#landing')).not.toContainText('KREUZZUG');
  await page.screenshot({ path: 'test-results/macbeth-landing.png' });
  await page.click('#start-macbeth');
  expect(await page.evaluate(() => window.__app.scene.actors)).toEqual([]);
  await page.getByRole('button', { name: 'Drehbuch ansehen', exact: true }).click();
  await page.click('#script-analyze');
  await expect(page.locator('#bd-origin')).toContainText('written by hand');
  const evidence = await page.evaluate(() => {
    const b = window.__app.project.breakdown;
    return [b.location, ...b.characters, ...b.setElements, ...b.props, ...b.actions, ...b.findings].flatMap((x) => x.evidence).map((e) => e.located);
  });
  expect(evidence.length).toBeGreaterThan(10); expect(evidence.every(Boolean)).toBe(true);
  await page.screenshot({ path: 'test-results/macbeth-breakdown.png' });
  await page.click('#bd-assemble');
  expect(await page.evaluate(() => window.__app.scene.dialogue.length)).toBe(56);
});
