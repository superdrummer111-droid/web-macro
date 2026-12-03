chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg.target !== 'wbm-offscreen') return;
  const t = document.getElementById('t');
  try {
    if (msg.op === 'read') {
      t.value = ''; t.focus(); t.select();
      document.execCommand('paste');
      reply({ ok: true, text: t.value });
    } else if (msg.op === 'write') {
      t.value = msg.text; t.focus(); t.select();
      const ok = document.execCommand('copy');
      reply({ ok, error: ok ? '' : 'copy 명령 실패' });
    } else reply({ ok: false, error: 'unknown op' });
  } catch (e) { reply({ ok: false, error: String(e) }); }
});
