// 클립보드 읽기/쓰기: 화면 포커스와 상관없이 동작하도록 오프스크린 문서를 사용합니다.
async function ensureOffscreen() {
  const url = chrome.runtime.getURL('offscreen/offscreen.html');
  const existing = await chrome.runtime.getContexts?.({ contextTypes: ['OFFSCREEN_DOCUMENT'], documentUrls: [url] });
  if (existing && existing.length) return;
  try {
    await chrome.offscreen.createDocument({ url, reasons: ['CLIPBOARD'], justification: '매크로 단계에서 복사한 내용을 읽고 붙여넣기 위해 사용' });
  } catch (e) {
    if (!/single offscreen|already/i.test(e.message)) throw e;
  }
}
async function send(msg) {
  await ensureOffscreen();
  const r = await chrome.runtime.sendMessage({ target: 'wbm-offscreen', ...msg });
  if (!r || !r.ok) throw new Error('클립보드 처리 실패: ' + (r && r.error || '응답 없음'));
  return r;
}
export async function readClipboard() { return (await send({ op: 'read' })).text; }
export async function writeClipboard(text) { await send({ op: 'write', text }); }
