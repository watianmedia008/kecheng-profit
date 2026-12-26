const { chromium } = require('playwright-core');

(async () => {
  const browser = await chromium.launch({
    executablePath: '/home/watianmedia008/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } }); // 手机尺寸
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push('[console.error] ' + m.text()); });
  page.on('pageerror', e => errors.push('[pageerror] ' + e.message));

  await page.goto('http://127.0.0.1:8894/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);

  console.log('=== 页面标题 ===', await page.title());

  // 报表 tab 初始内容
  const sumToday = await page.textContent('#sum-today');
  const sumMonth = await page.textContent('#sum-month');
  const sumAll = await page.textContent('#sum-all');
  console.log('今日/本月/累计盈亏:', sumToday, '/', sumMonth, '/', sumAll);
  console.log('按班级汇总:', (await page.textContent('#by-class')).trim().slice(0, 120));
  console.log('最近记录条数:', await page.locator('#recent .row').count());

  // 切到班级 tab
  await page.click('nav button[data-t="config"]');
  await page.waitForTimeout(500);
  console.log('班级列表:', (await page.textContent('#class-list')).trim().slice(0, 200));

  // 切到录入 tab
  await page.click('nav button[data-t="entry"]');
  await page.waitForTimeout(500);
  console.log('班级下拉选项数:', await page.locator('#sel-class option').count());

  console.log('=== JS 错误 ===');
  console.log(errors.length ? errors.join('\n') : '无 JS 错误 ✅');

  // 截图
  await page.screenshot({ path: '/tmp/kecheng-report.png' });
  console.log('报表截图: /tmp/kecheng-report.png');

  await browser.close();
})().catch(e => { console.error('脚本失败:', e); process.exit(1); });
