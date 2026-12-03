// 페이지(및 각 프레임) 안에서 화면 요소를 '글자/역할/열 제목'으로 찾아 동작시키는 엔진.
// 좌표를 저장하지 않습니다. 매번 현재 화면의 요소를 다시 찾아서, 그 순간의 위치를 계산합니다.
(() => {
  if (window.__wbm && window.__wbm.version === 4) return;
  let anchor = null; // 메뉴 경로에서 직전에 누른 요소 (다음 항목을 그 근처에서 찾기 위함)

  const norm = t => String(t ?? '').replace(/[\p{Extended_Pictographic}\uFE0F\u200d]/gu, '').replace(/[\u00a0\u200b\s]+/g, ' ').trim().toLowerCase();
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // ---------- DOM 순회 (열린 shadow root 포함) ----------
  function* allElements(root = document) {
    const stack = [root];
    while (stack.length) {
      const node = stack.pop();
      const kids = node.children || (node.host ? node.children : []);
      if (node.shadowRoot) stack.push(node.shadowRoot);
      if (node !== root && node.nodeType === 1) yield node;
      if (kids) for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
    }
  }
  function qsaDeep(selector, root = document) {
    const out = [];
    for (const el of allElements(root)) if (el.matches(selector)) out.push(el);
    return out;
  }

  function isVisible(el) {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    if (el.checkVisibility) return el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
  }

  // 요소 위에 다른 요소(모달 배경 등)가 덮여 있지 않은지
  function isOnTop(el) {
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false;
    let hit = document.elementFromPoint(x, y);
    while (hit && hit.shadowRoot) {
      const inner = hit.shadowRoot.elementFromPoint(x, y);
      if (!inner || inner === hit) break;
      hit = inner;
    }
    return !!hit && (hit === el || el.contains(hit) || hit.contains(el));
  }

  function ownName(el) {
    const aria = el.getAttribute('aria-label');
    if (aria) return aria;
    const lb = el.getAttribute('aria-labelledby');
    if (lb) {
      const t = lb.split(/\s+/).map(id => document.getElementById(id)?.textContent || '').join(' ');
      if (t.trim()) return t;
    }
    if (el.tagName === 'INPUT' && /^(button|submit|reset)$/i.test(el.type)) return el.value;
    if (el.tagName === 'IMG') return el.alt || el.title || '';
    const txt = el.textContent;
    if (txt && txt.trim()) return txt;
    return el.getAttribute('title') || el.getAttribute('alt') || '';
  }

  function makeMatcher(text, mode) {
    const t = norm(text);
    if (mode === 'regex') {
      let re;
      try { re = new RegExp(text, 'i'); } catch { re = /$^/; }
      return s => re.test(String(s ?? '').replace(/\s+/g, ' ').trim());
    }
    if (mode === 'contains') return s => norm(s).includes(t);
    return s => norm(s) === t;
  }

  const ROLE_SEL = {
    button: 'button, [role=button], input[type=button], input[type=submit], input[type=reset]',
    link: 'a[href], [role=link]',
    menuitem: '[role=menuitem], [role=menuitemcheckbox], [role=menuitemradio], menu li, [class*=menu] li, [class*=Menu] li, [class*=context] li',
    tab: '[role=tab]',
    treeitem: '[role=treeitem], [class*=tree] li, [class*=Tree] li',
    option: '[role=option], option, li',
    checkbox: 'input[type=checkbox], [role=checkbox]',
  };
  const CLICKABLE = 'button, a[href], input, select, textarea, label, summary, [role=button], [role=link], [role=menuitem], [role=menuitemcheckbox], [role=menuitemradio], [role=tab], [role=treeitem], [role=option], [role=checkbox], [onclick], [tabindex], li';

  // ---------- 이름으로 요소 찾기 ----------
  function depthOf(el) { let d = 0; for (let n = el; n; n = n.parentElement || (n.getRootNode && n.getRootNode().host)) d++; return d; }
  // 두 요소가 공유하는 가장 가까운 조상의 깊이 (클수록 가까움)
  function nearness(a, b) {
    if (!a || !b || !a.isConnected) return 0;
    const anc = new Set();
    for (let n = a; n; n = n.parentElement) anc.add(n);
    for (let n = b; n; n = n.parentElement) if (anc.has(n)) return depthOf(n);
    return 0;
  }
  function firstVisibleAncestor(el, max = 6) {
    for (let n = el.parentElement, i = 0; n && i < max; n = n.parentElement, i++) if (isVisible(n)) return n;
    return null;
  }

  function textHits(text, match, role) {
    const ok = makeMatcher(text, match);
    let hits = [];
    for (const el of allElements()) {
      if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'HEAD' || el.tagName === 'TITLE') continue;
      if (el.closest && el.closest('[data-wbm-ui]')) continue;
      if (ok(ownName(el))) hits.push(el);
    }
    // 가장 안쪽(구체적인) 요소만 남김: 자식 중에도 일치하는 것이 있으면 부모는 제외
    const set = new Set(hits);
    hits = hits.filter(el => {
      for (const other of set) if (other !== el && el.contains(other)) return false;
      return true;
    });
    // 역할 필터 → 해당 역할을 가진 가장 가까운 조상으로 끌어올림
    if (role && role !== 'any') {
      const sel = ROLE_SEL[role] || `[role=${role}]`;
      hits = hits.map(el => el.matches(sel) ? el : el.closest(sel)).filter(Boolean);
    }
    return [...new Set(hits)];
  }

  function findByText({ text, match = 'exact', role = 'any', nth = 1, near = false, allowHidden = false, selector = '' }) {
    if (!text && selector) return findBySelector(selector, nth);
    if (!text) return { error: '찾을 이름이 비어 있습니다.' };
    const hits = textHits(text, match, role);
    let vis = hits.filter(isVisible);
    let viaHidden = false;
    if (!vis.length && allowHidden) {
      // 접힌 메뉴바처럼 글자는 숨겨져 있고 아이콘만 보이는 경우: 보이는 가장 가까운 조상을 누름
      vis = [...new Set(hits.map(h => firstVisibleAncestor(h)).filter(Boolean))];
      viaHidden = vis.length > 0;
    }
    const a = near && anchor && anchor.isConnected ? anchor : null;
    const top = new Map(vis.map(v => [v, isOnTop(v)]));
    vis.sort((x, y) => {
      if (a) { const d = nearness(y, a) - nearness(x, a); if (d) return d; }
      return (top.get(y) ? 1 : 0) - (top.get(x) ? 1 : 0);
    });
    const el = vis[Math.max(0, (nth || 1) - 1)];
    if (!el) return { found: false, count: 0, hidden: hits.length, why: hits.length ? `'${text}'이(가) 화면에 있지만 숨겨져 있습니다(접힌 메뉴일 수 있음).` : '' };
    return { found: true, el, score: top.get(el) ? 2 : 1, count: vis.length, viaHidden };
  }

  function findBySelector(selector, nth = 1) {
    let list;
    try { list = qsaDeep(selector).filter(isVisible); } catch { return { error: `잘못된 CSS 선택자: ${selector}` }; }
    const el = list[Math.max(0, (nth || 1) - 1)];
    return el ? { found: true, el, score: isOnTop(el) ? 2 : 1 } : { found: false, why: `선택자 '${selector}'에 맞는 요소가 없습니다.` };
  }

  // 메뉴 그룹이 이미 펼쳐져 있는지: 그룹 이름 요소 근처(조상 3단계 안)에 다음 항목이 보이는가
  function isExpanded(groupText, nextText) {
    const groups = textHits(groupText, 'exact', 'any').filter(isVisible);
    const nexts = textHits(nextText, 'exact', 'any').filter(isVisible);
    if (!nexts.length) return false;
    for (const g of groups) {
      const exp = (g.closest('[aria-expanded]') || {}).getAttribute?.('aria-expanded');
      if (exp === 'false') continue;
      // 그룹 이름의 부모·조부모 안에 다음 항목이 보이면 펼쳐진 것 (같은 이름의 탭 등 먼 곳은 제외)
      let n = g.parentElement;
      for (let i = 0; i < 2 && n; i++, n = n.parentElement) {
        if (nexts.some(x => n.contains(x) && x !== g && !x.contains(g))) return true;
      }
    }
    return false;
  }

  // 체크 항목: 글자가 있는 줄(행/목록 항목/라벨)의 체크박스
  const CHECK_SEL = 'input[type=checkbox], [role=checkbox], [aria-checked], [class*=check i], [class*=chk i]';
  function checkState(box) {
    if (box.matches('input[type=checkbox]')) return box.checked;
    const ac = box.getAttribute('aria-checked');
    if (ac) return ac === 'true';
    const inner = box.querySelector && box.querySelector('input[type=checkbox]');
    if (inner) return inner.checked;
    return /(^|[\s_-])(checked|is-checked|on|selected|active)([\s_-]|$)/i.test(box.className || '');
  }
  function findCheck(text, match = 'exact', near = false) {
    const r = findByText({ text, match, near });
    if (!r.found) return { found: false, why: r.why || `'${text}' 항목을 찾지 못했습니다.` };
    let n = r.el;
    for (let i = 0; i < 6 && n; i++, n = n.parentElement) {
      if (n.matches && n.matches(CHECK_SEL) && isVisible(n)) return { found: true, el: n, label: r.el };
      const boxes = n.querySelectorAll ? [...n.querySelectorAll(CHECK_SEL)].filter(b => isVisible(b) || b.matches('input')) : [];
      if (boxes.length === 1) return { found: true, el: boxes[0], label: r.el };
      if (boxes.length > 1) break;
    }
    return { found: true, el: r.el, label: r.el, noBox: true };
  }

  // ---------- 표 ----------
  const HEADER_SEL = 'th, [role=columnheader]';
  const ROW_SEL = 'tr, [role=row]';
  const CELL_SEL = 'td, th, [role=gridcell], [role=cell], [role=rowheader], [role=columnheader]';
  const DATA_CELL_SEL = 'td, [role=gridcell], [role=cell], [role=rowheader]';

  function rowCells(row) {
    return [...row.querySelectorAll(CELL_SEL)].filter(c => c.closest(ROW_SEL) === row);
  }
  function isDataRow(row) {
    return rowCells(row).some(c => c.matches(DATA_CELL_SEL));
  }

  function findHeaders(text, match = 'exact') {
    const ok = makeMatcher(text, match);
    let hs = qsaDeep(HEADER_SEL).filter(h => isVisible(h) && ok(h.textContent));
    if (!hs.length) {
      // 제목 칸이 일반 td/div로 된 그리드: 글자로 찾은 뒤 아래에 데이터 행이 있는지로 판별
      const r = findByText({ text, match });
      if (r.found) hs = [r.el.closest('td, div, span') || r.el];
      // 추가 후보(같은 이름이 여러 개인 경우)
      for (const el of allElements()) {
        if (hs.length > 6) break;
        if ((el.tagName === 'TD' || el.tagName === 'DIV' || el.tagName === 'SPAN') && !hs.includes(el) && ok(el.textContent) && isVisible(el)
          && ![...el.children].some(c => ok(c.textContent))) hs.push(el);
      }
    }
    // 표 제목답게 생긴 후보(같은 줄에 칸이 3개 이상) 우선
    const score = h => {
      if (h.matches(HEADER_SEL)) return 3;
      const row = h.closest(ROW_SEL);
      return row && rowCells(row).length >= 3 ? 2 : 0;
    };
    return hs.sort((a, b) => score(b) - score(a));
  }

  // 열 제목 요소에서 위로 올라가며, 제목 아래쪽에 데이터 행이 있는 가장 가까운 컨테이너를 찾음
  function resolveTable(column, match) {
    if (!column) return { error: '열 제목이 비어 있습니다.' };
    const headers = findHeaders(column, match);
    for (const header of headers) {
      const hr = header.getBoundingClientRect();
      const cx = hr.left + hr.width / 2;
      let node = header.parentElement;
      while (node && node !== document.documentElement) {
        const rows = [...node.querySelectorAll(ROW_SEL)].filter(r => isDataRow(r) && !r.contains(header));
        // 제목보다 문서상 뒤에 있는 행 = 데이터 행 (스크롤로 가려진 행도 포함)
        const below = rows.filter(r => header.compareDocumentPosition(r) & Node.DOCUMENT_POSITION_FOLLOWING);
        if (below.length) {
          const table = { container: node, header, cx, hr, rows: below };
          // 행 중 하나라도 이 열 위치에 칸이 있어야 함
          if (below.some(r => { const c = cellAtColumn(r, table); if (!c) return false; const cr = c.getBoundingClientRect(); return !isVisible(r) || (cr.left <= cx + 2 && cr.right >= cx - 2); })) return { found: true, table };
        }
        node = node.parentElement || (node.getRootNode && node.getRootNode().host) || null;
      }
    }
    return { found: false, headers: headers.length };
  }

  function cellAtColumn(row, table) {
    const cells = rowCells(row);
    let best = null, bestOverlap = 0;
    const { hr } = table;
    for (const c of cells) {
      const r = c.getBoundingClientRect();
      if (r.width < 1) continue;
      if (table.cx >= r.left && table.cx <= r.right) return c;
      const ov = Math.min(r.right, hr.right) - Math.max(r.left, hr.left);
      if (ov > bestOverlap) { bestOverlap = ov; best = c; }
    }
    if (best) return best;
    // 화면에 보이지 않는 행: 같은 순번의 칸
    const hcells = table.header.parentElement ? [...table.header.parentElement.children] : [];
    const idx = hcells.indexOf(table.header);
    return idx >= 0 ? cells[idx] || null : null;
  }

  function orderedRows(table) {
    const vis = table.rows.filter(isVisible);
    const list = vis.length ? vis : table.rows;
    return list.slice().sort((a, b) => {
      const ia = +(a.getAttribute('aria-rowindex') || 0), ib = +(b.getAttribute('aria-rowindex') || 0);
      if (ia && ib) return ia - ib;
      return a.getBoundingClientRect().top - b.getBoundingClientRect().top;
    });
  }

  function findCell({ column, columnMatch = 'exact', rowMode = 'index', row = 1, rowText = '' }) {
    const t = resolveTable(column, columnMatch);
    if (!t.found) return { found: false, why: t.headers ? `열 제목 '${column}' 아래에서 표 행을 찾지 못했습니다.` : `열 제목 '${column}'을(를) 찾지 못했습니다.` };
    const rows = orderedRows(t.table);
    let r;
    if (rowMode === 'last') r = rows[rows.length - 1];
    else if (rowMode === 'text') {
      const ok = makeMatcher(rowText, 'contains');
      r = rows.find(x => rowCells(x).some(c => ok(c.textContent)));
    } else r = rows[Math.max(0, (+row || 1) - 1)];
    if (!r) return { found: false, why: `조건에 맞는 행이 없습니다. (현재 보이는 행 ${rows.length}개)` };
    const cell = cellAtColumn(r, t.table);
    if (!cell) return { found: false, why: '행에서 해당 열의 칸을 찾지 못했습니다.' };
    return { found: true, el: cell, table: t.table, score: 2, rows: rows.length };
  }

  function scrollContainerOf(table) {
    const cands = [];
    const consider = el => {
      if (!el || el.nodeType !== 1) return;
      const cs = getComputedStyle(el);
      if (/(auto|scroll|overlay)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 4) cands.push(el);
    };
    consider(table.container);
    for (const el of table.container.querySelectorAll('*')) consider(el);
    if (cands.length) {
      // 데이터 행을 포함하는 스크롤 영역 중 가장 큰 것
      const withRows = cands.filter(c => table.rows.some(r => c.contains(r)));
      const pool = withRows.length ? withRows : cands;
      return pool.sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
    }
    let p = table.container.parentElement;
    while (p && p !== document.body) {
      consider(p);
      if (cands.length) return cands[0];
      p = p.parentElement;
    }
    return document.scrollingElement || document.documentElement;
  }

  function tableStats(table) {
    const sc = scrollContainerOf(table);
    return {
      rows: table.rows.length,
      scrollTop: Math.round(sc.scrollTop), scrollHeight: sc.scrollHeight, clientHeight: sc.clientHeight,
      atBottom: sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2,
      lastKey: table.rows.length ? rowKey(orderedRows(table).at(-1)) : '',
    };
  }

  function rowKey(row) {
    if (!row) return '';
    const idx = row.getAttribute('aria-rowindex') || row.getAttribute('data-row-index') || row.getAttribute('data-rowindex') || row.getAttribute('row-index');
    const text = rowCells(row).map(c => norm(c.textContent)).join('\t');
    return idx ? `#${idx}` : text;
  }

  function cellText(c) {
    const inp = c.querySelector('input:not([type=checkbox]):not([type=hidden]), select, textarea');
    const t = inp ? (inp.tagName === 'SELECT' ? inp.selectedOptions[0]?.textContent : inp.value) : (c.innerText ?? c.textContent);
    return String(t ?? '').replace(/[\t\r\n]+/g, ' ').trim();
  }

  // 표 읽기: 열 제목들을 x 위치 순서로, 각 행의 칸을 제목 위치에 맞춰 읽음
  function extractTable(table) {
    const firstRowTop = Math.min(...table.rows.filter(isVisible).map(r => r.getBoundingClientRect().top), Infinity);
    let headers = [...table.container.querySelectorAll(HEADER_SEL)].filter(h => isVisible(h) && h.getBoundingClientRect().bottom <= firstRowTop + 3);
    if (!headers.length && table.header.parentElement) headers = [...table.header.parentElement.children].filter(isVisible);
    // 다단 제목: 가장 아래 줄(실제 열) 기준
    const maxBottom = Math.max(...headers.map(h => h.getBoundingClientRect().bottom));
    headers = headers.filter(h => Math.abs(h.getBoundingClientRect().bottom - maxBottom) < 4)
      .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
    const cols = headers.map(h => { const r = h.getBoundingClientRect(); return { name: cellText(h), hr: r, cx: r.left + r.width / 2, header: h }; });
    const rows = orderedRows(table).map(r => {
      const cells = rowCells(r);
      const vals = cols.map(col => {
        const c = cellAtColumn(r, { ...table, header: col.header, hr: col.hr, cx: col.cx });
        return c && cells.includes(c) ? cellText(c) : '';
      });
      return { key: rowKey(r), vals };
    });
    return { headers: cols.map(c => c.name), rows };
  }

  // ---------- 입력칸 찾기 ----------
  const FIELD_SEL = 'input:not([type=hidden]):not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable=""], [contenteditable=true], [role=textbox]';
  function fieldLabels(el) {
    const out = [];
    if (el.id) for (const l of document.querySelectorAll(`label[for="${CSS.escape(el.id)}"]`)) out.push(l.textContent);
    const wrap = el.closest('label'); if (wrap) out.push(wrap.textContent);
    for (const a of ['aria-label', 'placeholder', 'name', 'title', 'data-label']) if (el.getAttribute(a)) out.push(el.getAttribute(a));
    const lb = el.getAttribute('aria-labelledby');
    if (lb) out.push(lb.split(/\s+/).map(id => document.getElementById(id)?.textContent || '').join(' '));
    // ERP 양식: <td>품번</td><td><input></td> 또는 <span>품번</span><input>
    let n = el;
    for (let i = 0; i < 3 && n; i++, n = n.parentElement) {
      let prev = n.previousElementSibling;
      if (prev && prev.textContent.trim()) { out.push(prev.textContent); break; }
    }
    return out;
  }
  function findField({ field, match = 'exact' }) {
    if (!field) {
      const a = deepActive();
      return a && a !== document.body ? { found: true, el: a, score: 1 } : { found: false, why: '현재 선택(포커스)된 입력칸이 없습니다.' };
    }
    const ok = makeMatcher(field, match), okc = makeMatcher(field, 'contains');
    const fields = qsaDeep(FIELD_SEL).filter(isVisible);
    let el = fields.find(f => fieldLabels(f).some(ok)) || (match === 'exact' && fields.find(f => fieldLabels(f).some(l => okc(l) && norm(l).length <= norm(field).length + 4)));
    return el ? { found: true, el, score: 2 } : { found: false, why: `입력칸 '${field}'을(를) 찾지 못했습니다.` };
  }
  function deepActive() {
    let a = document.activeElement;
    while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement;
    return a;
  }

  // ---------- 좌표(실제 입력용) ----------
  // 화면(또는 메뉴 패널) 밖에 있으면 스크롤해서 보이게 함
  function reveal(el) {
    const r = el.getBoundingClientRect();
    let off = r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth;
    for (let p = el.parentElement; !off && p && p !== document.body; p = p.parentElement) {
      if (p.scrollHeight > p.clientHeight + 2 || p.scrollWidth > p.clientWidth + 2) {
        const pr = p.getBoundingClientRect();
        if (r.top < pr.top || r.bottom > pr.bottom || r.left < pr.left || r.right > pr.right) off = true;
      }
    }
    if (off) el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
  }
  function topPoint(el) {
    reveal(el);
    const r = el.getBoundingClientRect();
    let x = r.left + Math.min(r.width / 2, 40), y = r.top + r.height / 2;
    if (r.width < 80) x = r.left + r.width / 2;
    let w = window;
    while (w !== w.top) {
      let fe;
      try { fe = w.frameElement; } catch { fe = null; }
      if (!fe) return null; // 다른 도메인 iframe: 좌표 계산 불가 → 합성 이벤트 사용
      const fr = fe.getBoundingClientRect();
      x += fr.left + fe.clientLeft; y += fr.top + fe.clientTop;
      w = w.parent;
    }
    return { x: Math.round(x), y: Math.round(y) };
  }

  function flash(el) {
    try {
      const r = el.getBoundingClientRect();
      const d = document.createElement('div');
      Object.assign(d.style, { position: 'fixed', left: r.left - 2 + 'px', top: r.top - 2 + 'px', width: r.width + 4 + 'px', height: r.height + 4 + 'px', outline: '2px solid #2563eb', background: 'rgba(37,99,235,.12)', zIndex: 2147483647, pointerEvents: 'none', borderRadius: '3px', transition: 'opacity .6s' });
      document.documentElement.appendChild(d);
      setTimeout(() => { d.style.opacity = '0'; }, 500);
      setTimeout(() => d.remove(), 1200);
    } catch {}
  }

  // ---------- 합성 이벤트 ----------
  function center(el) { const r = el.getBoundingClientRect(); return { clientX: r.left + Math.min(r.width / 2, 40), clientY: r.top + r.height / 2 }; }
  function mouse(el, type, opts = {}) {
    const { clientX, clientY } = opts.point || center(el);
    const button = opts.button ?? 0;
    const init = { bubbles: true, cancelable: true, composed: true, view: window, clientX, clientY, screenX: clientX, screenY: clientY, button, buttons: opts.buttons ?? (type.endsWith('down') ? (button === 2 ? 2 : 1) : 0), detail: opts.detail ?? 1, shiftKey: !!opts.shift, ctrlKey: !!opts.ctrl, altKey: false, metaKey: false };
    if (type.startsWith('pointer')) el.dispatchEvent(new PointerEvent(type, { ...init, pointerId: 1, pointerType: 'mouse', isPrimary: true }));
    else el.dispatchEvent(new MouseEvent(type, init));
  }
  function synthClick(el, kind = 'left', mods = {}) {
    const point = center(el);
    const target = document.elementFromPoint(point.clientX, point.clientY);
    const t = target && (el === target || el.contains(target)) ? target : el;
    for (const ty of ['pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'pointermove', 'mousemove']) mouse(t, ty, { point, button: 0, buttons: 0 });
    if (kind === 'hover') return;
    const button = kind === 'right' ? 2 : 0;
    const o = { point, button, ...mods };
    if (kind !== 'right' && t.focus) try { (t.closest('[tabindex], a, button, input, select, textarea') || t).focus({ preventScroll: true }); } catch {}
    mouse(t, 'pointerdown', o); mouse(t, 'mousedown', o);
    mouse(t, 'pointerup', o); mouse(t, 'mouseup', o);
    if (kind === 'right') { mouse(t, 'contextmenu', o); return; }
    mouse(t, 'click', o);
    if (kind === 'double') { mouse(t, 'mousedown', { ...o, detail: 2 }); mouse(t, 'mouseup', { ...o, detail: 2 }); mouse(t, 'click', { ...o, detail: 2 }); mouse(t, 'dblclick', { ...o, detail: 2 }); }
  }

  const KEYS = {
    enter: ['Enter', 'Enter', 13], tab: ['Tab', 'Tab', 9], esc: ['Escape', 'Escape', 27], escape: ['Escape', 'Escape', 27],
    space: [' ', 'Space', 32], backspace: ['Backspace', 'Backspace', 8], delete: ['Delete', 'Delete', 46], del: ['Delete', 'Delete', 46],
    insert: ['Insert', 'Insert', 45], home: ['Home', 'Home', 36], end: ['End', 'End', 35], pageup: ['PageUp', 'PageUp', 33], pagedown: ['PageDown', 'PageDown', 34],
    up: ['ArrowUp', 'ArrowUp', 38], down: ['ArrowDown', 'ArrowDown', 40], left: ['ArrowLeft', 'ArrowLeft', 37], right: ['ArrowRight', 'ArrowRight', 39],
    arrowup: ['ArrowUp', 'ArrowUp', 38], arrowdown: ['ArrowDown', 'ArrowDown', 40], arrowleft: ['ArrowLeft', 'ArrowLeft', 37], arrowright: ['ArrowRight', 'ArrowRight', 39],
    contextmenu: ['ContextMenu', 'ContextMenu', 93], menu: ['ContextMenu', 'ContextMenu', 93],
  };
  function parseKeys(combo) {
    const parts = String(combo).split('+').map(s => s.trim()).filter(Boolean);
    const mods = { ctrl: false, shift: false, alt: false, meta: false };
    let key = null;
    for (const p of parts) {
      const l = p.toLowerCase();
      if (l === 'ctrl' || l === 'control') mods.ctrl = true;
      else if (l === 'shift') mods.shift = true;
      else if (l === 'alt') mods.alt = true;
      else if (l === 'meta' || l === 'cmd' || l === 'win') mods.meta = true;
      else if (KEYS[l]) key = KEYS[l];
      else if (/^f([1-9]|1[0-2])$/.test(l)) key = [p.toUpperCase(), p.toUpperCase(), 111 + +l.slice(1)];
      else if (p.length === 1) {
        const up = p.toUpperCase();
        const code = /[A-Z]/.test(up) ? 'Key' + up : /[0-9]/.test(p) ? 'Digit' + p : '';
        key = [mods.shift ? up : p.toLowerCase(), code, up.charCodeAt(0)];
      } else return { error: `알 수 없는 키: ${p}` };
    }
    if (!key) return { error: '누를 키가 없습니다.' };
    return { mods, key: key[0], code: key[1], keyCode: key[2] };
  }
  function synthKey(target, combo) {
    const k = parseKeys(combo);
    if (k.error) throw new Error(k.error);
    const init = { key: k.key, code: k.code, keyCode: k.keyCode, which: k.keyCode, bubbles: true, cancelable: true, composed: true, ctrlKey: k.mods.ctrl, shiftKey: k.mods.shift, altKey: k.mods.alt, metaKey: k.mods.meta };
    const down = new KeyboardEvent('keydown', init);
    target.dispatchEvent(down);
    if (k.key.length === 1 && !k.mods.ctrl && !k.mods.alt && !k.mods.meta) target.dispatchEvent(new KeyboardEvent('keypress', init));
    target.dispatchEvent(new KeyboardEvent('keyup', init));
    return down.defaultPrevented;
  }

  function setNativeValue(el, value) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) setter.call(el, value); else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }
  function writeValue(el, value, clear = true) {
    el.focus({ preventScroll: false });
    if (el.isContentEditable) {
      if (clear) { document.execCommand('selectAll'); }
      document.execCommand('insertText', false, value);
      return;
    }
    if (el.tagName === 'SELECT') {
      const opt = [...el.options].find(o => norm(o.textContent) === norm(value) || o.value === value);
      if (!opt) throw new Error(`선택 목록에 '${value}' 항목이 없습니다.`);
      setNativeValue(el, opt.value); return;
    }
    setNativeValue(el, clear ? value : (el.value || '') + value);
  }
  function pasteEvent(el, text) {
    const dt = new DataTransfer();
    dt.setData('text/plain', text);
    const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true, composed: true });
    el.dispatchEvent(ev);
    return ev.defaultPrevented;
  }

  // ---------- 위치 지정자 → 요소 ----------
  function locate(loc) {
    switch (loc.by) {
      case 'text': return findByText(loc);
      case 'css': return findBySelector(loc.selector, loc.nth);
      case 'cell': return findCell(loc);
      case 'field': return findField(loc);
      case 'table': { const t = resolveTable(loc.column, loc.match); return t.found ? { found: true, el: t.table.header, table: t.table, score: 2 } : { found: false, why: `열 제목 '${loc.column}'로 표를 찾지 못했습니다.` }; }
      case 'focus': return document.hasFocus() ? { found: true, el: deepActive() || document.body, score: 1 } : { found: false, why: '이 프레임에 포커스가 없습니다.' };
      default: return { error: '알 수 없는 대상 종류: ' + loc.by };
    }
  }

  function describe(el) {
    if (!el) return '';
    const t = (el.innerText || el.value || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    return `<${el.tagName.toLowerCase()}> ${t}`;
  }

  const clean = t => String(t || '').replace(/\s+/g, ' ').trim();
  // 메뉴(내비게이션) 영역 식별: 같은 영역 안에서 연속으로 누른 클릭은 '메뉴 경로'로 묶음
  const NAV_SEL = 'nav, aside, [role=navigation], [role=tree], [role=menubar], [role=menu], [class*=lnb i], [class*=gnb i], [class*=snb i], [class*=sidebar i], [class*=side-menu i], [class*=sidemenu i], [class*=tree i], [class*=nav i]';
  function navKey(el) {
    const n = el.closest(NAV_SEL);
    if (!n) return '';
    const path = [];
    for (let x = n; x && x !== document.documentElement; x = x.parentElement) path.unshift(x.tagName + (x.parentElement ? [...x.parentElement.children].indexOf(x) : ''));
    return path.join('/');
  }
  // 체크박스를 누른 경우: 그 줄의 대표 글자
  function checkInfo(el) {
    const box = el.closest('input[type=checkbox], [role=checkbox], [aria-checked], [class*=check i], [class*=chk i]');
    if (!box || box.querySelectorAll('input[type=checkbox], [class*=chk i]').length > 1) return null;
    const row = box.closest('tr, [role=row], li, label, [role=option]') || box.parentElement;
    if (!row) return null;
    const cells = row.matches('tr, [role=row]') ? rowCells(row) : [row];
    const text = cells.map(c => cellText(c)).find(t => t && t.length < 60) || '';
    return text ? { text, state: checkState(box) } : null;
  }

  function describeCell(el) {
    const cell = el.closest('td, th, [role=gridcell], [role=cell], [role=columnheader], [role=rowheader]');
    if (!cell) return null;
    const cr = cell.getBoundingClientRect();
    const cx = cr.left + cr.width / 2;
    // 열 제목 칸을 직접 고른 경우
    if (cell.matches('th, [role=columnheader]')) return { column: cellText(cell), rowMode: 'index', row: 1 };

    const row = cell.closest('tr, [role=row]');
    if (!row) return null;
    // 셀 위쪽(문서상 데이터 행보다 앞)에 있고 같은 x 범위에 걸친 칸 중 가장 가까운 것 = 열 제목
    const firstRow = row.parentElement ? row.parentElement.firstElementChild : row;
    let column = '';
    let A = row.parentElement;
    for (let lvl = 0; A && lvl < 8 && !column; lvl++, A = A.parentElement) {
      const heads = [...A.querySelectorAll('th, td, [role=columnheader], [role=gridcell], [role=cell]')].filter(h => {
        if (!(h.compareDocumentPosition(firstRow) & Node.DOCUMENT_POSITION_FOLLOWING) || h.contains(firstRow)) return false;
        if (!isVisible(h) || !cellText(h)) return false;
        const r = h.getBoundingClientRect();
        return cx >= r.left && cx <= r.right && r.bottom <= cr.top + 2;
      }).sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom);
      if (heads[0]) column = cellText(heads[0]);
    }
    if (!column) {
      // 위쪽에 제목이 없음 → 이 칸 자체가 (td로 만든) 열 제목인지 확인
      const asHeader = resolveTable(cellText(cell));
      if (asHeader.found && asHeader.table.header === cell) return { column: cellText(cell), rowMode: 'index', row: 1 };
      return null;
    }
    let row1 = 1;
    const t = resolveTable(column);
    if (t.found) {
      const rows = t.table.rows.filter(isVisible).sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
      const i = rows.indexOf(row); if (i >= 0) row1 = i + 1;
    }
    const firstText = rowCells(row).map(c => cellText(c)).find(Boolean) || '';
    return { column, rowMode: 'index', row: row1, rowText: firstText, cellText: cellText(cell) };
  }

  // 이름 없는 아이콘 버튼용: 위치가 아닌 속성(id·title·class) 기반 CSS 선택자
  function cssFor(el0) {
    const el = el0.closest('button, a, [role=button], [onclick], [class*=btn i], [class*=button i], [title]') || el0;
    const esc = v => CSS.escape(v);
    const stable = c => c && !/\d{3,}|^(on|hover|active|focus|selected|sel)$/i.test(c) && !/^[a-z]+-[a-z0-9]{5,}$/i.test(c);
    const one = n => {
      if (n.id && !/\d{3,}/.test(n.id)) return '#' + esc(n.id);
      let sel = n.tagName.toLowerCase();
      for (const a of ['title', 'aria-label', 'name', 'data-id', 'data-name']) if (n.getAttribute(a)) return `${sel}[${a}="${n.getAttribute(a).replace(/"/g, '\\"')}"]`;
      const cls = [...n.classList].filter(stable).slice(0, 3);
      if (cls.length) sel += '.' + cls.map(esc).join('.');
      return sel;
    };
    let sel = one(el), n = el.parentElement;
    for (let i = 0; i < 4 && n && document.querySelectorAll(sel).length > 1; i++, n = n.parentElement) sel = one(n) + ' ' + sel;
    return document.querySelectorAll(sel).length === 1 ? sel : '';
  }

  function describeTarget(el) {
    const field = el.closest('input, textarea, select, [contenteditable=""], [contenteditable=true], [role=textbox]');
    // 이름이 있는 가장 가까운 요소 (아이콘 등 글자가 없는 요소를 고른 경우 위로 올라감)
    let n = el, name = '';
    const ctl = el.closest('button, a[href], [role=button], [role=menuitem], [onclick]');
    const tiny = !clean(ownName(el)) && el.getBoundingClientRect().width < 48 && el.getBoundingClientRect().height < 48;
    if (ctl && !clean(ownName(ctl))) name = ''; // 이름 없는 아이콘 버튼 → 선택자로
    else if (tiny && !ctl && cssFor(el)) name = ''; // 글자 없는 작은 아이콘(도움 버튼 등) → 선택자로
    else for (let i = 0; n && i < 3; i++, n = n.parentElement) { name = clean(ownName(n)); if (name) break; if (n === ctl) break; }
    const roleEl = el.closest('[role], button, a[href]');
    let role = roleEl ? (roleEl.getAttribute('role') || (roleEl.tagName === 'A' ? 'link' : 'button')) : 'any';
    if (!['button', 'link', 'menuitem', 'tab', 'treeitem', 'option', 'checkbox'].includes(role)) role = 'any';
    return {
      text: name.length > 80 ? '' : name,
      role,
      cell: describeCell(el),
      field: field ? clean(fieldLabels(field)[0] || '') : null,
      selector: name ? '' : cssFor(el),
      check: checkInfo(el),
      navKey: navKey(el),
      url: location.href,
    };
  }


  // ---------- 명령 ----------
  async function exec(cmd) {
    try {
      const r = await run(cmd);
      return r;
    } catch (e) {
      return { ok: false, error: String(e && e.message || e) };
    }
  }

  async function run(cmd) {
    switch (cmd.op) {
      case 'ping': return { ok: true, url: location.href, top: window === window.top, focus: document.hasFocus(), vw: innerWidth, vh: innerHeight };
      case 'find': {
        const r = locate(cmd.loc);
        if (r.error) return { ok: false, error: r.error };
        if (!r.found) return { ok: true, found: false, why: r.why };
        return { ok: true, found: true, score: (r.score || 1) + (window === window.top ? 0.1 : 0), desc: describe(r.el) };
      }
      case 'text': { // 글자가 화면에 보이는지
        const r = findByText({ text: cmd.text, match: cmd.match || 'contains' });
        return { ok: true, found: !!r.found };
      }
      case 'click': {
        const r = locate(cmd.loc);
        if (!r.found) return { ok: false, error: r.why || r.error || '대상을 찾지 못했습니다.' };
        anchor = r.el;
        flash(r.el);
        if (cmd.trusted) {
          const p = topPoint(r.el);
          if (p) return { ok: true, point: p, desc: describe(r.el), covered: !isOnTop(r.el), viewport: { w: window.top === window ? innerWidth : 0, h: window.top === window ? innerHeight : 0 } };
        }
        reveal(r.el);
        synthClick(r.el, cmd.mouse || 'left', cmd.mods || {});
        return { ok: true, synthetic: true, desc: describe(r.el) };
      }
      case 'range': {
        const a = locate(cmd.from), b = locate(cmd.to);
        if (!a.found) return { ok: false, error: '시작 셀: ' + (a.why || a.error) };
        if (!b.found) return { ok: false, error: '끝 셀: ' + (b.why || b.error) };
        flash(a.el); flash(b.el);
        if (cmd.method === 'textSelect') {
          const sel = getSelection(); const rg = document.createRange();
          rg.setStartBefore(a.el); rg.setEndAfter(b.el); sel.removeAllRanges(); sel.addRange(rg);
          return { ok: true, synthetic: true };
        }
        if (cmd.trusted) {
          const pa = topPoint(a.el); const pb = topPoint(b.el);
          // 시작 셀로 다시 스크롤했을 때 끝 셀 좌표가 바뀔 수 있으므로 끝 셀은 실행기에서 다시 요청
          if (pa && pb) return { ok: true, from: pa, to: pb };
        }
        if (cmd.method === 'drag') {
          const pa = center(a.el);
          mouse(a.el, 'pointerdown', { point: pa }); mouse(a.el, 'mousedown', { point: pa });
          b.el.scrollIntoView({ block: 'nearest' });
          const pb = center(b.el);
          for (let i = 1; i <= 5; i++) {
            const pt = { clientX: pa.clientX + (pb.clientX - pa.clientX) * i / 5, clientY: pa.clientY + (pb.clientY - pa.clientY) * i / 5 };
            const t = document.elementFromPoint(pt.clientX, pt.clientY) || b.el;
            mouse(t, 'pointermove', { point: pt, buttons: 1 }); mouse(t, 'mousemove', { point: pt, buttons: 1 });
          }
          mouse(b.el, 'pointerup', { point: pb }); mouse(b.el, 'mouseup', { point: pb });
        } else {
          a.el.scrollIntoView({ block: 'nearest' });
          synthClick(a.el, 'left');
          b.el.scrollIntoView({ block: 'nearest' });
          synthClick(b.el, 'left', { shift: true });
        }
        return { ok: true, synthetic: true };
      }
      case 'point': { // 요소의 현재 좌표만 계산
        const r = locate(cmd.loc);
        if (!r.found) return { ok: false, error: r.why || '대상을 찾지 못했습니다.' };
        return { ok: true, point: topPoint(r.el) };
      }
      case 'focusTable': { // 표 안의 셀을 선택해 키 입력이 표로 가게 함
        const r = findCell({ column: cmd.column, rowMode: 'index', row: 1 });
        if (!r.found) return { ok: false, error: r.why };
        if (cmd.trusted) { const p = topPoint(r.el); if (p) return { ok: true, point: p }; }
        synthClick(r.el, 'left');
        return { ok: true, synthetic: true };
      }
      case 'tableStats': {
        const t = resolveTable(cmd.column);
        if (!t.found) return { ok: false, error: `열 제목 '${cmd.column}'로 표를 찾지 못했습니다.` };
        return { ok: true, ...tableStats(t.table) };
      }
      case 'tableScroll': {
        const t = resolveTable(cmd.column);
        if (!t.found) return { ok: false, error: `열 제목 '${cmd.column}'로 표를 찾지 못했습니다.` };
        const sc = scrollContainerOf(t.table);
        sc.scrollTop = cmd.toTop ? 0 : (cmd.page ? sc.scrollTop + sc.clientHeight * 0.8 : sc.scrollHeight);
        sc.dispatchEvent(new Event('scroll', { bubbles: true }));
        sc.dispatchEvent(new WheelEvent('wheel', { deltaY: 600, bubbles: true, cancelable: true }));
        await sleep(30);
        return { ok: true, ...tableStats(t.table) };
      }
      case 'extract': {
        const t = resolveTable(cmd.column);
        if (!t.found) return { ok: false, error: `열 제목 '${cmd.column}'로 표를 찾지 못했습니다.` };
        return { ok: true, ...extractTable(t.table) };
      }
      case 'key': {
        const target = deepActive() || document.body;
        synthKey(target, cmd.keys);
        return { ok: true };
      }
      case 'type': {
        const r = findField({ field: cmd.field });
        if (!r.found) return { ok: false, error: r.why };
        flash(r.el);
        writeValue(r.el, cmd.value, cmd.clear !== false);
        if (cmd.enter) synthKey(r.el, 'Enter');
        return { ok: true, desc: describe(r.el) };
      }
      case 'paste': {
        const r = findField({ field: cmd.field });
        if (!r.found) return { ok: false, error: r.why };
        flash(r.el);
        const el = r.el;
        if (cmd.method === 'value' && (el.matches('input, textarea, select') || el.isContentEditable)) {
          writeValue(el, cmd.value, true); return { ok: true };
        }
        if (cmd.method === 'keys' && cmd.trusted) { // 실제 Ctrl+V는 실행기가 보냄
          el.focus(); const p = topPoint(el); return { ok: true, point: p };
        }
        el.focus && el.focus();
        const handled = pasteEvent(el, cmd.value);
        if (!handled && (el.matches('input, textarea') || el.isContentEditable)) writeValue(el, cmd.value, false);
        return { ok: true };
      }
      case 'hasFocus': return { ok: true, focus: document.hasFocus() };
      case 'resetAnchor': anchor = null; return { ok: true };
      case 'scrollSearch': { // 스크롤 영역(메뉴 패널·목록)을 내려 가며 글자를 찾음
        const ok = makeMatcher(cmd.text, cmd.match || 'exact');
        const areas = [...allElements()].filter(el => {
          if (!isVisible(el) || el.scrollHeight <= el.clientHeight + 4) return false;
          const oy = getComputedStyle(el).overflowY; return oy === 'auto' || oy === 'scroll';
        });
        for (const a of areas) {
          const start = a.scrollTop;
          for (let y = 0; y <= a.scrollHeight; y += Math.max(40, a.clientHeight * 0.8)) {
            a.scrollTop = y; a.dispatchEvent(new Event('scroll'));
            await sleep(120);
            const r = findByText({ text: cmd.text, match: cmd.match, near: cmd.near });
            if (r.found) { reveal(r.el); return { ok: true, found: true }; }
          }
          a.scrollTop = start;
        }
        return { ok: true, found: false };
      }
      case 'setAnchor': { const r = findByText({ text: cmd.text, near: true, allowHidden: true }); if (r.found) anchor = r.el; return { ok: true, found: !!r.found }; }
      case 'expanded': return { ok: true, expanded: isExpanded(cmd.group, cmd.next) };
      case 'check': {
        const r = findCheck(cmd.text, cmd.match, cmd.near);
        if (!r.found) return { ok: false, error: r.why };
        const want = cmd.state !== 'off';
        if (!r.noBox && checkState(r.el) === want) return { ok: true, already: true };
        const target = r.noBox ? r.label : r.el;
        flash(target);
        if (cmd.trusted) { const p = topPoint(target); if (p) return { ok: true, point: p }; }
        synthClick(target, 'left');
        return { ok: true, synthetic: true, noBox: !!r.noBox };
      }
      case 'checkState': { const r = findCheck(cmd.text, cmd.match, cmd.near); return { ok: true, found: r.found, state: r.found && !r.noBox ? checkState(r.el) : null }; }
      default: return { ok: false, error: '알 수 없는 명령: ' + cmd.op };
    }
  }

  window.__wbm = { version: 4, exec, _internals: { describeTarget, checkState, findByText, findCell, findField, resolveTable, extractTable, rowCells, fieldLabels, cellText, isVisible, ownName, norm } };
})();
