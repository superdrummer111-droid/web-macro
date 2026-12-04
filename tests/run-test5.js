// 'API로 데이터 받기' 단계: 위하고 서명, 날짜 변수, 401 처리
const { chromium } = require('playwright');
const path = require('path');
const EXT = path.resolve(__dirname, '../extension');
(async () => {
  const ctx = await chromium.launchPersistentContext(require('path').join(require('os').tmpdir(), 'wbm-p5-') + Date.now(), {
    channel: 'chromium', headless: true, viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = sw.url().split('/')[2];
  const site = await ctx.newPage(); await site.goto('http://localhost:8005/'); // 로그인 쿠키 생김
  const panel = await ctx.newPage();
  await panel.goto(`chrome-extension://${extId}/ui/sidepanel.html`);
  const S = (id, type, extra) => ({ id, type, site: 'api', enabled: true, ...extra });
  const api = extra => S('a' + Math.random(), 'apiCall', { path: '/data/list', method: 'POST', headers: '{"menu-code":"T01"}', auth: 'wehago', tokenCookie: 'oAuthToken', keyCookie: 'signKey', rowsKey: '', saveAs: '자료', copy: false, ...extra });
  const runWf = async (name, steps) => {
    const wf = { id: 'wf-' + name, name, settings: { inputMode: 'trusted', timeoutSec: 10 }, sites: [{ id: 'api', name: 'API', url: 'http://localhost:8005/', match: '' }], steps };
    await panel.evaluate(async wf => { await chrome.storage.local.set({ 'wbm.workflows': [wf], 'wbm.sampleVer': 9 }); localStorage.setItem('wbm.selected', wf.id); }, wf);
    await panel.reload(); await panel.waitForTimeout(600);
    await panel.click('#run');
    await panel.waitForFunction(() => /모든 단계|실패|실행 오류/.test(document.getElementById('log').textContent), null, { timeout: 20000 });
    return panel.innerText('#log');
  };
  // 1) 날짜 범위 본문 + 서명 → 1~10일(20행)
  let log = await runWf('ok', [S('s1', 'openSite', {}), api({ body: '{"dtFr":"20261101","dtTo":"20261110"}' })]);
  console.log('=== 1)', (log.match(/— .*행.*/) || [log])[0]);
  // 2) 날짜 변수 + 행 위치 지정 + 다음 단계에서 변수 사용
  log = await runWf('vars', [S('s1', 'openSite', {}), api({ body: '{"dtFr":"{{올해1월1일}}","dtTo":"{{오늘}}"}', rowsKey: 'resultData.list' }), { id: 'w', type: 'writeClipboard', site: '', enabled: true, value: '{{자료_행수}}행' }]);
  console.log('=== 2)', (log.match(/2\. API.*— .*/) || [log])[0], /모든 단계/.test(log) ? '완료' : '미완료');
  // 3) 서명키가 틀리면 401 안내
  log = await runWf('bad', [S('s1', 'openSite', {}), api({ keyCookie: 'oAuthToken', body: '{}' })]);
  console.log('=== 3)', (log.match(/실패: .*/) || [log])[0]);
  await ctx.close();
})().catch(e => { console.error(e); process.exit(1); });
