import { STEP_TYPES, STEP_GROUPS, COMMON_FIELDS, newStep, uid } from '../lib/steps.js';
import { loadWorkflows, saveWorkflows, sampleWorkflow } from '../lib/store.js';
import { Runner, defaultMatch } from '../lib/runner.js';
import { createRunPanel } from './runpanel.js';
import { createRecorder } from './recorder.js';

const $ = id => document.getElementById(id);
const GROUP_COLOR = { nav: '#0ea5e9', click: '#2563eb', table: '#16a34a', keyboard: '#9333ea', data: '#ea580c', flow: '#6b7280' };
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };

let workflows = [];
let wf = null;
const openSteps = new Set();
let saveTimer = null;

// ---------- 저장 ----------
function save() {
  clearTimeout(saveTimer);
  $('saved').textContent = '저장 중…';
  saveTimer = setTimeout(async () => {
    await saveWorkflows(workflows);
    $('saved').textContent = '자동 저장됨 ' + new Date().toTimeString().slice(0, 5);
  }, 300);
}
function toast(msg, ms = 2500) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(t._h); t._h = setTimeout(() => { t.hidden = true; }, ms);
}

// ---------- 작업 목록 ----------
function renderWfSelect() {
  const s = $('wfSelect'); s.innerHTML = '';
  for (const w of workflows) s.append(el('option', { value: w.id, textContent: w.name, selected: w === wf }));
}
function selectWf(id) {
  wf = workflows.find(w => w.id === id) || workflows[0];
  localStorage.setItem('wbm.selected', wf.id);
  openSteps.clear();
  renderAll();
}
function renderAll() {
  renderWfSelect();
  $('wfName').value = wf.name;
  $('wfMode').value = wf.settings?.inputMode || 'trusted';
  $('wfTimeout').value = wf.settings?.timeoutSec || 15;
  renderSites();
  renderSteps();
}

$('wfSelect').onchange = e => selectWf(e.target.value);
$('wfName').oninput = e => { wf.name = e.target.value; renderWfSelect(); save(); };
$('wfMode').onchange = e => { wf.settings.inputMode = e.target.value; save(); };
$('wfTimeout').oninput = e => { wf.settings.timeoutSec = +e.target.value || 15; save(); };
$('wfNew').onclick = () => {
  const site = { id: uid(), name: '사이트1', url: 'https://', match: '' };
  const w = { id: uid(), name: '새 작업', settings: { inputMode: 'trusted', timeoutSec: 15 }, sites: [site], steps: [newStep('openSite', site.id)] };
  workflows.push(w); save(); selectWf(w.id);
};
$('wfDup').onclick = () => {
  const w = structuredClone(wf); w.id = uid(); w.name += ' (복사본)';
  w.steps.forEach(s => { s.id = uid(); });
  workflows.push(w); save(); selectWf(w.id);
};
$('wfDel').onclick = () => {
  if (!confirm(`'${wf.name}' 작업을 삭제할까요?`)) return;
  workflows = workflows.filter(w => w !== wf);
  if (!workflows.length) workflows.push(sampleWorkflow());
  save(); selectWf(workflows[0].id);
};
$('wfExport').onclick = () => {
  const blob = new Blob([JSON.stringify(wf, null, 2)], { type: 'application/json' });
  const a = el('a', { href: URL.createObjectURL(blob), download: `${wf.name.replace(/[\\/:*?"<>|]/g, '_')}.json` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
$('wfImport').onclick = () => $('importFile').click();
$('importFile').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    const arr = Array.isArray(data) ? data : [data];
    for (const w of arr) {
      if (!w || !Array.isArray(w.steps) || !Array.isArray(w.sites)) throw new Error('작업 파일 형식이 아닙니다.');
      for (const s of w.steps) if (!STEP_TYPES[s.type]) throw new Error('알 수 없는 단계 종류: ' + s.type);
      w.id = uid(); w.settings = w.settings || { inputMode: 'trusted', timeoutSec: 15 };
      workflows.push(w);
    }
    save(); selectWf(workflows.at(-1).id); toast(`${arr.length}개 작업을 가져왔습니다.`);
  } catch (err) { alert('가져오기 실패: ' + err.message); }
  e.target.value = '';
};

// ---------- 사이트 ----------
function renderSites() {
  const tb = $('sites'); tb.innerHTML = '';
  for (const s of wf.sites) {
    const name = el('input', { type: 'text', value: s.name, oninput: e => { s.name = e.target.value; save(); renderSteps(); } });
    const url = el('input', { type: 'url', value: s.url, placeholder: 'https://erp.회사.com/main', oninput: e => { s.url = e.target.value; match.placeholder = defaultMatch(s.url) || '(도메인 전체)'; save(); } });
    const match = el('input', { type: 'text', value: s.match || '', placeholder: defaultMatch(s.url) || '(도메인 전체)', oninput: e => { s.match = e.target.value; save(); } });
    const open = el('button', { className: 'icon', title: '이 주소 열기/이동', textContent: '↗', onclick: async () => {
      const r = new Runner(wf, { onLog: m => toast(m.msg) });
      try { await r.ensureTab(s); } catch (err) { toast(err.message); }
    } });
    const del = el('button', { className: 'icon danger', title: '삭제', textContent: '🗑', onclick: () => {
      if (wf.steps.some(x => x.site === s.id) && !confirm(`'${s.name}'을(를) 쓰는 단계가 있습니다. 삭제할까요?`)) return;
      wf.sites = wf.sites.filter(x => x !== s); save(); renderSites(); renderSteps();
    } });
    tb.append(el('tr', {}, el('td', {}, name), el('td', {}, url), el('td', {}, match), el('td', {}, open, del)));
  }
}
$('siteAdd').onclick = () => { wf.sites.push({ id: uid(), name: '사이트' + (wf.sites.length + 1), url: 'https://', match: '' }); save(); renderSites(); renderSteps(); };
$('siteFromTab').onclick = async () => {
  const tabs = (await chrome.tabs.query({})).filter(t => /^https?:/.test(t.url));
  const sel = $('tabList'); sel.innerHTML = '';
  sel.append(el('option', { textContent: '— 추가할 탭 선택 —', value: '' }));
  for (const t of tabs) sel.append(el('option', { value: t.id, textContent: `${t.title} — ${t.url}`.slice(0, 120) }));
  sel.hidden = false;
  sel.onchange = () => {
    const t = tabs.find(x => String(x.id) === sel.value); if (!t) return;
    wf.sites.push({ id: uid(), name: (t.title || '사이트').slice(0, 20), url: t.url, match: '' });
    sel.hidden = true; save(); renderSites(); renderSteps();
  };
};

// ---------- 단계 ----------
let dragIndex = -1;
function renderSteps() {
  const box = $('steps'); box.innerHTML = '';
  $('noSteps').hidden = wf.steps.length > 0;
  wf.steps.forEach((step, i) => box.append(stepCard(step, i)));
}

function stepCard(step, i) {
  const def = STEP_TYPES[step.type];
  const card = el('div', { className: 'step' + (openSteps.has(step.id) ? ' open' : '') + (step.enabled ? '' : ' off') });
  card.dataset.id = step.id;
  card.style.setProperty('--c', GROUP_COLOR[def.group]);

  const summary = el('span', { className: 'sum', textContent: def.summary(step) });
  const usesSite = !['pause', 'delay', 'readClipboard', 'writeClipboard'].includes(step.type);
  let siteSel = null;
  if (usesSite) {
    siteSel = el('select', { className: 'site', title: '이 단계를 실행할 사이트', onclick: e => e.stopPropagation(), onchange: e => { step.site = e.target.value; save(); } });
    for (const s of wf.sites) siteSel.append(el('option', { value: s.id, textContent: '🌐 ' + s.name, selected: s.id === step.site }));
    if (!wf.sites.some(s => s.id === step.site) && wf.sites[0]) { step.site = wf.sites[0].id; }
  }
  const enabled = el('input', { type: 'checkbox', checked: step.enabled, title: '켜기/끄기', onclick: e => e.stopPropagation(), onchange: e => { step.enabled = e.target.checked; card.classList.toggle('off', !step.enabled); save(); } });
  const btn = (txt, title, fn, cls = 'icon') => el('button', { className: cls, textContent: txt, title, onclick: e => { e.stopPropagation(); fn(); } });

  const grip = el('span', { className: 'grip', textContent: '⋮⋮', title: '끌어서 순서 변경' });
  const head = el('div', { className: 'head' },
    grip, el('span', { className: 'num', textContent: i + 1 }), el('span', { className: 'ico', textContent: def.icon }),
    el('span', { className: 'title', textContent: def.label }), summary, siteSel, enabled,
    btn('▶', '이 단계만 실행', () => runSteps(i)),
    btn('↑', '위로', () => move(i, i - 1)),
    btn('↓', '아래로', () => move(i, i + 1)),
    btn('⧉', '복제', () => { const c = structuredClone(step); c.id = uid(); wf.steps.splice(i + 1, 0, c); openSteps.add(c.id); save(); renderSteps(); }),
    btn('🗑', '삭제', () => { wf.steps.splice(i, 1); save(); renderSteps(); }, 'icon danger'),
  );
  head.onclick = () => { card.classList.toggle('open'); card.classList.contains('open') ? openSteps.add(step.id) : openSteps.delete(step.id); };

  // 끌어서 순서 바꾸기
  card.draggable = false;
  grip.onmousedown = () => { card.draggable = true; };
  card.ondragstart = e => { dragIndex = i; card.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; };
  card.ondragend = () => { card.draggable = false; card.classList.remove('dragging'); document.querySelectorAll('.dropbefore').forEach(x => x.classList.remove('dropbefore')); };
  card.ondragover = e => { if (dragIndex < 0) return; e.preventDefault(); card.classList.add('dropbefore'); };
  card.ondragleave = () => card.classList.remove('dropbefore');
  card.ondrop = e => { e.preventDefault(); const from = dragIndex; dragIndex = -1; move(from, from < i ? i - 1 : i, true); };

  const body = el('div', { className: 'body' }, el('p', { className: 'help', textContent: def.help }));
  const fields = el('div', { className: 'fields' });
  const refresh = () => { summary.textContent = def.summary(step); renderFields(); };
  function renderFields() {
    fields.innerHTML = '';
    for (const f of def.fields) {
      if (f.showIf && !f.showIf(step)) continue;
      fields.append(fieldInput(step, f, refresh));
    }
  }
  renderFields();
  const common = el('div', { className: 'fields common' });
  for (const f of COMMON_FIELDS) {
    if (f.key === 'timeoutSec' && !usesSite) continue;
    common.append(fieldInput(step, f, refresh));
  }
  body.append(fields, common);
  card.append(head, body);
  return card;
}

function fieldInput(step, f, refresh) {
  const set = v => { step[f.key] = v; save(); };
  if (f.kind === 'checkbox') {
    return el('label', { className: 'check' }, el('input', { type: 'checkbox', checked: !!step[f.key], onchange: e => { set(e.target.checked); refresh(); } }), f.label);
  }
  let input;
  if (f.kind === 'select') {
    input = el('select', { onchange: e => { set(e.target.value); refresh(); } });
    for (const [v, t] of f.options) input.append(el('option', { value: v, textContent: t, selected: step[f.key] === v }));
  } else if (f.kind === 'textarea') {
    input = el('textarea', { value: step[f.key] ?? '', placeholder: f.placeholder || '', oninput: e => set(e.target.value), onchange: refresh });
  } else {
    input = el('input', { type: f.kind === 'number' ? 'number' : 'text', value: step[f.key] ?? '', placeholder: f.placeholder || '',
      oninput: e => set(f.kind === 'number' ? (e.target.value === '' ? '' : +e.target.value) : e.target.value), onchange: refresh });
  }
  const lab = el('label', { className: f.kind === 'textarea' || f.wide ? 'wide' : '' }, f.label);
  if (f.pick) {
    const pickBtn = el('button', { textContent: '🎯 화면에서', title: '사이트 화면에서 직접 클릭해 고르기', onclick: e => { e.preventDefault(); pick(step, f); } });
    lab.append(el('div', { className: 'withpick' }, input, pickBtn));
  } else lab.append(input);
  return lab;
}

function move(from, to, fromDrag = false) {
  if (to < 0 || to >= wf.steps.length || from === to) { if (fromDrag) renderSteps(); return; }
  const [s] = wf.steps.splice(from, 1);
  wf.steps.splice(to, 0, s);
  save(); renderSteps();
}

// ---------- 화면에서 대상 고르기 ----------
async function pick(step, f) {
  const site = wf.sites.find(s => s.id === step.site) || wf.sites[0];
  if (!site) return toast('먼저 사이트 주소를 등록하세요.');
  const me = await chrome.tabs.getCurrent();
  const r = new Runner(wf, { onLog: m => toast(m.msg), onState: () => {} });
  let tabId;
  try { tabId = await r.ensureTab(site); } catch (e) { return toast(e.message, 5000); }
  const multi = f.pick === 'menu';
  const pass = !!(await chrome.storage.local.get('wbm.pickPass'))['wbm.pickPass'];
  const frames = await r.frames(tabId);
  for (const fr of frames) {
    try {
      const target = { tabId, frameIds: [fr.frameId] };
      await chrome.scripting.executeScript({ target, func: o => { window.__wbmPickOpts = o; }, args: [{ multi, pass }] });
      await chrome.scripting.executeScript({ target, files: ['content/engine.js', 'content/picker.js'] });
    } catch {}
  }
  const path = [];
  const result = await new Promise(resolve => {
    const h = (msg, sender) => {
      if (msg.type !== 'wbm-picked' || sender.tab?.id !== tabId) return;
      if (msg.partial) { // 메뉴 경로: 한 단계씩 쌓음
        if (msg.info.text && path[path.length - 1] !== msg.info.text) path.push(msg.info.text);
        chrome.tabs.sendMessage(tabId, { type: 'wbm-picker-progress', path }).catch(() => {});
        return;
      }
      chrome.runtime.onMessage.removeListener(h); resolve(msg);
    };
    chrome.runtime.onMessage.addListener(h);
  });
  // 다른 프레임의 고르기 모드 정리
  for (const fr of await r.frames(tabId)) {
    try { await chrome.scripting.executeScript({ target: { tabId, frameIds: [fr.frameId] }, func: () => window.__wbmPicker && window.__wbmPicker.cleanup() }); } catch {}
  }
  if (me) { await chrome.tabs.update(me.id, { active: true }); try { await chrome.windows.update(me.windowId, { focused: true }); } catch {} }
  let msg;
  if (multi) {
    if (!path.length) return toast('고른 메뉴가 없습니다.');
    step[f.key] = path.join(' > ');
    msg = `메뉴 경로: ${step[f.key]}`;
  } else {
    if (result.cancel) return toast('고르기를 취소했습니다.');
    msg = applyPick(step, f, result.info);
  }
  openSteps.add(step.id);
  save(); renderSteps();
  toast(msg, 3500);
}

function applyPick(step, f, info) {
  if (f.pick === 'text') {
    if (!info.text && info.selector && step.type === 'click') {
      step.text = ''; step.selector = info.selector;
      return `이름 없는 아이콘이라 선택자 '${info.selector}'로 넣었습니다.`;
    }
    if (!info.text) return '이 요소에서 읽을 수 있는 이름이 없습니다. 글자가 있는 요소를 고르세요.';
    if (step.type === 'check') {
      const t = info.check ? info.check.text : info.text;
      const cur = (step[f.key] || '').trim();
      step[f.key] = cur ? `${cur}, ${t}` : t;
      return `'${t}'을(를) 체크 목록에 추가했습니다.`;
    }
    step[f.key] = info.text;
    if (step.type === 'click') step.selector = '';
    if (step.type === 'click' && ['menuitem', 'tab', 'treeitem'].includes(info.role)) step.role = info.role;
    return `이름 '${info.text}'을(를) 넣었습니다.`;
  }
  if (f.pick === 'cell') {
    if (!info.cell) return '표의 칸(셀)이 아닙니다. 표 안의 칸이나 열 제목을 고르세요.';
    const p = f.pickSlot || '';
    const k = n => (p ? p + n[0].toUpperCase() + n.slice(1) : n);
    step[f.key] = info.cell.column;
    if (k('rowMode') in step) { step[k('rowMode')] = 'index'; step[k('row')] = info.cell.row; step[k('rowText')] = info.cell.rowText || ''; }
    return `열 '${info.cell.column}', ${info.cell.row}행을 넣었습니다. (특정 값이 있는 행을 원하면 행 지정 방식을 바꾸세요)`;
  }
  if (f.pick === 'field') {
    if (info.field === null || info.field === undefined) return '입력칸이 아닙니다. 글자를 입력하는 칸을 고르세요.';
    if (!info.field) return '이 입력칸에는 이름표가 없습니다. 칸을 클릭해 둔 뒤 이름을 비워 두면 "현재 선택된 칸"에 입력합니다.';
    step[f.key] = info.field;
    return `입력칸 '${info.field}'을(를) 넣었습니다.`;
  }
  return '';
}

// ---------- 팔레트 ----------
function renderPalette() {
  const q = $('paletteSearch').value.trim();
  const box = $('palette'); box.innerHTML = '';
  for (const g of STEP_GROUPS) {
    const items = Object.entries(STEP_TYPES).filter(([k, d]) => d.group === g.id && (!q || (d.label + d.help + g.label).includes(q)));
    if (!items.length) continue;
    const grid = el('div', { className: 'items' });
    for (const [type, d] of items) {
      const b = el('button', { title: d.help, onclick: () => addStep(type) }, el('span', { textContent: d.icon }), d.label);
      b.style.setProperty('--c', GROUP_COLOR[g.id]);
      grid.append(b);
    }
    box.append(el('div', { className: 'grp', textContent: g.label }), grid);
  }
}
function addStep(type) {
  const last = [...wf.steps].reverse().find(s => s.site);
  const s = newStep(type, last ? last.site : wf.sites[0]?.id);
  wf.steps.push(s); openSteps.add(s.id);
  save(); renderSteps();
  document.querySelector(`.step[data-id="${s.id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
$('paletteSearch').oninput = renderPalette;

// ---------- 기록 모드 ----------
const recorder = createRecorder({
  getWf: () => wf,
  onChange: () => { save(); renderSites(); renderSteps(); document.querySelector('.step:last-child')?.scrollIntoView({ block: 'nearest' }); },
  onNote: m => toast(m, 3500),
});
function renderRec() {
  const b = $('recBtn');
  b.classList.toggle('on', recorder.on);
  b.innerHTML = recorder.on ? '■ 기록 종료 <span class="small">(기록 중… 사이트 탭에서 평소처럼 조작하세요)</span>' : '⏺ 기록 시작 <span class="small">(화면을 직접 조작하면 단계가 자동으로 추가)</span>';
  $('wfSelect').disabled = recorder.on;
}
$('recBtn').onclick = async () => {
  if (recorder.on) { await recorder.stop(); renderRec(); toast('기록을 마쳤습니다. 단계를 확인하고 필요하면 고치세요.', 4000); return; }
  if (panel.running) return toast('실행 중에는 기록할 수 없습니다.');
  await recorder.start(); renderRec();
  toast('기록을 시작했습니다. 사이트 탭으로 가서 평소처럼 조작하세요. 메뉴는 그대로 펼쳐집니다.', 5000);
};
window.addEventListener('beforeunload', () => { if (recorder.on) recorder.stop(); });

// ---------- 실행 ----------
const panel = createRunPanel({
  logEl: $('log'), pauseEl: $('pause'), stopBtn: $('stop'),
  onStepState: s => {
    const cards = [...document.querySelectorAll('.step')];
    if (typeof s.stepIndex === 'number') cards.forEach((c, i) => c.classList.toggle('cur', i === s.stepIndex));
    if (s.finished) cards.forEach(c => c.classList.remove('cur'));
  },
});
async function runSteps(only = null) {
  if (panel.running) return toast('이미 실행 중입니다.');
  $('runAll').disabled = true;
  try { await panel.run(structuredClone(wf), { only }); }
  finally { $('runAll').disabled = false; }
}
$('runAll').onclick = () => runSteps(null);

(async () => {
  workflows = await loadWorkflows();
  renderPalette();
  selectWf(localStorage.getItem('wbm.selected'));
  if (new URLSearchParams(location.search).get('rec') === '1') {
    history.replaceState(null, '', location.pathname);
    $('wfNew').click();
    wf.name = '기록 ' + new Date().toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    wf.sites = []; wf.steps = []; save(); renderAll();
    await recorder.start(); renderRec();
    toast('기록을 시작했습니다. 사이트 탭으로 가서 평소처럼 조작하세요. 끝나면 이 화면에서 [기록 종료].', 6000);
  }
})();
