// 1) 중첩 메뉴 + 스크롤 필요한 메뉴 경로 실행  2) 기록 모드  3) 메뉴 경로 🎯 고르기(펼치며 고르기)
const { chromium } = require('playwright');
const path = require('path');
const EXT = path.resolve(__dirname, '../extension');
const S = (type, site, extra) => ({ id: Math.random().toString(36).slice(2), type, site, enabled: true, ...extra });
(async () => {
  const ctx = await chromium.launchPersistentContext(require('path').join(require('os').tmpdir(), 'wbm-p4-') + Date.now(), {
    channel: 'chromium', headless: true, viewport: { width: 1400, height: 700 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8003' });
  let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const ed = await ctx.newPage();
  const errs = []; ed.on('pageerror', e => errs.push(e.message));
  await ed.goto(`chrome-extension://${extId}/ui/editor.html`);
  await ed.waitForSelector('.step');
  const site = { id: 'erp', name: 'ERP', url: 'http://localhost:8003/', match: '' };
  const wf = { id: 't4', name: '중첩메뉴', settings: { inputMode: 'trusted', timeoutSec: 8 }, sites: [site], steps: [
    S('openSite', 'erp', {}),
    S('menuPath', 'erp', { path: '구매/자재관리 > 입고관리', match: 'exact' }),
    S('menuPath', 'erp', { path: '구매/자재관리 > 지급관리', match: 'exact' }),
    S('menuPath', 'erp', { path: '구매/자재관리 > 자재관리 > 자재관리현황 > 재고이동현황', match: 'exact' }),
    S('waitText', 'erp', { text: '재고이동현황', match: 'exact', state: 'appear', timeoutSec: 3 }),
    S('menuPath', 'erp', { path: '구매/자재관리 > 재고분석 > 현재고현황(LOT)', match: 'exact' }),
  ] };
  await ed.evaluate(async wf => { const l = (await chrome.storage.local.get('wbm.workflows'))['wbm.workflows']; l.unshift(wf); await chrome.storage.local.set({ 'wbm.workflows': l }); localStorage.setItem('wbm.selected', wf.id); }, wf);
  await ed.reload(); await ed.waitForSelector('.step');
  await ed.click('#runAll');
  await ed.waitForFunction(() => /모든 단계|실패|오류/.test(document.getElementById('log').textContent), null, { timeout: 90000 });
  console.log('=== 1) 메뉴 경로 실행\n' + (await ed.innerText('#log')).split('\n').filter(l => /—|실패|✔/.test(l)).join('\n'));
  const erp = ctx.pages().find(p => p.url().startsWith('http://localhost:8003'));
  console.log('열린 화면:', await erp.textContent('#work h3'), '/ LNB scrollTop:', await erp.evaluate(() => document.getElementById('lnb').scrollTop));

  // 2) 기록 모드: 새 작업 만들고 기록
  await ed.click('#wfNew');
  await ed.fill('table.sites input[type=url]', 'http://localhost:8003/');
  await ed.click('#recBtn');
  await ed.waitForTimeout(800);
  await erp.bringToFront();
  await erp.reload(); await ed.waitForTimeout(800);   // 새로고침 후에도 기록기가 다시 붙는지
  await erp.mouse.move(20, 300);
  await erp.click('#modlist li:nth-child(9)');      // 구매/자재관리 (아이콘 바)
  await erp.mouse.move(700, 650); await erp.waitForTimeout(300);
  await erp.click('.grp .title:text-is("재고분석")');
  await erp.click('#lnb li:text-is("현재고현황")');
  await erp.click('#placeBtn');
  await erp.click('#poptb tr:nth-child(3) .chk');     // 6010
  await erp.click('#poptb tr:nth-child(4) .chk');     // 6009
  await erp.click('#popOk');
  await erp.click('#search'); await erp.waitForTimeout(900);
  await erp.click('#tb tr:nth-child(2) td:nth-child(3)', { button: 'right' });
  await erp.click('#ctx div:text-is("클립보드에 복사")');
  await erp.fill('input[placeholder="품목코드도움"]', 'P1002'); await erp.press('input[placeholder="품목코드도움"]', 'Enter');
  await ed.waitForTimeout(800);
  await ed.bringToFront();
  await ed.click('#recBtn'); await ed.waitForTimeout(500);
  const rec = await ed.$$eval('.step', cs => cs.map(c => c.querySelector('.title').textContent + ' | ' + c.querySelector('.sum').textContent));
  console.log('=== 2) 기록된 단계\n' + rec.join('\n'));

  // 기록한 단계를 그대로 재생 (화면 새로고침 후)
  await erp.reload(); await erp.waitForTimeout(500);
  await ed.click('#runAll');
  await ed.waitForFunction(() => /모든 단계|실패|오류/.test(document.getElementById('log').textContent), null, { timeout: 90000 });
  console.log('=== 2-1) 기록 재생\n' + (await ed.innerText('#log')).split('\n').filter(l => /—|실패|✔/.test(l)).join('\n'));
  console.log('장소:', await erp.inputValue('#placeTxt'));

  // 3) 메뉴 경로 🎯 (펼치며 고르기)
  await erp.reload(); await erp.waitForTimeout(500);
  await ed.click('#palette button:has-text("메뉴 경로 열기")');
  const card = (await ed.$$('.step')).at(-1);
  await (await card.$('label:has-text("메뉴 경로") button')).click();
  await ed.waitForTimeout(1500);
  await erp.mouse.move(20, 300); await erp.click('#modlist li:nth-child(9)'); await erp.mouse.move(700, 650); await erp.waitForTimeout(300);
  await erp.click('.grp .title:text-is("자재관리")');
  await erp.click('.node span:text-is("자재관리현황")');
  await erp.click('#lnb li:text-is("재고조정현황")');
  await erp.keyboard.press('Enter');
  await ed.waitForTimeout(1000);
  console.log('=== 3) 고른 경로:', await (await (await ed.$$('.step')).at(-1).$('label:has-text("메뉴 경로") input')).inputValue(), '/ 화면:', await erp.textContent('#work h3'));
  console.log('errors:', errs);
  await ctx.close();
})().catch(e => { console.error(e); process.exit(1); });
