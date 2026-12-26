const { chromium } = require('playwright-core');
const EXE = '/home/watianmedia008/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome';

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  await page.goto('http://127.0.0.1:8894/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelectorAll('.row, [id="report"] *').length > 0, null, { timeout: 8000 }).catch(()=>{});
  await page.waitForTimeout(1500);
  await page.screenshot({ path: '/tmp/shot-report.png', fullPage: true });
  console.log('报表截图完成');
  await browser.close();
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
