/* ============================================================================
   Modal & Pajak — unggah BKU, cek kesesuaian dengan SPTJM, isi Rekap Belanja Modal & PFK
   Rute: #/modal/ID · #/pfk/ID  (#/rincian lama dialihkan ke #/modal)
   ========================================================================== */
const JENIS_PAJAK = ['PPN', 'PPh 21', 'PPh 22', 'PPh 23', 'PPh 4(2)', 'Pajak Daerah'];

/** Terapkan hasil BKU ke objek transaksi (dipakai halaman Impor & halaman ini). */
function applyBkuTo(t, bku, a, fileName) {
  const S = a.S;
  t.bku_json = { nama: fileName || '', bulan: bku.bulan, tahun: bku.tahun, sumber: bku.sumber, S, waktu: new Date().toISOString() };
  t.modal_json = mergeItems(jget(t, 'modal_json', []), a.modal, MODAL_MANUAL);
  t.pfk_json = mergeItems(jget(t, 'pfk_json', []), a.pfk, PFK_MANUAL);
  syncPesanan(t);
}
/** Nomor pesanan / invoice yang diisi di Rekap Modal dipakai juga di PFK (No. BKU sama), dan sebaliknya. */
function syncPesanan(t, from) {
  const M = jget(t, 'modal_json', []), P = jget(t, 'pfk_json', []);
  const src = from === 'pfk' ? P : M, dst = from === 'pfk' ? M : P;
  src.forEach(x => { if (!x.bukti) return; dst.filter(y => y.bukti === x.bukti).forEach(y => { ['po', 'inv'].forEach(k => { if (x[k] && !y[k]) y[k] = x[k]; }); }); });
  t.modal_json = M; t.pfk_json = P;
}
function bkuCheckHtml(t) {
  const b = jget(t, 'bku_json', null); if (!b || !b.S) return '';
  const cs = bkuChecks(b.S, t), bad = cs.filter(c => !c.ok && !c.skip);
  const periodeBeda = b.bulan && (b.bulan !== +t.bulan || b.tahun !== +t.tahun);
  return (periodeBeda ? '<div class="alert-error">' + ic('xCircle') + '<span>BKU yang diunggah adalah bulan <b>' + BULAN[b.bulan - 1] + ' ' + b.tahun + '</b>, bukan ' + BULAN[t.bulan - 1] + ' ' + t.tahun + '.</span></div>' : '') +
    '<div class="' + (bad.length ? 'alert-warning' : 'alert-info') + '">' + ic(bad.length ? 'alert' : 'checkCircle') + '<span>' + (bad.length ? bad.length + ' angka BKU berbeda dengan laporan (SPTJM). Periksa kembali.' : 'Semua angka BKU <b>sesuai</b> dengan laporan (SPTJM).') + '</span></div>' +
    '<div class="border border-border rounded-md overflow-hidden"><table class="w-full text-body-sm"><thead><tr><th class="th text-left">Pos</th><th class="th text-right">BKU</th><th class="th text-right">Laporan</th><th class="th"></th></tr></thead><tbody>' +
    cs.map(c => '<tr class="border-t border-border ' + (c.ok ? '' : 'bg-error-container/60') + '"><td class="td">' + c.label + '</td><td class="td text-right tabular-nums">' + (c.skip ? '—' : fmt(c.bku)) + '</td><td class="td text-right tabular-nums">' + fmt(c.lap) + '</td><td class="td text-center">' +
      (c.skip ? '' : c.ok ? '<span class="text-status-final-text">' + ic('check', 'w-4 h-4', 2.4) + '</span>' : '<span class="text-coral-red" title="Selisih ' + fmt(num(c.bku) - num(c.lap)) + '">' + ic('x', 'w-4 h-4', 2.4) + '</span>') + '</td></tr>').join('') +
    '</tbody></table></div><p class="text-label-sm text-on-surface-muted">Sumber: ' + esc(b.nama || 'BKU') + (b.sumber ? ' · ' + esc(b.sumber) : '') + '</p>';
}

/* ============================================================================
   Dua halaman terpisah dengan pola sama:
   • #/modal/ID → Rekap Belanja Modal       • #/pfk/ID → Rekapitulasi PFK / NTPN (SIPLah & Non-SIPLah)
   Penyimpanan hanya menulis daftar milik halaman itu (+ BKU), digabung dengan data terbaru,
   sehingga isian di halaman lain tidak tertimpa.
   ========================================================================== */
function makeRincianPage(mode) {
  const isModal = mode === 'modal';
  const LIST = isModal ? 'modal_json' : 'pfk_json';
  let el, T = null, curId = '', dirty = false, bkuChanged = false;

  function pickTrx(id) {
    let t = id && trxById(id);
    if (!t) { const l = trxList(AppState.dana, AppState.tahun).sort((a, b) => b.bulan - a.bulan); t = l[0] || null; }
    curId = t ? t.id : '';
    T = t ? Object.assign({}, t, { modal_json: JSON.parse(JSON.stringify(jget(t, 'modal_json', []))), pfk_json: JSON.parse(JSON.stringify(jget(t, 'pfk_json', []))), bku_json: jget(t, 'bku_json', null) }) : null;
    dirty = false; bkuChanged = false;
  }
  const field = (label, k, v, opt = {}) => '<label class="field field-sm ' + (opt.cls || '') + '"><span>' + label + '</span><input type="' + (opt.type || 'text') + '" data-k="' + k + '" value="' + esc(v || '') + '" placeholder="' + esc(opt.ph || '') + '" class="input h-9 text-body-sm' + (opt.mono ? ' font-mono' : '') + '"' + (opt.max ? ' maxlength="' + opt.max + '"' : '') + '>' + (opt.hint ? '<span class="text-[11px] font-normal" data-hint="' + k + '">' + opt.hint + '</span>' : '') + '</label>';

  /* ---------------------------------------------------------- kartu barang modal */
  function modalCard(m, i) {
    return '<article class="border border-border rounded-md p-sm sm:p-md flex flex-col gap-sm bg-surface" data-i="' + i + '">' +
      '<div class="flex items-start justify-between gap-sm"><div class="min-w-0"><div class="font-semibold text-body-md">' + (i + 1) + '. ' + esc(m.nama || 'Barang') + ' <span class="pill-final ml-1">' + esc(m.kib || 'B') + '</span></div>' +
      '<div class="text-label-sm text-on-surface-muted truncate">' + [m.bukti, m.rek, m.tgl_bku].filter(Boolean).map(esc).join(' · ') + (m.uraian_bku ? ' — ' + esc(m.uraian_bku) : '') + '</div></div>' +
      '<div class="flex items-center gap-sm shrink-0"><span class="font-bold tabular-nums" data-tot>' + rp(m.harga) + '</span><button type="button" class="icon-btn hover:!text-coral-red" data-del="' + i + '" title="Hapus">' + ic('trash') + '</button></div></div>' +
      '<div class="grid grid-cols-2 md:grid-cols-4 gap-sm">' +
        field('Nama/jenis barang', 'nama', m.nama, { cls: 'col-span-2' }) + field('Merk', 'merk', m.merk) + field('Type barang', 'type', m.type) +
        field('Ukuran', 'ukuran', m.ukuran, { ph: '84x45x185 cm' }) + field('Bahan/No', 'bahan', m.bahan) + field('Penulis (khusus buku)', 'penulis', m.penulis) +
        '<label class="field field-sm"><span>KIB</span><select data-k="kib" class="input h-9 text-body-sm">' + KIB.map(k => '<option value="' + k.k + '"' + ((m.kib || 'B') === k.k ? ' selected' : '') + '>' + k.nama + '</option>').join('') + '</select></label>' +
        field('Kode rekening', 'rek', m.rek) + field('No. BKU', 'bukti', m.bukti, { ph: 'BNU13' }) +
        '<label class="field field-sm"><span>Jumlah barang</span><input type="number" min="1" data-k="jumlah" value="' + num(m.jumlah || 1) + '" class="input h-9 text-body-sm text-right"></label>' +
        '<label class="field field-sm"><span>Harga total</span>' + numField('harga', m.harga, 'h-9 text-body-sm') + '</label>' +
        '<div class="field field-sm"><span>Harga satuan</span><div class="h-9 px-sm rounded-md bg-surface-subtle border border-border flex items-center justify-end tabular-nums text-body-sm" data-sat>' + rp(hargaSatuan(m)) + '</div></div>' +
        field('Tanggal pembelian SPB', 'tgl_spb', m.tgl_spb, { type: 'date' }) + field('Nomor pesanan / SPB (PO…)', 'po', m.po, { ph: 'PO6AE7D78048178', mono: 1 }) + field('Nomor invoice (angka depan)', 'inv', m.inv, { ph: '13005280', mono: 1 }) + field('Tanggal BATB', 'tgl_batb', m.tgl_batb, { type: 'date' }) +
        field('Nomor BAST', 'bast', m.bast, { cls: 'col-span-2', mono: 1, ph: bastOf(Object.assign({}, m, { bast: '' })) || 'otomatis: invoice/BAST/nomor pesanan' }) +
      '</div></article>';
  }

  /* ---------------------------------------------------------- kartu setoran pajak */
  function pfkHint(p) {
    if (p.siplah !== false) return '';
    const eb = String(p.ebilling || '').trim(), nt = String(p.ntpn || '').trim();
    return { eb: !eb ? '<span class="text-on-warning-container">Belum diisi (15 digit angka)</span>' : /^\d{15}$/.test(eb) ? '<span class="text-status-final-text">✓ 15 digit</span>' : '<span class="text-on-error-container">Kode billing biasanya 15 digit angka (sekarang ' + eb.length + ')</span>',
      nt: !nt ? '<span class="text-on-warning-container">Belum diisi (16 karakter)</span>' : /^[A-Z0-9]{16}$/i.test(nt) ? '<span class="text-status-final-text">✓ 16 karakter</span>' : '<span class="text-on-error-container">NTPN biasanya 16 huruf/angka (sekarang ' + nt.length + ')</span>' };
  }
  function pfkCard(p, i) {
    const sip = p.siplah !== false, h = pfkHint(p);
    return '<article class="border border-border rounded-md p-sm sm:p-md flex flex-col gap-sm bg-surface" data-i="' + i + '">' +
      '<div class="flex items-start justify-between gap-sm"><div class="min-w-0"><div class="font-semibold text-body-md">' + (i + 1) + '. ' + esc(p.jenis) + ' — ' + esc(p.bukti || 'tanpa No. BKU') + ' <span class="' + (sip ? 'pill-final' : 'pill-draf') + ' ml-1">' + (sip ? 'SIPLah' : 'Non-SIPLah') + '</span></div><div class="text-label-sm text-on-surface-muted truncate">' + esc(p.tgl_bku || '') + (p.uraian_bku ? ' — ' + esc(p.uraian_bku) : '') + '</div></div>' +
      '<div class="flex items-center gap-sm shrink-0"><span class="font-bold tabular-nums" data-tot>' + rp(p.nilai) + '</span><button type="button" class="icon-btn hover:!text-coral-red" data-del="' + i + '" title="Hapus">' + ic('trash') + '</button></div></div>' +
      '<div class="seg w-max"><button type="button" data-sip="1" class="' + (sip ? 'on' : '') + '">Belanja SIPLah</button><button type="button" data-sip="0" class="' + (!sip ? 'on' : '') + '">Non-SIPLah</button></div>' +
      '<div class="grid grid-cols-2 md:grid-cols-4 gap-sm">' +
        field('No. BKU', 'bukti', p.bukti, { ph: sip ? 'BNU13' : 'BPU173' }) +
        '<label class="field field-sm"><span>Jenis pajak</span><select data-k="jenis" class="input h-9 text-body-sm">' + JENIS_PAJAK.map(j => '<option' + (j === p.jenis ? ' selected' : '') + '>' + j + '</option>').join('') + '</select></label>' +
        '<label class="field field-sm"><span>Nilai</span>' + numField('nilai', p.nilai, 'h-9 text-body-sm') + '</label>' +
        (sip ? field('Nomor E-Billing', 'ebilling', p.ebilling, { ph: 'Belanja Siplah' }) : '<div></div>') +
        '<label class="field field-sm col-span-2 md:col-span-4"><span>Uraian pengeluaran</span><input type="text" data-k="uraian" value="' + esc(p.uraian) + '" class="input h-9 text-body-sm" placeholder="' + (sip ? 'Setor PPN Belanja … sesuai belanja siplah nomor pesanan' : 'Setor PPh 23 Konsumsi Rapat …') + '">' + (sip ? '<span class="text-[11px] text-on-surface-muted font-normal" data-ur>Tercetak: ' + esc(uraianPfk(p)) + '</span>' : '') + '</label>' +
        (sip
          ? field('Nomor pesanan (PO…)', 'po', p.po, { ph: 'PO6B0388F0ADB68', mono: 1 }) + field('Nomor invoice (angka depan)', 'inv', p.inv, { ph: '13466266', mono: 1 }) +
            field('Nomor Bukti Setoran (NTPN/STS)', 'ntpn', p.ntpn, { cls: 'col-span-2', mono: 1, ph: ntpnOf(Object.assign({}, p, { ntpn: '' })) || 'otomatis: invoice/INV/nomor pesanan' })
          : field('Nomor E-Billing / Kode Billing (NTPN/STS)', 'ebilling', p.ebilling, { cls: 'col-span-2', ph: '028016812935100', mono: 1, max: 20, hint: h.eb }) +
            field('Nomor Bukti Setoran / NTPN', 'ntpn', p.ntpn, { cls: 'col-span-2', ph: '7E23400PFCM2THTS', mono: 1, max: 20, hint: h.nt })) +
      '</div></article>';
  }

  /* ---------------------------------------------------------- tampilan */
  function render() {
    if (!T || T.id !== curId || !trxById(curId)) pickTrx(curId);
    const list = trxList(AppState.dana, AppState.tahun).sort((a, b) => a.bulan - b.bulan);
    if (!T) { el.innerHTML = '<div class="p-md lg:p-lg"><section class="card p-xl flex flex-col items-center text-center gap-sm"><img src="icons/logo.svg" class="w-16 h-16" alt=""><p class="font-semibold">Belum ada data bulanan ' + esc(danaOf(AppState.dana).nama) + ' ' + AppState.tahun + '</p><p class="text-body-sm text-on-surface-muted">Impor SPTJM terlebih dahulu.</p><a href="#/impor" class="btn-primary btn-sm mt-sm">' + ic('upload') + 'Impor SPTJM</a></section></div>'; return; }
    const items = T[LIST], b = T.bku_json;
    const mt = modalTotal(T.modal_json), okM = mt === num(T.modal), pt = pfkTotal(T.pfk_json);
    const nonSip = T.pfk_json.filter(p => p.siplah === false), kosong = nonSip.filter(p => !p.ebilling || !p.ntpn).length;
    const summary = isModal
      ? '<div class="px-md py-sm rounded-md border ' + (okM ? 'border-accent-teal/40 bg-status-final-bg text-status-final-text' : 'border-coral-red bg-error-container text-on-error-container') + '"><div class="text-label-sm">Total Rekap Modal / Belanja Modal SPTJM</div><div class="font-bold tabular-nums" data-sum>' + fmt(mt) + ' / ' + fmt(T.modal) + ' ' + (okM ? '✓' : '✗') + '</div></div>'
      : '<div class="px-md py-sm rounded-md border border-border bg-surface-subtle"><div class="text-label-sm text-on-surface-muted">Total PFK disetor' + (b && b.S ? ' / pajak di BKU' : '') + '</div><div class="font-bold tabular-nums" data-sum>' + fmt(pt) + (b && b.S ? ' / ' + fmt(b.S.pajakSetor) + (pt === num(b.S.pajakSetor) ? ' ✓' : ' ✗') : '') + '</div></div>' +
        '<div class="px-md py-sm rounded-md border border-border bg-surface-subtle"><div class="text-label-sm text-on-surface-muted">SIPLah / Non-SIPLah</div><div class="font-bold tabular-nums">' + (T.pfk_json.length - nonSip.length) + ' / ' + nonSip.length + '</div></div>';
    const other = isModal ? '<a href="#/pfk/' + T.id + '" class="btn-ghost btn-sm">' + ic('receipt') + 'Rekap PFK / NTPN →</a>' : '<a href="#/modal/' + T.id + '" class="btn-ghost btn-sm">' + ic('receipt') + 'Rekap Belanja Modal →</a>';

    el.innerHTML = '<div class="p-md lg:p-lg flex flex-col gap-md lg:gap-lg pb-24">' +
      '<section class="card p-md flex flex-wrap items-end justify-between gap-md"><div class="flex flex-wrap items-end gap-sm"><label class="field field-sm min-w-[200px]"><span>Bulan</span><select data-bulan class="input">' + list.map(x => '<option value="' + x.id + '"' + (x.id === T.id ? ' selected' : '') + '>' + BULAN[x.bulan - 1] + ' ' + x.tahun + (x.status === 'Final' ? '' : ' (Draf)') + '</option>').join('') + '</select></label>' + other + '</div>' +
        '<div class="flex flex-wrap gap-sm">' + summary + '</div></section>' +
      (isModal && !okM ? '<div class="alert-error">' + ic('xCircle') + '<span>Total Rekap Belanja Modal harus <b>sama</b> dengan Belanja Modal pada SPTJM (' + rp(T.modal) + '). Selisih ' + rp(mt - num(T.modal)) + '. Rekap Modal tidak bisa dicetak sampai sesuai.</span></div>' : '') +
      (!isModal && kosong ? '<div class="alert-warning">' + ic('alert') + '<span>' + kosong + ' setoran Non-SIPLah belum lengkap Kode Billing / NTPN-nya.</span></div>' : '') +
      '<div class="grid grid-cols-1 xl:grid-cols-12 gap-md lg:gap-lg items-start">' +
      '<section class="xl:col-span-4 card p-md flex flex-col gap-md xl:sticky xl:top-20"><h2 class="card-h">Buku Kas Umum (BKU)</h2>' +
        '<label data-drop class="border-2 border-dashed border-border hover:border-primary rounded-md p-md bg-surface-subtle/60 flex flex-col items-center text-center gap-xs cursor-pointer"><input type="file" data-bku accept="application/pdf" class="sr-only">' +
          '<span class="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center">' + ic('upload', 'w-5 h-5') + '</span><span class="text-body-sm font-semibold">' + (b ? 'Unggah ulang BKU ' : 'Unggah BKU ') + BULAN[T.bulan - 1] + ' (PDF ARKAS)</span><span class="text-label-sm text-on-surface-muted">' + (isModal ? 'Mengisi daftar barang modal (rekening 5.2.x)' : 'Mengisi daftar setoran pajak (baris "Setor …")') + '</span></label>' +
        '<div data-st></div>' + (b ? bkuCheckHtml(T) : '<p class="text-label-sm text-on-surface-muted">Belum ada BKU untuk bulan ini. Rincian tetap bisa diisi manual.</p>') + '</section>' +
      '<section class="xl:col-span-8 card p-md flex flex-col gap-md"><div class="flex flex-wrap items-center justify-between gap-sm pb-sm border-b border-border"><h2 class="font-headline text-title-md">' + (isModal ? 'Daftar Barang Modal' : 'Daftar Setoran Pajak (PFK)') + '</h2><button type="button" class="btn-outline btn-sm" data-add>' + ic('plus') + (isModal ? 'Tambah barang' : 'Tambah setoran') + '</button></div>' +
        (items.length ? items.map(isModal ? modalCard : pfkCard).join('')
          : '<p class="text-body-sm text-on-surface-muted">' + (isModal ? (num(T.modal) ? 'Belum ada rincian barang. Unggah BKU atau tambah manual.' : 'Tidak ada belanja modal bulan ini — Rekap Modal tercetak "NIHIL".') : 'Belum ada setoran pajak. Unggah BKU atau tambah manual — bila memang tidak ada, Rekap PFK tercetak "NIHIL".') + '</p>') + '</section></div></div>' +
      '<div class="sticky-bar"><span class="mr-auto text-label-sm text-on-surface-muted hidden sm:inline" data-dirty>' + (dirty ? 'Ada perubahan yang belum disimpan' : 'Tersimpan') + '</span><a href="#/cetak/' + T.id + '" class="btn-outline">' + ic('printer') + 'Cetak</a><button type="button" class="btn-primary px-lg" data-save>Simpan</button></div>';
    bind();
  }
  function markDirty() { dirty = true; const d = $('[data-dirty]', el); if (d) d.textContent = 'Ada perubahan yang belum disimpan'; }
  function refreshSum() {
    const s = $('[data-sum]', el); if (!s) return;
    if (isModal) { const mt = modalTotal(T.modal_json), ok = mt === num(T.modal); s.textContent = fmt(mt) + ' / ' + fmt(T.modal) + ' ' + (ok ? '✓' : '✗'); s.parentElement.className = 'px-md py-sm rounded-md border ' + (ok ? 'border-accent-teal/40 bg-status-final-bg text-status-final-text' : 'border-coral-red bg-error-container text-on-error-container'); }
    else { const b = T.bku_json, pt = pfkTotal(T.pfk_json); s.textContent = fmt(pt) + (b && b.S ? ' / ' + fmt(b.S.pajakSetor) + (pt === num(b.S.pajakSetor) ? ' ✓' : ' ✗') : ''); }
  }

  function bind() {
    $('[data-bulan]', el).onchange = async e => {
      if (dirty && !(await confirmBox({ title: 'Perubahan belum disimpan', message: 'Pindah bulan tanpa menyimpan?', okText: 'Pindah', danger: true }))) { e.target.value = T.id; return; }
      curId = e.target.value; T = null; history.replaceState(null, '', '#/' + mode + '/' + curId); render();
    };
    $('[data-bku]', el).onchange = e => e.target.files[0] && onBku(e.target.files[0]);
    const drop = $('[data-drop]', el);
    drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('border-primary'); });
    drop.addEventListener('drop', e => { e.preventDefault(); e.dataTransfer.files[0] && onBku(e.dataTransfer.files[0]); });
    const arr = T[LIST];
    $$('[data-i]', el).forEach(card => {
      const it = arr[+card.dataset.i];
      $$('input[data-k], select[data-k]', card).forEach(inp => inp.addEventListener(inp.tagName === 'SELECT' ? 'change' : 'input', () => {
        const k = inp.dataset.k; it[k] = k === 'jumlah' ? Math.max(1, num(inp.value)) : inp.value;
        if (k === 'jenis') { it.pusat = it.jenis !== 'Pajak Daerah'; if (it.uraian) it.uraian = it.uraian.replace(/^Setor\s+(PPN|PPh\s*\d*(\(2\))?|Pajak Daerah)/i, 'Setor ' + it.jenis); }
        if (k === 'po' || k === 'inv') syncPesanan(T, isModal ? 'modal' : 'pfk');
        it.manual = it.manual || !it.key; markDirty();
        if (k === 'jumlah') $('[data-sat]', card).textContent = rp(hargaSatuan(it));
        const u = $('[data-ur]', card); if (u && (k === 'uraian' || k === 'po')) u.textContent = 'Tercetak: ' + uraianPfk(it);
        const h = $('[data-hint="' + k + '"]', card); if (h) { const hh = pfkHint(it); h.innerHTML = k === 'ebilling' ? hh.eb : hh.nt; }
        if (inp.tagName === 'SELECT') render();
      }));
      bindNumInputs(card, (k, v) => { it[k] = v; markDirty(); const s = $('[data-sat]', card); if (s) s.textContent = rp(hargaSatuan(it)); $('[data-tot]', card).textContent = rp(v); refreshSum(); });
      $$('[data-sip]', card).forEach(btn => btn.onclick = () => {
        const sip = btn.dataset.sip === '1'; if ((it.siplah !== false) === sip) return;
        it.siplah = sip; it.manual = true;
        if (sip) { it.ebilling = it.ebilling && !/^\d{10,}$/.test(it.ebilling) ? it.ebilling : 'Belanja Siplah'; if (it.barang && !/siplah/i.test(it.uraian || '')) it.uraian = 'Setor ' + it.jenis + ' Belanja ' + it.barang + ' sesuai belanja siplah nomor pesanan'; }
        else { if (it.ebilling === 'Belanja Siplah') it.ebilling = ''; it.uraian = String(it.uraian || '').replace(/\s*sesuai belanja siplah nomor pesanan.*$/i, '').trim(); if (it.ntpn && /\/INV\//.test(it.ntpn)) it.ntpn = ''; }
        markDirty(); render();
      });
    });
    $$('[data-del]', el).forEach(btn => btn.onclick = () => { arr.splice(+btn.dataset.del, 1); markDirty(); render(); });
    $('[data-add]', el).onclick = () => {
      arr.push(isModal ? { key: 'M' + Date.now(), manual: true, bukti: '', rek: '5.2.02.', nama: '', jumlah: 1, harga: 0, kib: 'B', tgl_spb: '', po: '', inv: '', tgl_batb: '', bast: '', merk: '', penulis: '', type: '', ukuran: '', bahan: '' }
        : { key: 'P' + Date.now(), manual: true, siplah: false, bukti: '', jenis: 'PPh 23', pusat: true, nilai: 0, uraian: 'Setor PPh 23 ', ebilling: '', ntpn: '', po: '', inv: '' });
      markDirty(); render();
      const last = $$('[data-i]', el).pop(); if (last) last.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    $('[data-save]', el).onclick = e => busy(e.currentTarget, 'Menyimpan…', save);
  }

  async function onBku(file) {
    const st = $('[data-st]', el);
    st.innerHTML = '<div class="alert-info">' + SPIN + '<span>Membaca BKU…</span></div>';
    try {
      const bku = await readBkuPdf(file);
      if (!bku.rows.length) throw new Error('baris transaksi tidak ditemukan — pastikan ini PDF BKU dari ARKAS');
      const a = analyzeBku(bku);
      applyBkuTo(T, bku, a, file.name); dirty = true; bkuChanged = true;
      render();
      toast('BKU terbaca: ' + a.modal.length + ' barang modal & ' + a.pfk.length + ' setoran pajak (' + a.pfk.filter(p => !p.siplah).length + ' Non-SIPLah).', 'info', 4500);
      fileToBase64(file).then(b64 => api('uploadSumber', { base64: b64, mime: 'application/pdf', name: file.name, dana: T.dana, tahun: T.tahun })).then(r => { if (r && r.success && T.bku_json) T.bku_json.file_id = r.data.id; });
    } catch (err) { st.innerHTML = '<div class="alert-error">' + ic('xCircle') + '<span>Gagal membaca BKU: ' + esc(err.message) + '</span></div>'; }
  }

  async function save() {
    const orig = trxById(T.id);
    // gabungkan dengan data terbaru agar daftar di halaman lain tidak tertimpa
    const merged = { modal_json: jget(orig, 'modal_json', []), pfk_json: jget(orig, 'pfk_json', []) };
    merged[LIST] = T[LIST];
    if (bkuChanged) { merged.modal_json = T.modal_json; merged.pfk_json = T.pfk_json; }
    syncPesanan(merged, isModal ? 'modal' : 'pfk');
    const row = Object.assign({}, orig, { modal_json: JSON.stringify(merged.modal_json), pfk_json: JSON.stringify(merged.pfk_json), bku_json: T.bku_json ? JSON.stringify(T.bku_json) : (orig.bku_json || '') });
    row.pecahan = pecahanOf(orig);
    const res = await api('saveTrx', { row });
    if (!res.success) { toast(res.message || 'Gagal menyimpan.', 'error'); return; }
    upsertLocal('trx', res.data.row); T = null;
    const t = trxById(curId), ok = modalTotal(jget(t, 'modal_json', [])) === num(t.modal);
    toast(isModal ? (ok ? 'Rekap Belanja Modal tersimpan.' : 'Tersimpan, tetapi total Rekap Modal belum sama dengan SPTJM.') : 'Rekap PFK / NTPN tersimpan.', isModal && !ok ? 'warning' : 'success', 4000);
    render();
  }

  return {
    title: isModal ? 'Rekap Belanja Modal' : 'Rekap PFK / NTPN', filters: true,
    show(node, p) {
      el = node;
      if (p[0] && trxById(p[0])) { const t = trxById(p[0]); if (t.dana !== AppState.dana) setDana(t.dana); if (+t.tahun !== AppState.tahun) setTahun(+t.tahun); if (curId !== t.id) { curId = t.id; T = null; } }
      else if (T && (T.dana !== AppState.dana || +T.tahun !== AppState.tahun)) { curId = ''; T = null; }
      render();
    }
  };
}
registerPage('modal', makeRincianPage('modal'));
registerPage('pfk', makeRincianPage('pfk'));
registerPage('rincian', { title: 'Rekap Belanja Modal', filters: true, show(node, p) { location.replace('#/modal' + (p[0] ? '/' + p[0] : '')); } });
