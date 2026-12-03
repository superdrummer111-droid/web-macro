// 실행 기록·멈춤 안내·중지 버튼을 그리는 공용 실행 화면 (편집기와 사이드 패널에서 사용)
import { Runner } from '../lib/runner.js';

export function createRunPanel({ logEl, pauseEl, stopBtn, onStepState = () => {} }) {
  let runner = null;

  function append({ level, msg }) {
    const line = document.createElement('div');
    line.className = level;
    const t = new Date();
    line.textContent = `[${t.toTimeString().slice(0, 8)}] ${msg}`;
    logEl.appendChild(line);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function showPause(message) {
    pauseEl.hidden = false;
    pauseEl.innerHTML = '';
    const p = document.createElement('div'); p.textContent = '✋ ' + message;
    const a = document.createElement('div'); a.className = 'actions';
    const go = document.createElement('button'); go.className = 'primary'; go.textContent = '계속';
    go.onclick = () => runner && runner.resume();
    const st = document.createElement('button'); st.className = 'danger'; st.textContent = '중지';
    st.onclick = () => runner && runner.stop();
    a.append(go, st); pauseEl.append(p, a);
    go.focus();
  }

  stopBtn && (stopBtn.onclick = () => runner && runner.stop());

  return {
    get running() { return !!runner; },
    async run(workflow, opts = {}) {
      if (runner) return;
      logEl.innerHTML = '';
      pauseEl.hidden = true;
      runner = new Runner(workflow, {
        onLog: append,
        onState: s => {
          if (s.paused === true) showPause(s.message);
          if (s.paused === false) pauseEl.hidden = true;
          onStepState(s);
        },
      });
      if (stopBtn) stopBtn.disabled = false;
      // 실행 중 표시(자동 업데이트가 실행 도중 확장을 다시 불러오지 않도록)
      const beat = () => chrome.storage.local.set({ 'wbm.busy': Date.now() });
      beat(); const hb = setInterval(beat, 20000);
      try { return await runner.run(opts); }
      finally {
        clearInterval(hb); chrome.storage.local.set({ 'wbm.busy': 0 });
        runner = null; pauseEl.hidden = true;
        if (stopBtn) stopBtn.disabled = true;
      }
    },
  };
}
