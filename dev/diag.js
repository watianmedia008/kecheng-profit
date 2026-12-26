const { chromium } = require('playwright-core');
const EXE = '/home/watianmedia008/.cache/ms-playwright/chromium-1217/chrome-linux64/chrome';
const IMG = '/home/watianmedia008/.hermes/cache/images/img_a74bdd043b8f.jpg';

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const page = await browser.newPage({ viewport: { width: 420, height: 900 } });
  page.on('console', m => console.log(`[console.${m.type()}]`, m.text().slice(0, 200)));
  page.on('pageerror', e => console.log('[pageerror]', e.message));
  page.on('requestfailed', r => console.log('[requestfailed]', r.url(), r.failure()?.errorText));
  await page.goto('http://127.0.0.1:8894/', { waitUntil: 'domcontentloaded' });
  await page.click('nav button[data-t="entry"]');
  await page.waitForTimeout(800);
  console.log('STEP1: 进入录入页');
  await page.setInputFiles('#file', IMG);
  console.log('STEP2: setInputFiles 完成');
  try {
    await page.waitForSelector('#preview img', { timeout: 8000 });
    console.log('STEP3: preview img 出现');
  } catch (e) {
    console.log('STEP3 失败: preview img 未出现');
  }
  const btnVisible = await page.evaluate(() => {
    const b = document.querySelector('#btn-recognize');
    return b ? getComputedStyle(b).display : 'no-btn';
  });
  console.log('STEP4: btn-recognize display =', btnVisible);
  await page.click('#btn-recognize');
  await page.waitForTimeout(1500);
  const btnState = await page.evaluate(() => document.querySelector('#btn-recognize').textContent);
  console.log('STEP5: 点击后 btn 文本 =', btnState);
  // 等识别完成（最多 200 秒）
  try {
    await page.waitForFunction(() => document.querySelectorAll('.att-row').length >= 1, null, { timeout: 200000 });
    console.log('STEP6: 表格渲染成功');
  } catch (e) {
    console.log('STEP6 超时: 表格未渲染');
    const recogErr = await page.evaluate(() => {
      const t = document.querySelector('.toast')?.textContent || '';
      return t;
    });
    console.log('toast:', recogErr);
  }
  await browser.close();
  console.log('DONE');
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
