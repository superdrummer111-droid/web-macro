// Amaranth10 형태 모의 화면으로 영상의 흐름을 그대로 실행
const { chromium } = require('playwright');
const path = require('path');
const EXT = path.resolve(__dirname, '../extension');
(async () => {
  const ctx = await chromium.launchPersistentContext(require('path').join(require('os').tmpdir(), 'wbm-p3-') + Date.now(), {
    channel: 'chromium', headless: true, viewport: { width: 1400, height: 900 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8004' });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:8003' });
  let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const panel = await ctx.newPage();
  await panel.goto(`chrome-extension://${extId}/ui/sidepanel.html`);
  // 저장된 예시 작업을 가져와 주소만 모의 서버로 교체, 조회 버튼은 선택자 사용, 체크 단계 켜기
  const wf = await panel.evaluate(async () => (await chrome.storage.local.get('wbm.workflows'))['wbm.workflows'][0]);
  console.log('sample:', wf.name, wf.steps.map(s => s.type).join(','));
  wf.sites[0].url = 'http://localhost:8003/'; wf.sites[1].url = 'http://localhost:8004/';
  const S = (type, site, extra) => ({ id: Math.random().toString(36).slice(2), type, site, enabled: true, ...extra });
  const idx = wf.steps.findIndex(s => s.type === 'check');
  wf.steps.splice(idx, 1,
    S('click', 'erp', { text: '', selector: '.btnHelp', mouse: 'left', match: 'exact', role: 'any', nth: 1 }),
    S('check', 'erp', { items: '4007, 6010, 6009', state: 'on', match: 'exact' }),
    S('check', 'erp', { items: '4107', state: 'off', match: 'exact' }),
    S('click', 'erp', { text: '확인', mouse: 'left', match: 'exact', role: 'any', nth: 1 }),
  );
  const q = wf.steps.find(s => s.type === 'click' && s.text === '조회'); q.text = ''; q.selector = 'button.OBTConditionPanel_searchButton';
  await panel.evaluate(async wf => { const l = (await chrome.storage.local.get('wbm.workflows'))['wbm.workflows']; l[0] = wf; await chrome.storage.local.set({ 'wbm.workflows': l }); localStorage.setItem('wbm.selected', wf.id); }, wf);
  await panel.reload();
  // MRP는 미리 열어둠, ERP는 없음
  const mrpPre = await ctx.newPage(); await mrpPre.goto('http://localhost:8004/');
  await panel.click('#run');
  await panel.waitForSelector('#pause:not([hidden])', { timeout: 90000 }).catch(() => {});
  if (await panel.isVisible('#pause')) await panel.click('#pause button.primary');
  await panel.waitForFunction(() => /모든 단계|실패|실행 오류|■/.test(document.getElementById('log').textContent), null, { timeout: 30000 }).catch(() => {});
  console.log(await panel.innerText('#log'));
  const erp = ctx.pages().find(p => p.url().startsWith('http://localhost:8003'));
  console.log('ERP 장소:', await erp.inputValue('#placeTxt'), '/ 탭만 눌림 여부:', await erp.textContent('#log'));
  console.log('MRP:', await mrpPre.textContent('#res'));
  await erp.screenshot({ path: path.join(__dirname, 'ama.png') });
  await ctx.close();
})().catch(e => { console.error(e); process.exit(1); });
