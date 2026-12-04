// 단계(동작) 정의: 편집기 화면과 실행기가 함께 사용합니다.
// 모든 대상은 화면 위치(좌표)가 아니라 '보이는 이름/열 이름/입력칸 이름'으로 지정합니다.

export const MATCH_OPTIONS = [
  ['exact', '정확히 일치'],
  ['contains', '포함'],
  ['regex', '정규식'],
];

export const ROLE_OPTIONS = [
  ['any', '아무 요소'],
  ['button', '버튼'],
  ['link', '링크'],
  ['menuitem', '메뉴 항목'],
  ['tab', '탭'],
  ['treeitem', '트리(메뉴 트리) 항목'],
  ['option', '목록 항목'],
  ['checkbox', '체크박스'],
];

export const MOUSE_OPTIONS = [
  ['left', '클릭'],
  ['right', '우클릭'],
  ['double', '더블클릭'],
  ['hover', '마우스 올리기'],
];

const pk = (p, n) => (p ? p + n[0].toUpperCase() + n.slice(1) : n);
const ROW_FIELDS = (p = '', label = '행') => [
  { key: pk(p, 'rowMode'), label: `${label} 지정 방식`, kind: 'select', options: [['index', '몇 번째 행'], ['text', '이 글자가 있는 행'], ['last', '마지막 행']] },
  { key: pk(p, 'row'), label: `${label} 번호 (1부터)`, kind: 'number', showIf: s => s[pk(p, 'rowMode')] === 'index' },
  { key: pk(p, 'rowText'), label: `${label}에 포함된 글자`, kind: 'text', placeholder: '예: A-1001', showIf: s => s[pk(p, 'rowMode')] === 'text' },
];

export const STEP_GROUPS = [
  { id: 'nav', label: '사이트·대기' },
  { id: 'click', label: '클릭' },
  { id: 'table', label: '표' },
  { id: 'keyboard', label: '키보드·입력' },
  { id: 'data', label: '데이터·복사·붙여넣기' },
  { id: 'flow', label: '흐름' },
];

export const STEP_TYPES = {
  openSite: {
    group: 'nav', icon: '🌐', label: '사이트 열기',
    help: '등록한 주소의 탭이 열려 있으면 그 탭으로 이동하고, 없으면 새로 엽니다. 로그인 화면으로 바뀌면 로그인 후 [계속]을 누를 때까지 기다립니다.',
    defaults: { reload: false },
    fields: [
      { key: 'reload', label: '이미 열려 있어도 새로고침', kind: 'checkbox' },
    ],
    summary: s => '사이트 열기',
  },
  navigate: {
    group: 'nav', icon: '↪️', label: '주소로 이동',
    help: '현재 사이트 탭에서 지정한 주소로 이동합니다.',
    defaults: { url: '' },
    fields: [{ key: 'url', label: '이동할 주소', kind: 'text', placeholder: 'https://...' }],
    summary: s => `이동: ${s.url || '(주소 없음)'}`,
  },
  waitText: {
    group: 'nav', icon: '⏳', label: '글자 나타날 때까지 대기',
    help: '화면에 특정 글자가 나타나거나 사라질 때까지 기다립니다. 조회 결과 로딩 대기 등에 사용합니다.',
    defaults: { text: '', match: 'contains', state: 'appear', timeoutSec: 30 },
    fields: [
      { key: 'text', label: '글자', kind: 'text', pick: 'text' },
      { key: 'match', label: '비교 방식', kind: 'select', options: MATCH_OPTIONS },
      { key: 'state', label: '조건', kind: 'select', options: [['appear', '나타날 때까지'], ['disappear', '사라질 때까지']] },
      { key: 'timeoutSec', label: '최대 대기(초)', kind: 'number' },
    ],
    summary: s => `'${s.text}' ${s.state === 'disappear' ? '사라질' : '나타날'} 때까지 대기`,
  },

  menuPath: {
    group: 'click', icon: '🗂️', label: '메뉴 경로 열기',
    help: '왼쪽 메뉴처럼 눌러야 펼쳐지는 메뉴를 차례로 엽니다. "구매/자재관리 > 재고분석 > 현재고현황"처럼 > 로 구분해 적으세요. 이미 펼쳐진 단계는 다시 누르지 않고(접히지 않게), 다음 항목은 방금 누른 메뉴 근처에서 찾습니다.',
    defaults: { path: '', match: 'exact' },
    fields: [
      { key: 'path', label: '메뉴 경로 (> 로 구분)', kind: 'text', placeholder: '구매/자재관리 > 재고분석 > 현재고현황', pick: 'menu', wide: true },
      { key: 'match', label: '비교 방식', kind: 'select', options: MATCH_OPTIONS },
    ],
    summary: s => `메뉴: ${s.path || '(경로 없음)'}`,
  },
  check: {
    group: 'click', icon: '☑️', label: '체크 항목 선택',
    help: '목록·팝업에서 글자로 항목을 찾아 그 줄의 체크박스를 켜거나 끕니다. 이미 원하는 상태면 누르지 않습니다. 여러 개는 쉼표(,)로 구분합니다.',
    defaults: { items: '', state: 'on', match: 'exact' },
    fields: [
      { key: 'items', label: '항목 글자 (쉼표로 여러 개)', kind: 'text', placeholder: '4007, 6010, 6009', pick: 'text' },
      { key: 'state', label: '상태', kind: 'select', options: [['on', '체크'], ['off', '체크 해제']] },
      { key: 'match', label: '비교 방식', kind: 'select', options: MATCH_OPTIONS },
    ],
    summary: s => `${s.state === 'off' ? '체크 해제' : '체크'}: ${s.items}`,
  },
  click: {
    group: 'click', icon: '👆', label: '이름으로 클릭',
    help: '메뉴·버튼·링크를 보이는 이름으로 찾아 클릭합니다. 우클릭 메뉴처럼 위치가 매번 바뀌는 항목도 이름으로 찾습니다.',
    defaults: { text: '', match: 'exact', role: 'any', nth: 1, mouse: 'left' },
    fields: [
      { key: 'text', label: '보이는 이름', kind: 'text', placeholder: '예: 재고현황, 조회, 클립보드로 복사', pick: 'text' },
      { key: 'mouse', label: '동작', kind: 'select', options: MOUSE_OPTIONS },
      { key: 'match', label: '비교 방식', kind: 'select', options: MATCH_OPTIONS },
      { key: 'role', label: '요소 종류', kind: 'select', options: ROLE_OPTIONS },
      { key: 'nth', label: '같은 이름이 여러 개면 몇 번째', kind: 'number' },
      { key: 'selector', label: '이름 없는 아이콘 버튼용 CSS 선택자(고급, 이름이 비었을 때만 사용)', kind: 'text', placeholder: '🎯로 고르면 자동 입력', wide: true },
    ],
    summary: s => `${labelOf(MOUSE_OPTIONS, s.mouse)}: ${s.text ? `'${s.text}'` : s.selector ? `[${s.selector}]` : '(대상 없음)'}`,
  },

  tableClick: {
    group: 'table', icon: '▦', label: '표 셀 클릭/우클릭',
    help: '열 제목으로 표와 열을 찾고, 행 번호나 행에 들어 있는 글자로 셀을 찾아 클릭합니다.',
    defaults: { column: '', rowMode: 'index', row: 1, rowText: '', mouse: 'right' },
    fields: [
      { key: 'column', label: '열 제목', kind: 'text', placeholder: '예: 품명', pick: 'cell' },
      ...ROW_FIELDS(),
      { key: 'mouse', label: '동작', kind: 'select', options: MOUSE_OPTIONS },
    ],
    summary: s => `${labelOf(MOUSE_OPTIONS, s.mouse)}: 표 [${s.column}] ${rowDesc(s, '')}`,
  },
  tableRange: {
    group: 'table', icon: '⬚', label: '표 범위 선택',
    help: '시작 셀과 끝 셀을 열 제목·행으로 찾아 범위를 선택합니다.',
    defaults: { fromColumn: '', fromRowMode: 'index', fromRow: 1, fromRowText: '', toColumn: '', toRowMode: 'last', toRow: 1, toRowText: '', method: 'shiftClick' },
    fields: [
      { key: 'fromColumn', label: '시작 열 제목', kind: 'text', pick: 'cell', pickSlot: 'from' },
      ...ROW_FIELDS('from', '시작 행'),
      { key: 'toColumn', label: '끝 열 제목', kind: 'text', pick: 'cell', pickSlot: 'to' },
      ...ROW_FIELDS('to', '끝 행'),
      { key: 'method', label: '선택 방식', kind: 'select', options: [['shiftClick', '클릭 후 Shift+클릭'], ['drag', '마우스 드래그'], ['textSelect', '글자 선택(일반 표)']] },
    ],
    summary: s => `범위: [${s.fromColumn}] ${rowDesc(s, 'from')} → [${s.toColumn}] ${rowDesc(s, 'to')}`,
  },
  tableLoadAll: {
    group: 'table', icon: '⤓', label: '표 끝까지 불러오기',
    help: '스크롤·단축키·[더보기] 버튼으로 표 하단까지 반복해 불러옵니다. 행 수가 더 늘지 않으면 끝난 것으로 봅니다.',
    defaults: { column: '', method: 'scroll', keys: 'Ctrl+End', moreText: '더보기', maxRounds: 100, stableRounds: 3, intervalMs: 500 },
    fields: [
      { key: 'column', label: '표를 찾을 열 제목', kind: 'text', pick: 'cell' },
      { key: 'method', label: '불러오는 방식', kind: 'select', options: [['scroll', '표를 아래로 스크롤'], ['keys', '단축키 반복'], ['more', '더보기 버튼 반복']] },
      { key: 'keys', label: '단축키', kind: 'text', placeholder: 'Ctrl+End, PageDown ...', showIf: s => s.method === 'keys' },
      { key: 'moreText', label: '더보기 버튼 이름', kind: 'text', showIf: s => s.method === 'more' },
      { key: 'intervalMs', label: '반복 간격(ms)', kind: 'number' },
      { key: 'stableRounds', label: '변화 없을 때 몇 번 더 확인', kind: 'number' },
      { key: 'maxRounds', label: '최대 반복 횟수', kind: 'number' },
    ],
    summary: s => `표 [${s.column}] 끝까지 불러오기 (${{ scroll: '스크롤', keys: s.keys, more: s.moreText }[s.method]})`,
  },
  tableExtract: {
    group: 'table', icon: '📋', label: '표 내용 읽기',
    help: '클립보드를 쓰지 않고 화면의 표를 직접 읽어 변수에 저장합니다(탭으로 구분된 글자). 스크롤하며 모으기를 켜면 가상 스크롤 표도 끝까지 모읍니다.',
    defaults: { column: '', saveAs: '표', includeHeader: true, collect: false },
    fields: [
      { key: 'column', label: '표를 찾을 열 제목', kind: 'text', pick: 'cell' },
      { key: 'includeHeader', label: '열 제목 줄 포함', kind: 'checkbox' },
      { key: 'collect', label: '스크롤하며 모으기(가상 스크롤 표)', kind: 'checkbox' },
      { key: 'saveAs', label: '저장할 변수 이름', kind: 'text' },
    ],
    summary: s => `표 [${s.column}] 읽기 → {{${s.saveAs}}}`,
  },

  key: {
    group: 'keyboard', icon: '⌨️', label: '키보드 단축키',
    help: '단축키를 누릅니다. 예: Ctrl+End, Ctrl+C, Enter, Shift+F10. 대상을 지정하면 그 요소를 먼저 클릭(포커스)합니다.',
    defaults: { keys: 'Ctrl+End', repeat: 1, focusText: '' },
    fields: [
      { key: 'keys', label: '단축키', kind: 'text', placeholder: 'Ctrl+C' },
      { key: 'repeat', label: '반복 횟수', kind: 'number' },
      { key: 'focusText', label: '먼저 클릭할 요소 이름(선택)', kind: 'text', pick: 'text' },
    ],
    summary: s => `키: ${s.keys}${s.repeat > 1 ? ' ×' + s.repeat : ''}${s.focusText ? ` (대상 '${s.focusText}')` : ''}`,
  },
  type: {
    group: 'keyboard', icon: '✏️', label: '입력칸에 글자 입력',
    help: '입력칸을 이름표·placeholder·바로 앞 글자로 찾아 값을 입력합니다. {{변수}}를 쓸 수 있습니다.',
    defaults: { field: '', value: '', clear: true, enter: false },
    fields: [
      { key: 'field', label: '입력칸 이름', kind: 'text', placeholder: '예: 품번, 조회일자', pick: 'field' },
      { key: 'value', label: '입력할 값', kind: 'text', placeholder: '{{today}} 등 변수 사용 가능' },
      { key: 'clear', label: '기존 내용 지우기', kind: 'checkbox' },
      { key: 'enter', label: '입력 후 Enter', kind: 'checkbox' },
    ],
    summary: s => `입력: [${s.field}] ← ${s.value}`,
  },

  apiCall: {
    group: 'data', icon: '🛰️', label: 'API로 데이터 받기',
    help: '로그인된 사이트 탭 안에서 데이터 API를 직접 불러 표 데이터를 변수에 저장합니다(화면 클릭 없음, 1~2초). '
      + '아마란스10/위하고는 "위하고 서명"을 고르면 로그인 쿠키로 서명을 자동으로 붙입니다. '
      + '주소·본문은 브라우저 F12 → Network에서 조회 요청을 보고 옮겨 적습니다. 날짜는 {{오늘}}, {{이번달1일}}, {{지난달1일}}, {{30일전}} 등을 쓸 수 있습니다.',
    defaults: { path: '', method: 'POST', body: '{}', headers: '{}', auth: 'wehago', tokenCookie: 'oAuthToken', keyCookie: 'signKey', rowsKey: '', saveAs: '데이터', copy: true },
    fields: [
      { key: 'path', label: 'API 주소(경로)', kind: 'text', placeholder: '/module/screen/api', wide: true },
      { key: 'method', label: '방식', kind: 'select', options: [['POST', 'POST'], ['GET', 'GET']] },
      { key: 'auth', label: '인증', kind: 'select', options: [['wehago', '위하고 서명(아마란스10)'], ['cookie', '로그인 쿠키만(일반 사이트)']] },
      { key: 'body', label: '요청 본문(JSON, 변수 사용 가능)', kind: 'textarea', placeholder: '{"dtFr":"{{이번달1일}}","dtTo":"{{오늘}}"}', showIf: s => s.method !== 'GET' },
      { key: 'headers', label: '추가 헤더(JSON, 선택)', kind: 'text', placeholder: '{"menu-code":"ABC0010"}' },
      { key: 'tokenCookie', label: '토큰 쿠키 이름', kind: 'text', showIf: s => s.auth === 'wehago' },
      { key: 'keyCookie', label: '서명키 쿠키 이름', kind: 'text', showIf: s => s.auth === 'wehago' },
      { key: 'rowsKey', label: '행 목록 위치(비우면 자동: 가장 큰 목록)', kind: 'text', placeholder: '예: resultData' },
      { key: 'saveAs', label: '저장할 변수 이름', kind: 'text' },
      { key: 'copy', label: '결과를 클립보드에도 복사(엑셀·대시보드에 Ctrl+V)', kind: 'checkbox' },
    ],
    summary: s => `API ${s.method} ${short(s.path)} → {{${s.saveAs}}}`,
  },
  readClipboard: {
    group: 'data', icon: '📥', label: '클립보드 읽기',
    help: '클립보드 내용을 변수에 저장합니다. ERP의 [클립보드로 복사] 메뉴나 Ctrl+C 다음에 사용합니다.',
    defaults: { saveAs: '복사값', mustContain: '' },
    fields: [
      { key: 'saveAs', label: '저장할 변수 이름', kind: 'text' },
      { key: 'mustContain', label: '반드시 포함할 글자(검사용, 선택)', kind: 'text', placeholder: '예: 품번' },
    ],
    summary: s => `클립보드 → {{${s.saveAs}}}`,
  },
  writeClipboard: {
    group: 'data', icon: '📤', label: '클립보드에 쓰기',
    help: '값(변수 포함)을 클립보드에 넣습니다.',
    defaults: { value: '' },
    fields: [{ key: 'value', label: '값', kind: 'textarea', placeholder: '{{복사값}}' }],
    summary: s => `클립보드 ← ${short(s.value)}`,
  },
  paste: {
    group: 'data', icon: '📌', label: '붙여넣기',
    help: '입력칸(이름으로 찾음) 또는 현재 선택된 칸에 값을 붙여넣습니다. 표 편집기에는 "붙여넣기 이벤트"나 "Ctrl+V"를 고르세요.',
    defaults: { field: '', value: '{{복사값}}', method: 'value' },
    fields: [
      { key: 'field', label: '입력칸 이름(비우면 현재 선택된 칸)', kind: 'text', pick: 'field' },
      { key: 'value', label: '붙여넣을 값', kind: 'text', placeholder: '{{복사값}}' },
      { key: 'method', label: '방식', kind: 'select', options: [['value', '값 직접 입력'], ['event', '붙여넣기 이벤트'], ['keys', '클립보드 + Ctrl+V']] },
    ],
    summary: s => `붙여넣기: ${s.field ? `[${s.field}]` : '선택된 칸'} ← ${short(s.value)}`,
  },

  pause: {
    group: 'flow', icon: '✋', label: '확인 후 계속',
    help: '실행을 멈추고 안내 문구를 보여줍니다. 직접 확인·조작한 뒤 [계속]을 누르면 다음 단계로 넘어갑니다.',
    defaults: { message: '확인 후 [계속]을 누르세요.' },
    fields: [{ key: 'message', label: '안내 문구', kind: 'textarea' }],
    summary: s => `멈춤: ${short(s.message)}`,
  },
  delay: {
    group: 'flow', icon: '⏱️', label: '잠시 기다리기',
    help: '지정한 시간만큼 기다립니다.',
    defaults: { ms: 1000 },
    fields: [{ key: 'ms', label: '시간(ms)', kind: 'number' }],
    summary: s => `${s.ms}ms 대기`,
  },
};

export const COMMON_FIELDS = [
  { key: 'timeoutSec', label: '대상 찾기 최대 대기(초, 비우면 기본값)', kind: 'number' },
  { key: 'continueOnError', label: '실패해도 다음 단계 계속', kind: 'checkbox' },
];

function labelOf(opts, v) { return (opts.find(o => o[0] === v) || [v, v])[1]; }
function short(t) { t = String(t || ''); return t.length > 30 ? t.slice(0, 30) + '…' : t; }
function rowDesc(s, p) {
  const k = n => pk(p, n);
  const mode = s[k('rowMode')];
  if (mode === 'last') return '마지막 행';
  if (mode === 'text') return `'${s[k('rowText')]}' 행`;
  return `${s[k('row')]}행`;
}

export function newStep(type, siteId) {
  const def = STEP_TYPES[type];
  return { id: uid(), type, site: siteId || '', enabled: true, ...structuredClone(def.defaults) };
}

export function uid() { return Math.random().toString(36).slice(2, 10); }
