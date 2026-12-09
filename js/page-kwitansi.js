/* ============================================================================
   Kwitansi Dinas — satu kwitansi per baris belanja di BKU (rekening 5.x)
   Data otomatis dari BKU: No. BKU, tanggal, kode rekening, uraian, jumlah, terbilang.
   Diisi manual: penerima (dan bila perlu tanggal bayar / tanggal pesanan SIPLah).
   Rute: #/kwitansi · #/kwitansi/ID
   ========================================================================== */
const KwitansiPage = (() => {
  let el, T = null, curId = '', dirty = false, bkuChanged = false, sel = new Set(), per = 2;

  function pickTrx(id) {
    let t = id && trxById(id);
    if (!t) { const l = trxList(AppState.dana, AppState.tahun).sort((a, b) => b.bulan - a.bulan); t = l[0] || null; }
    curId = t ? t.id : '';
    T = t ? Object.assign({}, t, { kw_json: JSON.parse(JSON.stringify(jget(t, 'kw_json', []))), modal_json: jget(t, 'modal_json', []), pfk_json: jget(t, 'pfk_json', []), bku_json: jget(t, 'bku_json', null) }) : null;
    dirty = false; bkuChanged = false; sel = new Set((T ? T.kw_json : []).map((_, i) => i));
  }
  function namaPenerima() {
    const s = new Set(); (B().trx || []).forEach(t => jget(t, 'kw_json', []).forEach(k => { if (k.penerima) s.add(k.penerima); }));
    return Array.from(s).sort();
  }
  function row(k, i) {
    const urAuto = !k.uraian;
    return '<tr class="border-t border-border align-top" data-i="' + i + '">' +
      '<td class="td text-center"><input type="checkbox" data-pick' + (sel.has(i) ? ' checked' : '') + ' class="w-4 h-4 rounded-sm border-border text-primary" aria-label="Pilih untuk dicetak"></td>' +
      '<td class="td"><input data-k="no" value="' + esc(k.no || '') + '" placeholder="' + kwNo(T, i) + '" class="input h-9 w-16 text-center text-body-sm"></td>' +
      '<td class="td"><input type="date" data-k="tgl_bayar" value="' + esc(k.tgl_bayar || '') + '" class="input h-9 w-36 text-body-sm"><div class="text-[11px] text-on-surface-muted mt-1">BKU: ' + fmtTgl(k.tgl_bku) + '</div></td>' +
      '<td class="td text-body-sm whitespace-nowrap">' + esc(k.rek) + '<div class="mt-1"><span class="' + (k.siplah ? 'pill-final' : 'pill-belum') + '">' + (k.siplah ? 'SIPLah' : 'Non-SIPLah') + '</span></div></td>' +
      '<td class="td min-w-[300px]"><textarea data-k="uraian" rows="3" class="input h-auto py-1 text-body-sm leading-snug">' + esc(kwUraian(k, T)) + '</textarea>' +
        '<div class="flex flex-wrap items-center gap-sm mt-1 text-[11px] text-on-surface-muted">' + (urAuto ? '<span>Uraian otomatis</span>' : '<button type="button" data-auto class="text-primary font-semibold hover:underline">↺ Kembalikan uraian otomatis</button>') +
        (k.siplah ? '<label class="inline-flex items-center gap-1">Tgl pesanan <input type="date" data-k="tgl_pesanan" value="' + esc(kwTglPesanan(k, T)) + '" class="h-7 rounded border border-border px-1 text-[11px]"></label>' +
          '<label class="inline-flex items-center gap-1">No. pesanan <input data-k="po" value="' + esc(k.po || '') + '" placeholder="' + esc(kwPo(Object.assign({}, k, { po: '' }), T) || 'PO…') + '" class="h-7 w-40 rounded border border-border px-1 font-mono text-[11px]"></label>' : '') +
        '</div><div class="text-[11px] text-on-surface-muted truncate max-w-[420px] mt-0.5" title="' + esc(k.uraian_bku || '') + '">BKU: ' + esc(k.uraian_bku || '-') + '</div></td>' +
      '<td class="td text-right font-semibold tabular-nums whitespace-nowrap">' + fmt(k.jumlah) + '</td>' +
      '<td class="td text-body-sm min-w-[180px]">' + terbilangRp(k.jumlah) + '</td>' +
      '<td class="td"><input data-k="penerima" list="kw-penerima" value="' + esc(k.penerima || '') + '" placeholder="Nama penerima" class="input h-9 w-48 text-body-sm' + (k.penerima ? '' : ' border-amber') + '"></td>' +
      '<td class="td text-center font-semibold text-body-sm">' + esc(k.bukti) + '</td>' +
      '<td class="td"><button type="button" class="icon-btn hover:!text-coral-red" data-del title="Hapus">' + ic('trash') + '</button></td></tr>';
  }

  function render() {
    if (!T || T.id !== curId || !trxById(curId)) pickTrx(curId);
    const list = trxList(AppState.dana, AppState.tahun).sort((a, b) => a.bulan - b.bulan);
    if (!T) { el.innerHTML = '<div class="p-md lg:p-lg"><section class="card p-xl flex flex-col items-center text-center gap-sm"><img src="icons/logo.svg" class="w-16 h-16" alt=""><p class="font-semibold">Belum ada data bulanan ' + esc(danaOf(AppState.dana).nama) + ' ' + AppState.tahun + '</p><a href="#/impor" class="btn-primary btn-sm mt-sm">' + ic('upload') + 'Impor SPTJM</a></section></div>'; return; }
    const K = T.kw_json, tot = K.reduce((a, k) => a + num(k.jumlah), 0), kosong = K.filter(k => !k.penerima).length;
    const b = T.bku_json, belanjaBku = b && b.S ? num(b.S.keluar) : null;
    el.innerHTML = '<div class="p-md lg:p-lg flex flex-col gap-md lg:gap-lg pb-24">' +
      '<datalist id="kw-penerima">' + namaPenerima().map(n => '<option value="' + esc(n) + '">').join('') + '</datalist>' +
      '<section class="card p-md flex flex-wrap items-end justify-between gap-md"><label class="field field-sm min-w-[200px]"><span>Bulan</span><select data-bulan class="input">' + list.map(x => '<option value="' + x.id + '"' + (x.id === T.id ? ' selected' : '') + '>' + BULAN[x.bulan - 1] + ' ' + x.tahun + '</option>').join('') + '</select></label>' +
        '<div class="flex flex-wrap gap-sm"><div class="px-md py-sm rounded-md border border-border bg-surface-subtle"><div class="text-label-sm text-on-surface-muted">Jumlah kwitansi</div><div class="font-bold tabular-nums">' + K.length + '</div></div>' +
        '<div class="px-md py-sm rounded-md border ' + (belanjaBku === null || tot === belanjaBku ? 'border-border bg-surface-subtle' : 'border-coral-red bg-error-container text-on-error-container') + '"><div class="text-label-sm text-on-surface-muted">Total kwitansi' + (belanjaBku !== null ? ' / belanja BKU' : '') + '</div><div class="font-bold tabular-nums">' + fmt(tot) + (belanjaBku !== null ? ' / ' + fmt(belanjaBku) + (tot === belanjaBku ? ' ✓' : ' ✗') : '') + '</div></div>' +
        '<div class="px-md py-sm rounded-md border ' + (kosong ? 'border-amber bg-warning-container text-on-warning-container' : 'border-accent-teal/40 bg-status-final-bg text-status-final-text') + '"><div class="text-label-sm">Penerima belum diisi</div><div class="font-bold tabular-nums">' + kosong + '</div></div></div></section>' +
      '<div class="grid grid-cols-1 xl:grid-cols-12 gap-md lg:gap-lg items-start">' +
      '<section class="xl:col-span-3 card p-md flex flex-col gap-md xl:sticky xl:top-20"><h2 class="card-h">Buku Kas Umum (BKU)</h2>' +
        '<label data-drop class="border-2 border-dashed border-border hover:border-primary rounded-md p-md bg-surface-subtle/60 flex flex-col items-center text-center gap-xs cursor-pointer"><input type="file" data-bku accept="application/pdf" class="sr-only"><span class="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center">' + ic('upload', 'w-5 h-5') + '</span><span class="text-body-sm font-semibold">' + (b ? 'Unggah ulang BKU ' : 'Unggah BKU ') + BULAN[T.bulan - 1] + '</span><span class="text-label-sm text-on-surface-muted">Satu kwitansi untuk setiap belanja di BKU</span></label>' +
        '<div data-st></div>' + (b ? '<p class="text-label-sm text-on-surface-muted">Sumber: ' + esc(b.nama || 'BKU') + '</p>' : '<p class="text-label-sm text-on-surface-muted">Belum ada BKU untuk bulan ini.</p>') +
        '<div class="pt-sm border-t border-border flex flex-col gap-sm"><span class="text-label-lg">Isi penerima sekaligus</span><input id="kw-bulk" list="kw-penerima" class="input h-9 text-body-sm" placeholder="Nama penerima"><button type="button" class="btn-outline btn-sm" data-bulk>Isi untuk yang masih kosong</button></div></section>' +
      '<section class="xl:col-span-9 card overflow-hidden"><div class="p-md border-b border-border flex flex-wrap items-center justify-between gap-sm"><h2 class="font-headline text-title-md">Data Kwitansi ' + BULAN[T.bulan - 1] + ' ' + T.tahun + '</h2>' +
        '<div class="flex flex-wrap items-center gap-sm"><span class="text-label-sm text-on-surface-muted">Per lembar:</span><div class="seg"><button type="button" data-per="1" class="' + (per === 1 ? 'on' : '') + '">1</button><button type="button" data-per="2" class="' + (per === 2 ? 'on' : '') + '">2</button></div>' +
        '<button type="button" class="btn-outline btn-sm" data-add>' + ic('plus') + 'Tambah</button><button type="button" class="btn-outline btn-sm" data-print>' + ic('printer') + 'Cetak terpilih (' + sel.size + ')</button></div></div>' +
        (K.length ? '<div class="scroll-x"><table class="w-full min-w-[1180px] text-left"><thead><tr><th class="th"><input type="checkbox" data-pickall' + (sel.size === K.length ? ' checked' : '') + ' class="w-4 h-4 rounded-sm border-border text-primary" aria-label="Pilih semua"></th><th class="th">No Urut</th><th class="th">Tanggal Bayar</th><th class="th">Kode Rekening</th><th class="th">Uraian</th><th class="th text-right">Jumlah</th><th class="th">Terbilang</th><th class="th">Penerima</th><th class="th">No. Bukti</th><th class="th"></th></tr></thead><tbody>' +
          K.map(row).join('') + '</tbody><tfoot><tr class="bg-background border-t border-border font-bold text-body-sm"><td colspan="5" class="td px-md">Jumlah</td><td class="td text-right tabular-nums">' + fmt(tot) + '</td><td colspan="4"></td></tr></tfoot></table></div>'
          : '<p class="p-md text-body-sm text-on-surface-muted">Belum ada kwitansi. Unggah BKU bulan ini, atau tambah manual.</p>') + '</section></div></div>' +
      '<div class="sticky-bar"><span class="mr-auto text-label-sm text-on-surface-muted hidden sm:inline" data-dirty>' + (dirty ? 'Ada perubahan yang belum disimpan' : 'Tersimpan') + '</span><button type="button" class="btn-outline" data-print>' + ic('printer') + 'Cetak</button><button type="button" class="btn-primary px-lg" data-save>Simpan</button></div>';
    bind();
  }
  function markDirty() { dirty = true; const d = $('[data-dirty]', el); if (d) d.textContent = 'Ada perubahan yang belum disimpan'; }

  function bind() {
    $('[data-bulan]', el).onchange = async e => {
      if (dirty && !(await confirmBox({ title: 'Perubahan belum disimpan', message: 'Pindah bulan tanpa menyimpan?', okText: 'Pindah', danger: true }))) { e.target.value = T.id; return; }
      curId = e.target.value; T = null; history.replaceState(null, '', '#/kwitansi/' + curId); render();
    };
    $('[data-bku]', el).onchange = e => e.target.files[0] && onBku(e.target.files[0]);
    const drop = $('[data-drop]', el);
    drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('border-primary'); });
    drop.addEventListener('drop', e => { e.preventDefault(); e.dataTransfer.files[0] && onBku(e.dataTransfer.files[0]); });
    $$('tr[data-i]', el).forEach(tr => {
      const i = +tr.dataset.i, k = T.kw_json[i];
      $$('[data-k]', tr).forEach(inp => inp.addEventListener('input', () => {
        k[inp.dataset.k] = inp.value; k.manual = k.manual || !k.key; markDirty();
        if (inp.dataset.k === 'penerima') inp.classList.toggle('border-amber', !inp.value);
        if ((inp.dataset.k === 'po' || inp.dataset.k === 'tgl_pesanan') && !k.uraian) $('textarea[data-k="uraian"]', tr).value = kwUraian(k, T);
      }));
      const auto = $('[data-auto]', tr); if (auto) auto.onclick = () => { k.uraian = ''; markDirty(); render(); };
      $('[data-pick]', tr).onchange = e => { e.target.checked ? sel.add(i) : sel.delete(i); $$('[data-print]', el).forEach(b => { if (b.closest('.card')) b.innerHTML = ic('printer') + 'Cetak terpilih (' + sel.size + ')'; }); };
      $('[data-del]', tr).onclick = () => { T.kw_json.splice(i, 1); sel = new Set(T.kw_json.map((_, j) => j)); markDirty(); render(); };
    });
    const all = $('[data-pickall]', el); if (all) all.onchange = () => { sel = all.checked ? new Set(T.kw_json.map((_, j) => j)) : new Set(); render(); };
    $$('[data-per]', el).forEach(b => b.onclick = () => { per = +b.dataset.per; render(); });
    $('[data-bulk]', el).onclick = () => { const v = $('#kw-bulk', el).value.trim(); if (!v) return toast('Tulis nama penerima dulu.', 'warning'); let n = 0; T.kw_json.forEach(k => { if (!k.penerima) { k.penerima = v; n++; } }); markDirty(); render(); toast(n + ' kwitansi diisi penerima "' + v + '".', 'info'); };
    $('[data-add]', el).onclick = () => { T.kw_json.push({ key: 'K' + Date.now(), manual: true, bukti: '', rek: '', tgl_bku: '', tgl_bayar: T.tgl_ttd || '', uraian_bku: '', nama: '', detail: '', jumlah: 0, siplah: false, penerima: '', uraian: 'Belanja ', po: '', tgl_pesanan: '', no: '' }); sel.add(T.kw_json.length - 1); markDirty(); render(); editManual(T.kw_json.length - 1); };
    $$('[data-print]', el).forEach(b => b.onclick = () => {
      const items = T.kw_json.filter((_, i) => sel.has(i));
      if (!items.length) return toast('Pilih minimal satu kwitansi.', 'warning');
      const kosong = items.filter(k => !k.penerima).length;
      if (kosong) toast(kosong + ' kwitansi belum ada nama penerimanya.', 'warning', 4500);
      printDocs(kwitansiPages(docCtx(Object.assign({}, trxById(T.id), { kw_json: T.kw_json })), items, per), profil('kertas', 'A4'));
    });
    $('[data-save]', el).onclick = e => busy(e.currentTarget, 'Menyimpan…', save);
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

  async function save() {
    const orig = trxById(T.id);
    const row = Object.assign({}, orig, { kw_json: JSON.stringify(T.kw_json) });
    if (bkuChanged) Object.assign(row, { modal_json: JSON.stringify(T.modal_json), pfk_json: JSON.stringify(T.pfk_json), bku_json: JSON.stringify(T.bku_json) });
    row.pecahan = pecahanOf(orig);
    const res = await api('saveTrx', { row });
    if (!res.success) { toast(res.message || 'Gagal menyimpan.', 'error'); return; }
    upsertLocal('trx', res.data.row); T = null; toast('Data kwitansi tersimpan.'); render();
  }

  return {
    title: 'Kwitansi Dinas', filters: true,
    show(node, p) {
      el = node;
      if (p[0] && trxById(p[0])) { const t = trxById(p[0]); if (t.dana !== AppState.dana) setDana(t.dana); if (+t.tahun !== AppState.tahun) setTahun(+t.tahun); if (curId !== t.id) { curId = t.id; T = null; } }
      else if (T && (T.dana !== AppState.dana || +T.tahun !== AppState.tahun)) { curId = ''; T = null; }
      render();
    }
  };
})();
registerPage('kwitansi', KwitansiPage);
