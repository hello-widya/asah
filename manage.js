// ASAH: jadwal mingguan, atur misi, cadangan/reset, PIN orang tua
(() => {
  const A = window.ASAH; if (!A) return;
  const $ = id => document.getElementById(id), db = () => A.get(), esc = A.esc;
  const DAYS = ['Sen','Sel','Rab','Kam','Jum','Sab','Min'];
  const dow = d => (d || new Date()).getDay() || 7;
  const INP = 'w-full bg-slate-50 border border-purple-100 rounded-2xl px-3.5 py-2.5 text-sm font-bold text-slate-700 focus:outline-none focus:border-indigo-400';
  const BTN = 'w-full py-2.5 rounded-2xl bg-gradient-to-r from-indigo-500 to-purple-600 text-white font-extrabold text-sm shadow-sm active:scale-95 transition';
  const BTN2 = 'w-full py-2.5 rounded-2xl bg-slate-100 text-slate-600 font-extrabold text-sm active:scale-95 transition';
  const DANGER = 'w-full py-2.5 rounded-2xl bg-rose-50 text-rose-500 font-extrabold text-sm border border-rose-200 active:scale-95 transition';
  const H3 = 'font-display font-bold text-lg text-slate-800 mb-3';
  const ON = ['bg-indigo-500','text-white'], OFF = ['bg-slate-100','text-slate-500'];

  const sheet = html => {
    const o = document.createElement('div');
    o.className = 'fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 bg-indigo-950/45';
    o.innerHTML = `<div class="bg-white rounded-3xl w-full max-w-md p-5 shadow-2xl max-h-[90vh] overflow-y-auto">${html}</div>`;
    o.onclick = e => { if (e.target === o) o.remove(); };
    document.body.appendChild(o); return o;
  };
  const chips = (sel, set) => DAYS.map((n, i) => `<button type="button" data-d="${i+1}" class="flex-1 py-2 rounded-xl text-xs font-extrabold ${set.includes(i+1) ? ON.join(' ') : OFF.join(' ')}">${n}</button>`).join('');
  const bindChips = (box, set) => box.onclick = e => {
    const b = e.target.closest('[data-d]'); if (!b) return; const d = +b.dataset.d, i = set.indexOf(d);
    i < 0 ? set.push(d) : set.splice(i, 1);
    ON.forEach(c => b.classList.toggle(c, i < 0)); OFF.forEach(c => b.classList.toggle(c, i >= 0));
  };

  // ---------- PIN orang tua ----------
  const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('asah:' + s)))].map(b => b.toString(16).padStart(2, '0')).join('');
  let until = 0;
  function guard(cb) {
    if (!db().pinHash || Date.now() < until) return cb();
    const o = sheet(`<h3 class="${H3}">🔒 PIN orang tua</h3><input id="pinIn" type="password" inputmode="numeric" maxlength="4" class="${INP} text-center text-xl tracking-widest mb-2" autofocus><p id="pinErr" class="text-xs text-rose-500 font-bold mb-2 hidden">PIN salah</p><button id="pinOk" class="${BTN}">Buka</button>`);
    const go = async () => { if (await hash($('pinIn').value) === db().pinHash) { until = Date.now() + 3e5; o.remove(); cb(); } else $('pinErr').classList.remove('hidden'); };
    $('pinOk').onclick = go; $('pinIn').onkeydown = e => e.key === 'Enter' && go();
  }

  // ---------- Jadwal mingguan ----------
  let sel = dow();
  const toMin = t => { const [h, m] = (t || '').split(':').map(Number); return isNaN(h) ? null : h * 60 + (m || 0); };
  const itemsOn = d => db().schedules.filter(e => (e.days || []).includes(d)).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  function migrate() {
    let ch = false;
    db().schedules.forEach(e => {
      if (!e.id) { e.id = 's' + Math.random().toString(36).slice(2, 8); ch = true; }
      if (!e.days) { e.days = [1,2,3,4,5]; e.start = e.time || ''; ch = true; }
    });
    if (ch) A.save();
  }
  function renderSched() {
    const m = $('schedMount'); if (!m) return;
    const cell = e => `<button data-ed="${e.id}" class="w-full text-left rounded-2xl bg-indigo-50 border border-indigo-100 px-3 py-2 active:scale-95 transition"><span class="block text-[11px] font-extrabold text-indigo-600">${esc(e.start || '')}${e.end ? '–' + esc(e.end) : ''}</span><span class="block text-sm font-bold text-slate-800">${esc(e.name)}</span>${e.note ? `<span class="block text-[11px] text-slate-400 font-bold">${esc(e.note)}</span>` : ''}</button>`;
    const tabs = DAYS.map((n, i) => `<button data-day="${i+1}" class="flex-1 py-2 rounded-xl text-xs font-extrabold ${sel === i+1 ? ON.join(' ') : 'bg-white text-slate-500 border border-purple-100'}">${n}</button>`).join('');
    const one = itemsOn(sel).map(cell).join('') || '<p class="text-center text-xs text-slate-400 font-bold py-6">Belum ada kegiatan di hari ini.</p>';
    const grid = DAYS.map((n, i) => `<div class="min-w-0"><div class="text-center text-xs font-extrabold py-1.5 rounded-xl mb-2 ${dow() === i+1 ? ON.join(' ') : OFF.join(' ')}">${n}</div><div class="space-y-1.5">${itemsOn(i+1).map(cell).join('')}</div></div>`).join('');
    m.innerHTML = `<div class="flex items-center justify-between mb-3"><p class="text-xs font-extrabold text-slate-500">Jadwal mingguan</p><button data-add aria-label="Tambah kegiatan" class="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 text-white text-2xl leading-none font-bold shadow-md">+</button></div><div class="sm:hidden"><div class="flex gap-1 mb-3">${tabs}</div><div class="space-y-2">${one}</div></div><div class="hidden sm:grid grid-cols-7 gap-1.5">${grid}</div>`;
  }
  function editSched(id) {
    guard(() => {
      const ex = db().schedules.find(x => x.id === id);
      const e = ex || { name: '', start: '', end: '', days: [sel], note: '' }, days = e.days.slice();
      const o = sheet(`<h3 class="${H3}">${ex ? 'Ubah kegiatan' : 'Kegiatan baru'}</h3><input id="sNm" class="${INP} mb-2.5" placeholder="Nama kegiatan / mapel" value="${esc(e.name)}"><div class="flex gap-2 mb-2.5"><label class="flex-1 text-[11px] font-extrabold text-slate-500">Mulai<input id="sSt" type="time" class="${INP}" value="${e.start || ''}"></label><label class="flex-1 text-[11px] font-extrabold text-slate-500">Selesai<input id="sEn" type="time" class="${INP}" value="${e.end || ''}"></label></div><p class="text-[11px] font-extrabold text-slate-500 mb-1.5">Hari</p><div id="sDays" class="flex gap-1 mb-2.5">${chips(0, days)}</div><input id="sNote" class="${INP} mb-4" placeholder="Catatan (mis. bawa baju olahraga)" value="${esc(e.note || '')}"><div class="space-y-2"><button id="sSave" class="${BTN}">Simpan</button>${ex ? `<button id="sDel" class="${DANGER}">Hapus kegiatan</button>` : ''}<button id="sNo" class="${BTN2}">Batal</button></div>`);
      bindChips($('sDays'), days);
      $('sNo').onclick = () => o.remove();
      $('sSave').onclick = () => {
        const name = $('sNm').value.trim();
        if (!name || !days.length) return A.toast('Isi nama dan pilih hari');
        const v = { name, start: $('sSt').value, end: $('sEn').value, days: days.slice().sort(), note: $('sNote').value.trim() };
        v.time = v.start || '00:00';
        ex ? Object.assign(ex, v) : db().schedules.push({ id: 's' + Date.now().toString(36), ...v });
        A.save(); A.renderAll(); o.remove(); A.toast('✅ Jadwal tersimpan');
      };
      if (ex) $('sDel').onclick = () => {
        const c = sheet(`<h3 class="${H3}">Hapus “${esc(e.name)}”?</h3><p class="text-xs text-slate-400 font-bold mb-4">Kegiatan ini hilang dari semua hari.</p><div class="space-y-2"><button id="dYes" class="${DANGER}">Ya, hapus</button><button id="dNo" class="${BTN2}">Batal</button></div>`);
        $('dNo').onclick = () => c.remove();
        $('dYes').onclick = () => { db().schedules.splice(db().schedules.indexOf(ex), 1); A.save(); A.renderAll(); c.remove(); o.remove(); };
      };
    });
  }
  function renderHome() {
    const h = $('home'); if (!h) return;
    let m = $('homeSched');
    if (!m) { m = document.createElement('div'); m.id = 'homeSched'; m.className = 'mb-5'; (h.children[1] || h.lastChild).after(m); }
    const now = new Date(), nm = now.getHours() * 60 + now.getMinutes(), list = itemsOn(dow());
    const cur = e => { const s = toMin(e.start), en = toMin(e.end) ?? (s == null ? null : s + 60); return s != null && nm >= s && nm < en; };
    const nxt = list.find(e => { const s = toMin(e.start); return s != null && s > nm && !cur(e); });
    const row = e => `<div class="flex items-center gap-2.5 rounded-2xl px-3 py-2 ${cur(e) ? 'bg-indigo-50 border border-indigo-200' : ''}"><span class="text-[11px] font-extrabold text-indigo-600 w-11 shrink-0">${esc(e.start || '')}</span><span class="flex-1 min-w-0 truncate text-sm font-bold text-slate-700">${esc(e.name)}</span>${cur(e) ? '<span class="text-[10px] font-extrabold text-indigo-600">Sekarang</span>' : e === nxt ? '<span class="text-[10px] font-extrabold text-amber-600">Berikutnya</span>' : ''}</div>`;
    const tmr = itemsOn(dow(new Date(Date.now() + 864e5))).filter(e => e.note);
    const prep = now.getHours() >= 15 && tmr.length ? `<div class="mt-2 pt-2 border-t border-slate-100"><p class="text-xs font-extrabold text-slate-500 mb-1">🎒 Siapkan untuk besok</p>${tmr.map(e => `<p class="text-xs font-bold text-slate-600 px-1">${esc(e.name)}: ${esc(e.note)}</p>`).join('')}</div>` : '';
    m.innerHTML = list.length || prep ? `<div class="soft-card p-3.5"><div class="flex items-center justify-between mb-1.5"><p class="text-xs font-extrabold text-slate-500">⏰ Jadwal hari ini</p><button id="hsGo" class="text-[11px] font-extrabold text-purple-600">Lihat</button></div>${list.length ? list.map(row).join('') : '<p class="text-xs text-slate-400 font-bold px-1 py-2">Tidak ada jadwal hari ini 🎉</p>'}${prep}</div>` : '';
    if ($('hsGo')) $('hsGo').onclick = () => A.go('schedule');
  }

  // ---------- Misi harian ----------
  let BASE;
  const cfg = () => (db().missionCfg ??= { hidden: [], edits: {}, custom: [] });
  const allMissions = () => [...BASE.map(m => ({ ...m, ...(cfg().edits[m.name] || {}), base: 1 })), ...cfg().custom];
  function rebuild() {
    BASE ??= A.missions.slice();
    const c = cfg(), d = dow();
    const list = allMissions().filter(m => !c.hidden.includes(m.name) && (!m.days || !m.days.length || m.days.includes(d)));
    A.missions.length = 0; A.missions.push(...list);
  }
  function mgMissions() {
    guard(() => {
      const c = cfg(), all = allMissions();
      const o = sheet(`<h3 class="${H3}">Atur misi harian</h3><div class="space-y-1.5 mb-3">${all.map((m, i) => { const hid = c.hidden.includes(m.name); return `<div class="flex items-center gap-2 rounded-2xl bg-slate-50 border border-purple-100 px-3 py-2 ${hid ? 'opacity-50' : ''}"><span class="text-xl">${m.icon}</span><span class="flex-1 min-w-0 truncate text-sm font-bold text-slate-700">${esc(m.name)}${m.days?.length ? ` <span class="text-[10px] text-slate-400">${m.days.map(d => DAYS[d-1]).join(' ')}</span>` : ''}</span><button data-e="${i}" aria-label="Ubah" class="w-8 h-8 rounded-full bg-white border border-purple-100">✎</button><button data-h="${i}" aria-label="${hid ? 'Tampilkan' : 'Sembunyikan'}" class="w-8 h-8 rounded-full bg-white border border-purple-100">${hid ? '🚫' : '👁'}</button></div>`; }).join('')}</div><div class="space-y-2"><button id="mAdd" class="${BTN}">+ Misi baru</button><button id="mX" class="${BTN2}">Tutup</button></div>`);
      $('mX').onclick = () => o.remove(); $('mAdd').onclick = () => { o.remove(); missionForm(null); };
      o.onclick = e => {
        if (e.target === o) return o.remove();
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.e != null) { o.remove(); missionForm(all[+b.dataset.e]); }
        if (b.dataset.h != null) { const n = all[+b.dataset.h].name, i = c.hidden.indexOf(n); i < 0 ? c.hidden.push(n) : c.hidden.splice(i, 1); A.save(); A.renderAll(); o.remove(); mgMissions(); }
      };
    });
  }
  function missionForm(m) {
    const isNew = !m, base = m?.base, days = (m?.days || []).slice(), c = cfg();
    const o = sheet(`<h3 class="${H3}">${isNew ? 'Misi baru' : 'Ubah misi'}</h3><div class="flex gap-2 mb-2.5"><input id="mIc" class="${INP} w-16 text-center text-xl" maxlength="4" value="${m?.icon || '⭐'}"><input id="mNm" class="${INP}" placeholder="Nama misi" value="${esc(m?.name || '')}" ${base ? 'disabled' : ''}></div><input id="mSub" class="${INP} mb-2.5" placeholder="Keterangan singkat" value="${esc(m?.sub || '')}"><p class="text-[11px] font-extrabold text-slate-500 mb-1.5">Hari (kosongkan = setiap hari)</p><div id="mDays" class="flex gap-1 mb-4">${chips(0, days)}</div><div class="space-y-2"><button id="mSave" class="${BTN}">Simpan</button>${isNew || base ? '' : `<button id="mDel" class="${DANGER}">Hapus misi</button>`}<button id="mNo" class="${BTN2}">Batal</button></div>`);
    bindChips($('mDays'), days);
    $('mNo').onclick = () => { o.remove(); mgMissions(); };
    $('mSave').onclick = () => {
      const name = $('mNm').value.trim(), v = { icon: $('mIc').value.trim() || '⭐', sub: $('mSub').value.trim(), days: days.slice().sort() };
      if (!name) return A.toast('Isi nama misi');
      if (base) c.edits[m.name] = v;
      else if (isNew) { if (allMissions().some(x => x.name === name)) return A.toast('Nama sudah dipakai'); c.custom.push({ name, color: BASE[c.custom.length % BASE.length].color, ...v }); }
      else Object.assign(c.custom.find(x => x.name === m.name), v);
      A.save(); A.renderAll(); o.remove(); mgMissions();
    };
    if ($('mDel')) $('mDel').onclick = () => { c.custom.splice(c.custom.findIndex(x => x.name === m.name), 1); A.save(); A.renderAll(); o.remove(); mgMissions(); };
  }

  // ---------- Cadangan, reset, PIN ----------
  function backup() {
    const { aiConfig, ...rest } = db();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(rest)], { type: 'application/json' }));
    a.download = `asah-cadangan-${new Date().toLocaleDateString('en-CA')}.json`; a.click();
  }
  function settings() {
    guard(() => {
      const has = !!db().pinHash;
      const o = sheet(`<h3 class="${H3}">Pengaturan & Cadangan</h3><div class="space-y-2"><button id="gBk" class="${BTN2}">📥 Unduh cadangan</button><button id="gRs" class="${BTN2}">📤 Pulihkan dari file</button><button id="gPin" class="${BTN2}">🔒 ${has ? 'Ganti / hapus PIN' : 'Pasang PIN orang tua'}</button><button id="gRp" class="${DANGER}">🧹 Reset progres</button><button id="gRa" class="${DANGER}">💥 Reset total</button><button id="gX" class="${BTN2}">Tutup</button></div><input id="gFile" type="file" accept=".json,application/json" class="hidden">`);
      $('gX').onclick = () => o.remove();
      $('gBk').onclick = () => { backup(); A.toast('📥 Cadangan diunduh'); };
      $('gRs').onclick = () => $('gFile').click();
      $('gFile').onchange = async e => {
        try { const d = JSON.parse(await e.target.files[0].text()); if (!d.days) throw 0; A.apply(d, Date.now()); A.save(); o.remove(); A.toast('✅ Data dipulihkan'); }
        catch { A.toast('File tidak valid'); }
      };
      $('gPin').onclick = () => { o.remove(); pinSheet(); };
      $('gRp').onclick = () => { o.remove(); confirmReset('progress'); };
      $('gRa').onclick = () => { o.remove(); confirmReset('all'); };
    });
  }
  function pinSheet() {
    const has = !!db().pinHash;
    const o = sheet(`<h3 class="${H3}">PIN orang tua</h3><p class="text-xs text-slate-400 font-bold mb-3">PIN mengunci edit jadwal, edit misi, cadangan, dan reset. Mencentang misi dan bermain tetap bebas.</p><input id="pNew" type="password" inputmode="numeric" maxlength="4" placeholder="4 digit angka" class="${INP} text-center text-xl tracking-widest mb-3"><div class="space-y-2"><button id="pSave" class="${BTN}">Simpan PIN</button>${has ? `<button id="pDel" class="${DANGER}">Hapus PIN</button>` : ''}<button id="pNo" class="${BTN2}">Batal</button></div>`);
    $('pNo').onclick = () => o.remove();
    $('pSave').onclick = async () => { const v = $('pNew').value; if (!/^\d{4}$/.test(v)) return A.toast('PIN harus 4 angka'); db().pinHash = await hash(v); A.save(); o.remove(); A.toast('🔒 PIN tersimpan'); };
    if (has) $('pDel').onclick = () => { delete db().pinHash; A.save(); o.remove(); A.toast('PIN dihapus'); };
  }
  function confirmReset(kind) {
    const all = kind === 'all';
    const o = sheet(`<h3 class="${H3}">${all ? 'Reset total' : 'Reset progres'}</h3><p class="text-xs text-slate-500 font-bold mb-3">${all ? 'Semua data kembali seperti baru: bintang, riwayat, diary, jadwal, dan misi buatan.' : 'Bintang, riwayat misi, diary, dan log dihapus. Jadwal, misi, dan profil tetap.'} Perubahan ini ikut berlaku di <b>semua perangkat</b>. Cadangan diunduh otomatis.</p><input id="rIn" class="${INP} text-center mb-3" placeholder="Ketik RESET"><div class="space-y-2"><button id="rGo" class="${DANGER}">Reset sekarang</button><button id="rNo" class="${BTN2}">Batal</button></div>`);
    $('rNo').onclick = () => o.remove();
    $('rGo').onclick = () => {
      if ($('rIn').value.trim().toUpperCase() !== 'RESET') return A.toast('Ketik RESET dulu');
      backup();
      if (all) { const k = db(); A.apply({ profile: { name: 'Malika', avatar: 'girl' }, days: {}, diaries: [], insights: [], schedules: [], kindCustom: [], activityLog: [], pinHash: k.pinHash }, Date.now()); A.save(); }
      else { const d = db(); d.days = {}; d.diaries = []; d.insights = []; d.activityLog = []; A.save(); A.renderAll(); }
      o.remove(); A.toast('🧹 Selesai direset');
    };
  }

  // ---------- Pasang ke halaman ----------
  function inject() {
    if (!$('mgMissions') && $('missionList')) {
      $('missionList').insertAdjacentHTML('beforebegin', '<button id="mgMissions" class="mb-3 px-3.5 py-1.5 rounded-full bg-slate-50 border border-purple-100 text-xs font-extrabold text-slate-600 active:scale-95 transition">✏️ Atur misi</button>');
      $('mgMissions').onclick = mgMissions;
    }
    if (!$('mgSettings') && $('freshDayBtn')) {
      $('freshDayBtn').insertAdjacentHTML('beforebegin', '<button id="mgSettings" class="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl bg-slate-50 text-slate-600 font-extrabold text-sm border border-purple-100 hover:bg-purple-50 transition">⚙️ Pengaturan & Cadangan</button>');
      $('mgSettings').onclick = () => { $('closeDrawerBtn')?.click(); settings(); };
    }
  }
  $('schedMount').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.day) { sel = +b.dataset.day; renderSched(); }
    else if (b.hasAttribute('data-add')) editSched();
    else if (b.dataset.ed) editSched(b.dataset.ed);
  };
  window.ASAHX = { render() { migrate(); rebuild(); renderSched(); renderHome(); inject(); } };
  setInterval(renderHome, 60000);
  A.renderAll();
})();
