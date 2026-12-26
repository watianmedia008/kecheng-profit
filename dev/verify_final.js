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

  // 报表页内容
  const reportText = await page.evaluate(() => document.body.innerText);
  console.log('=== 报表页文本 ===');
  console.log(reportText.slice(0, 1500));

  // 学生页切到班级2看学生
  await page.click('nav button[data-t="students"]');
  await page.waitForTimeout(300);
  await page.selectOption('#stu-class', '2');
  await page.waitForTimeout(500);
  const class2Students = await page.evaluate(() => $('#stu-list').innerText.replace(/\n/g, ' | '));
  console.log('\n=== class2(17:00班) 学生页 ===');
  console.log(class2Students.slice(0, 600));

  await page.screenshot({ path: '/tmp/shot-final.png' });
  console.log('\nconsole 错误:', errors.length ? JSON.stringify(errors) : '无');
  await browser.close();
})();
