// 모든 E2E 테스트 실행기: 가짜 사이트(모의 ERP/MRP)를 띄우고 run-test*.js를 차례로 돌려 결과를 검사합니다.
//   node tests/run-all.js            # 전부
//   node tests/run-all.js ama        # 이름에 'ama'가 들어간 것만
// 필요: Node 18+, Python 3 (http.server), Playwright + Chromium (npm i 후 npx playwright install chromium)
const { spawn } = require('child_process');
const path = require('path');
const http = require('http');
const T = __dirname;

// 포트 → 모의 사이트 폴더 (테스트 파일들이 이 포트를 그대로 사용)
const SITES = { 8001: 'erp', 8002: 'mrp', 8003: 'ama', 8004: 'mrp2' };

// name, args, 출력에 반드시 들어 있어야 하는 문자열
const TESTS = [
  { name: 'flow-trusted (CDP 입력, 전체 흐름)', args: ['run-test.js', 'trusted'],
    expect: ['✔ 모든 단계를 마쳤습니다', 'result: 미리보기 120행 / 모드 LOT 재고현황'] },
  { name: 'flow-synthetic (합성 이벤트, 전체 흐름)', args: ['run-test.js', 'synthetic'],
    expect: ['✔ 모든 단계를 마쳤습니다', 'result: 미리보기 120행 / 모드 LOT 재고현황'] },
  { name: 'editor-picker (편집기 + 요소 고르기)', args: ['run-test2.js'],
    expect: ['✔ 모든 단계를 마쳤습니다', 'picked name = A-1003', 'picked cell = LOT 7', 'errors: []'] },
  { name: 'ama-flow (아마란스형 화면: 아이콘바·체크 팝업·가상 그리드·우클릭 메뉴)', args: ['run-test3.js'],
    expect: ['✔ 모든 단계를 마쳤습니다', 'ERP 장소: 4007 외 2건', '반영 완료'] },
  { name: 'api-call (API로 데이터 받기: 위하고 서명·날짜 변수·401)', args: ['run-test5.js'],
    expect: ['=== 1) — 20행 → {{자료}}', '=== 2) 2. API POST /data/list → {{자료}} — 40행 → {{자료}} 완료', '=== 3) 실패: 인증 실패(401)'] },
  { name: 'ama-record (기록 모드 → 재생, 메뉴 경로 고르기 + 스크롤)', args: ['run-test4.js'],
    expect: ['메뉴: 재고분석 > 현재고현황', '✔ 모든 단계를 마쳤습니다', '장소: 4007 외 2건',
      '고른 경로: 구매/자재관리 > 자재관리 > 자재관리현황 > 재고조정현황', 'errors: []'] },
];

const up = port => new Promise(res => http.get(`http://localhost:${port}/`, r => { r.resume(); res(true); }).on('error', () => res(false)));

async function startSites() {
  const procs = [];
  if (!(await up(8005))) { const srv = require('./api/server.js').start(8005); procs.push({ kill: () => srv.close() }); }
  for (const [port, dir] of Object.entries(SITES)) {
    if (await up(port)) continue; // 이미 떠 있으면 재사용
    const py = process.platform === 'win32' ? 'python' : 'python3';
    procs.push(spawn(py, ['-m', 'http.server', port, '--bind', '127.0.0.1'], { cwd: path.join(T, dir), stdio: 'ignore' }));
  }
  for (let i = 0; i < 50; i++) {
    const ok = await Promise.all([...Object.keys(SITES), 8005].map(up));
    if (ok.every(Boolean)) return procs;
    await new Promise(r => setTimeout(r, 200));
  }
  procs.forEach(p => p.kill());
  throw new Error('모의 사이트 서버를 시작하지 못했습니다 (python3 필요, 포트 8001-8004)');
}

function run(t) {
  return new Promise(res => {
    const p = spawn(process.execPath, t.args, { cwd: T });
    let out = '';
    p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
    const timer = setTimeout(() => { out += '\n[run-all] 시간 초과(180초)'; p.kill('SIGKILL'); }, 180000);
    p.on('close', code => { clearTimeout(timer); res({ code, out }); });
  });
}

(async () => {
  const filter = process.argv[2];
  const list = TESTS.filter(t => !filter || t.name.includes(filter) || t.args.join(' ').includes(filter));
  const procs = await startSites();
  let failed = 0;
  try {
    for (const t of list) {
      const t0 = Date.now();
      const { code, out } = await run(t);
      const missing = t.expect.filter(s => !out.includes(s));
      const ok = code === 0 && !missing.length;
      console.log(`${ok ? 'PASS' : 'FAIL'}  ${t.name}  (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
      if (!ok) {
        failed++;
        if (code !== 0) console.log(`  종료 코드: ${code}`);
        missing.forEach(s => console.log(`  출력에 없음: ${s}`));
        console.log('  ---- 출력 (마지막 60줄) ----');
        console.log(out.split('\n').slice(-60).map(l => '  ' + l).join('\n'));
      } else if (process.env.VERBOSE) console.log(out);
    }
  } finally { procs.forEach(p => p.kill()); }
  console.log(`\n${list.length - failed}/${list.length} 통과`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
