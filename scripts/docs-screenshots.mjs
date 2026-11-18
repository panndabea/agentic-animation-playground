// Regenerates the screenshots used by the filmmaker docs from the real app.
// Usage: npm run serve (in another shell), then `node scripts/docs-screenshots.mjs [baseUrl]`.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BASE = process.argv[2] || 'http://localhost:8080/';
const OUT = fileURLToPath(new URL('../docs/public/screenshots/', import.meta.url));
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const shot = (name) => page.screenshot({ path: `${OUT}${name}.png` });
const settle = (ms = 1500) => page.waitForTimeout(ms);
const ready = () => page.waitForFunction(() => window.__app?.schedule && window.__app?.views?.size > 0, null, { timeout: 120000 });

await page.goto(BASE);
await page.waitForSelector('#landing:not([hidden])', { timeout: 60000 });
await settle(); await shot('landing');

await page.goto(`${BASE}?landing=0&mocapSource=synthetic`);
await ready();
await page.click('#btn-scene90');
await page.waitForFunction(() => window.__app.scene?.actors?.length >= 8, null, { timeout: 120000 });
await settle(4000); await shot('stage-scene90');

const impact = await page.evaluate(() => window.__app.schedule.events.find((e) => /table_slam.*impact|lackner_table_slam@impact/.test(e.id || e.name || ''))?.time);
if (impact != null) { await page.evaluate((t) => window.__app.seek(t + 0.6), impact); await settle(3000); await shot('table-slam'); }

const drawer = async (sel, name, after) => { await page.click(sel); await settle(2000); if (after) await after(); await shot(name); await page.click(sel).catch(() => {}); await settle(800); };
await drawer('#tab-script', 'script');
await drawer('#tab-breakdown', 'breakdown');
await drawer('#tab-takes', 'takes');
await drawer('#tab-shots', 'shots');
await page.click('#btn-blocking'); await settle(2000);
await page.evaluate(() => window.__app.select?.('rothier'));
await settle(1500); await shot('blocking');
await page.click('#btn-blocking'); await settle(800);
await page.click('#tab-motion'); await settle(1500);
await page.click('#mocap-start').catch(() => {}); await settle(5000); await shot('motion');
await page.goto(`${BASE}?landing=0`); await ready();
await page.click('#btn-scene90'); await settle(4000);
await page.click('#tab-studio'); await settle(5000); await shot('studio');
await browser.close();
console.log(`screenshots written to ${OUT}`);
