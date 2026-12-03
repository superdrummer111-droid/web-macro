const { chromium } = require('playwright');
const path = require('path');
const EXT = path.resolve(__dirname, '../extension');
(async () => {
  const ctx = await chromium.launchPersistentContext(require('path').join(require('os').tmpdir(), 'wbm-p2-') + Date.now(), {
    channel: 'chromium', headless: true, viewport: { width: 1400, height: 900 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const ed = await ctx.newPage();
  const errs = []; ed.on('pageerror', e => errs.push(e.message)); ed.on('console', m => console.log('[ed]', m.type(), m.text()));
  await ed.goto(`chrome-extension://${extId}/ui/editor.html`);
  await ed.waitForSelector('.step');
  const urls = await ed.$$('table.sites input[type=url]');
  await urls[0].fill('http://localhost:8001/'); await urls[1].fill('http://localhost:8002/');
  await ed.click('.step:nth-child(2) .head .title');
  await ed.click('.step:nth-child(5) .head .title');
  await ed.screenshot({ path: 'editor.png' });

  await ed.click('#wfNew');
  await ed.fill('#wfName', '키 테스트');
  await ed.fill('table.sites input[type=url]', 'http://localhost:8001/');
  const addStep = async label => ed.click(`#palette button:has-text("${label}")`);
  await addStep('이름으로 클릭'); await addStep('이름으로 클릭'); await addStep('이름으로 클릭');
  await addStep('표 끝까지 불러오기'); await addStep('표 범위 선택'); await addStep('표 내용 읽기');
  async function fill(i, label, value) {
    const card = (await ed.$$('.step'))[i];
    const l = await card.$(`label:has-text("${label}")`);
    const inp = await l.$('input, select, textarea');
    const tag = await inp.evaluate(e => e.tagName);
    if (tag === 'SELECT') await inp.selectOption(String(value)); else { await inp.fill(String(value)); await inp.dispatchEvent('change'); }
  }
  await fill(1, '보이는 이름', '재고관리'); await fill(2, '보이는 이름', '재고현황'); await fill(3, '보이는 이름', '조회');
  await fill(4, '표를 찾을 열 제목', '품번'); await fill(4, '불러오는 방식', 'keys'); await fill(4, '반복 간격', 400);
  await fill(5, '시작 열 제목', '품명'); await fill(5, '끝 열 제목', 'LOT'); await fill(5, '끝 행 지정 방식', 'index'); await fill(5, '끝 행 번호', 4); await fill(5, '선택 방식', 'drag');
  await fill(6, '표를 찾을 열 제목', '재고수량'); await fill(6, '저장할 변수 이름', '표');
  await ed.click('.step:nth-child(7) label:has-text("스크롤하며 모으기") input');
  await ed.waitForTimeout(500);
  await ed.click('#runAll');
  await ed.waitForFunction(() => /모든 단계|실패|오류/.test(document.getElementById('log').textContent), null, { timeout: 60000 });
  console.log(await ed.innerText('#log'));
  const erp = ctx.pages().find(p => p.url().startsWith('http://localhost:8001'));
  const fr = erp.frames().find(f => f.url().includes('stock'));
  console.log('ERP selection:', await fr.textContent('#selinfo'));

  await ed.bringToFront();
  await (await (await ed.$$('.step'))[1].$('label:has-text("보이는 이름") button')).click();
  // 고르기 오버레이가 표 프레임에 붙을 때까지 기다림 (고정 대기만 하면 부하가 있을 때 가끔 실패)
  await fr.waitForFunction(() => !!window.__wbmPicker, null, { timeout: 15000 }).catch(() => {});
  await fr.locator('td:text("A-1003")').scrollIntoViewIfNeeded({ timeout: 15000 });
  console.log('toast:', await ed.textContent('#toast'), 'picker in frame:', await fr.evaluate(() => !!window.__wbmPicker), await erp.evaluate(() => document.body.innerText.slice(0,80)));
  await fr.click('td:text("A-1003")');
  await ed.waitForTimeout(1000);
  console.log('picked name =', await (await (await ed.$$('.step'))[1].$('label:has-text("보이는 이름") input')).inputValue());
  await (await (await ed.$$('.step'))[5].$('label:has-text("시작 열 제목") button')).click();
  await fr.waitForFunction(() => !!window.__wbmPicker, null, { timeout: 15000 }).catch(() => {});
  await fr.click('td:text("L2026007")');
  await ed.waitForTimeout(1000);
  const c5 = (await ed.$$('.step'))[5];
  console.log('picked cell =', await (await c5.$('label:has-text("시작 열 제목") input')).inputValue(), await (await c5.$('label:has-text("시작 행 번호") input')).inputValue());
  console.log('errors:', errs);
  await ctx.close();
})().catch(e => { console.error(e); process.exit(1); });
