const { chromium } = require('playwright-core');

(async () => {
  const exe = '/home/watianmedia008/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome';
  const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 480, height: 900 } });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));

  await page.goto('http://127.0.0.1:8894/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);

  const monthNote = await page.evaluate(() => document.querySelector('#month-note')?.textContent || '');
  const byClass = await page.evaluate(() => document.querySelector('#by-class')?.innerText || '');
  const salary = await page.evaluate(() => document.querySelector('#teacher-salary')?.innerText || '');

  console.log('本月标注:', monthNote);
  console.log('\n=== 按班级汇总 ===\n' + byClass);
  console.log('\n=== 老师月工资 ===\n' + salary);
  console.log('\nconsole 错误:', errors.length ? errors.join('\n') : '无');

  await browser.close();
})();
