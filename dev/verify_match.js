const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ executablePath: '/home/watianmedia008/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome' });
  const page = await browser.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));

  await page.goto('http://127.0.0.1:8894/', { waitUntil: 'networkidle' });

  const res = await page.evaluate(async () => {
    await loadClassSelect();  // 触发班级加载（录入页用的加载函数）
    const out = {};
    out.classes = CLASSES.map(c => ({ id: c.id, name: c.name }));
    out.s1 = matchClass('新祝桥周三自然拼读 18:00-19:00');
    out.s2 = matchClass('新祝桥周三自然拼读 17:00-18:00');
    out.s3 = matchClass('新祝桥周四自然拼读 18:00-19:00');
    out.s4 = matchClass('新祝桥周六素描 10:00-11:30');
    out.s5 = matchClass('党群周四PU1 18:20-19:20');
    out.s6 = matchClass('党群周四PU1 18:00-19:00');
    out.map1 = out.s1 ? out.s1.id : null;
    out.map2 = out.s2 ? out.s2.id : null;
    out.map3 = out.s3 ? out.s3.id : null;
    out.map4 = out.s4 ? out.s4.id : null;
    out.map5 = out.s5 ? out.s5.id : null;
    out.map6 = out.s6 ? out.s6.id : null;
    return out;
  });

  console.log('班级列表:', JSON.stringify(res.classes));
  console.log('s1 周三18:00  →', res.map1, '(期望 1)');
  console.log('s2 周三17:00  →', res.map2, '(期望 2)');
  console.log('s3 周四18:00  →', res.map3, '(期望 null，关键)');
  console.log('s4 陌生班     →', res.map4, '(期望 null)');
  console.log('s5 党群周四PU1 18:20  →', res.map5, '(期望 9)');
  console.log('s6 党群周四PU1 18:00  →', res.map6, '(期望 null)');
  console.log('JS 错误:', errors.length ? JSON.stringify(errors) : '无');

  const pass =
    res.map1 === 1 &&
    res.map2 === 2 &&
    res.map3 === null &&
    res.map4 === null &&
    res.map5 === 9 &&
    res.map6 === null &&
    errors.length === 0;
  console.log(pass ? '✅ 全部通过' : '❌ 有失败');
  await browser.close();
  process.exit(pass ? 0 : 1);
})();
