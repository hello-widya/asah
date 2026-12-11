// Sinkron ASAH antar perangkat + registrasi service worker (PWA).
(() => {
  if ('serviceWorker' in navigator) {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }

  const PASS_KEY = 'asah_sync_pass';
  const API = '/api/sync';
  let pass = localStorage.getItem(PASS_KEY) || '';
  let timer = null, busy = false, dirty = false;

  // Status sinkron: ikon di menu samping + titik kecil di tombol menu kalau perlu perhatian
  const svg = p => '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
  const CLOUD = '<path d="M7 18a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17 8.5a4.5 4.5 0 0 1 .5 9.5H7z"/>';
  const ICON = {
    ok:   svg(CLOUD + '<path d="m9.5 13 2 2 3.5-3.5"/>'),
    busy: svg(CLOUD + '<path d="M12 11v4M10 13l2 2 2-2"/>'),
    off:  svg(CLOUD + '<path d="M3 3l18 18"/>'),
    lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>')
  };
  const TIP = { ok: 'Tersinkron', busy: 'Menyinkronkan…', off: 'Offline - ketuk untuk coba lagi', lock: 'Ketuk untuk isi passcode' };
  const COLOR = { off: '#94A3B8', lock: '#FF6B9D' };
  const btn = document.getElementById('syncBtn');
  const dot = document.getElementById('syncDot');
  const status = k => {
    if (btn) { btn.innerHTML = ICON[k]; btn.title = TIP[k]; btn.setAttribute('aria-label', TIP[k]);
      btn.firstChild.style.animation = k === 'busy' ? 'pulseStar 1s ease-in-out infinite' : ''; }
    if (dot) { dot.style.display = COLOR[k] ? 'block' : 'none'; if (COLOR[k]) dot.style.background = COLOR[k]; }
  };
  const pill = btn || document.createElement('button');

  const headers = () => ({ 'Content-Type': 'application/json', 'x-passcode': pass });

  // Data yang disinkronkan: tanpa API key Gemini (tetap lokal per perangkat)
  const payload = () => {
    const { aiConfig, ...rest } = window.ASAH.get();
    return rest;
  };

  async function askPass() {
    const p = window.prompt('Masukkan passcode sinkron ASAH:');
    if (!p) return false;
    pass = p.trim();
    localStorage.setItem(PASS_KEY, pass);
    return true;
  }

  async function sync() {
    if (busy || !window.ASAH) return;
    if (!pass && !(await askPass())) return status('lock');
    busy = true; status('busy');
    try {
      const r = await fetch(API, { headers: headers() });
      if (r.status === 401) { pass = ''; localStorage.removeItem(PASS_KEY); busy = false; return status('lock'); }
      if (!r.ok) throw new Error(r.status);
      const remote = await r.json();
      const local = window.ASAH.get();
      const lt = local.updatedAt || 0;

      if (remote.exists && remote.updatedAt > lt) {
        window.ASAH.apply(remote.db, remote.updatedAt);          // server lebih baru → ambil
      } else if (!remote.exists || lt > remote.updatedAt) {
        if (!lt) local.updatedAt = Date.now();
        const p = await fetch(API, { method: 'PUT', headers: headers(),
          body: JSON.stringify({ db: payload(), updatedAt: window.ASAH.get().updatedAt }) });
        if (p.status === 409) { dirty = true; }                   // keduluan perangkat lain → tarik ulang
        else if (!p.ok) throw new Error(p.status);
      }
      status('ok');
    } catch (e) {
      status('off');
      dirty = true;
    }
    busy = false;
    if (dirty) { dirty = false; setTimeout(sync, 3000); }
  }

  if (btn) btn.onclick = () => { if (!pass) askPass().then(sync); else sync(); };

  // Setiap perubahan lokal → kirim setelah jeda singkat
  addEventListener('asah:changed', () => { clearTimeout(timer); timer = setTimeout(sync, 1500); });
  // Cek perubahan dari perangkat lain
  addEventListener('online', sync);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  setInterval(() => { if (!document.hidden) sync(); }, 20000);

  const start = () => window.ASAH ? sync() : setTimeout(start, 200);
  start();
})();
