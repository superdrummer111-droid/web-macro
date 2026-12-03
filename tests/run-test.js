const { chromium } = require('playwright');
const path = require('path');
const EXT = path.resolve(__dirname, '../extension');
const mode = process.argv[2] || 'trusted';

(async () => {
  const ctx = await chromium.launchPersistentContext(require('path').join(require('os').tmpdir(), 'wbm-profile-') + mode + Date.now(), {
    channel: 'chromium', headless: true, viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const panel = await ctx.newPage();
  panel.on('console', m => console.log('[panel]', m.text()));
  await panel.goto(`chrome-extension://${extId}/ui/sidepanel.html`);
  const S = (type, site, extra) => ({ id: Math.random().toString(36).slice(2), type, site, enabled: true, ...extra });
  const steps = [
    S('openSite', 'erp', {}),
    S('click', 'erp', { text: '재고관리', match: 'exact', role: 'any', nth: 1, mouse: 'left' }),
    S('click', 'erp', { text: '재고현황', match: 'exact', role: 'any', nth: 1, mouse: 'left' }),
    S('click', 'erp', { text: '조회', match: 'exact', role: 'any', nth: 1, mouse: 'left' }),
    S('waitText', 'erp', { text: '30/120', match: 'contains', state: 'appear', timeoutSec: 10 }),
    S('tableLoadAll', 'erp', { column: '품번', method: 'scroll', maxRounds: 50, stableRounds: 3, intervalMs: 400 }),
    S('tableRange', 'erp', { fromColumn: '품번', fromRowMode: 'index', fromRow: 1, toColumn: '재고수량', toRowMode: 'index', toRow: 3, method: 'shiftClick' }),
    S('waitText', 'erp', { text: '선택: 3행 x 4열', match: 'contains', state: 'appear', timeoutSec: 3 }),
    S('tableClick', 'erp', { column: '품명', rowMode: 'text', rowText: 'A-1005', mouse: 'right' }),
    ...(mode === 'trusted' ? [
      S('click', 'erp', { text: '클립보드로 복사', match: 'exact', role: 'any', nth: 1, mouse: 'left' }),
      S('readClipboard', '', { saveAs: '재고', mustContain: '품번' }),
    ] : [
      S('key', 'erp', { keys: 'Escape', repeat: 1 }),
      S('tableExtract', 'erp', { column: '품번', saveAs: '재고', includeHeader: true, collect: false }),
    ]),
    S('openSite', 'mrp', {}),
    S('click', 'mrp', { text: 'LOT 재고현황', match: 'exact', role: 'any', nth: 1, mouse: 'left' }),
    S('paste', 'mrp', { field: '재고 붙여넣기', value: '{{재고}}', method: 'value' }),
    S('click', 'mrp', { text: '미리보기', match: 'exact', role: 'button', nth: 1, mouse: 'left' }),
    S('waitText', 'mrp', { text: '미리보기 120행 / 모드 LOT 재고현황', match: 'contains', state: 'appear', timeoutSec: 5 }),
    S('pause', '', { message: '확인 후 계속' }),
  ];
  const wf = { id: 'test', name: '테스트-' + mode, settings: { inputMode: mode, timeoutSec: 8 },
    sites: [{ id: 'erp', name: 'ERP', url: 'http://localhost:8001/', match: '' }, { id: 'mrp', name: 'MRP', url: 'http://localhost:8002/', match: '' }], steps };
  await panel.evaluate(async wf => { await chrome.storage.local.set({ 'wbm.workflows': [wf] }); localStorage.setItem('wbm.selected', wf.id); }, wf);
  await panel.reload();
  // MRP 탭은 미리 열어 두고(재사용 확인), ERP 탭은 없음(새로 열기 확인)
  const mrpPre = await ctx.newPage(); await mrpPre.goto('http://localhost:8002/');
  await panel.click('#run');
  await panel.waitForSelector('#pause:not([hidden])', { timeout: 90000 }).catch(() => {});
  const log1 = await panel.textContent('#log');
  if (await panel.isVisible('#pause')) await panel.click('#pause button.primary');
  await panel.waitForFunction(() => /모든 단계|실패|오류|중지/.test(document.getElementById('log').textContent), null, { timeout: 15000 }).catch(() => {});
  console.log('----- LOG -----\n' + (await panel.innerText('#log')));
  const pages = ctx.pages().map(p => p.url());
  console.log('tabs:', pages);
  const mrp = ctx.pages().filter(p => p.url().startsWith('http://localhost:8002'));
  console.log('mrp tabs:', mrp.length, 'result:', await mrp[0].textContent('#result'));
  await mrp[0].screenshot({ path: path.join(__dirname, `mrp-${mode}.png`) });
  const erp = ctx.pages().find(p => p.url().startsWith('http://localhost:8001'));
  if (erp) await erp.screenshot({ path: path.join(__dirname, `erp-${mode}.png`) });
  await ctx.close();
})().catch(e => { console.error(e); process.exit(1); });
