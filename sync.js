// Sinkron ASAH antar perangkat + registrasi service worker (PWA).
(() => {
  if ('serviceWorker' in navigator) {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }

  const PASS_KEY = 'asah_sync_pass';
  const API = '/api/sync';
  let pass = localStorage.getItem(PASS_KEY) || '';
  let timer = null, busy = false, dirty = false;

  // Tombol status kecil (ketuk = sinkron sekarang / isi passcode)
  const pill = document.createElement('button');
  pill.style.cssText = 'position:fixed;top:calc(env(safe-area-inset-top,0px) + 6px);right:8px;z-index:60;' +
    'font:800 11px Nunito,system-ui,sans-serif;padding:4px 9px;border-radius:999px;border:1.5px solid #E4DEFF;' +
    'background:rgba(255,255,255,.92);color:#5B3CE6;box-shadow:0 2px 8px rgba(91,60,230,.12)';
  document.body.appendChild(pill);
  const status = t => (pill.textContent = t);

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
    if (!pass && !(await askPass())) return status('🔒 Isi passcode');
    busy = true; status('⏳ Sinkron…');
    try {
      const r = await fetch(API, { headers: headers() });
      if (r.status === 401) { pass = ''; localStorage.removeItem(PASS_KEY); busy = false; return status('🔒 Passcode salah'); }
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
      status('☁️ Tersinkron');
    } catch (e) {
      status('⚠️ Offline');
      dirty = true;
    }
    busy = false;
    if (dirty) { dirty = false; setTimeout(sync, 3000); }
  }

  pill.onclick = () => { if (!pass) askPass().then(sync); else sync(); };

  // Setiap perubahan lokal → kirim setelah jeda singkat
  addEventListener('asah:changed', () => { clearTimeout(timer); timer = setTimeout(sync, 1500); });
  // Cek perubahan dari perangkat lain
  addEventListener('online', sync);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(); });
  setInterval(() => { if (!document.hidden) sync(); }, 20000);

  const start = () => window.ASAH ? sync() : setTimeout(start, 200);
  start();
})();
