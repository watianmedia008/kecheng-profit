const { chromium } = require('playwright-core');

(async () => {
  const exe = '/home/watianmedia008/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome';
  const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));

  await page.goto('http://127.0.0.1:8894/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);

  // mock api：返回 3 条不同月份的记录（10/11/12月，利润 30/60/90）
  await page.evaluate(() => {
    const orig = api;
    api = async (path, opt) => {
      if (path === '/api/records') {
        return [
          { id: 1, class_name: '测试A班', lesson_date: '2026-10-05', attended: 1, income: 50, cost: 20, profit: 30, teacher: 't', pay_mode: 'head20', subject: 's' },
          { id: 2, class_name: '测试B班', lesson_date: '2026-11-15', attended: 2, income: 100, cost: 40, profit: 60, teacher: 't', pay_mode: 'head20', subject: 's' },
          { id: 3, class_name: '测试C班', lesson_date: '2026-12-20', attended: 3, income: 150, cost: 60, profit: 90, teacher: 't', pay_mode: 'head20', subject: 's' },
        ];
      }
      return orig(path, opt);
    };
  });

  const read = (mode) => page.evaluate(async (m) => {
    setRange(m);
    await new Promise(r => setTimeout(r, 150));
    return {
      label: $('#sum-range-label').textContent,
      sum: $('#sum-month').textContent,
      note: $('#month-note').textContent,
      start: RANGE.start, end: RANGE.end,
      byClass: $('#by-class').textContent.replace(/\s+/g, ' '),
    };
  }, mode);

  const month = await read('month');
  const three = await read('3month');
  const all = await read('all');

  console.log('=== 默认「本月」===');
  console.log('  标签:', month.label, '| 区间:', month.start, '~', month.end);
  console.log('  盈亏:', month.sum, '(应为 ¥90，只含12月)');
  console.log('  说明:', month.note);
  console.log('  班级汇总含:', month.byClass.includes('测试C班'), '/ 不含10月A班:', !month.byClass.includes('测试A班'));

  console.log('=== 「最近三个月」===');
  console.log('  区间:', three.start, '~', three.end, '| 盈亏:', three.sum, '(应为 ¥180)');

  console.log('=== 「全部」===');
  console.log('  区间:', JSON.stringify(all.start), '~', JSON.stringify(all.end), '| 盈亏:', all.sum, '(应为 ¥180)');

  const ok =
    month.sum === '¥90' && month.label === '本月盈亏' &&
    month.start === '2026-12-01' && month.end === '2026-12-31' &&
    month.byClass.includes('测试C班') && !month.byClass.includes('测试A班') &&
    three.start === '2026-10-01' && three.end === '2026-12-31' && three.sum === '¥180' &&
    all.start === '' && all.end === '' && all.sum === '¥180';

  console.log('\n=== console 错误 ===');
  console.log(errors.length ? errors.join('\n') : '（无错误）');
  console.log('\n' + (ok ? '✅ 区间筛选验证通过' : '❌ 验证失败'));
  await browser.close();
  process.exit(ok ? 0 : 1);
})();
