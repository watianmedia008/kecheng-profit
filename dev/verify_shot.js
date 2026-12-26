const { chromium } = require('playwright-core');
const EXE = '/home/watianmedia008/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome';
const IMG = '/home/watianmedia008/.hermes/cache/images/img_a74bdd043b8f.jpg';

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });

  // 1. 报表页截图
  let page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  await page.goto('http://127.0.0.1:8894/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: '/tmp/shot-report.png', fullPage: true });
  console.log('报表截图 OK');
  await page.close();

  // 2. 独立页面走录入流程截表格
  page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  await page.goto('http://127.0.0.1:8894/', { waitUntil: 'domcontentloaded' });
  await page.click('nav button[data-t="entry"]');
  await page.waitForTimeout(800);
  await page.setInputFiles('#file', IMG);
  await page.waitForSelector('#preview img', { timeout: 8000 });
  await page.click('#btn-recognize');
  await page.waitForFunction(() => document.querySelectorAll('.att-row').length >= 1, null, { timeout: 200000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: '/tmp/shot-table.png', fullPage: true });
  console.log('表格截图 OK');
  await page.close();

  await browser.close();
  console.log('DONE');
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
