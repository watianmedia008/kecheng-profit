const { chromium } = require('playwright-core');
const EXE = '/home/watianmedia008/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome';
const IMG = '/home/watianmedia008/.hermes/cache/images/img_a74bdd043b8f.jpg';

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  page.on('console', m => { if (m.type() === 'error') console.log('JS错误:', m.text()); });
  await page.goto('http://127.0.0.1:8894/', { waitUntil: 'domcontentloaded' });
  await page.click('nav button[data-t="entry"]');
  await page.waitForTimeout(600);
  await page.setInputFiles('#file', IMG);
  await page.waitForSelector('#preview img', { timeout: 10000 });
  await page.click('#btn-recognize');
  await page.waitForFunction(() => document.querySelectorAll('.att-row').length >= 1, null, { timeout: 180000 });
  await page.waitForTimeout(400);

  // 把第一个学生（刘昌鑫）改成请假
  await page.click('.att-cell');
  await page.waitForTimeout(200);
  const before = await page.evaluate(() => ({ count: document.querySelector('#att-count').textContent, pay: document.querySelector('#pay-mode').value }));
  console.log('保存前 实到/提成:', JSON.stringify(before));

  // 保存
  await page.click('#btn-save');
  await page.waitForFunction(() => document.querySelector('#btn-save').textContent.includes('已保存'), null, { timeout: 15000 });
  console.log('保存完成 ✅');
  await page.screenshot({ path: '/tmp/shot-table-save.png' });
  await browser.close();
  console.log('DONE');
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
