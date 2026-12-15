/* ============================================================================
   Kwitansi Dinas — satu kwitansi per baris belanja di BKU (rekening 5.x)
   Data otomatis dari BKU: No. BKU, tanggal, kode rekening, uraian, jumlah, terbilang.
   Diisi manual: penerima (dan bila perlu tanggal bayar / tanggal pesanan SIPLah).
   Rute: #/kwitansi · #/kwitansi/ID
   ========================================================================== */
const KwitansiPage = (() => {
  let el, T = null, curId = '', dirty = false, bkuChanged = false, dokChanged = false, sel = new Set(), per = 2, lmode = 'same', tools = (Store.get('kwTools', 1) !== 0), selFor = '';

  function pickTrx(id) {
    let t = id && trxById(id);
    if (!t) { const l = trxList(AppState.dana, AppState.tahun).sort((a, b) => b.bulan - a.bulan); t = l[0] || null; }
    curId = t ? t.id : '';
    T = t ? Object.assign({}, t, { kw_json: JSON.parse(JSON.stringify(jget(t, 'kw_json', []))), modal_json: JSON.parse(JSON.stringify(jget(t, 'modal_json', []))), pfk_json: JSON.parse(JSON.stringify(jget(t, 'pfk_json', []))), bku_json: jget(t, 'bku_json', null), dok_json: JSON.parse(JSON.stringify(jget(t, 'dok_json', {}))) }) : null;
    dirty = false; bkuChanged = false; dokChanged = false;
    // penerima kosong → wakil penyedia dari SP/BAST yang sudah diunggah
    if (T) T.kw_json.forEach(k => { const w = wakilDok((T.dok_json || {})[k.bukti]); if (w && !k.penerima) { k.penerima = w; dirty = true; } });
    const n = T ? T.kw_json.length : 0; if (selFor !== curId + ':' + n) { sel = new Set(Array.from({ length: n }, (_, i) => i)); selFor = curId + ':' + n; }
  }
  function namaPenerima() {
    const s = new Set(); (B().trx || []).forEach(t => jget(t, 'kw_json', []).forEach(k => { if (k.penerima) s.add(k.penerima); }));
    return Array.from(s).sort();
  }
  function row(k, i) {
    const urAuto = !k.uraian, sip = kwSiplah(k, T);
    return '<tr class="border-t border-border align-top" data-i="' + i + '">' +
      '<td class="td !px-sm"><div class="flex flex-col items-center gap-sm"><input type="checkbox" data-pick' + (sel.has(i) ? ' checked' : '') + ' class="w-4 h-4 rounded-sm border-border text-primary" aria-label="Pilih untuk dicetak">' +
        '<input data-k="no" value="' + esc(k.no || '') + '" placeholder="' + kwNo(T, i) + '" title="No. urut kwitansi" class="input h-9 w-12 !px-1 text-center text-body-sm"></div></td>' +
      '<td class="td !px-sm"><div class="text-[11px] text-on-surface-muted mb-0.5">Diterima</div><input type="date" data-k="tgl_bayar" value="' + esc(k.tgl_bayar || '') + '" class="input h-9 w-full !px-1.5 text-body-sm">' +
        '<label class="flex items-center gap-1 mt-1.5 text-[11px] text-on-surface-muted cursor-pointer"><input type="checkbox" data-same' + (k.tgl_lunas ? '' : ' checked') + ' class="w-3.5 h-3.5 rounded-sm border-border text-primary">Lunas = tgl diterima</label>' +
        (k.tgl_lunas ? '<div class="text-[11px] text-on-surface-muted mt-1 mb-0.5">Lunas dibayar</div><input type="date" data-k="tgl_lunas" value="' + esc(k.tgl_lunas) + '" class="input h-9 w-full !px-1.5 text-body-sm">' : '') +
        '<div class="text-[11px] text-on-surface-muted mt-1">BKU: ' + fmtTgl(k.tgl_bku) + '</div></td>' +
      '<td class="td !px-sm text-body-sm"><div class="font-bold">' + esc(k.bukti || '-') + '</div><div class="text-[12px] break-all leading-tight mt-0.5">' + esc(k.rek) + '</div><div class="mt-1"><span class="' + (sip ? 'pill-final' : 'pill-belum') + '">' + (sip ? 'SIPLah' : 'Non-SIPLah') + '</span></div>' + (k.rinci ? '<div class="text-[11px] text-on-surface-muted mt-1">' + k.rinci.length + ' baris BKU digabung</div>' : '') + '</td>' +
      '<td class="td !px-sm"><textarea data-k="uraian" rows="3" class="input h-auto py-1 text-body-sm leading-snug">' + esc(kwUraian(k, T)) + '</textarea>' +
        '<div class="flex flex-wrap items-center gap-x-sm gap-y-1 mt-1 text-[11px] text-on-surface-muted">' + (urAuto ? '<span>Uraian otomatis</span>' : '<button type="button" data-auto class="text-primary font-semibold hover:underline">↺ Kembalikan uraian otomatis</button>') +
        (sip ? '<label class="inline-flex items-center gap-1">Tgl pesanan <input type="date" data-k="tgl_pesanan" value="' + esc(kwTglPesanan(k, T)) + '" class="h-7 rounded border border-border px-1 text-[11px]"></label>' +
          '<label class="inline-flex items-center gap-1">No. pesanan <input data-k="po" value="' + esc(k.po || '') + '" placeholder="' + esc(kwPo(Object.assign({}, k, { po: '' }), T) || 'PO…') + '" class="h-7 w-36 rounded border border-border px-1 font-mono text-[11px]"></label>' : '') +
        '</div><div class="text-[11px] text-on-surface-muted truncate mt-0.5" title="' + esc(k.uraian_bku || '') + '">BKU: ' + esc(k.uraian_bku || '-') + '</div>' + (k.bukti ? dokChips(T, k.bukti) : '') + '</td>' +
      '<td class="td !px-sm"><div class="text-right font-bold tabular-nums text-body-md">' + fmt(k.jumlah) + '</div><div class="text-right text-[11px] text-on-surface-muted leading-tight mt-0.5 mb-sm">' + terbilangRp(k.jumlah) + '</div>' +
        '<div class="text-[11px] text-on-surface-muted mb-0.5">Penerima</div><input data-k="penerima" list="kw-penerima" value="' + esc(k.penerima || '') + '" placeholder="Nama penerima" class="input h-9 w-full text-body-sm' + (k.penerima ? '' : ' border-amber') + '"></td>' +
      '<td class="td !px-1"><div class="flex flex-col items-center"><button type="button" class="icon-btn" data-prev title="Pratinjau kwitansi ini">' + ic('eye') + '</button><button type="button" class="icon-btn" data-one title="Cetak kwitansi ini saja">' + ic('printer') + '</button><button type="button" class="icon-btn hover:!text-coral-red" data-del title="Hapus">' + ic('trash') + '</button></div></td></tr>';
  }

  function render() {
    if (!T || T.id !== curId || !trxById(curId)) pickTrx(curId);
    const list = trxList(AppState.dana, AppState.tahun).sort((a, b) => a.bulan - b.bulan);
    if (!T) { el.innerHTML = '<div class="p-md lg:p-lg"><section class="card p-xl flex flex-col items-center text-center gap-sm"><img src="icons/logo.svg" class="w-16 h-16" alt=""><p class="font-semibold">Belum ada data bulanan ' + esc(danaOf(AppState.dana).nama) + ' ' + AppState.tahun + '</p><a href="#/impor" class="btn-primary btn-sm mt-sm">' + ic('upload') + 'Impor SPTJM & BKU</a></section></div>'; return; }
    const K = T.kw_json, tot = K.reduce((a, k) => a + num(k.jumlah), 0), kosong = K.filter(k => !k.penerima).length;
    const b = T.bku_json, belanjaBku = b && b.S ? num(b.S.keluar) : null;
    el.innerHTML = '<div class="p-md lg:p-lg flex flex-col gap-md lg:gap-lg pb-24">' +
      '<datalist id="kw-penerima">' + namaPenerima().map(n => '<option value="' + esc(n) + '">').join('') + '</datalist>' +
      '<section class="card p-md flex flex-wrap items-end justify-between gap-md"><label class="field field-sm min-w-[200px]"><span>Bulan</span><select data-bulan class="input">' + list.map(x => '<option value="' + x.id + '"' + (x.id === T.id ? ' selected' : '') + '>' + BULAN[x.bulan - 1] + ' ' + x.tahun + '</option>').join('') + '</select></label>' +
        '<div class="flex flex-wrap gap-sm"><div class="px-md py-sm rounded-md border border-border bg-surface-subtle"><div class="text-label-sm text-on-surface-muted">Jumlah kwitansi</div><div class="font-bold tabular-nums">' + K.length + '</div></div>' +
        '<div class="px-md py-sm rounded-md border ' + (belanjaBku === null || tot === belanjaBku ? 'border-border bg-surface-subtle' : 'border-coral-red bg-error-container text-on-error-container') + '"><div class="text-label-sm text-on-surface-muted">Total kwitansi' + (belanjaBku !== null ? ' / belanja BKU' : '') + '</div><div class="font-bold tabular-nums">' + fmt(tot) + (belanjaBku !== null ? ' / ' + fmt(belanjaBku) + (tot === belanjaBku ? ' ✓' : ' ✗') : '') + '</div></div>' +
        '<div class="px-md py-sm rounded-md border ' + (kosong ? 'border-amber bg-warning-container text-on-warning-container' : 'border-accent-teal/40 bg-status-final-bg text-status-final-text') + '"><div class="text-label-sm">Penerima belum diisi</div><div class="font-bold tabular-nums">' + kosong + '</div></div></div></section>' +
      '<section class="card p-md flex flex-col gap-md"><div class="flex items-center justify-between gap-sm"><h2 class="font-headline text-title-md">Alat Kwitansi</h2><button type="button" class="btn-ghost btn-sm" data-tools>' + (tools ? 'Sembunyikan ▲' : 'Tampilkan ▼') + '</button></div>' +
      (tools ? '<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-md">' +
      '<div class="flex flex-col gap-sm"><span class="text-label-lg">Buku Kas Umum (BKU)</span>' +
        (b ? '<div class="alert-info">' + ic('checkCircle') + '<span>Satu kwitansi per No. BKU.</span></div><p class="text-label-sm text-on-surface-muted">Sumber: ' + esc(b.nama || 'BKU') + '</p>' : '<div class="alert-warning">' + ic('alert') + '<span>Belum ada BKU untuk bulan ini.</span></div>') +
        '<a href="#/impor/edit/' + T.id + '" class="btn-outline btn-sm">' + ic('upload') + (b ? 'Ganti BKU' : 'Unggah BKU') + ' di Impor SPTJM & BKU</a>' +
        '</div><div class="flex flex-col gap-sm md:pl-md md:border-l border-border"><span class="text-label-lg">Dokumen SIPLah</span><span class="text-label-sm text-on-surface-muted">SP/PO, BAST & Invoice, boleh banyak file sekaligus.</span>' +
          '<label class="btn-outline btn-sm cursor-pointer"><input type="file" accept="application/pdf" multiple class="sr-only" data-dokall>' + ic('upload') + 'Unggah SP / BAST / Invoice</label>' +
          '<span class="text-label-sm text-on-surface-muted">' + Object.keys(T.dok_json || {}).length + ' belanja sudah berdokumen</span></div>' +
        '<div class="flex flex-col gap-sm xl:pl-md xl:border-l border-border"><span class="text-label-lg">Isi penerima sekaligus</span><input id="kw-bulk" list="kw-penerima" class="input h-9 text-body-sm" placeholder="Nama penerima"><button type="button" class="btn-outline btn-sm" data-bulk>Isi untuk yang masih kosong</button></div>' +
        '<div class="flex flex-col gap-sm md:pl-md md:border-l border-border"><span class="text-label-lg">Atur tanggal <span class="text-label-sm text-on-surface-muted font-normal">(kwitansi terpilih)</span></span>' +
          '<label class="field field-sm"><span>Tanggal diterima</span><div class="flex gap-xs"><input type="date" id="kw-tgl-t" class="input h-9 text-body-sm flex-1"><button type="button" class="btn-outline btn-sm" data-tgl-t>Terapkan</button></div></label>' +
          '<div class="field field-sm"><span>Setuju dan lunas dibayar tanggal</span><div class="seg w-full mb-xs"><button type="button" data-lmode="same" class="flex-1' + (lmode === 'same' ? ' on' : '') + '">Sama dengan diterima</button><button type="button" data-lmode="beda" class="flex-1' + (lmode === 'beda' ? ' on' : '') + '">Tanggal lain</button></div>' +
          '<div class="flex gap-xs" data-lbeda' + (lmode === 'beda' ? '' : ' style="display:none"') + '><input type="date" id="kw-tgl-l" class="input h-9 text-body-sm flex-1"><button type="button" class="btn-outline btn-sm" data-tgl-l>Terapkan</button></div>' +
          '<button type="button" class="btn-outline btn-sm" data-tgl-same' + (lmode === 'beda' ? ' style="display:none"' : '') + '>Samakan dengan tanggal diterima</button></div></div></div>' : '') + '</section>' +
      '<section class="card overflow-hidden"><div class="p-md border-b border-border flex flex-wrap items-center justify-between gap-sm"><h2 class="font-headline text-title-md">Data Kwitansi ' + BULAN[T.bulan - 1] + ' ' + T.tahun + '</h2>' +
        '<div class="flex flex-wrap items-center gap-sm"><span class="text-label-sm text-on-surface-muted">Per lembar:</span><div class="seg"><button type="button" data-per="1" class="' + (per === 1 ? 'on' : '') + '">1</button><button type="button" data-per="2" class="' + (per === 2 ? 'on' : '') + '">2</button></div>' +
        '<button type="button" class="btn-outline btn-sm" data-add>' + ic('plus') + 'Tambah</button><button type="button" class="btn-outline btn-sm" data-preview>' + ic('eye') + 'Pratinjau</button>' +
        '<button type="button" class="btn-outline btn-sm" data-pall>' + ic('printer') + 'Cetak semua (' + K.length + ')</button><button type="button" class="btn-primary btn-sm" data-psel>' + ic('printer') + 'Cetak terpilih (<span data-nsel>' + sel.size + '</span>)</button></div></div>' +
        (K.length ? '<div class="scroll-x"><table class="w-full min-w-[900px] table-fixed text-left"><colgroup><col style="width:64px"><col style="width:158px"><col style="width:150px"><col><col style="width:220px"><col style="width:48px"></colgroup><thead><tr><th class="th !px-sm text-center"><input type="checkbox" data-pickall' + (sel.size === K.length ? ' checked' : '') + ' class="w-4 h-4 rounded-sm border-border text-primary" aria-label="Pilih semua" title="Pilih semua"></th><th class="th !px-sm">Tanggal</th><th class="th !px-sm">No. BKU / Rekening</th><th class="th !px-sm">Uraian</th><th class="th !px-sm text-right">Jumlah &amp; Penerima</th><th class="th !px-1"></th></tr></thead><tbody>' +
          K.map(row).join('') + '</tbody><tfoot><tr class="bg-background border-t border-border font-bold text-body-sm"><td colspan="4" class="td px-md">Jumlah</td><td class="td !px-sm text-right tabular-nums">' + fmt(tot) + '</td><td></td></tr></tfoot></table></div>'
          : '<p class="p-md text-body-sm text-on-surface-muted">Belum ada kwitansi. Unggah BKU bulan ini di menu Impor SPTJM & BKU, atau tambah manual.</p>') + '</section></div>' +
      '<div class="sticky-bar"><span class="mr-auto text-label-sm text-on-surface-muted" data-dirty>' + stateText() + '</span><button type="button" class="btn-outline" data-preview>' + ic('eye') + 'Pratinjau & Cetak</button><button type="button" class="btn-primary px-lg" data-save>Simpan</button></div>';
    bind();
    if (dirty && !AS.pending()) AS.schedule();
  }
  let ver = 0, lastState = '';
  const stateText = () => lastState === 'saving' ? 'Menyimpan otomatis…' : lastState === 'error' ? 'Gagal menyimpan otomatis — klik Simpan' : lastState === 'saved' ? 'Tersimpan otomatis ' + new Date().toTimeString().slice(0, 5) : (dirty ? 'Menunggu simpan otomatis…' : 'Tersimpan');
  const AS = registerAutoSaver(autoSaver(silent => save(silent), st => { lastState = st; const d = el && $('[data-dirty]', el); if (d) { d.textContent = stateText(); d.classList.toggle('text-coral-red', st === 'error'); } }, 'kwitansi'));
  function markDirty() { dirty = true; ver++; lastState = ''; const d = $('[data-dirty]', el); if (d) d.textContent = 'Menunggu simpan otomatis…'; AS.schedule(); }

  function bind() {
    $('[data-bulan]', el).onchange = async e => {
      if (AS.pending()) await AS.flush();
      curId = e.target.value; T = null; history.replaceState(null, '', '#/kwitansi/' + curId); render();
    };
    $$('tr[data-i]', el).forEach(tr => {
      const i = +tr.dataset.i, k = T.kw_json[i];
      $$('[data-k]', tr).forEach(inp => inp.addEventListener('input', () => {
        k[inp.dataset.k] = inp.value; k.manual = k.manual || !k.key; markDirty();
        if (inp.dataset.k === 'penerima') inp.classList.toggle('border-amber', !inp.value);
        if (inp.dataset.k === 'tgl_lunas' && !inp.value) { k.tgl_lunas = ''; render(); }
        if ((inp.dataset.k === 'po' || inp.dataset.k === 'tgl_pesanan') && !k.uraian) $('textarea[data-k="uraian"]', tr).value = kwUraian(k, T);
      }));
      const auto = $('[data-auto]', tr); if (auto) auto.onclick = () => { k.uraian = ''; markDirty(); render(); };
      $('[data-pick]', tr).onchange = e => { e.target.checked ? sel.add(i) : sel.delete(i); const n = $('[data-nsel]', el); if (n) n.textContent = sel.size; };
      $('[data-same]', tr).onchange = e => { k.tgl_lunas = e.target.checked ? '' : (k.tgl_bayar || k.tgl_bku || T.tgl_ttd || ''); markDirty(); render(); };
      $('[data-prev]', tr).onclick = () => preview({ scope: 'one', one: i });
      $('[data-one]', tr).onclick = () => doPrint([k], 1);
      $('[data-del]', tr).onclick = () => { T.kw_json.splice(i, 1); sel = new Set(T.kw_json.map((_, j) => j)); markDirty(); render(); };
    });
    const all = $('[data-pickall]', el); if (all) all.onchange = () => { sel = all.checked ? new Set(T.kw_json.map((_, j) => j)) : new Set(); render(); };
    $$('[data-per]', el).forEach(b => b.onclick = () => { per = +b.dataset.per; render(); });
    $('[data-add]', el).onclick = () => { T.kw_json.push({ key: 'K' + Date.now(), manual: true, bukti: '', rek: '', tgl_bku: '', tgl_bayar: T.tgl_ttd || '', uraian_bku: '', nama: '', detail: '', jumlah: 0, siplah: false, penerima: '', uraian: 'Belanja ', po: '', tgl_pesanan: '', no: '' }); sel.add(T.kw_json.length - 1); markDirty(); render(); editManual(T.kw_json.length - 1); };
    $$('[data-preview]', el).forEach(b => b.onclick = () => preview({ scope: sel.size && sel.size < T.kw_json.length ? 'sel' : 'all' }));
    const pa = $('[data-pall]', el); if (pa) pa.onclick = () => doPrint(T.kw_json, per);
    const ps = $('[data-psel]', el); if (ps) ps.onclick = () => doPrint(T.kw_json.filter((_, i) => sel.has(i)), per);
    if (tools) {   // alat kwitansi (bisa disembunyikan)
    $('[data-bulk]', el).onclick = () => { const v = $('#kw-bulk', el).value.trim(); if (!v) return toast('Tulis nama penerima dulu.', 'warning'); let n = 0; T.kw_json.forEach(k => { if (!k.penerima) { k.penerima = v; n++; } }); markDirty(); render(); toast(n + ' kwitansi diisi penerima "' + v + '".', 'info'); };
    // tanggal massal (kwitansi terpilih)
    const target = () => { const l = T.kw_json.filter((_, i) => sel.has(i)); if (!l.length) toast('Pilih minimal satu kwitansi.', 'warning'); return l; };
    $('[data-tgl-t]', el).onclick = () => { const v = $('#kw-tgl-t', el).value; if (!v) return toast('Pilih tanggal diterima dulu.', 'warning'); const l = target(); l.forEach(k => { k.tgl_bayar = v; }); if (l.length) { markDirty(); render(); toast('Tanggal diterima ' + l.length + ' kwitansi diubah ke ' + fmtTgl(v) + '.', 'info'); } };
    $$('[data-lmode]', el).forEach(b => b.onclick = () => { $$('[data-lmode]', el).forEach(x => x.classList.toggle('on', x === b)); lmode = b.dataset.lmode; const beda = lmode === 'beda'; $('[data-lbeda]', el).style.display = beda ? '' : 'none'; $('[data-tgl-same]', el).style.display = beda ? 'none' : ''; });
    $('[data-tgl-l]', el).onclick = () => { const v = $('#kw-tgl-l', el).value; if (!v) return toast('Pilih tanggal lunas dulu.', 'warning'); const l = target(); l.forEach(k => { k.tgl_lunas = v; }); if (l.length) { markDirty(); render(); toast('Tanggal lunas ' + l.length + ' kwitansi diubah ke ' + fmtTgl(v) + '.', 'info'); } };
    $('[data-tgl-same]', el).onclick = () => { const l = target(); l.forEach(k => { k.tgl_lunas = ''; }); if (l.length) { markDirty(); render(); toast('Tanggal lunas ' + l.length + ' kwitansi disamakan dengan tanggal diterima.', 'info'); } };
    }
    $('[data-save]', el).onclick = e => busy(e.currentTarget, 'Menyimpan…', async () => { await AS.flush(); await save(false); });
    $('[data-tools]', el).onclick = () => { tools = !tools; Store.set('kwTools', tools ? 1 : 0); render(); };
    const dokDone = () => { dokChanged = true; markDirty(); render(); };
    bindDokChips(el, T, dokDone);
    const da = $('[data-dokall]', el); if (da) da.onchange = async () => { if (!da.files.length) return; const n = await unggahDokSiplah(T, da.files); if (n) dokDone(); };
  }
  function ctx() { return docCtx(Object.assign({}, trxById(T.id), { kw_json: T.kw_json })); }
  function doPrint(items, perPage, lamp = true) {
    if (!items.length) return toast('Pilih minimal satu kwitansi.', 'warning');
    const kosong = items.filter(k => !k.penerima).length;
    if (kosong) toast(kosong + ' kwitansi belum ada nama penerimanya.', 'warning', 4500);
    printDocs(kwitansiPages(ctx(), items, perPage, { lampiran: lamp }), profil('kertas', 'A4'));
  }

  /** Jendela pratinjau: semua / terpilih / satu kwitansi, 1–2 per lembar, zoom, lalu cetak. */
  function preview(o) {
    const K = T.kw_json; if (!K.length) return toast('Belum ada kwitansi.', 'warning');
    const P = { scope: o.scope || 'all', one: o.one != null ? o.one : (Array.from(sel)[0] || 0), per: o.scope === 'one' ? 1 : per, zoom: 0, lamp: true };
    const paper = profil('kertas', 'A4');
    const wrap = document.createElement('div');
    wrap.className = 'fixed inset-0 z-50 bg-on-surface/50 flex items-stretch justify-center p-0 sm:p-md modal-in';
    wrap.innerHTML = '<div class="bg-surface w-full max-w-6xl sm:rounded-lg shadow-xl flex flex-col overflow-hidden">' +
      '<div class="p-sm sm:p-md border-b border-border flex flex-wrap items-center gap-sm"><h3 class="font-headline text-title-md mr-auto">Pratinjau Kwitansi</h3>' +
        '<div class="seg"><button type="button" data-sc="all">Semua (' + K.length + ')</button><button type="button" data-sc="sel">Terpilih (' + sel.size + ')</button><button type="button" data-sc="one">Satu</button></div>' +
        '<select data-onesel class="input h-9 w-auto max-w-[220px] text-body-sm">' + K.map((k, i) => '<option value="' + i + '">' + (k.no || kwNo(T, i)) + '. ' + esc(k.bukti || '-') + ' · ' + fmt(k.jumlah) + (k.penerima ? ' · ' + esc(k.penerima) : '') + '</option>').join('') + '</select>' +
        '<span class="text-label-sm text-on-surface-muted">Per lembar</span><div class="seg"><button type="button" data-pp="1">1</button><button type="button" data-pp="2">2</button></div>' +
        '<label class="inline-flex items-center gap-1 text-label-sm cursor-pointer"><input type="checkbox" data-lamp checked class="w-4 h-4 rounded-sm border-border text-primary">Lampiran rincian</label>' +
        '<div class="flex items-center gap-xs"><button type="button" data-z="-0.1" class="btn-outline btn-sm w-9 !px-0" aria-label="Perkecil">−</button><span data-zv class="w-12 text-center text-label-sm font-semibold tabular-nums"></span><button type="button" data-z="0.1" class="btn-outline btn-sm w-9 !px-0" aria-label="Perbesar">+</button></div>' +
        '<button type="button" class="btn-primary btn-sm" data-go>' + ic('printer') + '<span data-gol>Cetak</span></button><button type="button" class="icon-btn" data-x aria-label="Tutup">' + ic('x') + '</button></div>' +
      '<div data-cv class="doc-canvas flex-1 overflow-auto"><div class="min-w-full w-max p-md lg:p-lg"><div data-zm class="flex flex-col gap-lg items-center paper-' + paper.toLowerCase() + '"></div></div></div>' +
      '<div class="px-md py-xs border-t border-border text-label-sm text-on-surface-muted" data-info></div></div>';
    $('#modal-root').appendChild(wrap);
    const items = () => P.scope === 'one' ? [K[P.one]] : P.scope === 'sel' ? K.filter((_, i) => sel.has(i)) : K;
    const draw = () => {
      $$('[data-sc]', wrap).forEach(b => b.classList.toggle('on', b.dataset.sc === P.scope));
      $$('[data-pp]', wrap).forEach(b => b.classList.toggle('on', +b.dataset.pp === P.per));
      const os = $('[data-onesel]', wrap); os.style.display = P.scope === 'one' ? '' : 'none'; os.value = P.one;
      const l = items(), zm = $('[data-zm]', wrap), cv = $('[data-cv]', wrap);
      zm.innerHTML = l.length ? kwitansiPages(ctx(), l, P.per, { lampiran: P.lamp }).replace(/class="doc kw-doc/g, 'class="doc paper-shadow kw-doc') : '<p class="p-xl text-body-md text-on-surface-muted">Belum ada kwitansi terpilih. Centang kwitansi di tabel, atau pilih Semua / Satu.</p>';
      if (!P.zoom) P.zoom = Math.min(1, Math.max(0.3, (cv.clientWidth - 48) / (paper === 'F4' ? 813 : 794)));
      zm.style.zoom = P.zoom; $('[data-zv]', wrap).textContent = Math.round(P.zoom * 100) + '%';
      const nl = P.lamp ? l.filter(k => kwPerluLampiran(k, T)).length : 0, lembar = Math.ceil(l.length / P.per) + nl, kosong = l.filter(k => !k.penerima).length;
      $('[data-gol]', wrap).textContent = 'Cetak ' + l.length + ' kwitansi';
      $('[data-go]', wrap).disabled = !l.length;
      $('[data-info]', wrap).innerHTML = l.length + ' kwitansi' + (nl ? ' + ' + nl + ' lampiran' : '') + ' · ' + lembar + ' lembar ' + paper + (kosong ? ' · <span class="text-coral-red font-semibold">' + kosong + ' belum ada penerima</span>' : '');
    };
    const close = () => { wrap.remove(); removeEventListener('keydown', esc_); };
    const esc_ = e => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', esc_);
    $$('[data-sc]', wrap).forEach(b => b.onclick = () => { P.scope = b.dataset.sc; P.per = P.scope === 'one' ? 1 : per; draw(); });
    $('[data-onesel]', wrap).onchange = e => { P.one = +e.target.value; draw(); };
    $$('[data-pp]', wrap).forEach(b => b.onclick = () => { P.per = +b.dataset.pp; draw(); });
    $$('[data-z]', wrap).forEach(b => b.onclick = () => { P.zoom = Math.max(0.3, Math.min(2, Math.round((P.zoom + +b.dataset.z) * 100) / 100)); draw(); });
    $('[data-x]', wrap).onclick = close;
    $('[data-lamp]', wrap).onchange = e => { P.lamp = e.target.checked; draw(); };
    $('[data-go]', wrap).onclick = () => { const l = items(); close(); doPrint(l, P.per, P.lamp); };
    draw();
  }

  /** Baris tambahan manual: isi No. BKU, kode rekening, dan jumlah lewat jendela kecil. */
  function editManual(i) {
    const k = T.kw_json[i];
    const m = openModal('<form class="p-lg flex flex-col gap-md"><h3 class="text-title-md font-semibold">Kwitansi manual</h3><div class="grid grid-cols-2 gap-sm">' +
      '<label class="field field-sm"><span>No. BKU</span><input name="bukti" class="input" placeholder="BPU60"></label><label class="field field-sm"><span>Kode rekening</span><input name="rek" class="input" placeholder="5.1.02.01.01.0024"></label>' +
      '<label class="field field-sm"><span>Tanggal BKU</span><input type="date" name="tgl" class="input" value="' + esc(k.tgl_bayar || '') + '"></label><label class="field field-sm"><span>Jumlah</span>' + numField('jumlah', 0) + '</label></div>' +
      '<div class="flex justify-end gap-sm"><button type="button" class="btn-ghost" data-x>Batal</button><button class="btn-primary" type="submit">Tambahkan</button></div></form>');
    bindNumInputs(m);
    $('[data-x]', m).onclick = () => { T.kw_json.splice(i, 1); m.close(); render(); };
    $('form', m).onsubmit = e => { e.preventDefault(); const f = e.target; k.bukti = f.bukti.value.trim(); k.rek = f.rek.value.trim(); k.tgl_bku = f.tgl.value; k.tgl_bayar = f.tgl.value; k.jumlah = numVal($('[data-num="jumlah"]', m)); m.close(); render(); };
  }

  async function onBku(file) {
    const st = $('[data-st]', el);
    st.innerHTML = '<div class="alert-info">' + SPIN + '<span>Membaca BKU…</span></div>';
    try {
      const bku = await readBkuPdf(file);
      if (!bku.rows.length) throw new Error('baris transaksi tidak ditemukan — pastikan ini PDF BKU dari ARKAS');
      const a = analyzeBku(bku);
      applyBkuTo(T, bku, a, file.name); dirty = true; bkuChanged = true; sel = new Set(T.kw_json.map((_, i) => i));
      render();
      toast('BKU terbaca: ' + a.kw.length + ' kwitansi disiapkan (' + a.kw.filter(k => k.siplah).length + ' SIPLah).', 'info', 4500);
      fileToBase64(file).then(b64 => api('uploadSumber', { base64: b64, mime: 'application/pdf', name: file.name, dana: T.dana, tahun: T.tahun })).then(r => { if (r && r.success && T.bku_json) T.bku_json.file_id = r.data.id; });
    } catch (err) { st.innerHTML = '<div class="alert-error">' + ic('xCircle') + '<span>Gagal membaca BKU: ' + esc(err.message) + '</span></div>'; }
  }

  async function save(silent) {
    if (!T) return true;
    const v = ver, b0 = bkuChanged, d0 = dokChanged, orig = trxById(T.id);
    const row = Object.assign({}, orig, { kw_json: JSON.stringify(T.kw_json) });
    if (b0) Object.assign(row, { modal_json: JSON.stringify(T.modal_json), pfk_json: JSON.stringify(T.pfk_json), bku_json: JSON.stringify(T.bku_json) });
    // dokumen SIPLah & uraian kwitansi → Rekap Modal & PFK terbaru (uraian setoran pajak mengikuti uraian kwitansi)
    const m = terapkanDok({ modal_json: b0 ? T.modal_json : jget(orig, 'modal_json', []), pfk_json: b0 ? T.pfk_json : jget(orig, 'pfk_json', []), dok_json: d0 ? T.dok_json : jget(orig, 'dok_json', {}), kw_json: T.kw_json });
    Object.assign(row, { modal_json: JSON.stringify(m.modal_json), pfk_json: JSON.stringify(m.pfk_json) });
    if (d0) row.dok_json = JSON.stringify(T.dok_json);
    row.pecahan = pecahanOf(orig);
    const res = await api('saveTrx', { row });
    if (!res.success) { if (!silent) toast(res.message || 'Gagal menyimpan.', 'error'); return false; }
    upsertLocal('trx', res.data.row);
    if (ver === v) {
      dirty = false; bkuChanged = false; dokChanged = false;
      const f = trxById(T.id);
      if (silent && JSON.stringify(jget(f, 'dok_json', {})) !== JSON.stringify(T.dok_json || {})) { T = null; lastState = 'saved'; render(); }
    }
    if (!silent) { T = null; lastState = 'saved'; toast('Data kwitansi tersimpan.'); render(); }
    return true;
  }

  return {
    title: 'Kwitansi Dinas', filters: true,
    show(node, p) {
      el = node;
      if (T && !AS.pending()) T = null;   // muat ulang dari data terbaru (mungkin diubah di menu lain)
      if (p[0] && trxById(p[0])) { const t = trxById(p[0]); if (t.dana !== AppState.dana) setDana(t.dana); if (+t.tahun !== AppState.tahun) setTahun(+t.tahun); if (curId !== t.id) { curId = t.id; T = null; } }
      else if (T && (T.dana !== AppState.dana || +T.tahun !== AppState.tahun)) { curId = ''; T = null; }
      render();
    }
  };
})();
registerPage('kwitansi', KwitansiPage);
