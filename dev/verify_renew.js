const { chromium } = require('playwright-core');
const path = require('path');

(async () => {
  const exe = '/home/watianmedia008/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome';
  const browser = await chromium.launch({ executablePath: exe, headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));

  await page.goto('http://127.0.0.1:8894/', { waitUntil: 'networkidle' });

  // 1) matchClass 按时间区分测试
  const matchTest = await page.evaluate(() => {
    const results = {};
    results['17:00'] = matchClass('新祝桥周三自然拼读 17:00-18:00');
    results['18:00'] = matchClass('新祝桥周三自然拼读 18:00-19:00');
    results['全角17'] = matchClass('新祝桥周三自然拼读17：00-18：00');
    return {
      c17: results['17:00'] ? results['17:00'].id : null,
      c18: results['18:00'] ? results['18:00'].id : null,
      c17full: results['全角17'] ? results['全角17'].id : null,
    };
  });
  console.log('matchClass 测试:', JSON.stringify(matchTest));

  // 2) 切换到学生 tab
  await page.click('nav button[data-t="students"]');
  await page.waitForTimeout(500);
  const stuClasses = await page.evaluate(() => $('#stu-class').options.length);
  const stuList = await page.evaluate(() => $('#stu-list').innerText.slice(0, 300));
  console.log('学生页 班级下拉选项数:', stuClasses);
  console.log('学生列表预览:', stuList.replace(/\n/g, ' | '));

  // 3) 截图
  await page.screenshot({ path: '/tmp/shot-students.png' });

  console.log('console 错误:', errors.length ? JSON.stringify(errors) : '无');
  await browser.close();
})();
