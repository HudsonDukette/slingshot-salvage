// Renders tools/cover.html in headless Chromium and saves cover.png (630x500) at the demo root.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 630, height: 500 }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.join(__dirname, 'cover.html'), { waitUntil: 'load' });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(__dirname, '..', 'cover.png'), clip: { x: 0, y: 0, width: 630, height: 500 } });
  await browser.close();
  console.log('cover.png written');
})().catch(e => { console.error('make-cover failed:', e); process.exit(1); });
