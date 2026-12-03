// 툴바 아이콘을 누르면 실행 패널(사이드 패널)을 엽니다.
// + 자동 업데이트: 업데이트 프로그램이 이 폴더의 파일을 새 버전으로 바꾸면 스스로 다시 불러오고,
//   GitHub의 최신 버전을 주기적으로 확인해 아이콘에 NEW 표시를 합니다.
const REPO = 'superdrummer111-droid/web-macro';
const BRANCH = 'main';

function setup() {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  chrome.alarms.create('wbm-local', { periodInMinutes: 1 });
  chrome.alarms.create('wbm-remote', { delayInMinutes: 1, periodInMinutes: 60 });
}
chrome.runtime.onInstalled.addListener(setup);
chrome.runtime.onStartup.addListener(setup);

export function newer(a, b) { // a > b ?
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); }
  return false;
}
const current = () => chrome.runtime.getManifest().version;

async function busy() { // 실행·기록 중에는 다시 불러오지 않음 (실행 화면이 20초마다 표시를 남김)
  const r = await chrome.storage.local.get('wbm.busy');
  return Date.now() - (r['wbm.busy'] || 0) < 60000;
}

// 폴더의 파일이 새 버전으로 바뀌었는지 (업데이트 프로그램이 덮어쓴 뒤)
async function checkLocal() {
  try {
    const m = await (await fetch(chrome.runtime.getURL('manifest.json'), { cache: 'no-store' })).json();
    if (m.version && m.version !== current() && !(await busy())) {
      await chrome.storage.local.set({ 'wbm.updatedFrom': current() });
      chrome.runtime.reload();
    }
  } catch {}
}

async function checkRemote() {
  try {
    const url = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/extension/manifest.json?t=${Date.now()}`;
    const m = await (await fetch(url, { cache: 'no-store' })).json();
    await chrome.storage.local.set({ 'wbm.latest': m.version, 'wbm.latestCheckedAt': Date.now() });
    const has = newer(m.version, current());
    chrome.action.setBadgeText({ text: has ? 'NEW' : '' });
    if (has) chrome.action.setBadgeBackgroundColor({ color: '#dc2626' });
    return m.version;
  } catch (e) { return null; }
}

chrome.alarms.onAlarm.addListener(a => {
  if (a.name === 'wbm-local') checkLocal();
  if (a.name === 'wbm-remote') checkRemote();
});
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg && msg.type === 'wbm-check-update') { checkRemote().then(v => reply({ latest: v, current: current() })); return true; }
});
setup();
