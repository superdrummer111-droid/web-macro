// 기록 모드 제어: 열린 탭(등록 사이트 + 새 사이트)에 기록기를 넣고, 받은 동작을 단계로 바꿔 작업에 붙입니다.
import { newStep, uid } from '../lib/steps.js';
import { siteMatcher } from '../lib/runner.js';

export function createRecorder({ getWf, onChange, onNote = () => {} }) {
  let on = false;
  let lastSite = null, hb = null;
  const myTabPromise = chrome.tabs.getCurrent();

  async function injectTab(tabId) {
    const me = await myTabPromise;
    if (me && me.id === tabId) return;
    let frames = [];
    try { frames = await chrome.webNavigation.getAllFrames({ tabId }); } catch {}
    for (const f of frames || []) await injectFrame(tabId, f.frameId, f.url);
  }
  async function injectFrame(tabId, frameId, url) {
    if (!/^https?:|^file:/.test(url || '')) return;
    try { await chrome.scripting.executeScript({ target: { tabId, frameIds: [frameId] }, files: ['content/engine.js', 'content/recorder.js'] }); } catch {}
  }
  const onNav = d => { if (on) injectFrame(d.tabId, d.frameId, d.url); };
  const onAct = a => { if (on) injectTab(a.tabId); };
  const onMsg = (msg, sender) => { if (on && msg.type === 'wbm-rec' && sender.tab) handle(msg.ev, sender.tab); };

  function siteFor(tab) {
    const wf = getWf();
    let site = wf.sites.find(s => siteMatcher(s)(tab.url));
    if (!site) {
      let origin = '';
      try { origin = new URL(tab.url).origin; } catch { return null; }
      site = { id: uid(), name: (tab.title || new URL(tab.url).hostname).slice(0, 20), url: tab.url, match: origin + '/' };
      wf.sites.push(site);
      onNote(`새 사이트 '${site.name}'을(를) 등록했습니다.`);
    }
    return site;
  }

  function push(step) { getWf().steps.push(step); }
  function last() { const s = getWf().steps; return s[s.length - 1]; }

  function handle(ev, tab) {
    const wf = getWf();
    if (ev.kind === 'note') { onNote(ev.text); return; }
    const site = siteFor(tab);
    if (!site) return;
    if (ev.kind !== 'dblclick' && lastSite !== site.id) {
      const l = last();
      if (!(l && l.type === 'openSite' && l.site === site.id)) push(newStep('openSite', site.id));
      lastSite = site.id;
    }
    const L = last();
    const same = s => s && s.site === site.id;

    if (ev.kind === 'click') {
      const i = ev.info, mouse = ev.mouse;
      if (i.cell && !i.check && !(i.text && i.role === 'button')) {
        push({ ...newStep('tableClick', site.id), column: i.cell.column, rowMode: 'index', row: i.cell.row, rowText: i.cell.rowText || '', mouse });
      } else if (i.text) {
        // 같은 메뉴 영역에서 연속으로 누른 왼쪽 클릭 → 메뉴 경로로 묶음
        if (mouse === 'left' && ((i.navKey && L && L._nav) || ev.nearPrev) && same(L) && (L.type === 'menuPath' || (L.type === 'click' && L.mouse === 'left'))) {
          const prev = L.type === 'menuPath' ? L.path : L.text;
          if (prev.split('>').map(x => x.trim()).at(-1) !== i.text) {
            Object.assign(L, { type: 'menuPath', path: `${prev} > ${i.text}`, match: 'exact' });
            delete L.text; delete L.role; delete L.nth; delete L.mouse; delete L.selector;
          }
        } else {
          push({ ...newStep('click', site.id), text: i.text, mouse, role: 'any', _nav: i.navKey || (ev.nearPrev ? 'near' : '') });
        }
      } else if (i.selector) {
        push({ ...newStep('click', site.id), text: '', selector: i.selector, mouse });
      } else {
        onNote('이름도 선택자도 없는 요소를 눌러 기록하지 못했습니다. 🎯로 다시 지정하세요.');
        return;
      }
    } else if (ev.kind === 'dblclick') {
      const s = wf.steps;
      const a = s[s.length - 1], b = s[s.length - 2];
      if (a && (a.type === 'click' || a.type === 'tableClick')) {
        if (b && b.type === a.type && (b.text ?? b.column) === (a.text ?? a.column) && b.site === a.site) s.splice(s.length - 2, 1);
        a.mouse = 'double';
      }
    } else if (ev.kind === 'check') {
      const state = ev.state ? 'on' : 'off';
      if (same(L) && L.type === 'check' && L.state === state) {
        const items = L.items.split(',').map(x => x.trim()).filter(Boolean);
        if (!items.includes(ev.info.check.text)) items.push(ev.info.check.text);
        L.items = items.join(', ');
      } else push({ ...newStep('check', site.id), items: ev.info.check.text, state });
    } else if (ev.kind === 'type') {
      if (same(L) && L.type === 'type' && L.field === ev.field) L.value = ev.value;
      else push({ ...newStep('type', site.id), field: ev.field, value: ev.value, clear: true, enter: false });
    } else if (ev.kind === 'key') {
      if (same(L) && L.type === 'type' && ev.keys === 'Enter' && !L.enter) L.enter = true;
      else if (same(L) && L.type === 'key' && L.keys === ev.keys && !L.focusText) L.repeat = (+L.repeat || 1) + 1;
      else push({ ...newStep('key', site.id), keys: ev.keys, repeat: 1, focusText: '' });
    }
    onChange();
  }

  return {
    get on() { return on; },
    async start() {
      if (on) return;
      on = true; lastSite = null;
      const beat = () => chrome.storage.local.set({ 'wbm.busy': Date.now() });
      beat(); hb = setInterval(beat, 20000);
      const l = last(); if (l && l.site) lastSite = l.site;
      chrome.runtime.onMessage.addListener(onMsg);
      chrome.webNavigation.onCompleted.addListener(onNav);
      chrome.tabs.onActivated.addListener(onAct);
      const tabs = await chrome.tabs.query({});
      for (const t of tabs) if (/^https?:|^file:/.test(t.url || '')) await injectTab(t.id);
    },
    async stop() {
      if (!on) return;
      on = false;
      clearInterval(hb); chrome.storage.local.set({ 'wbm.busy': 0 });
      chrome.runtime.onMessage.removeListener(onMsg);
      chrome.webNavigation.onCompleted.removeListener(onNav);
      chrome.tabs.onActivated.removeListener(onAct);
      const tabs = await chrome.tabs.query({});
      for (const t of tabs) {
        let frames = [];
        try { frames = await chrome.webNavigation.getAllFrames({ tabId: t.id }); } catch {}
        for (const f of frames || []) {
          try { await chrome.scripting.executeScript({ target: { tabId: t.id, frameIds: [f.frameId] }, func: () => window.__wbmRecorder && window.__wbmRecorder.stop() }); } catch {}
        }
      }
      for (const s of getWf().steps) delete s._nav;
      onChange();
    },
  };
}
