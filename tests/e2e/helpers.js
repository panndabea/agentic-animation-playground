import { expect } from '@playwright/test';

/** Opens the app with a clean profile and collects runtime errors. */
export async function openApp(page, { demo } = {}) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('./?landing=0');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  if (demo === 'scene90') await page.evaluate(() => window.__app.openExample());
  else if (demo) { await revealControl(page, '#demo-select'); await page.selectOption('#demo-select', demo); }
  return errors;
}

/** Use the UI's disclosure controls before accessing a contextual tool. */
export async function revealControl(page, selector) {
  const target = page.locator(selector).first();
  await target.waitFor({ state: 'attached' });
  if (await target.isVisible()) return;
  const context = await target.evaluate((el) => ({
    library: !!el.closest('.gallery, .clip-player'), stage: !!el.closest('.stage-tools'),
    timeline: !!el.closest('.tl-controls, .tl-body, .cue-log'),
    pane: el.closest('.left-pane')?.id,
  }));
  if (context.library && !await page.locator('.gallery').isVisible()) await page.locator('#workflow-library').click();
  if (context.pane && !await page.locator(`#${context.pane}`).isVisible()) await page.locator(`#ltab-${context.pane.slice(5)}`).click();
  if (context.stage && !await page.locator('.stage-tools').isVisible()) await page.locator('#workflow-more').click();
  if (context.timeline && !await page.locator('#tl-body').isVisible()) await page.locator('#timeline-expand').click();
  const ancestors = await target.locator('xpath=ancestor::details').all();
  for (const details of ancestors) {
    if (await target.isVisible()) break;
    if (await details.getAttribute('open') === null) await details.locator(':scope > summary').click();
  }
}

export async function clickControl(page, selector, options) {
  // Retired public demo: retain mechanical coverage through the synthetic fixture.
  if (selector === '#btn-scene90') return page.evaluate(() => window.__app.openExample());
  await revealControl(page, selector);
  await page.click(selector, options);
}

export const appState = (page, fn, arg) => page.evaluate(fn, arg);

/** Semantic state of every actor at the current scene time. */
export const snapshot = (page) => page.evaluate(() => {
  const app = window.__app;
  return Object.fromEntries(app.scene.actors.map((a) => {
    const s = app.states.get(a.id) || {};
    return [a.id, {
      segment: s.segmentId || null,
      local: s.localTime == null ? null : Math.round(s.localTime * 1000) / 1000,
      lookAt: s.lookAt ? s.lookAt.targetActorId : null,
      frozen: !!s.frozenBy,
    }];
  }));
});
