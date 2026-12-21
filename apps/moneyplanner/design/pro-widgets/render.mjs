#!/usr/bin/env node
// Renders each screen of mockups.html (light and dark side by side) to <screen>.png next to this file, at 2x.
// Free and local (Playwright's Chromium).   node apps/moneyplanner/design/pro-widgets/render.mjs
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 1000 }, deviceScaleFactor: 2 });
  const url = pathToFileURL(join(here, "mockups.html")).href;
  await page.goto(url);
  const ids = await page.$$eval('section.screen', (s) => s.map((e) => e.id));
  for (const id of ids) {
    await page.goto(`${url}?s=${id}`);
    await page.evaluate(() => document.fonts.ready);
    await page.locator(`#${id}`).screenshot({ path: join(here, `${id}.png`) });
    console.log(`${id}.png`);
  }
} finally {
  await browser.close();
}
