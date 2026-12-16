/* ============================================================================
   Cetak Laporan — pilih bulan & dokumen, pratinjau A4/F4, cetak / simpan PDF
   ========================================================================== */
const CetakPage = (() => {
  let el, S = { id: '', docs: null, paper: null, zoom: 0 };

  function current() {
    let t = S.id && trxById(S.id);
    if (t && (t.dana !== AppState.dana || +t.tahun !== AppState.tahun)) t = null;
    if (!t) { const l = trxList(AppState.dana, AppState.tahun).sort((a, b) => b.bulan - a.bulan); t = l[0] || null; S.id = t ? t.id : ''; }
    return t;
  }

  /* ---------- pengaturan cover (warna latar, logo, periode) ---------- */
  const COV_NAMA = { cov_utama: 'Cover utama SPJ', cov_spj: 'Cover SPJ bulanan', cov_tu: 'Cover Penatausahaan' };
  let covPending = {}, covTimer = null;
  function setProfilCover(key, val) {
    B().profil[key] = val; persistBoot();
    covPending[key] = val; clearTimeout(covTimer);
    covTimer = setTimeout(async () => { const data = covPending; covPending = {}; const r = await api('saveProfil', { data }); if (!r.success) toast(r.message || 'Pengaturan cover gagal disimpan.', 'error'); }, 700);
  }
  function coverCard() {
    if (!['cov_utama', 'cov_spj', 'cov_tu'].some(id => S.docs.has(id))) return '';
    const logo = coverLogoSrc(), own = profil('cover_logo');
    const opt = (k, list) => '<select data-cp="' + k + '" class="input h-9 text-body-sm">' + list.map(o => '<option value="' + o[0] + '"' + (String(profil(k) || '') === String(o[0]) ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select>';
    const bln = [['', 'Otomatis']].concat(BULAN.map((b, i) => [i + 1, b]));
    return '<div class="card p-md flex flex-col gap-sm mt-md"><h2 class="card-h">Pengaturan Cover</h2>' +
      '<span class="text-label-sm text-on-surface-muted">Warna latar</span>' +
      ['cov_utama', 'cov_spj', 'cov_tu'].map(id => '<div class="flex items-center gap-sm"><input type="color" data-cw="' + id + '" value="' + esc(coverWarna(id)) + '" class="w-10 h-8 rounded border border-border cursor-pointer p-0.5 bg-surface"><span class="text-body-sm flex-1">' + COV_NAMA[id] + '</span><button type="button" class="text-label-sm text-primary font-semibold" data-cwr="' + id + '">Bawaan</button><button type="button" class="text-label-sm text-on-surface-muted" data-cww="' + id + '" title="Tanpa warna">Putih</button></div>').join('') +
      '<div class="pt-sm border-t border-border flex items-center gap-sm"><div class="w-14 h-14 rounded-md border border-border bg-surface-subtle flex items-center justify-center overflow-hidden shrink-0">' + (logo ? '<img src="' + logo + '" class="max-w-full max-h-full" alt="Logo cover">' : '<span class="text-[10px] text-on-surface-muted text-center">Belum ada logo</span>') + '</div>' +
        '<div class="flex flex-col gap-xs min-w-0"><span class="text-label-sm">Logo cover utama' + (!own && logo ? ' <span class="text-on-surface-muted">(dari kop sekolah)</span>' : '') + '</span><div class="flex flex-wrap gap-xs"><label class="btn-outline btn-sm cursor-pointer"><input type="file" accept="image/*" class="sr-only" data-clogo>' + ic('upload') + 'Unggah logo</label>' + (own ? '<button type="button" class="btn-ghost btn-sm" data-clogodel>Hapus</button>' : '') + '</div><span data-clogo-st class="text-[11px] text-on-surface-muted"></span></div></div>' +
      '<div class="pt-sm border-t border-border grid grid-cols-3 gap-xs"><label class="field field-sm"><span>Semester</span>' + opt('cover_semester', [['', 'Otomatis'], [1, '1'], [2, '2']]) + '</label><label class="field field-sm"><span>Dari bulan</span>' + opt('cover_dari', bln) + '</label><label class="field field-sm"><span>Sampai</span>' + opt('cover_sampai', bln) + '</label></div>' +
      '<p class="text-[11px] text-on-surface-muted">Nama sekolah, kecamatan, kabupaten & provinsi diambil dari <a href="#/pengaturan" class="text-primary font-semibold">Pengaturan › Profil</a>.</p></div>';
  }
  function bindCover() {
    $$('[data-cw]', el).forEach(inp => {
      inp.oninput = () => $$('[data-doc="' + inp.dataset.cw + '"] .cov-in', el).forEach(n => { n.style.background = inp.value; });
      inp.onchange = () => { setProfilCover('cover_warna_' + inp.dataset.cw, inp.value); };
    });
    $$('[data-cwr]', el).forEach(b => b.onclick = () => { setProfilCover('cover_warna_' + b.dataset.cwr, ''); render(); });
    $$('[data-cww]', el).forEach(b => b.onclick = () => { setProfilCover('cover_warna_' + b.dataset.cww, '#FFFFFF'); render(); });
    $$('[data-cp]', el).forEach(sl => sl.onchange = () => { setProfilCover(sl.dataset.cp, sl.value); render(); });
    const lg = $('[data-clogo]', el);
    if (lg) lg.onchange = async () => {
      const f = lg.files[0]; if (!f) return;
      const st = $('[data-clogo-st]', el); st.innerHTML = SPIN + ' Mengunggah…'; lg.disabled = true;
      try {
        const dataUrl = await compressImage(f, 800, 0.92, 'image/png');
        const r = await api('uploadLogo', { name: f.name.replace(/\.\w+$/, '') + '.png', dataUrl });
        if (!r.success) throw new Error(r.message);
        B().logos[r.data.id] = dataUrl; setProfilCover('cover_logo', r.data.id); toast('Logo cover diunggah.'); render();
      } catch (e) { st.textContent = 'Gagal: ' + e.message; lg.disabled = false; }
    };
    const del = $('[data-clogodel]', el); if (del) del.onclick = () => { setProfilCover('cover_logo', ''); render(); };
  }

  function render() {
    if (!S.docs) S.docs = new Set(DOCS.filter(d => d.def).map(d => d.id));
    if (!S.paper) S.paper = profil('kertas', 'A4');
    const t = current(), dana = danaOf(AppState.dana);
    if (!t) {
      el.innerHTML = '<div class="p-md lg:p-lg"><section class="card p-xl flex flex-col items-center text-center gap-sm"><img src="icons/logo.svg" class="w-16 h-16" alt=""><p class="font-semibold">Belum ada data ' + esc(dana.nama) + ' tahun ' + AppState.tahun + ' untuk dicetak</p><a href="#/impor" class="btn-primary btn-sm mt-sm">' + ic('upload') + 'Impor SPTJM & BKU</a></section></div>';
      return;
    }
    const c = docCtx(t), list = trxList(AppState.dana, AppState.tahun).sort((a, b) => a.bulan - b.bulan);
    const used = ['DPA', 'SK_KEPSEK', 'SK_BENDAHARA', 'PROGRAM', 'KODE_ORG', 'REK_TERIMA', 'REK_BELANJA', 'DASAR', 'PENERIMA'].map(j => {
      const r = resolveP(j, t.dana, +t.tahun, +t.bulan);
      return r ? '<div class="flex items-start gap-xs text-label-sm text-status-final-text">' + ic('check', 'w-3.5 h-3.5 mt-0.5', 2.4) + '<span><b>' + JENIS_P[j].label + ':</b> ' + esc(r.nilai1) + (r.nilai2 && JENIS_P[j].t2 ? ' (' + fmtTgl(r.nilai2) + ')' : '') + '</span></div>'
        : '<div class="flex items-start gap-xs text-label-sm text-on-warning-container">' + ic('alert', 'w-3.5 h-3.5 mt-0.5', 2.2) + '<span><b>' + JENIS_P[j].label + '</b> belum diatur untuk ' + BULAN[t.bulan - 1] + '</span></div>';
    }).join('');
    const modalBad = modalTotal(jget(t, 'modal_json', [])) !== num(t.modal);
    if (modalBad) S.docs.delete('modal');
    const sel = DOCS.filter(d => S.docs.has(d.id));
    const docsHtml = sel.map(d => '<div class="paper-shadow mx-auto" style="width:max-content">' + DOC_FN[d.id](c) + '</div>').join('');

    // Laptop: panel kiri & pratinjau punya gulir masing-masing (panel tidak ikut tergulir saat pratinjau digulir)
    el.innerHTML = '<div class="flex flex-col lg:flex-row lg:h-[calc(100vh-64px)] lg:overflow-hidden">' +
      '<aside class="lg:w-[360px] shrink-0 bg-background lg:border-r border-border p-md flex flex-col gap-md lg:overflow-y-auto">' +
        '<div class="card p-md flex flex-col gap-md"><h2 class="card-h">Paket Laporan</h2>' +
          '<label class="field field-sm"><span>Bulan</span><select data-c="id" class="input">' + list.map(x => '<option value="' + x.id + '"' + (x.id === t.id ? ' selected' : '') + '>' + BULAN[x.bulan - 1] + ' ' + x.tahun + (x.status === 'Final' ? '' : ' (Draf)') + '</option>').join('') + '</select></label>' +
          (t.status !== 'Final' ? '<div class="alert-warning">' + ic('alert') + '<span class="flex-1">Data bulan ini masih <b>Draf</b>. <a href="#/impor/edit/' + t.id + '" class="underline font-semibold">Lengkapi</a></span></div>' : '') +
          (modalBad ? '<div class="alert-error">' + ic('xCircle') + '<span class="flex-1">Rekap Belanja Modal (' + fmt(modalTotal(jget(t, 'modal_json', []))) + ') belum sama dengan Belanja Modal SPTJM (' + fmt(t.modal) + '). <a href="#/modal/' + t.id + '" class="underline font-semibold">Lengkapi Rekap Modal</a></span></div>' : '') +
          '<div class="bg-surface-subtle border border-border rounded-md p-sm text-label-sm leading-relaxed"><b>Tanggal TTD:</b> ' + c.hari + ', ' + c.tglF + '<br><b>No. SP2B:</b> <span class="font-mono text-[11px]">' + esc(c.nomorSP2B) + '</span><br><b>No. SPTJM:</b> <span class="font-mono text-[11px]">' + esc(c.nomorSPTJM) + '</span></div>' +
          '<div class="flex flex-col gap-xs"><div class="flex items-center justify-between"><span class="text-label-sm text-on-surface-muted">Dokumen dalam paket (' + sel.length + ')</span><button type="button" class="text-label-sm text-primary font-semibold" data-act="all">' + (sel.length === DOCS.length ? 'Kosongkan' : 'Pilih semua') + '</button></div>' +
            DOCS.map(d => '<label class="flex items-center justify-between gap-sm py-1 ' + (d.id === 'modal' && modalBad ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer') + '"' + (d.id === 'modal' && modalBad ? ' title="Total Rekap Modal belum sama dengan SPTJM"' : '') + '><span class="flex items-center gap-sm min-w-0"><input type="checkbox" data-doc="' + d.id + '"' + (S.docs.has(d.id) ? ' checked' : '') + (d.id === 'modal' && modalBad ? ' disabled' : '') + ' class="w-4 h-4 rounded-sm border-border text-primary focus:ring-primary/30"><span class="text-body-sm truncate">' + d.nama + '</span></span>' +
              (d.land ? '<svg class="w-4 h-3.5 text-primary shrink-0" viewBox="0 0 20 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-label="Lanskap"><rect x="1" y="2" width="18" height="12" rx="1.5"/></svg>' : '<svg class="w-3.5 h-4 text-on-surface-muted shrink-0" viewBox="0 0 16 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-label="Potret"><rect x="2" y="1" width="12" height="18" rx="1.5"/></svg>') + '</label>').join('') + '</div>' +
          '<div class="flex items-center justify-between gap-sm pt-xs border-t border-border"><span class="text-label-sm">Kertas:</span><div class="seg"><button type="button" data-paper="A4" class="' + (S.paper === 'A4' ? 'on' : '') + '">A4</button><button type="button" data-paper="F4" class="' + (S.paper === 'F4' ? 'on' : '') + '">F4</button></div></div>' +
          '<div class="bg-status-final-bg/50 border border-accent-teal/30 rounded-md p-sm flex flex-col gap-xs"><span class="text-label-sm font-semibold text-status-final-text">Sumber Data Periodik</span>' + used + '</div>' +
          '<div class="flex flex-col gap-sm pt-xs"><button type="button" class="btn-primary w-full h-11" data-act="print">' + ic('printer') + 'Cetak Semua</button><button type="button" class="btn-outline w-full" data-act="pdf">' + ic('download', 'w-4 h-4 text-primary') + 'Simpan PDF</button>' +
          '<div class="grid grid-cols-2 gap-sm"><a href="#/modal/' + t.id + '" class="btn-ghost btn-sm w-full">' + ic('receipt') + 'Rekap Modal</a><a href="#/pfk/' + t.id + '" class="btn-ghost btn-sm w-full">' + ic('receipt') + 'Rekap PFK</a><a href="#/kwitansi/' + t.id + '" class="btn-ghost btn-sm w-full col-span-2">' + ic('file') + 'Kwitansi Dinas</a></div><a href="#/impor/edit/' + t.id + '" class="btn-ghost w-full">' + ic('pencil') + 'Ubah data bulan ini</a></div></div>' + coverCard() + '</aside>' +
      '<main class="flex-1 min-w-0 bg-preview-canvas flex flex-col lg:h-full">' +
        '<div class="shrink-0 flex flex-wrap items-center justify-between gap-sm px-md py-sm bg-surface border-b border-border text-label-sm">' +
          '<div class="flex items-center gap-xs"><button type="button" data-zoom="-0.1" class="btn-outline btn-sm w-9 !px-0 text-title-md" aria-label="Perkecil" title="Perkecil (Ctrl + gulir)">−</button>' +
          '<input type="range" id="zoom-range" min="25" max="200" step="5" class="w-28 sm:w-40 accent-primary" aria-label="Zoom">' +
          '<button type="button" data-zoom="0.1" class="btn-outline btn-sm w-9 !px-0 text-title-md" aria-label="Perbesar" title="Perbesar (Ctrl + gulir)">+</button>' +
          '<span id="zoom-val" class="font-semibold tabular-nums w-12 text-center"></span></div>' +
          '<div class="flex items-center gap-xs"><button type="button" data-fit="w" class="btn-ghost btn-sm">Pas lebar</button><button type="button" data-fit="100" class="btn-ghost btn-sm">100%</button>' +
          '<span class="h-4 w-px bg-border mx-xs"></span><span class="font-semibold tabular-nums text-on-surface-muted">' + sel.length + ' dokumen</span></div></div>' +
        '<div id="canvas" class="flex-1 overflow-auto h-[72vh] lg:h-auto overscroll-contain touch-pan-x touch-pan-y">' +
        (sel.length ? '<div class="min-w-full w-max p-md lg:p-xl"><div id="zoomer" class="flex flex-col gap-lg items-center paper-' + S.paper.toLowerCase() + '">' + docsHtml + '</div></div>'
          : '<p class="text-center text-on-surface-muted mt-xl">Pilih minimal satu dokumen.</p>') + '</div>' +
      '</main></div>';

    applyZoom(!S.userZoom);
    $('[data-c="id"]', el).onchange = e => { S.id = e.target.value; history.replaceState(null, '', '#/cetak/' + S.id); render(); };
    $$('[data-doc]', el).forEach(cb => cb.onchange = () => { cb.checked ? S.docs.add(cb.dataset.doc) : S.docs.delete(cb.dataset.doc); render(); });
    bindCover();
    $('[data-act="all"]', el).onclick = () => { S.docs = sel.length === DOCS.length ? new Set() : new Set(DOCS.filter(d => !(d.id === 'modal' && modalBad)).map(d => d.id)); render(); };
    $$('[data-paper]', el).forEach(b => b.onclick = () => { S.paper = b.dataset.paper; render(); });
    $$('[data-zoom]', el).forEach(b => b.onclick = () => setZoom((S.zoom || 1) + +b.dataset.zoom));
    $('#zoom-range', el).oninput = e => setZoom(+e.target.value / 100);
    $$('[data-fit]', el).forEach(b => b.onclick = () => { if (b.dataset.fit === '100') setZoom(1); else { S.userZoom = false; applyZoom(true); } });
    const cv = $('#canvas', el);
    // Ctrl + gulir (laptop) dan cubit dua jari (HP) untuk zoom
    cv.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); setZoom((S.zoom || 1) * (e.deltaY < 0 ? 1.1 : 0.9)); }, { passive: false });
    let pinch = null;
    cv.addEventListener('touchstart', e => { if (e.touches.length === 2) pinch = { d: dist(e.touches), z: S.zoom || 1 }; }, { passive: true });
    cv.addEventListener('touchmove', e => { if (pinch && e.touches.length === 2) { e.preventDefault(); setZoom(pinch.z * dist(e.touches) / pinch.d); } }, { passive: false });
    cv.addEventListener('touchend', () => { pinch = null; });
    const doPrint = (pdf) => {
      if (!sel.length) { toast('Pilih minimal satu dokumen.', 'warning'); return; }
      if (c.missing.length) toast('Perhatian: ' + c.missing.join(', ') + ' belum diatur.', 'warning', 5000);
      if (pdf) toast('Pada jendela cetak, pilih tujuan "Simpan sebagai PDF".', 'info', 5000);
      printDocs(sel.map(d => DOC_FN[d.id](c)).join(''), S.paper);
    };
    $('[data-act="print"]', el).onclick = () => doPrint(false);
    $('[data-act="pdf"]', el).onclick = () => doPrint(true);
  }

  function dist(t) { return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1; }
  function setZoom(z) {
    const cv = $('#canvas', el), old = S.zoom || 1;
    S.userZoom = true; S.zoom = Math.max(0.25, Math.min(2, Math.round(z * 100) / 100));
    // pertahankan titik tengah tampilan saat zoom
    const cx = (cv.scrollLeft + cv.clientWidth / 2) / old, cy = (cv.scrollTop + cv.clientHeight / 2) / old;
    applyZoom();
    cv.scrollLeft = cx * S.zoom - cv.clientWidth / 2; cv.scrollTop = cy * S.zoom - cv.clientHeight / 2;
  }
  function applyZoom(auto) {
    const z = $('#zoomer', el), cv = $('#canvas', el); if (!z) return;
    if (auto || !S.zoom) {
      const wide = DOCS.some(d => S.docs.has(d.id) && d.land) ? (S.paper === 'F4' ? 1250 : 1123) : (S.paper === 'F4' ? 815 : 794);
      const pad = innerWidth >= 1024 ? 64 : 32;
      S.zoom = Math.min(1, Math.max(0.25, (cv.clientWidth - pad) / wide));
    }
    z.style.zoom = S.zoom;
    $('#zoom-val', el).textContent = Math.round(S.zoom * 100) + '%';
    const r = $('#zoom-range', el); if (r) r.value = Math.round(S.zoom * 100);
  }

  return { title: 'Cetak Laporan', filters: true, show(node, p) { el = node; if (p[0]) { const t = trxById(p[0]); if (t) { S.id = t.id; if (t.dana !== AppState.dana) setDana(t.dana); if (+t.tahun !== AppState.tahun) setTahun(+t.tahun); } } render(); } };
})();
registerPage('cetak', CetakPage);
addEventListener('resize', debounce(() => { if (AppState.page === 'cetak') rerender(); }, 300));
