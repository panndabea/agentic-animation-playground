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
  if (demo) await page.selectOption('#demo-select', demo);
  return errors;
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
