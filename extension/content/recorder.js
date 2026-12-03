// 기록 모드: 사용자가 평소처럼 클릭·입력하는 동작을 '이름 기반 단계'로 바꿔 편집기로 보냅니다.
// 페이지 동작은 막지 않습니다(메뉴가 그대로 펼쳐지고 화면이 그대로 반응).
(() => {
  if (window.__wbmRecorder) return;
  const W = window.__wbm && window.__wbm._internals;
  if (!W) return;
  const send = ev => { try { chrome.runtime.sendMessage({ type: 'wbm-rec', ev }); } catch {} };
  const ours = el => el && el.closest && el.closest('[data-wbm-ui]');
  const deep = e => { const p = e.composedPath && e.composedPath(); return (p && p[0] && p[0].nodeType === 1) ? p[0] : e.target; };
  const EDIT_SEL = 'input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select, [contenteditable=""], [contenteditable=true]';

  let badge = null, lastEl = null;
  if (window === window.top) {
    badge = document.createElement('div');
    badge.setAttribute('data-wbm-ui', '1');
    badge.textContent = '⏺ 기록 중 — 평소처럼 조작하세요. 끝나면 편집 화면에서 [기록 종료]';
    Object.assign(badge.style, { position: 'fixed', bottom: '10px', left: '50%', transform: 'translateX(-50%)', zIndex: 2147483647, background: '#dc2626', color: '#fff', font: 'bold 12px "Malgun Gothic",sans-serif', padding: '5px 12px', borderRadius: '14px', pointerEvents: 'none', boxShadow: '0 2px 8px rgba(0,0,0,.3)', opacity: '.92' });
    document.documentElement.append(badge);
  }

  function onClick(e) {
    const el = deep(e);
    if (ours(el) || e.button !== 0) return;
    if (el.closest(EDIT_SEL) && !el.closest('select')) return; // 입력칸 클릭은 입력값으로 기록
    if (el.closest('select')) return;
    const i = W.describeTarget(el);
    if (i.check) {
      // input 체크박스는 click 시점에 이미 바뀌어 있고, 직접 만든 체크박스는 페이지가 곧 바꿈
      const box = el.closest('input[type=checkbox], [role=checkbox], [aria-checked], [class*=check i], [class*=chk i]');
      const state = !box ? true : box.matches('input[type=checkbox]') ? box.checked : !W.checkState(box);
      send({ kind: 'check', info: i, state });
      lastEl = null;
      return;
    }
    // 직전에 누른 요소 근처(조상 3단계 안)에 있는 항목 = 펼친 메뉴의 하위 항목
    let nearPrev = false;
    if (lastEl && lastEl.isConnected) {
      let n = lastEl;
      for (let k = 0; k < 3 && n; k++, n = n.parentElement) if (n.contains(el) && !el.contains(lastEl)) { nearPrev = true; break; }
    }
    lastEl = el;
    send({ kind: 'click', mouse: 'left', info: i, nearPrev });
  }
  function onDbl(e) { const el = deep(e); if (!ours(el)) send({ kind: 'dblclick' }); }
  function onContext(e) {
    const el = deep(e);
    if (ours(el)) return;
    lastEl = null;
    send({ kind: 'click', mouse: 'right', info: W.describeTarget(el) });
  }
  function onChange(e) {
    const el = deep(e);
    if (ours(el) || !el.matches || !el.matches(EDIT_SEL)) return;
    if (el.type === 'password') { send({ kind: 'note', text: '비밀번호 입력은 기록하지 않습니다.' }); return; }
    const label = String(W.fieldLabels(el)[0] || '').replace(/\s+/g, ' ').trim();
    const value = el.tagName === 'SELECT' ? (el.selectedOptions[0]?.textContent || '').trim() : (el.isContentEditable ? el.innerText : el.value);
    send({ kind: 'type', field: label, value });
  }
  const SPECIAL = /^(Enter|Escape|Tab|PageUp|PageDown|Home|End|Delete|F\d{1,2}|ArrowUp|ArrowDown|ArrowLeft|ArrowRight)$/;
  function onKey(e) {
    if (ours(deep(e)) || ['Control', 'Shift', 'Alt', 'Meta', 'Process', 'HangulMode'].includes(e.key)) return;
    const inEdit = deep(e).closest && deep(e).closest(EDIT_SEL);
    const mod = e.ctrlKey || e.altKey || e.metaKey;
    if (!mod && !SPECIAL.test(e.key)) return;               // 일반 글자 입력은 입력값으로 기록
    if (inEdit && !mod && /^(Arrow|Home|End|Delete|Backspace)/.test(e.key)) return;
    if (inEdit && mod && /^[acvxz]$/i.test(e.key)) return;   // 입력칸 안의 편집 단축키는 생략
    const parts = [];
    if (e.ctrlKey) parts.push('Ctrl'); if (e.altKey) parts.push('Alt'); if (e.shiftKey) parts.push('Shift'); if (e.metaKey) parts.push('Meta');
    parts.push(e.key.length === 1 ? e.key.toUpperCase() : e.key);
    if (inEdit && e.key === 'Enter') { // 입력 후 Enter: 값을 먼저 보내고 Enter
      onChange({ target: deep(e), composedPath: () => [deep(e)] });
    }
    send({ kind: 'key', keys: parts.join('+') });
  }
  const o = { capture: true };
  const evs = [['click', onClick], ['dblclick', onDbl], ['contextmenu', onContext], ['change', onChange], ['keydown', onKey]];
  for (const [t, f] of evs) addEventListener(t, f, o);
  window.__wbmRecorder = {
    stop() { for (const [t, f] of evs) removeEventListener(t, f, o); badge && badge.remove(); delete window.__wbmRecorder; },
  };
})();
