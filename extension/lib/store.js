import { uid } from './steps.js';

const KEY = 'wbm.workflows';

export function sampleWorkflow() {
  const erp = { id: 'erp', name: 'ERP', url: 'https://erp.example.com/', match: '' };
  const mrp = { id: 'mrp', name: 'SB MRP', url: 'https://mrp.example.com/', match: '' };
  const S = (type, site, extra) => ({ id: uid(), type, site, enabled: true, ...extra });
  return {
    id: uid(),
    name: 'ERP 재고 → SB MRP 업데이트 (예시)',
    settings: { inputMode: 'trusted', timeoutSec: 15 },
    sites: [erp, mrp],
    steps: [
      S('openSite', 'erp', { reload: false }),
      S('click', 'erp', { text: '재고현황', match: 'exact', role: 'any', nth: 1, mouse: 'left' }),
      S('click', 'erp', { text: '조회', match: 'exact', role: 'button', nth: 1, mouse: 'left' }),
      S('tableLoadAll', 'erp', { column: '품번', method: 'scroll', keys: 'Ctrl+End', moreText: '더보기', maxRounds: 100, stableRounds: 3, intervalMs: 500 }),
      S('tableClick', 'erp', { column: '품명', rowMode: 'index', row: 1, rowText: '', mouse: 'right' }),
      S('click', 'erp', { text: '클립보드로 복사', match: 'exact', role: 'any', nth: 1, mouse: 'left' }),
      S('readClipboard', '', { saveAs: '재고', mustContain: '품번' }),
      S('openSite', 'mrp', { reload: false }),
      S('click', 'mrp', { text: 'LOT 재고현황', match: 'exact', role: 'any', nth: 1, mouse: 'left' }),
      S('paste', 'mrp', { field: '재고 붙여넣기', value: '{{재고}}', method: 'value' }),
      S('click', 'mrp', { text: '미리보기', match: 'exact', role: 'button', nth: 1, mouse: 'left' }),
      S('pause', '', { message: '미리보기를 확인한 뒤 화면에서 [재고 반영]을 직접 누르고, 여기서 [계속]을 누르세요.' }),
    ],
  };
}

// 영상(Amaranth10 현재고현황 → SB MRP 재고현황 업데이트) 기준 예시
export function amaranthSample() {
  const erp = { id: 'erp', name: 'ERP(Amaranth10)', url: 'https://erp.example.com/', match: '' };
  const mrp = { id: 'mrp', name: 'SB MRP', url: 'https://mrp.example.com/', match: '' };
  const S = (type, site, extra, enabled = true) => ({ id: uid(), type, site, enabled, ...extra });
  return {
    id: uid(),
    name: 'ERP 현재고 → SB MRP 재고현황 업데이트',
    settings: { inputMode: 'trusted', timeoutSec: 20 },
    sites: [erp, mrp],
    steps: [
      S('openSite', 'erp', { reload: false }),
      S('menuPath', 'erp', { path: '구매/자재관리 > 재고분석 > 현재고현황', match: 'exact' }),
      S('check', 'erp', { items: '4007, 6010, 6009', state: 'on', match: 'exact' }, false),
      S('click', 'erp', { text: '조회', match: 'exact', role: 'any', nth: 1, mouse: 'left', selector: '' }),
      S('tableClick', 'erp', { column: '품번', rowMode: 'index', row: 1, rowText: '', mouse: 'right' }),
      S('click', 'erp', { text: '클립보드에 복사', match: 'exact', role: 'any', nth: 1, mouse: 'left', selector: '' }),
      S('readClipboard', '', { saveAs: '재고', mustContain: '품번' }),
      S('openSite', 'mrp', { reload: false }),
      S('click', 'mrp', { text: '재고현황', match: 'exact', role: 'any', nth: 1, mouse: 'left', selector: '' }),
      S('click', 'mrp', { text: '재고현황 업데이트', match: 'exact', role: 'any', nth: 1, mouse: 'left', selector: '' }),
      S('click', 'mrp', { text: '클립보드 읽기', match: 'exact', role: 'any', nth: 1, mouse: 'left', selector: '' }),
      S('pause', '', { message: 'SB MRP 미리보기를 확인하세요. [계속]을 누르면 [재고 반영]을 누릅니다. 반영하지 않으려면 [중지]를 누르세요.' }),
      S('click', 'mrp', { text: '재고 반영', match: 'exact', role: 'any', nth: 1, mouse: 'left', selector: '' }),
    ],
  };
}

export async function loadWorkflows() {
  const r = await chrome.storage.local.get([KEY, 'wbm.sampleVer']);
  let list = r[KEY];
  if (!Array.isArray(list) || !list.length) list = [amaranthSample(), sampleWorkflow()];
  else if ((r['wbm.sampleVer'] || 1) < 2) list.unshift(amaranthSample());
  if ((r['wbm.sampleVer'] || 1) < 2 || !Array.isArray(r[KEY])) { await saveWorkflows(list); await chrome.storage.local.set({ 'wbm.sampleVer': 2 }); }
  return list;
}
export async function saveWorkflows(list) { await chrome.storage.local.set({ [KEY]: list }); }
export function onWorkflowsChanged(cb) {
  chrome.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch[KEY]) cb(ch[KEY].newValue || []); });
}
