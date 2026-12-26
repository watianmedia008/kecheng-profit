const { chromium } = require('playwright-core');
const EXE = '/home/watianmedia008/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome';
const IMG = '/home/watianmedia008/.hermes/cache/images/img_a74bdd043b8f.jpg';

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  await page.goto('http://127.0.0.1:8894/', { waitUntil: 'domcontentloaded' });

  // 切到录入
  await page.click('nav button[data-t="entry"]');
  await page.waitForTimeout(600);

  // 上传原图
  await page.setInputFiles('#file', IMG);
  await page.waitForSelector('#preview img', { timeout: 10000 });
  await page.click('#btn-recognize');
  console.log('识别中…（豆包视觉，约30-60秒）');

  // 等待可编辑表格渲染
  await page.waitForFunction(() => document.querySelectorAll('.att-row').length >= 1, null, { timeout: 180000 });
  await page.waitForTimeout(600);

  const info1 = await page.evaluate(() => ({
    rows: document.querySelectorAll('.att-row').length,
    count: document.querySelector('#att-count').textContent,
    selLesson: document.querySelector('.lesson-row.sel .pill')?.textContent || '',
    firstCell: document.querySelector('.att-cell').textContent,
    firstNm: document.querySelector('.att-row .nm').textContent,
  }));
  console.log('识别后:', JSON.stringify(info1, null, 0));
  await page.screenshot({ path: '/tmp/shot-table-1.png' });

  // 点第一个学生状态格（到课 -> 请假）
  await page.click('.att-cell');
  await page.waitForTimeout(300);
  const info2 = await page.evaluate(() => ({
    count: document.querySelector('#att-count').textContent,
    firstCell: document.querySelector('.att-cell').textContent,
  }));
  console.log('点1次后:', JSON.stringify(info2, null, 0));

  // 再点两次（请假 -> 未到 -> 到课）
  await page.click('.att-cell');
  await page.waitForTimeout(200);
  const info3 = await page.evaluate(() => ({ count: document.querySelector('#att-count').textContent, firstCell: document.querySelector('.att-cell').textContent }));
  console.log('点2次后:', JSON.stringify(info3, null, 0));
  await page.screenshot({ path: '/tmp/shot-table-2.png' });

  await browser.close();
  console.log('DONE');
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
