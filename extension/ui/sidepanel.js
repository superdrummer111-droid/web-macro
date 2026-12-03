import { loadWorkflows, onWorkflowsChanged } from '../lib/store.js';
import { STEP_TYPES } from '../lib/steps.js';
import { createRunPanel } from './runpanel.js';

const $ = id => document.getElementById(id);
let workflows = [];
let selected = localStorage.getItem('wbm.selected') || '';

const panel = createRunPanel({
  logEl: $('log'), pauseEl: $('pause'), stopBtn: $('stop'),
  onStepState: s => {
    if (typeof s.stepIndex === 'number') highlight(s.stepIndex);
    if (s.finished) highlight(-1);
  },
});

function current() { return workflows.find(w => w.id === selected) || workflows[0]; }

function render() {
  const list = $('list'); list.innerHTML = '';
  for (const wf of workflows) {
    const d = document.createElement('div');
    d.className = 'wf' + (wf === current() ? ' sel' : '');
    const n = document.createElement('div'); n.className = 'name';
    n.innerHTML = '';
    n.append(wf.name, Object.assign(document.createElement('div'), { className: 'meta muted small', textContent: `${wf.steps.length}단계 · ${wf.sites.map(s => s.name).join(', ')}` }));
    n.onclick = () => { selected = wf.id; localStorage.setItem('wbm.selected', selected); render(); };
    const run = document.createElement('button'); run.textContent = '▶'; run.title = '이 작업 실행';
    run.onclick = () => { selected = wf.id; localStorage.setItem('wbm.selected', selected); render(); start(); };
    d.append(n, run); list.append(d);
  }
  const steps = $('steps'); steps.innerHTML = '';
  const wf = current();
  if (!wf) return;
  wf.steps.forEach((s, i) => {
    const def = STEP_TYPES[s.type];
    const site = wf.sites.find(x => x.id === s.site);
    const d = document.createElement('div');
    d.dataset.i = i;
    if (!s.enabled) d.className = 'off';
    d.textContent = `${i + 1}. ${def?.icon || ''} ${def ? def.summary(s) : s.type}${site && def?.group !== 'flow' ? `  · ${site.name}` : ''}`;
    steps.append(d);
  });
}

function highlight(i) {
  for (const d of $('steps').children) d.classList.toggle('cur', +d.dataset.i === i);
  const cur = $('steps').querySelector('.cur'); cur && cur.scrollIntoView({ block: 'nearest' });
}

async function start() {
  const wf = current();
  if (!wf || panel.running) return;
  $('run').disabled = true;
  try { await panel.run(structuredClone(wf)); } finally { $('run').disabled = false; }
}

$('run').onclick = start;
$('edit').onclick = () => chrome.runtime.openOptionsPage();
$('rec').onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL('ui/editor.html?rec=1') });

// ---------- 업데이트 안내 ----------
function newer(a, b) {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}
async function renderUpdate() {
  const cur = chrome.runtime.getManifest().version;
  $('ver').textContent = 'v' + cur;
  const r = await chrome.storage.local.get(['wbm.latest', 'wbm.updatedFrom']);
  const box = $('upd'); box.innerHTML = ''; box.hidden = true;
  if (r['wbm.updatedFrom'] && r['wbm.updatedFrom'] !== cur) {
    box.hidden = false;
    box.append(Object.assign(document.createElement('span'), { textContent: `✔ v${r['wbm.updatedFrom']} → v${cur}로 업데이트되었습니다.` }));
    const ok = Object.assign(document.createElement('button'), { textContent: '확인', onclick: async () => { await chrome.storage.local.remove('wbm.updatedFrom'); renderUpdate(); } });
    box.append(ok); return;
  }
  if (r['wbm.latest'] && newer(r['wbm.latest'], cur)) {
    box.hidden = false;
    box.append(Object.assign(document.createElement('span'), { textContent: `새 버전 v${r['wbm.latest']}이 있습니다.` }));
    const go = Object.assign(document.createElement('button'), { className: 'primary', textContent: '지금 업데이트', title: 'PC의 업데이트 프로그램을 실행합니다 (설치 프로그램으로 설치한 경우)' });
    go.onclick = () => {
      const a = document.createElement('a'); a.href = 'webmacro-update://now'; a.click();
      box.querySelector('span').textContent = '업데이트 중… 완료되면 자동으로 다시 불러옵니다(최대 1분). "외부 프로그램 열기" 창이 뜨면 [열기]를 누르세요. 2분이 지나도 그대로면 chrome://extensions 에서 이 확장의 새로고침(↻)을 누르세요.';
    };
    box.append(go);
  }
}
chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && (ch['wbm.latest'] || ch['wbm.updatedFrom'])) renderUpdate(); });

(async () => {
  renderUpdate();
  chrome.runtime.sendMessage({ type: 'wbm-check-update' }).catch(() => {});
  workflows = await loadWorkflows();
  render();
  onWorkflowsChanged(list => { workflows = list; render(); });
})();
