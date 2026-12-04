// 모의 위하고형 API 서버 (포트 8005): 로그인 쿠키를 주고, 서명(wehago-sign)을 검사해 데이터를 돌려줌
const http = require('http');
const crypto = require('crypto');
const TOKEN = 'tok+abc/123=='; // URL 인코딩이 필요한 글자 포함 (실제 서비스와 같은 상황)
const KEY = 'k3y+sign/key=';
const ROWS = Array.from({ length: 40 }, (_, i) => ({ docNo: 'D' + String(1000 + i), dt: `202611${String(1 + (i % 28)).padStart(2, '0')}`, partner: ['가나상사', '다온포장', '라온케미칼'][i % 3], qty: (i + 1) * 10 }));
const page = `<!doctype html><meta charset="utf-8"><title>API 모의</title><h1>로그인됨</h1>
<script>document.cookie='oAuthToken='+encodeURIComponent(${JSON.stringify(TOKEN)})+'; path=/';document.cookie='signKey='+encodeURIComponent(${JSON.stringify(KEY)})+'; path=/';</script>`;
function start(port = 8005) {
  return http.createServer((req, res) => {
    if (req.method === 'GET') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(page); }
    let body = ''; req.on('data', d => body += d); req.on('end', () => {
      const h = req.headers, path = req.url.split('?')[0];
      const want = crypto.createHmac('sha256', KEY).update(TOKEN + h['transaction-id'] + h.timestamp + path).digest('base64');
      const fresh = Math.abs(Date.now() / 1000 - +h.timestamp) < 300;
      if (h.authorization !== 'Bearer ' + TOKEN || h['wehago-sign'] !== want || !fresh) {
        res.writeHead(401, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ resultCode: 112, resultMsg: '인증 실패' }));
      }
      let q = {}; try { q = JSON.parse(body || '{}'); } catch {}
      const rows = ROWS.filter(r => (!q.dtFr || r.dt >= q.dtFr) && (!q.dtTo || r.dt <= q.dtTo));
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ resultCode: 0, resultMsg: 'SUCCESS', resultData: { list: rows, total: rows.length }, menu: h['menu-code'] || '' }));
    });
  }).listen(port, '127.0.0.1');
}
module.exports = { start };
if (require.main === module) start();
