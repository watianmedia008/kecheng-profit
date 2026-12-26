const { chromium } = require('playwright-core');

(async () => {
  const exe = '/home/watianmedia008/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome';
  const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));

  await page.goto('http://127.0.0.1:8894/', { waitUntil: 'networkidle' });

  // 注入 mock 识别结果（模拟 17:00 班，含 5 节课，其中 4 节已上完 + 1 节未来）
  const result = await page.evaluate(() => {
    const stu = ['郭婷婷','江嘉许','刘星宇','吴宪','张铭泽','蔡霖睿','闻峻珩','吴嘉润','陈沛霖','陈禹潼','王一诺','赵依宁','管奕程','熊睿'];
    const att = (n) => { const o = {}; stu.forEach(s => o[s] = '1'); return o; };
    window.RECOG = RECOG = {
      class_name: '新祝桥周三自然拼读 17:00-18:00',
      class_time: '17:00-18:00',
      students: stu.map(s => ({ name: s, purchased: 20, remaining: 10 })),
      lessons: [
        { seq: 14, date: '2026-12-02', attended: 12, is_future: false, attendance: att() },
        { seq: 15, date: '2026-12-09', attended: 13, is_future: false, attendance: att() },
        { seq: 16, date: '2026-12-16', attended: 13, is_future: false, attendance: att() },
        { seq: 17, date: '2026-12-23', attended: 14, is_future: false, attendance: att() },
        { seq: 18, date: '2026-12-30', attended: 0, is_future: true, attendance: {} },
      ],
    };
    // 确保两个班已加载
    return loadClassSelect().then(() => {
      renderRecog();
      return {
        selDatesSize: SEL_DATES.size,
        checkedCount: document.querySelectorAll('.ck-save:checked').length,
        totalLessons: document.querySelectorAll('.lesson-row').length,
        selDates: [...SEL_DATES],
      };
    });
  });

  console.log('默认勾选课时数 (SEL_DATES.size):', result.selDatesSize);
  console.log('checkbox 勾选数:', result.checkedCount);
  console.log('课时行总数:', result.totalLessons);
  console.log('勾选日期:', JSON.stringify(result.selDates));

  console.log('\n=== console/page 错误 ===');
  console.log(errors.length ? errors.join('\n') : '（无错误）');

  await browser.close();

  // 断言
  const ok = result.selDatesSize === 4 && result.checkedCount === 4 && result.totalLessons === 5 && errors.length === 0;
  console.log('\n' + (ok ? '✅ 验证通过：默认勾选所有已上完的课（4节），未来课不勾选，无 JS 错误' : '❌ 验证失败'));
  process.exit(ok ? 0 : 1);
})();
