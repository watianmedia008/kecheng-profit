const { chromium } = require('playwright-core');

(async () => {
  const exe = '/home/watianmedia008/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome';
  const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));

  await page.goto('http://127.0.0.1:8894/', { waitUntil: 'networkidle' });

  // 1) 建临时班级
  const cid = await page.evaluate(async () => {
    const r = await api('/api/classes', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '测试-临时班 19:00-20:00', teacher_id: 2, pay_mode: 'fixed300', price: 50, subject: '测试' }) });
    return r.id;
  });
  console.log('临时班级 id =', cid);

  // 2) 注入 mock（4 节已上完，实到人数各不同）+ 选中临时班 + renderRecog
  await page.evaluate((cid) => {
    const stu = ['郭婷婷','江嘉许','刘星宇','吴宪','张铭泽','蔡霖睿','闻峻珩','吴嘉润','陈沛霖','陈禹潼','王一诺','赵依宁','管奕程','熊睿'];
    const attFull = () => { const o = {}; stu.forEach(s => o[s] = '1'); return o; };
    const attMiss = (names) => { const o = attFull(); names.forEach(n => o[n] = '***'); return o; };
    RECOG = {
      class_name: '测试-临时班 19:00-20:00', class_time: '19:00-20:00',
      students: stu.map(s => ({ name: s, purchased: 20, remaining: 10 })),
      lessons: [
        { seq: 1, date: '2026-12-02', attended: 12, is_future: false, attendance: attMiss(['蔡霖睿','闻峻珩']) },
        { seq: 2, date: '2026-12-09', attended: 13, is_future: false, attendance: attMiss(['管奕程']) },
        { seq: 3, date: '2026-12-16', attended: 13, is_future: false, attendance: attMiss(['熊睿']) },
        { seq: 4, date: '2026-12-23', attended: 14, is_future: false, attendance: attFull() },
        { seq: 5, date: '2026-12-30', attended: 0, is_future: true, attendance: {} },
      ],
    };
    // 切到「录入」tab（btn-save 在 tab-entry 里）
    document.querySelectorAll('nav button').forEach(x => x.classList.remove('on'));
    document.querySelector('nav button[data-t="entry"]').classList.add('on');
    document.querySelectorAll('.tab').forEach(x => x.classList.remove('on'));
    document.querySelector('#tab-entry').classList.add('on');
    return loadClassSelect().then(() => { $('#sel-class').value = cid; renderRecog(); });
  }, cid);

  const before = await page.evaluate(() => SEL_DATES.size);
  console.log('保存前勾选课时数 =', before);

  // 诊断 result-card / btn-save 可见性
  const diag = await page.evaluate(() => ({
    resultCardDisplay: document.querySelector('#result-card').style.display,
    btnSaveOffsetParent: document.querySelector('#btn-save').offsetParent !== null,
    btnSaveRect: (() => { const r = document.querySelector('#btn-save').getBoundingClientRect(); return { w: r.width, h: r.height }; })(),
  }));
  console.log('诊断:', JSON.stringify(diag));

  // 3) 点击保存
  await page.click('#btn-save');

  // 4) 等待完成
  await page.waitForFunction(() => document.querySelector('#btn-save').textContent.includes('已保存'), { timeout: 15000 });
  const savedText = await page.evaluate(() => document.querySelector('#calc-result').innerText);
  console.log('保存结果卡：\n' + savedText.replace(/\n/g, ' | '));

  // 5) 验证 records
  const recs = await page.evaluate(async () => await api('/api/records'));
  const myRecs = recs.filter(r => r.class_id === cid);
  console.log('\n临时班记录数 =', myRecs.length);
  myRecs.sort((a, b) => a.lesson_date < b.lesson_date ? -1 : 1);
  myRecs.forEach(r => console.log(`  ${r.lesson_date}  实到${r.attended}  收入${r.income}  成本${r.cost}  利润${r.profit}`));

  console.log('\n=== console/page 错误 ===');
  console.log(errors.length ? errors.join('\n') : '（无错误）');

  const ok = myRecs.length === 4
    && myRecs.map(r => r.attended).join(',') === '12,13,13,14'
    && myRecs.map(r => r.income).join(',') === '600,650,650,700'
    && errors.length === 0;

  // 清理临时数据
  await page.evaluate(async (cid) => {
    const recs = await api('/api/records');
    for (const r of recs) if (r.class_id === cid) await api('/api/records/' + r.id, { method: 'DELETE' });
    await api('/api/classes/' + cid, { method: 'DELETE' });
  }, cid);
  console.log('（临时数据已清理）');

  await browser.close();
  console.log('\n' + (ok ? '✅ 端到端通过：一次保存 4 节，实到/收入全部正确落库' : '❌ 端到端失败'));
  process.exit(ok ? 0 : 1);
})();
