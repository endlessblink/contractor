// Headless, muted screenshots of the mockups. Phone 390 wide, desktop 1280 wide.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ headless: true, args: ['--mute-audio'] });
  const names = ['clear', 'professional', 'creative', 'legal', 'standard'];
  for (const [tag, w, h] of [['phone', 390, 844], ['desktop', 1280, 900]]) {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    for (const n of names) {
      await p.goto('file://' + path.join(__dirname, `template-${n}.html`)); await p.waitForLoadState('networkidle');
      await p.evaluate(() => document.fonts.ready);
      await p.screenshot({ path: path.join(__dirname, `template-${n}-${tag}.png`), fullPage: true });
    }
    await p.close();
  }
  const p = await b.newPage({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 });
  await p.goto('file://' + path.join(__dirname, 'picker.html')); await p.waitForLoadState('networkidle'); await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: path.join(__dirname, 'picker-desktop.png') });
  await b.close();
})();
