import { test, expect } from '@playwright/test';
import { openApp, clickControl } from './helpers.js';
import { MACBETH_SOURCE } from '../../js/core/macbeth-source.js';

async function hall(page) {
  const errors = await openApp(page);
  await clickControl(page, '#btn-macbeth'); await page.click('#overview-open-stage');
  return errors;
}

test('fortress hall renders candles and derives the extinguishing cue from Banquo, including backwards seek', async ({ page }) => {
  const errors = await hall(page);
  expect(await page.evaluate(() => window.__app.stage.env)).toBe('banquet_hall');
  expect(await page.evaluate(() => window.__app.pieces.object('hall_shell').getObjectByName('portal_lintel') !== undefined)).toBe(true);
  expect(await page.evaluate(() => [...window.__app.propsView.meshes.values()].filter((m) => m.userData.flames?.visible).length)).toBe(6);
  await page.screenshot({ path: 'test-results/banquet-hall-stage.png' });
  const original = await page.evaluate(() => JSON.stringify(window.__app.base));
  await page.click('#workflow-next');
  const inspect = await page.evaluate(() => {
    const app = window.__app; const t = app.schedule.segById.get('mb_ghost_appears').start;
    const m = app.propsView.meshes.get('banquo_candle');
    app.seek(t - .1); const before = m.userData.flames.visible;
    app.seek(t); const at = { lit: app.sceneState.props.banquo_candle.lit, flame: m.userData.flames.visible, light: m.userData.candleLight.intensity };
    app.seek(0); const back = m.userData.flames.visible;
    app.seek(t); return { before, at, back, warnings: app.schedule.warnings };
  });
  expect(inspect).toEqual({ before: true, at: { lit: false, flame: false, light: 0 }, back: true, warnings: [] });
  expect(await page.evaluate(() => JSON.stringify(window.__app.base))).toBe(original);
  expect(await page.evaluate(() => window.__app.project.script.revisions[0].text)).toBe(MACBETH_SOURCE);
  await page.screenshot({ path: 'test-results/banquet-hall-ghost.png' });
  await page.click('#tab-studio');
  await expect(page.locator('.mon:not(.empty)')).toHaveCount(4);
  await page.screenshot({ path: 'test-results/banquet-hall-cameras.png' });
  expect(errors).toEqual([]);
});

test('candle placement, initial flame and reviewed lighting cues remain local to the active Take', async ({ page }) => {
  const errors = await hall(page); await page.click('#workflow-next');
  await page.evaluate(() => { const a = window.__app; a.seek(0); a.library.show('scene'); a.selectPiece('banquet_candelabrum_0'); });
  await expect(page.locator('#candle-state')).toHaveText('Kerze brennt');
  await page.locator('#piece-panel').getByLabel('X', { exact: true }).fill('-2');
  await page.locator('#piece-panel').getByLabel('X', { exact: true }).press('Tab');
  await expect.poll(() => page.evaluate(() => window.__app.propsView.meshes.get('banquet_candelabrum_0').position.x)).toBe(-2);
  await page.uncheck('#candle-initial-lit');
  await expect.poll(() => page.evaluate(() => window.__app.sceneState.props.banquet_candelabrum_0.lit)).toBe(false);
  await page.check('#candle-initial-lit');
  await page.evaluate(() => window.__app.seek(3));
  const actions = await page.evaluate(() => window.__app.scene.actions.length);
  await page.click('#prop-extinguish');
  await expect(page.locator('#ai-apply')).toBeEnabled();
  expect(await page.evaluate(() => window.__app.scene.actions.length)).toBe(actions);
  await page.click('#ai-apply');
  await page.evaluate(() => window.__app.seek(3));
  expect(await page.evaluate(() => window.__app.sceneState.props.banquet_candelabrum_0.lit)).toBe(false);
  await page.evaluate(() => { const a = window.__app; a.setActiveTake(a.takes()[0].id); });
  expect(await page.evaluate(() => ({ x: window.__app.scene.props[0].position[0], lit: window.__app.sceneState.props.banquet_candelabrum_0.lit }))).toEqual({ x: -1.5, lit: true });
  expect(errors).toEqual([]);
});
