// 화면에서 대상 고르기: 마우스를 올린 요소를 강조하고, 클릭하면 좌표가 아니라
// '보이는 이름 / 열 제목 + 행 / 입력칸 이름'을 기록해 편집기로 보냅니다.
// - 펼치기 모드(클릭 전달): 고르는 클릭이 화면에도 그대로 전달되어 메뉴가 펼쳐집니다.
// - 메뉴 경로 모드: 여러 단계를 차례로 클릭해 고르고 [완료]를 누릅니다.
(() => {
  if (window.__wbmPicker) return;
  const W = window.__wbm && window.__wbm._internals;
  if (!W) return;
  const info = el => W.describeTarget(el);
  const opts0 = window.__wbmPickOpts || {};
  const multi = !!opts0.multi;
  let pass = multi ? true : !!opts0.pass;
  const isTop = window === window.top;
  const picked = [];

  const UI = el => { el.setAttribute('data-wbm-ui', '1'); return el; };
  const box = UI(document.createElement('div'));
  const tip = UI(document.createElement('div'));
  Object.assign(box.style, { position: 'fixed', zIndex: 2147483646, pointerEvents: 'none', outline: '2px solid #f97316', background: 'rgba(249,115,22,.12)', borderRadius: '3px', display: 'none' });
  Object.assign(tip.style, { position: 'fixed', zIndex: 2147483647, pointerEvents: 'none', background: '#111827', color: '#fff', font: '12px/1.4 "Malgun Gothic",sans-serif', padding: '4px 8px', borderRadius: '4px', maxWidth: '420px', display: 'none', whiteSpace: 'pre-line' });
  document.documentElement.append(box, tip);

  let banner = null, msg = null, passBtn = null, doneBtn = null;
  const btnStyle = { marginLeft: '8px', border: '0', borderRadius: '5px', padding: '3px 10px', font: 'bold 12px "Malgun Gothic",sans-serif', cursor: 'pointer', whiteSpace: 'nowrap' };
  if (isTop) {
    banner = UI(document.createElement('div'));
    Object.assign(banner.style, { position: 'fixed', top: '0', left: '50%', transform: 'translateX(-50%)', zIndex: 2147483647, background: '#f97316', color: '#fff', font: 'bold 13px "Malgun Gothic",sans-serif', padding: '6px 12px', borderRadius: '0 0 8px 8px', boxShadow: '0 2px 8px rgba(0,0,0,.25)', display: 'flex', alignItems: 'center', maxWidth: '92vw' });
    msg = document.createElement('span');
    banner.append(msg);
    if (!multi) {
      passBtn = document.createElement('button');
      Object.assign(passBtn.style, btnStyle);
      passBtn.onclick = e => { e.stopPropagation(); setPass(!pass); chrome.storage.local.set({ 'wbm.pickPass': pass }); };
      banner.append(passBtn);
    }
    doneBtn = document.createElement('button');
    Object.assign(doneBtn.style, btnStyle, { background: '#fff', color: '#c2410c' });
    doneBtn.textContent = multi ? '완료' : '취소';
    doneBtn.onclick = e => { e.stopPropagation(); finish(multi ? 'done' : 'cancel'); };
    banner.append(doneBtn);
    document.documentElement.append(banner);
  }
  function renderBanner() {
    if (!msg) return;
    if (multi) msg.textContent = `🗂️ 메뉴 경로 고르기: 메뉴를 위에서부터 차례로 클릭하세요(화면도 실제로 펼쳐집니다). ${picked.length ? '현재: ' + picked.join(' > ') : ''}`;
    else msg.textContent = pass
      ? '🎯 대상 고르기 · 펼치기 켜짐: 클릭이 화면에도 전달됩니다(메뉴가 펼쳐짐, 버튼도 실제로 눌림). 원하는 대상을 클릭하세요.'
      : '🎯 대상 고르기: 원하는 대상을 클릭하세요. 메뉴를 펼치려면 Alt+클릭 또는 [펼치기 켜기]. 우클릭 메뉴는 우클릭으로 연 뒤 항목 클릭.';
    if (passBtn) { passBtn.textContent = pass ? '펼치기 끄기' : '펼치기 켜기'; Object.assign(passBtn.style, pass ? { background: '#7c2d12', color: '#fff' } : { background: '#fff', color: '#c2410c' }); }
  }
  function setPass(v) { pass = v; renderBanner(); }
  renderBanner();
  // 다른 프레임과 펼치기 설정 동기화
  const onStore = (ch, area) => { if (area === 'local' && ch['wbm.pickPass'] && !multi) setPass(!!ch['wbm.pickPass'].newValue); };
  chrome.storage.onChanged.addListener(onStore);
  const onRuntime = m => { if (m && m.type === 'wbm-picker-progress' && multi) { picked.length = 0; picked.push(...m.path); renderBanner(); } };
  chrome.runtime.onMessage.addListener(onRuntime);

  function deepTarget(e) { const p = e.composedPath && e.composedPath(); return (p && p[0] && p[0].nodeType === 1) ? p[0] : e.target; }
  const ours = el => el && el.closest && el.closest('[data-wbm-ui]');

  function label(i) {
    const lines = [];
    if (i.field !== null && i.field !== undefined) lines.push(`입력칸: ${i.field || '(이름 없음)'}`);
    if (i.cell) lines.push(`표: [${i.cell.column}] ${i.cell.row}행  (${i.cell.cellText ?? ''})`);
    if (i.check) lines.push(`체크 항목: ${i.check.text}`);
    if (i.text) lines.push(`이름: ${i.text}`);
    else if (i.selector) lines.push(`이름 없음 → 선택자: ${i.selector}`);
    return lines.join('\n') || '(이름을 읽을 수 없는 요소)';
  }

  function onMove(e) {
    const el = deepTarget(e);
    if (!el || ours(el)) return;
    const r = el.getBoundingClientRect();
    Object.assign(box.style, { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    tip.textContent = label(info(el));
    Object.assign(tip.style, { display: 'block', left: Math.max(0, Math.min(r.left, innerWidth - 430)) + 'px', top: (r.bottom + 6 > innerHeight - 60 ? r.top - 60 : r.bottom + 6) + 'px' });
  }
  function block(e) {
    if (ours(deepTarget(e))) return;
    if (pass || e.altKey || e.button === 2) return; // 펼치기 모드·Alt+클릭·우클릭은 페이지로 그대로 전달
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
  }
  function onClick(e) {
    const el = deepTarget(e);
    if (ours(el) || e.button !== 0) return;
    if (e.altKey && !pass) return; // Alt+클릭: 고르지 않고 페이지에만 전달
    block(e);
    const i = info(el);
    if (multi) {
      if (i.text) chrome.runtime.sendMessage({ type: 'wbm-picked', partial: true, info: i });
      return;
    }
    chrome.runtime.sendMessage({ type: 'wbm-picked', info: i });
    cleanup();
  }
  function onKey(e) {
    if (e.key === 'Escape') finish(multi ? 'done' : 'cancel');
    if (e.key === 'Enter' && multi) { e.preventDefault(); finish('done'); }
  }
  function finish(kind) {
    chrome.runtime.sendMessage({ type: 'wbm-picked', [kind]: true });
    cleanup();
  }
  const o = { capture: true };
  const evs = [['mousemove', onMove], ['pointerdown', block], ['mousedown', block], ['pointerup', block], ['mouseup', block], ['click', onClick], ['keydown', onKey]];
  for (const [t, f] of evs) addEventListener(t, f, o);

  function cleanup() {
    for (const [t, f] of evs) removeEventListener(t, f, o);
    chrome.storage.onChanged.removeListener(onStore);
    chrome.runtime.onMessage.removeListener(onRuntime);
    box.remove(); tip.remove(); banner && banner.remove();
    delete window.__wbmPicker;
  }
  window.__wbmPicker = { cleanup };
})();
