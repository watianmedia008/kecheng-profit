const { chromium } = require('playwright-core');

(async () => {
  const browser = await chromium.launch({
    executablePath: '/home/watianmedia008/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome',
    headless: true,
    args: ['--no-sandbox']
  });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(120000);

  await page.goto('http://127.0.0.1:8894/', { waitUntil: 'networkidle' });

  // 1. 老师 tab
  await page.click('nav button[data-t="teacher"]');
  await page.waitForSelector('#teacher-list .row, #teacher-list .empty');
  await page.screenshot({ path: '/tmp/v1-teacher.png' });
  console.log('老师页文本:', (await page.$eval('#teacher-list', el => el.innerText)).replace(/\n/g,' | '));

  // 2. 班级 tab
  await page.click('nav button[data-t="config"]');
  await page.waitForSelector('#class-list .row');
  const teacherOpts = await page.$$eval('#cfg-teacher-id option', els => els.map(e => e.textContent + '=' + e.value));
  console.log('班级页老师下拉选项:', teacherOpts.join(' , '));
  await page.screenshot({ path: '/tmp/v2-class.png' });

  // 3. 录入 tab
  await page.click('nav button[data-t="entry"]');
  await page.waitForFunction(() => document.querySelectorAll('#sel-class option').length > 0);
  await page.selectOption('#sel-class', '1');
  await page.setInputFiles('#file', '/home/watianmedia008/.hermes/cache/images/img_a74bdd043b8f.jpg');
  await page.waitForSelector('#btn-recognize', { state: 'visible' });
  await page.click('#btn-recognize');
  await page.waitForSelector('#result-card', { state: 'visible', timeout: 120000 });
  await page.waitForSelector('#lesson-list .lesson-row', { timeout: 120000 });

  const payMode = await page.$eval('#pay-mode', el => el.value);
  const selLesson = await page.$eval('.lesson-row.sel', el => el.getAttribute('data-date'));
  const attended = await page.$eval('#attended', el => el.value);
  console.log('默认结算方式:', payMode, '| 默认选中课时:', selLesson, '| 实到:', attended);
  await page.screenshot({ path: '/tmp/v3-recog.png' });

  // 4. 现场改提成方式为 fixed300，保存
  await page.selectOption('#pay-mode', 'fixed300');
  await page.click('#btn-save');
  await page.waitForSelector('#calc-result', { state: 'visible' });
  await page.waitForTimeout(600);
  const calc = await page.$eval('#calc-result', el => el.innerText);
  console.log('结算结果:', calc.replace(/\n/g, ' | '));
  await page.screenshot({ path: '/tmp/v4-saved.png' });

  // 5. 报表 tab
  await page.click('nav button[data-t="report"]');
  await page.waitForSelector('#recent .row');
  await page.waitForTimeout(600);
  await page.screenshot({ path: '/tmp/v5-report.png', fullPage: true });
  console.log('--- 按班级 ---\n', await page.$eval('#by-class', el => el.innerText));
  console.log('--- 按老师 ---\n', await page.$eval('#by-teacher', el => el.innerText));
  console.log('--- 按学科 ---\n', await page.$eval('#by-subject', el => el.innerText));

  await browser.close();
  console.log('DONE');
})().catch(e => { console.error('FAIL:', e.message); process.exit(1); });
