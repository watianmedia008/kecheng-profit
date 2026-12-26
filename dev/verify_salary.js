const { chromium } = require('playwright-core');

(async () => {
  const exe = '/home/watianmedia008/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome';
  const browser = await chromium.launch({ executablePath: exe, headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));

  await page.goto('http://127.0.0.1:8894/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);

  const note = await page.evaluate(() => $('#month-note').textContent);
  const salary = await page.evaluate(() => $('#teacher-salary').innerText.replace(/\n/g, ' | '));
  console.log('本月标注:', note);
  console.log('老师月工资:', salary);
  await page.screenshot({ path: '/tmp/shot-salary.png', fullPage: true });

  console.log('console 错误:', errors.length ? JSON.stringify(errors) : '无');
  await browser.close();
})();
