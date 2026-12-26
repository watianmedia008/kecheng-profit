const { chromium } = require('playwright-core');
(async () => {
  const exe = '/home/watianmedia008/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome';
  const b = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://127.0.0.1:8894/', { waitUntil: 'networkidle' });
  await p.waitForTimeout(600);
  const r = await p.evaluate(() => ({
    label: $('#sum-range-label').textContent,
    month: $('#sum-month').textContent,
    all: $('#sum-all').textContent,
    note: $('#month-note').textContent,
    byClass: $('#by-class').textContent.replace(/\s+/g,' '),
    salary: $('#teacher-salary').textContent.replace(/\s+/g,' '),
  }));
  console.log('标签:', r.label);
  console.log('本月盈亏:', r.month, '| 累计盈亏:', r.all);
  console.log('说明:', r.note);
  console.log('班级汇总:', r.byClass);
  console.log('老师工资:', r.salary);
  console.log('JS错误:', errs.length ? errs.join(';') : '无');
  await b.close();
})();
