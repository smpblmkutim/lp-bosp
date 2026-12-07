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

  function render() {
    if (!S.docs) S.docs = new Set(DOCS.filter(d => d.def).map(d => d.id));
    if (!S.paper) S.paper = profil('kertas', 'A4');
    const t = current(), dana = danaOf(AppState.dana);
    if (!t) {
      el.innerHTML = '<div class="p-md lg:p-lg"><section class="card p-xl flex flex-col items-center text-center gap-sm"><img src="icons/logo.svg" class="w-16 h-16" alt=""><p class="font-semibold">Belum ada data ' + esc(dana.nama) + ' tahun ' + AppState.tahun + ' untuk dicetak</p><a href="#/impor" class="btn-primary btn-sm mt-sm">' + ic('upload') + 'Impor SPTJM</a></section></div>';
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

    el.innerHTML = '<div class="flex flex-col lg:flex-row lg:items-stretch min-h-[calc(100vh-64px)]">' +
      '<aside class="lg:w-[360px] shrink-0 bg-background lg:border-r border-border p-md flex flex-col gap-md">' +
        '<div class="card p-md flex flex-col gap-md"><h2 class="card-h">Paket Laporan</h2>' +
          '<label class="field field-sm"><span>Bulan</span><select data-c="id" class="input">' + list.map(x => '<option value="' + x.id + '"' + (x.id === t.id ? ' selected' : '') + '>' + BULAN[x.bulan - 1] + ' ' + x.tahun + (x.status === 'Final' ? '' : ' (Draf)') + '</option>').join('') + '</select></label>' +
          (t.status !== 'Final' ? '<div class="alert-warning">' + ic('alert') + '<span class="flex-1">Data bulan ini masih <b>Draf</b>. <a href="#/impor/edit/' + t.id + '" class="underline font-semibold">Lengkapi</a></span></div>' : '') +
          (modalBad ? '<div class="alert-error">' + ic('xCircle') + '<span class="flex-1">Rekap Belanja Modal (' + fmt(modalTotal(jget(t, 'modal_json', []))) + ') belum sama dengan Belanja Modal SPTJM (' + fmt(t.modal) + '). <a href="#/rincian/' + t.id + '" class="underline font-semibold">Lengkapi rincian</a></span></div>' : '') +
          '<div class="bg-surface-subtle border border-border rounded-md p-sm text-label-sm leading-relaxed"><b>Tanggal TTD:</b> ' + c.hari + ', ' + c.tglF + '<br><b>No. SP2B:</b> <span class="font-mono text-[11px]">' + esc(c.nomorSP2B) + '</span><br><b>No. SPTJM:</b> <span class="font-mono text-[11px]">' + esc(c.nomorSPTJM) + '</span></div>' +
          '<div class="flex flex-col gap-xs"><div class="flex items-center justify-between"><span class="text-label-sm text-on-surface-muted">Dokumen dalam paket (' + sel.length + ')</span><button type="button" class="text-label-sm text-primary font-semibold" data-act="all">' + (sel.length === DOCS.length ? 'Kosongkan' : 'Pilih semua') + '</button></div>' +
            DOCS.map(d => '<label class="flex items-center justify-between gap-sm py-1 ' + (d.id === 'modal' && modalBad ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer') + '"' + (d.id === 'modal' && modalBad ? ' title="Total Rekap Modal belum sama dengan SPTJM"' : '') + '><span class="flex items-center gap-sm min-w-0"><input type="checkbox" data-doc="' + d.id + '"' + (S.docs.has(d.id) ? ' checked' : '') + (d.id === 'modal' && modalBad ? ' disabled' : '') + ' class="w-4 h-4 rounded-sm border-border text-primary focus:ring-primary/30"><span class="text-body-sm truncate">' + d.nama + '</span></span>' +
              (d.land ? '<svg class="w-4 h-3.5 text-primary shrink-0" viewBox="0 0 20 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-label="Lanskap"><rect x="1" y="2" width="18" height="12" rx="1.5"/></svg>' : '<svg class="w-3.5 h-4 text-on-surface-muted shrink-0" viewBox="0 0 16 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-label="Potret"><rect x="2" y="1" width="12" height="18" rx="1.5"/></svg>') + '</label>').join('') + '</div>' +
          '<div class="flex items-center justify-between gap-sm pt-xs border-t border-border"><span class="text-label-sm">Kertas:</span><div class="seg"><button type="button" data-paper="A4" class="' + (S.paper === 'A4' ? 'on' : '') + '">A4</button><button type="button" data-paper="F4" class="' + (S.paper === 'F4' ? 'on' : '') + '">F4</button></div></div>' +
          '<div class="bg-status-final-bg/50 border border-accent-teal/30 rounded-md p-sm flex flex-col gap-xs"><span class="text-label-sm font-semibold text-status-final-text">Sumber Data Periodik</span>' + used + '</div>' +
          '<div class="flex flex-col gap-sm pt-xs"><button type="button" class="btn-primary w-full h-11" data-act="print">' + ic('printer') + 'Cetak Semua</button><button type="button" class="btn-outline w-full" data-act="pdf">' + ic('download', 'w-4 h-4 text-primary') + 'Simpan PDF</button>' +
          '<a href="#/rincian/' + t.id + '" class="btn-ghost w-full">' + ic('receipt') + 'Modal &amp; Pajak (BKU)</a><a href="#/impor/edit/' + t.id + '" class="btn-ghost w-full">' + ic('pencil') + 'Ubah data bulan ini</a></div></div></aside>' +
      '<main class="flex-1 min-w-0 bg-preview-canvas p-md lg:p-xl relative overflow-hidden">' +
        (sel.length ? '<div id="canvas" class="flex flex-col gap-lg items-center overflow-x-auto pb-16 paper-' + S.paper.toLowerCase() + '"><div id="zoomer" class="flex flex-col gap-lg">' + docsHtml + '</div></div>'
          : '<p class="text-center text-on-surface-muted mt-xl">Pilih minimal satu dokumen.</p>') +
        '<div class="sticky bottom-20 lg:bottom-md mx-auto w-max bg-surface border border-border rounded-full px-md py-1.5 paper-shadow flex items-center gap-md text-label-sm z-10">' +
          '<button type="button" data-zoom="-0.1" class="w-7 h-7 rounded-full hover:bg-surface-subtle font-bold" aria-label="Perkecil">−</button><span id="zoom-val" class="font-semibold tabular-nums w-10 text-center"></span><button type="button" data-zoom="0.1" class="w-7 h-7 rounded-full hover:bg-surface-subtle font-bold" aria-label="Perbesar">+</button>' +
          '<span class="h-4 w-px bg-border"></span><span class="font-semibold tabular-nums text-on-surface-muted">' + sel.length + ' dokumen</span></div>' +
      '</main></div>';

    applyZoom(!S.userZoom);
    $('[data-c="id"]', el).onchange = e => { S.id = e.target.value; history.replaceState(null, '', '#/cetak/' + S.id); render(); };
    $$('[data-doc]', el).forEach(cb => cb.onchange = () => { cb.checked ? S.docs.add(cb.dataset.doc) : S.docs.delete(cb.dataset.doc); render(); });
    $('[data-act="all"]', el).onclick = () => { S.docs = sel.length === DOCS.length ? new Set() : new Set(DOCS.filter(d => !(d.id === 'modal' && modalBad)).map(d => d.id)); render(); };
    $$('[data-paper]', el).forEach(b => b.onclick = () => { S.paper = b.dataset.paper; render(); });
    $$('[data-zoom]', el).forEach(b => b.onclick = () => { S.userZoom = true; S.zoom = Math.max(0.3, Math.min(1.5, (S.zoom || 1) + +b.dataset.zoom)); applyZoom(); });
    const doPrint = (pdf) => {
      if (!sel.length) { toast('Pilih minimal satu dokumen.', 'warning'); return; }
      if (c.missing.length) toast('Perhatian: ' + c.missing.join(', ') + ' belum diatur.', 'warning', 5000);
      if (pdf) toast('Pada jendela cetak, pilih tujuan "Simpan sebagai PDF".', 'info', 5000);
      printDocs(sel.map(d => DOC_FN[d.id](c)).join(''), S.paper);
    };
    $('[data-act="print"]', el).onclick = () => doPrint(false);
    $('[data-act="pdf"]', el).onclick = () => doPrint(true);
  }

  function applyZoom(auto) {
    const z = $('#zoomer', el), cv = $('#canvas', el); if (!z) return;
    if (auto || !S.zoom) {
      const wide = DOCS.some(d => S.docs.has(d.id) && d.land) ? (S.paper === 'F4' ? 1250 : 1123) : (S.paper === 'F4' ? 815 : 794);
      S.zoom = Math.min(1, Math.max(0.3, (cv.clientWidth - 8) / wide));
    }
    z.style.zoom = S.zoom;
    $('#zoom-val', el).textContent = Math.round(S.zoom * 100) + '%';
  }

  return { title: 'Cetak Laporan', filters: true, show(node, p) { el = node; if (p[0]) { const t = trxById(p[0]); if (t) { S.id = t.id; if (t.dana !== AppState.dana) setDana(t.dana); if (+t.tahun !== AppState.tahun) setTahun(+t.tahun); } } render(); } };
})();
registerPage('cetak', CetakPage);
addEventListener('resize', debounce(() => { if (AppState.page === 'cetak') rerender(); }, 300));
