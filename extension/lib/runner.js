// 단계 실행기: 사이드 패널(또는 편집기)에서 실행됩니다.
// 탭 찾기/열기 → 각 프레임에 엔진 주입 → 이름으로 대상 찾기 → 동작.
import { STEP_TYPES } from './steps.js';
import { readClipboard, writeClipboard } from './clipboard.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));

export class StopError extends Error {}

// ---------- 주소 일치 ----------
export function siteMatcher(site) {
  const pat = (site.match || '').trim() || defaultMatch(site.url);
  if (!pat) return () => false;
  if (pat.includes('*')) {
    const re = new RegExp('^' + pat.split('*').map(s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*'), 'i');
    return url => re.test(url || '');
  }
  return url => (url || '').toLowerCase().startsWith(pat.toLowerCase());
}
export function defaultMatch(url) {
  try { const u = new URL(url); return u.origin + '/'; } catch { return ''; }
}

const KEYDEF = {
  enter: ['Enter', 'Enter', 13], tab: ['Tab', 'Tab', 9], esc: ['Escape', 'Escape', 27], escape: ['Escape', 'Escape', 27],
  space: [' ', 'Space', 32], backspace: ['Backspace', 'Backspace', 8], delete: ['Delete', 'Delete', 46], del: ['Delete', 'Delete', 46],
  insert: ['Insert', 'Insert', 45], home: ['Home', 'Home', 36], end: ['End', 'End', 35], pageup: ['PageUp', 'PageUp', 33], pagedown: ['PageDown', 'PageDown', 34],
  up: ['ArrowUp', 'ArrowUp', 38], down: ['ArrowDown', 'ArrowDown', 40], left: ['ArrowLeft', 'ArrowLeft', 37], right: ['ArrowRight', 'ArrowRight', 39],
  arrowup: ['ArrowUp', 'ArrowUp', 38], arrowdown: ['ArrowDown', 'ArrowDown', 40], arrowleft: ['ArrowLeft', 'ArrowLeft', 37], arrowright: ['ArrowRight', 'ArrowRight', 39],
  contextmenu: ['ContextMenu', 'ContextMenu', 93], menu: ['ContextMenu', 'ContextMenu', 93],
};
export function parseKeys(combo) {
  const parts = String(combo || '').split('+').map(s => s.trim()).filter(Boolean);
  const mods = { ctrl: false, shift: false, alt: false, meta: false };
  let key = null;
  for (const p of parts) {
    const l = p.toLowerCase();
    if (l === 'ctrl' || l === 'control') mods.ctrl = true;
    else if (l === 'shift') mods.shift = true;
    else if (l === 'alt') mods.alt = true;
    else if (l === 'meta' || l === 'cmd' || l === 'win') mods.meta = true;
    else if (KEYDEF[l]) key = KEYDEF[l];
    else if (/^f([1-9]|1[0-2])$/.test(l)) key = [p.toUpperCase(), p.toUpperCase(), 111 + +l.slice(1)];
    else if (p.length === 1) {
      const up = p.toUpperCase();
      key = [mods.shift ? up : p.toLowerCase(), /[A-Z]/.test(up) ? 'Key' + up : /[0-9]/.test(p) ? 'Digit' + p : '', up.charCodeAt(0)];
    } else throw new Error(`알 수 없는 키: ${p}`);
  }
  if (!key) throw new Error('누를 키가 없습니다.');
  return { mods, key: key[0], code: key[1], keyCode: key[2] };
}

export function interpolate(text, vars) {
  return String(text ?? '').replace(/\{\{\s*([^}]+?)\s*\}\}/g, (m, name) => (name in vars ? String(vars[name]) : m));
}

// 날짜 변수: {{오늘}} = 20261204 처럼 YYYYMMDD (로컬 날짜)
export function dateVars(now = new Date()) {
  const f = d => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  const ago = n => f(new Date(y, m, d - n));
  return {
    오늘: f(now), 어제: ago(1), '7일전': ago(7), '30일전': ago(30),
    이번달1일: f(new Date(y, m, 1)), 지난달1일: f(new Date(y, m - 1, 1)), 지난달말일: f(new Date(y, m, 0)), 올해1월1일: f(new Date(y, 0, 1)),
  };
}

// 탭 안에서 실행: 로그인 쿠키로 위하고 서명을 붙여 API 호출 (아마란스10 웹 코드와 같은 규칙)
//   wehago-sign = Base64(HMAC-SHA256(토큰 + transaction-id + timestamp + 경로, 서명키))
async function tabApiCall({ path, method, body, headers, auth, tokenCookie, keyCookie }) {
  try {
    const ck = {};
    for (const c of document.cookie.split(/;\s*/)) { const i = c.indexOf('='); if (i > 0) ck[c.slice(0, i)] = c.slice(i + 1); }
    const url = new URL(path, location.origin);
    const h = { 'content-type': 'application/json', ...headers };
    if (auth === 'wehago') {
      const tok = decodeURIComponent(ck[tokenCookie] || ''), key = decodeURIComponent(ck[keyCookie] || '');
      if (!tok || !key) return { error: `로그인 쿠키(${tokenCookie}, ${keyCookie})가 없습니다. 이 탭에서 로그인되어 있는지 확인하세요.` };
      const hex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');
      const tid = hex(16), ts = String(Math.floor(Date.now() / 1000));
      const enc = new TextEncoder();
      const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
      const sig = new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(tok + tid + ts + url.pathname)));
      Object.assign(h, { authorization: 'Bearer ' + tok, 'transaction-id': tid, timestamp: ts, 'wehago-sign': btoa(String.fromCharCode(...sig)) });
    }
    const r = await fetch(url.href, { method, headers: h, body: method === 'GET' ? undefined : body, credentials: 'include' });
    return { status: r.status, text: await r.text() };
  } catch (e) { return { error: String(e && e.message || e) }; }
}

function rowsIn(js, key) {
  if (key) { let x = js; for (const k of key.split('.')) x = x == null ? x : x[k]; return Array.isArray(x) ? x : []; }
  let best = [];
  (function w(x) {
    if (Array.isArray(x)) { if (x.length > best.length && x[0] && typeof x[0] === 'object' && !Array.isArray(x[0])) best = x; x.slice(0, 3).forEach(w); }
    else if (x && typeof x === 'object') Object.values(x).forEach(w);
  })(js);
  return best;
}
export function rowsToTsv(rows) {
  if (!rows.length) return '';
  const cols = [...new Set(rows.flatMap(r => Object.keys(r)))];
  const cell = v => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)).replace(/[\t\r\n]+/g, ' ');
  return [cols.join('\t'), ...rows.map(r => cols.map(c => cell(r[c])).join('\t'))].join('\n');
}

export class Runner {
  constructor(workflow, { onLog = () => {}, onState = () => {}, onPause = null } = {}) {
    this.wf = workflow;
    this.onLog = onLog; this.onState = onState; this.onPause = onPause;
    this.tabs = {};          // siteId → tabId
    this.attached = new Set();
    this.stopped = false;
    this.vars = dateVars();
    this.resumeFn = null;
  }

  log(level, msg, stepIndex) { this.onLog({ level, msg, stepIndex, time: new Date() }); }
  stop() { this.stopped = true; if (this.resumeFn) this.resumeFn(false); }
  resume() { if (this.resumeFn) this.resumeFn(true); }
  check() { if (this.stopped) throw new StopError('사용자가 중지했습니다.'); }
  get trusted() { return (this.wf.settings?.inputMode || 'trusted') === 'trusted'; }
  get timeoutMs() { return (this.wf.settings?.timeoutSec || 15) * 1000; }

  async wait(ms) {
    const end = Date.now() + ms;
    while (Date.now() < end) { this.check(); await sleep(Math.min(100, end - Date.now())); }
  }

  async pause(message, stepIndex) {
    this.log('pause', message, stepIndex);
    this.onState({ paused: true, message, stepIndex });
    const go = await new Promise(res => { this.resumeFn = res; });
    this.resumeFn = null;
    this.onState({ paused: false });
    this.check();
    if (!go) throw new StopError('사용자가 중지했습니다.');
  }

  // ---------- 실행 ----------
  async run({ only = null } = {}) {
    const steps = this.wf.steps;
    this.vars = { ...dateVars(), today: new Date().toISOString().slice(0, 10) };
    this.log('info', `▶ '${this.wf.name}' 실행 시작 (${this.trusted ? '실제 입력' : '합성 이벤트'} 모드)`);
    let failed = false;
    try {
      for (let i = 0; i < steps.length; i++) {
        if (only !== null && i !== only) continue;
        const step = steps[i];
        if (!step.enabled && only === null) { this.log('skip', `${i + 1}. 건너뜀 (꺼짐)`, i); continue; }
        this.check();
        const def = STEP_TYPES[step.type];
        const title = `${i + 1}. ${def ? def.summary(step) : step.type}`;
        this.onState({ running: true, stepIndex: i });
        this.log('run', title, i);
        try {
          const note = await this.runStep(step, i);
          this.log('ok', `${title}${note ? ' — ' + note : ''}`, i);
        } catch (e) {
          if (e instanceof StopError) throw e;
          if (step.continueOnError) { this.log('warn', `${title} 실패, 계속 진행: ${e.message}`, i); continue; }
          this.log('error', `${title} 실패: ${e.message}`, i);
          failed = true;
          break;
        }
      }
      if (!failed) this.log('done', '✔ 모든 단계를 마쳤습니다.');
    } catch (e) {
      if (e instanceof StopError) this.log('warn', '■ ' + e.message);
      else { this.log('error', '실행 오류: ' + e.message); failed = true; }
    } finally {
      await this.detachAll();
      this.onState({ running: false, finished: true, failed });
    }
    return { failed, vars: this.vars };
  }

  site(id) {
    const s = this.wf.sites.find(x => x.id === id) || this.wf.sites[0];
    if (!s) throw new Error('등록된 사이트가 없습니다. [사이트 주소]에서 먼저 등록하세요.');
    return s;
  }

  // ---------- 탭 ----------
  async ensureTab(site, { reload = false, activate = true } = {}) {
    const matches = siteMatcher(site);
    let tabId = this.tabs[site.id];
    let tab = null;
    if (tabId) { try { tab = await chrome.tabs.get(tabId); } catch { tab = null; } }
    if (!tab) {
      const all = await chrome.tabs.query({});
      tab = all.find(t => matches(t.url) || matches(t.pendingUrl));
      if (tab) this.log('info', `열려 있는 '${site.name}' 탭을 사용합니다.`);
    }
    if (!tab) {
      if (!site.url) throw new Error(`'${site.name}' 사이트 주소가 비어 있습니다.`);
      this.log('info', `'${site.name}' 탭이 없어 새로 엽니다: ${site.url}`);
      tab = await chrome.tabs.create({ url: site.url, active: true });
      await this.waitLoad(tab.id);
    } else if (reload) {
      await chrome.tabs.reload(tab.id);
      await sleep(300);
      await this.waitLoad(tab.id);
    }
    this.tabs[site.id] = tab.id;
    if (activate) {
      tab = await chrome.tabs.update(tab.id, { active: true });
      try { await chrome.windows.update(tab.windowId, { focused: true }); } catch {}
    }
    // 로그인 화면 등으로 바뀌었으면 사용자를 기다림
    tab = await chrome.tabs.get(tab.id);
    if (!matches(tab.url)) {
      await this.pause(`'${site.name}' 화면이 아닙니다(로그인 화면일 수 있음). 로그인하고 원하는 화면을 연 뒤 [계속]을 누르세요.\n현재 주소: ${tab.url}`);
      tab = await chrome.tabs.get(tab.id);
      if (!matches(tab.url)) {
        const all = await chrome.tabs.query({});
        const t2 = all.find(t => matches(t.url));
        if (!t2) throw new Error(`'${site.name}' 주소와 일치하는 탭이 없습니다. 등록한 '일치 기준'을 확인하세요.`);
        tab = t2; this.tabs[site.id] = t2.id;
      }
    }
    return tab.id;
  }

  async waitLoad(tabId, ms = 60000) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      this.check();
      const t = await chrome.tabs.get(tabId);
      if (t.status === 'complete') { await sleep(400); return; }
      await sleep(200);
    }
    throw new Error('페이지 로딩이 끝나지 않았습니다.');
  }

  // ---------- 프레임 / 엔진 ----------
  async frames(tabId) {
    let frames;
    try { frames = await chrome.webNavigation.getAllFrames({ tabId }); } catch { frames = null; }
    if (!frames || !frames.length) frames = [{ frameId: 0, url: '' }];
    return frames.filter(f => !/^(chrome|about:blank#blocked|chrome-error)/.test(f.url || ''));
  }

  async inject(tabId, frameId) {
    await chrome.scripting.executeScript({ target: { tabId, frameIds: [frameId] }, files: ['content/engine.js'] });
  }

  async call(tabId, frameId, cmd) {
    try {
      await this.inject(tabId, frameId);
      const [res] = await chrome.scripting.executeScript({
        target: { tabId, frameIds: [frameId] },
        func: c => window.__wbm.exec(c),
        args: [cmd],
      });
      return res?.result ?? { ok: false, error: '응답 없음' };
    } catch (e) {
      return { ok: false, error: String(e.message || e), inaccessible: true };
    }
  }

  // 모든 프레임에서 대상을 찾아, 찾은 프레임 번호를 돌려줌 (나타날 때까지 반복)
  async findFrame(tabId, loc, timeoutMs) {
    const start = Date.now(), end = start + timeoutMs;
    let lastWhy = '', scrolled = false;
    for (;;) {
      this.check();
      const frames = await this.frames(tabId);
      const results = await Promise.all(frames.map(async f => ({ f, r: await this.call(tabId, f.frameId, { op: 'find', loc }) })));
      const hits = results.filter(x => x.r.ok && x.r.found).sort((a, b) => b.r.score - a.r.score);
      if (hits.length) return hits[0].f.frameId;
      const err = results.find(x => !x.r.ok && !x.r.inaccessible);
      if (err) throw new Error(err.r.error);
      // 가장 구체적인 이유(표는 찾았지만 행이 없음 등)를 우선 표시
      const whys = results.map(x => x.r.why).filter(Boolean);
      lastWhy = whys.sort((a, b) => b.length - a.length)[0] || lastWhy;
      // 1초 넘게 안 보이면 메뉴 패널·목록을 스크롤해 가며 찾아봄 (글자 대상일 때 1회)
      if (loc.by === 'text' && loc.text && !scrolled && Date.now() > start + 1000) {
        scrolled = true;
        for (const f of frames) { const r = await this.call(tabId, f.frameId, { op: 'scrollSearch', text: loc.text, match: loc.match, near: loc.near }); if (r.ok && r.found) break; }
        continue;
      }
      if (Date.now() > end) {
        const bad = results.filter(x => x.r.inaccessible).map(x => `프레임${x.f.frameId}: ${x.r.error}`);
        throw new Error((lastWhy || `화면에서 대상을 ${Math.round(timeoutMs / 1000)}초 동안 찾지 못했습니다.`) + (bad.length ? ` [접근 불가 ${bad.join('; ')}]` : ''));
      }
      await sleep(300);
    }
  }

  async focusedFrame(tabId) {
    const frames = await this.frames(tabId);
    for (const f of frames.slice().reverse()) {
      const r = await this.call(tabId, f.frameId, { op: 'hasFocus' });
      if (r.ok && r.focus && f.frameId !== 0) return f.frameId;
    }
    return 0;
  }

  // ---------- 실제 입력 (Chrome 디버거 프로토콜) ----------
  async attach(tabId) {
    if (this.attached.has(tabId)) return;
    try {
      await chrome.debugger.attach({ tabId }, '1.3');
    } catch (e) {
      if (!/already attached/i.test(e.message)) throw new Error('실제 입력 모드를 켤 수 없습니다(개발자 도구가 열려 있으면 닫으세요): ' + e.message);
    }
    this.attached.add(tabId);
  }
  async detachAll() {
    for (const tabId of this.attached) { try { await chrome.debugger.detach({ tabId }); } catch {} }
    this.attached.clear();
  }
  async cdp(tabId, method, params) {
    await this.attach(tabId);
    return chrome.debugger.sendCommand({ tabId }, method, params);
  }
  async mouseAt(tabId, p, kind = 'left', modifiers = 0) {
    const base = { x: p.x, y: p.y, modifiers };
    await this.cdp(tabId, 'Input.dispatchMouseEvent', { ...base, type: 'mouseMoved', button: 'none' });
    if (kind === 'hover') return;
    const button = kind === 'right' ? 'right' : 'left';
    const clicks = kind === 'double' ? 2 : 1;
    for (let c = 1; c <= clicks; c++) {
      await this.cdp(tabId, 'Input.dispatchMouseEvent', { ...base, type: 'mousePressed', button, buttons: button === 'right' ? 2 : 1, clickCount: c });
      await this.cdp(tabId, 'Input.dispatchMouseEvent', { ...base, type: 'mouseReleased', button, buttons: 0, clickCount: c });
    }
  }
  async dragTo(tabId, a, b) {
    await this.cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x: a.x, y: a.y, button: 'none' });
    await this.cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mousePressed', x: a.x, y: a.y, button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i <= 8; i++) {
      await this.cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x: a.x + (b.x - a.x) * i / 8, y: a.y + (b.y - a.y) * i / 8, button: 'left', buttons: 1 });
      await sleep(15);
    }
    await this.cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseReleased', x: b.x, y: b.y, button: 'left', buttons: 0, clickCount: 1 });
  }
  async keyTrusted(tabId, combo) {
    const k = parseKeys(combo);
    const mods = (k.mods.alt ? 1 : 0) | (k.mods.ctrl ? 2 : 0) | (k.mods.meta ? 4 : 0) | (k.mods.shift ? 8 : 0);
    const modKeys = [['ctrl', 'Control', 'ControlLeft', 17], ['shift', 'Shift', 'ShiftLeft', 16], ['alt', 'Alt', 'AltLeft', 18], ['meta', 'Meta', 'MetaLeft', 91]].filter(m => k.mods[m[0]]);
    for (const m of modKeys) await this.cdp(tabId, 'Input.dispatchKeyEvent', { type: 'rawKeyDown', key: m[1], code: m[2], windowsVirtualKeyCode: m[3], modifiers: mods });
    const commands = [];
    if (k.mods.ctrl && !k.mods.shift && !k.mods.alt) {
      const c = { c: 'copy', v: 'paste', x: 'cut', a: 'selectAll' }[k.key.toLowerCase()];
      if (c) commands.push(c);
    }
    const printable = k.key.length === 1 && !k.mods.ctrl && !k.mods.alt && !k.mods.meta;
    await this.cdp(tabId, 'Input.dispatchKeyEvent', {
      type: printable ? 'keyDown' : 'rawKeyDown', key: k.key, code: k.code, windowsVirtualKeyCode: k.keyCode,
      modifiers: mods, text: printable ? k.key : (k.key === 'Enter' ? '\r' : undefined), commands,
    });
    await this.cdp(tabId, 'Input.dispatchKeyEvent', { type: 'keyUp', key: k.key, code: k.code, windowsVirtualKeyCode: k.keyCode, modifiers: mods });
    for (const m of modKeys.reverse()) await this.cdp(tabId, 'Input.dispatchKeyEvent', { type: 'keyUp', key: m[1], code: m[2], windowsVirtualKeyCode: m[3], modifiers: 0 });
  }

  async press(tabId, combo) {
    if (this.trusted) return this.keyTrusted(tabId, combo);
    const fid = await this.focusedFrame(tabId);
    const r = await this.call(tabId, fid, { op: 'key', keys: combo });
    if (!r.ok) throw new Error(r.error);
  }

  // 대상 찾기 → 클릭(실제 입력 또는 합성)
  async clickLoc(tabId, loc, kind, timeoutMs) {
    const fid = await this.findFrame(tabId, loc, timeoutMs);
    let r = await this.call(tabId, fid, { op: 'click', loc, mouse: kind, trusted: this.trusted });
    if (!r.ok) throw new Error(r.error);
    // 사람처럼 먼저 대상 위로 마우스를 옮기고, 마우스 올림 효과(펼쳐지는 메뉴바 등)가 끝난 뒤 다시 확인
    if (r.point) {
      await this.cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.point.x, y: r.point.y, button: 'none' });
      await this.wait(220);
      r = await this.call(tabId, fid, { op: 'click', loc, mouse: kind, trusted: true });
      if (!r.ok) throw new Error(r.error);
    }
    // 펼쳐진 메뉴바·말풍선 등이 대상을 덮고 있으면 마우스를 비켜 두고 다시 확인
    for (let k = 0; r.point && r.covered && k < 3; k++) {
      const vp = await this.call(tabId, 0, { op: 'ping' });
      const w = vp.vw || 1200, h = vp.vh || 800;
      await this.cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(w * 0.6), y: Math.round(h - 8), button: 'none' });
      await this.wait(450);
      r = await this.call(tabId, fid, { op: 'click', loc, mouse: kind, trusted: true });
      if (!r.ok) throw new Error(r.error);
    }
    if (r.point) await this.mouseAt(tabId, r.point, kind);
    return r.desc;
  }

  timeoutOf(step) { return step.timeoutSec ? step.timeoutSec * 1000 : this.timeoutMs; }
  cellLoc(step, p = '') {
    const k = n => (p ? p + n[0].toUpperCase() + n.slice(1) : n);
    return { by: 'cell', column: interpolate(step[p ? k('column') : 'column'], this.vars), rowMode: step[k('rowMode')], row: step[k('row')], rowText: interpolate(step[k('rowText')], this.vars) };
  }

  // ---------- 단계별 동작 ----------
  async runStep(step, i) {
    const V = t => interpolate(t, this.vars);
    const tmo = this.timeoutOf(step);

    if (step.type === 'delay') { await this.wait(+step.ms || 0); return; }
    if (step.type === 'pause') { await this.pause(V(step.message), i); return; }
    if (step.type === 'writeClipboard') { await writeClipboard(V(step.value)); return `${V(step.value).length}자`; }
    if (step.type === 'readClipboard') {
      const text = await readClipboard();
      if (!text) throw new Error('클립보드가 비어 있습니다. 앞 단계의 복사가 실제로 되었는지 확인하세요(실제 입력 모드 권장).');
      if (step.mustContain && !text.includes(V(step.mustContain))) throw new Error(`클립보드에 '${V(step.mustContain)}' 글자가 없습니다.`);
      this.vars[step.saveAs || '복사값'] = text;
      return `${text.split(/\r?\n/).filter(Boolean).length}줄 저장 → {{${step.saveAs}}}`;
    }

    const site = this.site(step.site);
    const tabId = await this.ensureTab(site, { reload: step.type === 'openSite' && step.reload });

    switch (step.type) {
      case 'openSite': return site.name;
      case 'navigate': {
        await chrome.tabs.update(tabId, { url: V(step.url) });
        await sleep(300); await this.waitLoad(tabId); return;
      }
      case 'waitText': {
        const want = step.state !== 'disappear';
        const end = Date.now() + (step.timeoutSec || 30) * 1000;
        for (;;) {
          this.check();
          const frames = await this.frames(tabId);
          const rs = await Promise.all(frames.map(f => this.call(tabId, f.frameId, { op: 'text', text: V(step.text), match: step.match })));
          const seen = rs.some(r => r.ok && r.found);
          if (seen === want) return;
          if (Date.now() > end) throw new Error(`'${V(step.text)}'이(가) ${want ? '나타나지' : '사라지지'} 않았습니다.`);
          await sleep(300);
        }
      }
      case 'menuPath': return await this.menuPath(tabId, step, tmo);
      case 'check': {
        const items = V(step.items).split(',').map(x => x.trim()).filter(Boolean);
        if (!items.length) throw new Error('체크할 항목이 비어 있습니다.');
        const done = [];
        for (const text of items) {
          const fid = await this.findFrame(tabId, { by: 'text', text, match: step.match }, tmo);
          const r = await this.call(tabId, fid, { op: 'check', text, match: step.match, state: step.state, trusted: this.trusted });
          if (!r.ok) throw new Error(r.error);
          if (r.point) await this.mouseAt(tabId, r.point, 'left');
          done.push(r.already ? `${text}(이미 됨)` : text);
          await sleep(150);
        }
        return done.join(', ');
      }
      case 'click': {
        const loc = step.text ? { by: 'text', text: V(step.text), match: step.match, role: step.role, nth: +step.nth || 1, allowHidden: true }
          : step.selector ? { by: 'css', selector: step.selector, nth: +step.nth || 1 } : null;
        if (!loc) throw new Error('클릭할 이름(또는 CSS 선택자)이 비어 있습니다.');
        return await this.clickLoc(tabId, loc, step.mouse || 'left', tmo);
      }
      case 'tableClick': {
        return await this.clickLoc(tabId, this.cellLoc(step), step.mouse || 'left', tmo);
      }
      case 'tableRange': {
        const from = this.cellLoc(step, 'from'), to = this.cellLoc(step, 'to');
        const fid = await this.findFrame(tabId, from, tmo);
        const r = await this.call(tabId, fid, { op: 'range', from, to, method: step.method, trusted: this.trusted && step.method !== 'textSelect' });
        if (!r.ok) throw new Error(r.error);
        if (r.from) {
          if (step.method === 'drag') await this.dragTo(tabId, r.from, r.to);
          else {
            await this.mouseAt(tabId, r.from, 'left');
            const p2 = await this.call(tabId, fid, { op: 'point', loc: to }); // 시작 셀 클릭 후 위치 재계산
            await this.mouseAt(tabId, p2.point || r.to, 'left', 8 /* Shift */);
          }
        }
        return;
      }
      case 'tableLoadAll': return await this.loadAll(tabId, step, tmo);
      case 'tableExtract': return await this.extract(tabId, step, tmo);
      case 'key': {
        if (step.focusText) await this.clickLoc(tabId, { by: 'text', text: V(step.focusText), match: 'exact' }, 'left', tmo);
        const n = Math.max(1, +step.repeat || 1);
        for (let k = 0; k < n; k++) { this.check(); await this.press(tabId, V(step.keys)); await sleep(60); }
        return;
      }
      case 'type': {
        const loc = { by: 'field', field: V(step.field) };
        const fid = await this.findFrame(tabId, loc, tmo);
        const r = await this.call(tabId, fid, { op: 'type', field: V(step.field), value: V(step.value), clear: step.clear, enter: step.enter && !this.trusted });
        if (!r.ok) throw new Error(r.error);
        if (step.enter && this.trusted) await this.keyTrusted(tabId, 'Enter');
        return;
      }
      case 'paste': {
        const value = V(step.value);
        if (/\{\{.+\}\}/.test(value)) throw new Error(`값에 아직 채워지지 않은 변수가 있습니다: ${value.match(/\{\{.+?\}\}/)[0]}`);
        const field = V(step.field);
        const fid = field ? await this.findFrame(tabId, { by: 'field', field }, tmo) : await this.focusedFrame(tabId);
        if (step.method === 'keys') await writeClipboard(value);
        const r = await this.call(tabId, fid, { op: 'paste', field, value, method: step.method, trusted: this.trusted });
        if (!r.ok) throw new Error(r.error);
        if (step.method === 'keys') {
          if (this.trusted) await this.keyTrusted(tabId, 'Ctrl+V');
          else this.log('warn', '합성 이벤트 모드에서는 실제 Ctrl+V가 동작하지 않을 수 있어 붙여넣기 이벤트로 대신 보냈습니다.', i);
        }
        return `${value.split(/\r?\n/).filter(Boolean).length}줄`;
      }
      case 'apiCall': {
        const path = V(step.path).trim();
        if (!path) throw new Error('API 주소가 비어 있습니다.');
        const method = step.method || 'POST';
        let body = method === 'GET' ? '' : V(step.body || '{}');
        if (method !== 'GET') { try { body = JSON.stringify(JSON.parse(body)); } catch { throw new Error('요청 본문이 올바른 JSON이 아닙니다.'); } }
        if (/\{\{.+?\}\}/.test(path + body)) throw new Error(`채워지지 않은 변수: ${(path + body).match(/\{\{.+?\}\}/)[0]}`);
        let headers = {};
        try { headers = JSON.parse(V(step.headers || '{}') || '{}'); } catch { throw new Error('추가 헤더가 올바른 JSON이 아닙니다.'); }
        const [res] = await chrome.scripting.executeScript({ target: { tabId, frameIds: [0] }, func: tabApiCall,
          args: [{ path, method, body, headers, auth: step.auth || 'wehago', tokenCookie: step.tokenCookie || 'oAuthToken', keyCookie: step.keyCookie || 'signKey' }] });
        const r = res && res.result;
        if (!r) throw new Error('사이트 탭에서 API를 호출하지 못했습니다.');
        if (r.error) throw new Error(r.error);
        if (r.status === 401) throw new Error('인증 실패(401): 로그인이 만료됐거나 서명이 맞지 않습니다. 사이트에 다시 로그인하세요.');
        if (r.status !== 200) throw new Error(`API 오류 HTTP ${r.status}: ${r.text.slice(0, 150)}`);
        let js; try { js = JSON.parse(r.text); } catch { throw new Error('응답이 JSON이 아닙니다: ' + r.text.slice(0, 100)); }
        if (js && js.resultCode !== undefined && js.resultCode !== 0) throw new Error(`API 결과 오류(${js.resultCode}): ${js.resultMsg || ''}`);
        const rows = rowsIn(js, V(step.rowsKey || '').trim());
        const name = step.saveAs || '데이터';
        const tsv = rowsToTsv(rows);
        this.vars[name] = tsv; this.vars[name + '_json'] = JSON.stringify(rows); this.vars[name + '_행수'] = rows.length;
        if (step.copy && tsv) await writeClipboard(tsv);
        return `${rows.length}행 → {{${name}}}${step.copy && tsv ? ' (클립보드에 복사함)' : ''}`;
      }
      default: throw new Error('지원하지 않는 단계: ' + step.type);
    }
  }

  // 메뉴 경로: 펼쳐진 그룹은 건너뛰고, 다음 항목은 방금 누른 메뉴 근처에서 찾음
  async menuPath(tabId, step, tmo) {
    const levels = interpolate(step.path, this.vars).split('>').map(x => x.trim()).filter(Boolean);
    if (!levels.length) throw new Error('메뉴 경로가 비어 있습니다.');
    const frames = await this.frames(tabId);
    for (const f of frames) await this.call(tabId, f.frameId, { op: 'resetAnchor' });
    const notes = [];
    for (let i = 0; i < levels.length; i++) {
      this.check();
      const name = levels[i], next = levels[i + 1];
      if (next) {
        const fs = await this.frames(tabId);
        let open = false;
        for (const f of fs) {
          const r = await this.call(tabId, f.frameId, { op: 'expanded', group: name, next });
          if (r.ok && r.expanded) { open = true; await this.call(tabId, f.frameId, { op: 'setAnchor', text: name }); break; }
        }
        if (open) { notes.push(`${name}(이미 펼쳐짐)`); continue; }
      }
      const loc = { by: 'text', text: name, match: step.match || 'exact', near: i > 0, allowHidden: true };
      await this.clickLoc(tabId, loc, 'left', tmo);
      notes.push(name);
      await this.wait(next ? 400 : 200);
    }
    return notes.join(' → ');
  }

  async loadAll(tabId, step, tmo) {
    const column = interpolate(step.column, this.vars);
    const fid = await this.findFrame(tabId, { by: 'table', column }, tmo);
    const stats = async () => { const r = await this.call(tabId, fid, { op: 'tableStats', column }); if (!r.ok) throw new Error(r.error); return r; };
    let prev = await stats();
    const startRows = prev.rows;
    let stable = 0;
    const need = Math.max(1, +step.stableRounds || 3);
    if (step.method === 'keys') {
      const r = await this.call(tabId, fid, { op: 'focusTable', column, trusted: this.trusted });
      if (r.ok && r.point) await this.mouseAt(tabId, r.point, 'left');
    }
    for (let round = 0; round < (+step.maxRounds || 100); round++) {
      this.check();
      if (step.method === 'scroll') {
        const r = await this.call(tabId, fid, { op: 'tableScroll', column });
        if (!r.ok) throw new Error(r.error);
      } else if (step.method === 'keys') {
        await this.press(tabId, interpolate(step.keys || 'Ctrl+End', this.vars));
      } else {
        const loc = { by: 'text', text: interpolate(step.moreText || '더보기', this.vars), match: 'exact' };
        const frames = await this.frames(tabId);
        let clicked = false;
        for (const f of frames) {
          const fr = await this.call(tabId, f.frameId, { op: 'find', loc });
          if (fr.ok && fr.found) { await this.clickLoc(tabId, loc, 'left', 1000); clicked = true; break; }
        }
        if (!clicked) break; // 더보기 버튼이 사라짐 = 끝
      }
      await this.wait(+step.intervalMs || 500);
      const cur = await stats();
      const changed = cur.rows !== prev.rows || cur.scrollHeight !== prev.scrollHeight || cur.lastKey !== prev.lastKey;
      prev = cur;
      if (changed) stable = 0; else if (++stable >= need) break;
    }
    return `행 ${startRows} → ${prev.rows}개 (화면에 그려진 행 기준)`;
  }

  async extract(tabId, step, tmo) {
    const column = interpolate(step.column, this.vars);
    const fid = await this.findFrame(tabId, { by: 'table', column }, tmo);
    const get = async () => { const r = await this.call(tabId, fid, { op: 'extract', column }); if (!r.ok) throw new Error(r.error); return r; };
    let data = await get();
    let headers = data.headers;
    const rows = new Map();
    const add = d => { for (const r of d.rows) if (!rows.has(r.key)) rows.set(r.key, r.vals); };
    add(data);
    if (step.collect) {
      await this.call(tabId, fid, { op: 'tableScroll', column, toTop: true });
      await this.wait(300);
      add(await get());
      let stable = 0;
      for (let round = 0; round < 500 && stable < 3; round++) {
        this.check();
        const before = rows.size;
        const s = await this.call(tabId, fid, { op: 'tableScroll', column, page: true });
        await this.wait(250);
        add(await get());
        if (rows.size === before && s.atBottom) stable++; else stable = 0;
      }
    }
    const lines = [];
    if (step.includeHeader !== false) lines.push(headers.join('\t'));
    for (const vals of rows.values()) lines.push(vals.join('\t'));
    const name = step.saveAs || '표';
    this.vars[name] = lines.join('\n');
    this.vars[name + '_행수'] = rows.size;
    return `${headers.length}열 × ${rows.size}행 → {{${name}}}`;
  }
}
