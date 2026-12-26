const { chromium } = require('playwright-core');
const IMG = '/home/watianmedia008/.hermes/cache/images/img_a74bdd043b8f.jpg';
const CHROME = '/home/watianmedia008/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome';

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox','--disable-dev-shm-usage'] });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));

  await page.goto('http://127.0.0.1:8894/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  await page.screenshot({ path: '/tmp/shot-1-report-empty.png' });

  // 录入页
  await page.click('nav button[data-t="entry"]');
  await page.waitForTimeout(500);
  await page.screenshot({ path: '/tmp/shot-2-entry.png' });

  // 选班级 + 上传
  await page.selectOption('#sel-class', '1');
  await page.setInputFiles('#file', IMG);
  await page.waitForSelector('#preview img', { timeout: 15000 });
  await page.waitForSelector('#btn-recognize', { state: 'visible', timeout: 5000 });
  await page.waitForTimeout(300);

  // 点识别，等待结果卡片可见（识别中按钮会禁用并显示spinner）
  await page.click('#btn-recognize');
  console.log('已点击识别，等待豆包识别完成…');
  try {
    await page.waitForSelector('#result-card:visible', { timeout: 180000 });
  } catch (e) {
    console.log('识别超时/失败。按钮:', (await page.textContent('#btn-recognize')).trim());
    console.log('toast:', (await page.textContent('#toast')).trim());
    throw e;
  }
  await page.waitForTimeout(500);

  console.log('识别班级:', (await page.textContent('#rec-class')).trim());
  console.log('默认选中实到人数:', await page.inputValue('#attended'));
  console.log('课时行数:', await page.locator('.lesson-row').count());
  console.log('学生数:', await page.locator('.stu').count());
  console.log('剩余≤2标红学生:', await page.locator('.stu .rem.low').count());

  const card = await page.$('#result-card');
  await card.screenshot({ path: '/tmp/shot-3-recog.png' });

  // 保存
  await page.click('#btn-save');
  await page.waitForFunction(() => document.querySelector('#calc-result').innerText.includes('盈亏'), { timeout: 10000 });
  await page.waitForTimeout(400);
  console.log('保存后盈亏:', (await page.textContent('#calc-result')).replace(/\s+/g,' ').trim());
  await card.screenshot({ path: '/tmp/shot-4-saved.png' });

  // 报表
  await page.click('nav button[data-t="report"]');
  await page.waitForTimeout(900);
  console.log('今日/本月/累计:', await page.textContent('#sum-today'), '/', await page.textContent('#sum-month'), '/', await page.textContent('#sum-all'));
  await page.screenshot({ path: '/tmp/shot-5-report.png' });

  console.log('=== JS错误 ===', errors.length ? errors : '无');
  await browser.close();
})().catch(e => { console.error('脚本失败:', e.message); process.exit(1); });
