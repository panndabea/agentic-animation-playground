import { expect } from '@playwright/test';

export async function mapPoint(page, x, z) {
  return page.locator('#board-map').evaluate((el, { x, z }) => {
    const p = el.createSVGPoint(); p.x = x; p.y = z; const q = p.matrixTransform(el.getScreenCTM()); return { x: q.x, y: q.y };
  }, { x, z });
}
export async function clickPoint(page, x, z) { const p = await mapPoint(page, x, z); await page.mouse.click(p.x, p.y); }

export async function pairBoard(host, browser, { width = 1024, height = 768 } = {}) {
  await host.click('#board-connect');
  const stun = host.locator('#board-stun'); if (await stun.isChecked()) await stun.uncheck();
  await host.click('#board-add-device');
  const peer = host.locator('.board-peer').last();
  const url = await peer.locator('.board-offer').inputValue({ timeout: 15000 });
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true });
  const page = await context.newPage(); page.setDefaultTimeout(20000); page.setDefaultNavigationTimeout(60000);
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true', { timeout: 60000 });
  await expect(page.locator('#landing')).toBeHidden();
  const answer = await page.locator('#board-answer').inputValue({ timeout: 15000 });
  await peer.locator('.board-answer-input').fill(answer); await peer.locator('.board-answer-input').dispatchEvent('change');
  await expect(peer.locator('.board-peer-state')).toHaveText('connected', { timeout: 20000 });
  await expect(page.locator('#board-presence')).toContainText('Connected', { timeout: 20000 });
  const hostContext = await host.evaluate(() => window.__app.board.session.context);
  await expect.poll(() => page.evaluate(() => window.__app.board.session.context)).toBe(hostContext);
  await host.click('#board-devices-close');
  return { page, context, errors };
}
