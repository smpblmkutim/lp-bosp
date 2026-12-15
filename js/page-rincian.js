/* ============================================================================
   Modal & Pajak — unggah BKU, cek kesesuaian dengan SPTJM, isi Rekap Belanja Modal & PFK
   Rute: #/modal/ID · #/pfk/ID  (#/rincian lama dialihkan ke #/modal)
   ========================================================================== */
const JENIS_PAJAK = ['PPN', 'PPh 21', 'PPh 22', 'PPh 23', 'PPh 4(2)', 'Pajak Daerah'];

/** Terapkan hasil BKU ke objek transaksi (dipakai halaman Impor & halaman ini). */
function applyBkuTo(t, bku, a, fileName) {
  const S = a.S;
  t.bku_json = { nama: fileName || '', bulan: bku.bulan, tahun: bku.tahun, sumber: bku.sumber, S, waktu: new Date().toISOString() };
  const D = jget(t, 'dok_json', {});
  t.modal_json = mergeItems(jget(t, 'modal_json', []), pecahModal(a.modal, D), MODAL_MANUAL);
  t.pfk_json = mergeItems(jget(t, 'pfk_json', []), a.pfk, PFK_MANUAL);
  // kwitansi lama (satu per baris BKU) → kunci baru per No. BKU, agar isian penerima/tanggal tidak hilang
  const seen = {}, oldKw = jget(t, 'kw_json', []).map(k => { if (k.manual || !k.bukti || String(k.key || '').indexOf('B|') === 0) return k; const nk = 'B|' + k.bukti; if (seen[nk]) return null; seen[nk] = 1; return Object.assign({}, k, { key: nk }); }).filter(Boolean);
  t.kw_json = mergeItems(oldKw, a.kw || [], KW_MANUAL.filter(f => f !== 'jumlah' && f !== 'nama'));
  syncPesanan(t);
  terapkanDok(t);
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
  let el, T = null, curId = '', dirty = false, bkuChanged = false, dokChanged = false;

  function pickTrx(id) {
    let t = id && trxById(id);
    if (!t) { const l = trxList(AppState.dana, AppState.tahun).sort((a, b) => b.bulan - a.bulan); t = l[0] || null; }
    curId = t ? t.id : '';
    T = t ? Object.assign({}, t, { modal_json: JSON.parse(JSON.stringify(jget(t, 'modal_json', []))), pfk_json: JSON.parse(JSON.stringify(jget(t, 'pfk_json', []))), bku_json: jget(t, 'bku_json', null), kw_json: jget(t, 'kw_json', []), dok_json: JSON.parse(JSON.stringify(jget(t, 'dok_json', {}))) }) : null;
    dirty = false; bkuChanged = false; dokChanged = false;
    // dokumen SIPLah yang sudah ada → terapkan aturan terbaru (nama barang, pecahan per judul)
    if (T && !isModal) { const before = JSON.stringify(T.pfk_json); lengkapiUraianPfk(T.pfk_json); isiNtpn(T.pfk_json, T.dok_json || {}, T.modal_json); samakanUraianPfk(T.pfk_json, T); if (JSON.stringify(T.pfk_json) !== before) dirty = true; }
    if (T && Object.keys(T.dok_json || {}).length) { const before = JSON.stringify(T[LIST]); terapkanDok(T); if (JSON.stringify(T[LIST]) !== before) { dokChanged = true; dirty = true; } }
  }
  const field = (label, k, v, opt = {}) => '<label class="field field-sm ' + (opt.cls || '') + '"><span>' + label + '</span><input type="' + (opt.type || 'text') + '" data-k="' + k + '" value="' + esc(v || '') + '" placeholder="' + esc(opt.ph || '') + '" class="input h-9 text-body-sm' + (opt.mono ? ' font-mono' : '') + '"' + (opt.max ? ' maxlength="' + opt.max + '"' : '') + '>' + (opt.hint ? '<span class="text-[11px] font-normal" data-hint="' + k + '">' + opt.hint + '</span>' : '') + '</label>';

  /* ---------------------------------------------------------- kartu barang modal */
  function modalCard(m, i) {
    const first = m.bukti && T.modal_json.findIndex(y => y.bukti === m.bukti) === i;
    return '<article class="border border-border rounded-md p-sm sm:p-md flex flex-col gap-sm bg-surface" data-i="' + i + '">' +
      '<div class="flex items-start justify-between gap-sm"><div class="min-w-0"><div class="font-semibold text-body-md">' + (i + 1) + '. ' + esc(m.nama || 'Barang') + ' <span class="pill-final ml-1">' + esc(m.kib || 'B') + '</span></div>' +
      '<div class="text-label-sm text-on-surface-muted truncate">' + [m.bukti, m.rek, m.tgl_bku].filter(Boolean).map(esc).join(' · ') + (m.uraian_bku ? ' — ' + esc(m.uraian_bku) : '') + '</div>' + (first ? dokChips(T, m.bukti) : m.dok ? '<div class="text-[11px] text-on-surface-muted mt-1">Dari Surat Pesanan ' + esc(m.bukti) + '</div>' : '') + (m.dok_warn ? '<div class="alert-warning !py-1 mt-1 text-[12px]">' + ic('alert') + '<span>' + esc(m.dok_warn) + '</span></div>' : '') + '</div>' +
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
    if (isSiplah(p)) return '';
    const eb = String(p.ebilling || '').trim(), nt = String(p.ntpn || '').trim();
    return { eb: !eb ? '<span class="text-on-warning-container">Belum diisi (15 digit angka)</span>' : /^\d{15}$/.test(eb) ? '<span class="text-status-final-text">✓ 15 digit</span>' : '<span class="text-on-error-container">Kode billing biasanya 15 digit angka (sekarang ' + eb.length + ')</span>',
      nt: !nt ? '<span class="text-on-warning-container">Belum diisi (16 karakter)</span>' : /^[A-Z0-9]{16}$/i.test(nt) ? '<span class="text-status-final-text">✓ 16 karakter</span>' : '<span class="text-on-error-container">NTPN biasanya 16 huruf/angka (sekarang ' + nt.length + ')</span>' };
  }
  function autoNtpn(p) { return ntpnOf(Object.assign({}, p, { ntpn: '' })); }
  function sipHint(p) { return p.ntpn ? (p.ntpn_auto ? '<span class="text-status-final-text">Terisi otomatis dari ' + (p.inv_no ? 'Invoice' : 'BAST / Rekap Modal') + '</span>' : '') : autoNtpn(p) ? '<span class="text-status-final-text">Otomatis dari ' + (p.inv_no ? 'Invoice' : 'Rekap Modal') + ': ' + esc(autoNtpn(p)) + '</span>' : '<span class="text-on-warning-container">Belum diisi</span>'; }
  /** Belanja di BKU (satu per No. BKU) untuk pilihan No. BKU setoran pajak. */
  function bkuBelanja() {
    const seen = {}, out = [];
    jget(T, 'kw_json', []).concat(T.modal_json || []).forEach(k => { if (!k.bukti || seen[k.bukti]) return; seen[k.bukti] = 1; out.push({ bukti: k.bukti, tgl: k.tgl_bku || '', rek: String(k.rek || '').split(',')[0], uraian: k.uraian_bku || k.nama || '', jumlah: k.jumlah != null && k.key && String(k.key).indexOf('B|') === 0 ? k.jumlah : (k.harga || k.jumlah || 0) }); });
    return out.sort((a, b) => String(a.bukti).localeCompare(String(b.bukti), 'id', { numeric: true }));
  }
  /** No. BKU belanja: dropdown dari BKU (klik → semua pilihan selalu muncul); tanpa BKU → isian biasa. */
  function buktiField(p, sip) {
    const L = bkuBelanja(), cur = String(p.bukti || '');
    if (!L.length) return '<label class="field field-sm"><span>No. BKU belanja</span><input type="text" data-k="bukti" value="' + esc(cur) + '" placeholder="' + (sip ? 'BNU13' : 'BPU54') + '" class="input h-9 text-body-sm"></label>';
    const opts = L.map(b => '<option value="' + esc(b.bukti) + '"' + (b.bukti === cur ? ' selected' : '') + '>' + esc(b.bukti + ' · ' + fmt(b.jumlah) + ' · ' + String(b.uraian).slice(0, 60)) + '</option>').join('');
    return '<label class="field field-sm"><span>No. BKU belanja</span><select data-k="bukti" class="input h-9 text-body-sm' + (cur ? '' : ' border-amber') + '" title="' + esc(cur) + '">' +
      '<option value=""' + (cur ? '' : ' selected') + '>— Pilih No. BKU —</option>' + (cur && !L.some(b => b.bukti === cur) ? '<option value="' + esc(cur) + '" selected>' + esc(cur) + '</option>' : '') + opts + '</select></label>';
  }
  /** Uraian setoran dari uraian belanja di BKU: "Setor PPh 23 <uraian BKU>". */
  function uraianDariBku(it) {
    const b = bkuBelanja().find(x => x.bukti === String(it.bukti || '').trim()); if (!b) return false;
    it.tgl_bku = it.tgl_bku || b.tgl; it.uraian_bku = b.uraian;
    const u = String(it.uraian || '').trim();
    if (!u || it.uraian_bku_auto || /^Setor\s+(PPN|PPh\s*\d*(\(2\))?|Pajak Daerah)\s*$/i.test(u)) { it.uraian = 'Setor ' + (it.jenis || 'PPN') + ' ' + b.uraian.replace(/\s*\|\s*/g, ', '); it.uraian_bku_auto = true; }
    return true;
  }
  function pfkCard(p, i) {
    const sip = isSiplah(p), h = pfkHint(p), first = p.bukti && T.pfk_json.findIndex(y => y.bukti === p.bukti) === i;
    const v = p.bukti && dokOf(T, p.bukti).inv, vNil = v ? (p.jenis === 'PPN' ? v.ppn : /PPh\s*22/i.test(p.jenis) ? v.pph : null) : null;
    return '<article class="border border-border rounded-md p-sm sm:p-md flex flex-col gap-sm bg-surface" data-i="' + i + '">' +
      '<div class="flex items-start justify-between gap-sm"><div class="min-w-0"><div class="font-semibold text-body-md">' + (i + 1) + '. ' + esc(p.jenis) + ' — ' + esc(p.bukti || 'tanpa No. BKU') + ' <span class="' + (sip ? 'pill-final' : 'pill-draf') + ' ml-1" title="Ditentukan otomatis dari BKU">' + (sip ? 'SIPLah' : 'Non-SIPLah') + '</span></div><div class="text-label-sm text-on-surface-muted truncate">' + esc(p.tgl_bku || '') + (p.uraian_bku ? ' — ' + esc(p.uraian_bku) : '') + '</div>' + (p.bukti && (sip || first) ? (first ? dokChips(T, p.bukti) : '') : '') +
        '</div>' +
      '<div class="flex items-center gap-sm shrink-0"><span class="font-bold tabular-nums" data-tot>' + rp(p.nilai) + '</span><button type="button" class="icon-btn hover:!text-coral-red" data-del="' + i + '" title="Hapus">' + ic('trash') + '</button></div></div>' +
      '<div class="grid grid-cols-2 md:grid-cols-4 gap-sm">' +
        buktiField(p, sip) +
        '<label class="field field-sm"><span>Jenis pajak</span><select data-k="jenis" class="input h-9 text-body-sm">' + JENIS_PAJAK.map(j => '<option' + (j === p.jenis ? ' selected' : '') + '>' + j + '</option>').join('') + '</select></label>' +
        '<label class="field field-sm"><span>Nilai</span>' + numField('nilai', p.nilai, 'h-9 text-body-sm') + '</label>' +
        '<div class="field field-sm"><span>Nomor E-Billing</span>' + (sip ? '<div class="h-9 px-sm rounded-md bg-surface-subtle border border-border flex items-center text-body-sm">Belanja Siplah</div>' : '<input type="text" data-k="ebilling" value="' + esc(p.ebilling || '') + '" placeholder="028016812935100" maxlength="20" class="input h-9 text-body-sm font-mono"><span class="text-[11px] font-normal" data-hint="ebilling">' + h.eb + '</span>') + '</div>' +
        '<label class="field field-sm col-span-2 md:col-span-4"><span>Uraian pengeluaran</span><input type="text" data-k="uraian" value="' + esc(p.uraian) + '" class="input h-9 text-body-sm"><span class="text-[11px] text-on-surface-muted font-normal" data-ur>Tercetak: ' + esc(uraianPfk(p)) + '</span></label>' +
        field('Nomor Bukti Setoran (NTPN/STS)', 'ntpn', p.ntpn, { cls: 'col-span-2 md:col-span-4', mono: 1, max: 60, ph: sip ? (autoNtpn(p) || '13005280/INV/PO6AE7D78048178') : '7E23400PFCM2THTS', hint: sip ? sipHint(p) : h.nt }) +
      '</div></article>';
  }

  /* ---------------------------------------------------------- tampilan */
  function render() {
    if (!T || T.id !== curId || !trxById(curId)) pickTrx(curId);
    const list = trxList(AppState.dana, AppState.tahun).sort((a, b) => a.bulan - b.bulan);
    if (!T) { el.innerHTML = '<div class="p-md lg:p-lg"><section class="card p-xl flex flex-col items-center text-center gap-sm"><img src="icons/logo.svg" class="w-16 h-16" alt=""><p class="font-semibold">Belum ada data bulanan ' + esc(danaOf(AppState.dana).nama) + ' ' + AppState.tahun + '</p><p class="text-body-sm text-on-surface-muted">Impor SPTJM terlebih dahulu.</p><a href="#/impor" class="btn-primary btn-sm mt-sm">' + ic('upload') + 'Impor SPTJM & BKU</a></section></div>'; return; }
    const items = T[LIST], b = T.bku_json;
    const mt = modalTotal(T.modal_json), okM = mt === num(T.modal), pt = pfkTotal(T.pfk_json);
    const nonSip = T.pfk_json.filter(p => !isSiplah(p)), kosong = nonSip.filter(p => !p.ebilling || !p.ntpn).length;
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
        (b ? bkuCheckHtml(T) : '<div class="alert-warning">' + ic('alert') + '<span>Belum ada BKU untuk bulan ini.</span></div>') +
        '<a href="#/impor/edit/' + T.id + '" class="btn-outline btn-sm">' + ic('upload') + (b ? 'Ganti BKU' : 'Unggah BKU') + ' di Impor SPTJM & BKU</a>' +
        '<div class="pt-sm border-t border-border flex flex-col gap-sm"><span class="text-label-lg">Dokumen SIPLah</span><span class="text-label-sm text-on-surface-muted">' + (isModal ? 'Unggah Surat Pesanan / BAST / Invoice: nomor & tanggal pesanan, BAST, invoice, serta rincian barang terisi otomatis.' : 'Unggah Invoice (atau SP/BAST): nomor invoice terisi otomatis dan PPN/PPh dicocokkan dengan setoran.') + '</span><label class="btn-outline btn-sm cursor-pointer"><input type="file" accept="application/pdf" multiple class="sr-only" data-dokall>' + ic('upload') + 'Unggah SP / BAST / Invoice</label></div></section>' +
            '<section class="xl:col-span-8 card p-md flex flex-col gap-md"><div class="flex flex-wrap items-center justify-between gap-sm pb-sm border-b border-border"><h2 class="font-headline text-title-md">' + (isModal ? 'Daftar Barang Modal' : 'Daftar Setoran Pajak (PFK)') + '</h2><button type="button" class="btn-outline btn-sm" data-add>' + ic('plus') + (isModal ? 'Tambah barang' : 'Tambah setoran') + '</button></div>' +
        (items.length ? items.map(isModal ? modalCard : pfkCard).join('')
          : '<p class="text-body-sm text-on-surface-muted">' + (isModal ? (num(T.modal) ? 'Belum ada rincian barang. Unggah BKU di menu Impor SPTJM & BKU, atau tambah manual.' : 'Tidak ada belanja modal bulan ini — Rekap Modal tercetak "NIHIL".') : 'Belum ada setoran pajak. Unggah BKU di menu Impor SPTJM & BKU, atau tambah manual — bila memang tidak ada, Rekap PFK tercetak "NIHIL".') + '</p>') + '</section></div></div>' +
      '<div class="sticky-bar"><span class="mr-auto text-label-sm text-on-surface-muted" data-dirty>' + stateText() + '</span><a href="#/cetak/' + T.id + '" class="btn-outline">' + ic('printer') + 'Cetak</a><button type="button" class="btn-primary px-lg" data-save>Simpan</button></div>';
    bind();
    if (dirty && !AS.pending()) AS.schedule();
  }
  let ver = 0, lastState = '';
  const stateText = () => lastState === 'saving' ? 'Menyimpan otomatis…' : lastState === 'error' ? 'Gagal menyimpan otomatis — klik Simpan' : lastState === 'saved' ? 'Tersimpan otomatis ' + new Date().toTimeString().slice(0, 5) : (dirty ? 'Menunggu simpan otomatis…' : 'Tersimpan');
  const AS = registerAutoSaver(autoSaver(silent => save(silent), st => { lastState = st; const d = el && $('[data-dirty]', el); if (d) { d.textContent = stateText(); d.classList.toggle('text-coral-red', st === 'error'); } }, mode));
  function markDirty() { dirty = true; ver++; lastState = ''; const d = $('[data-dirty]', el); if (d) d.textContent = 'Menunggu simpan otomatis…'; AS.schedule(); }
  function refreshSum() {
    const s = $('[data-sum]', el); if (!s) return;
    if (isModal) { const mt = modalTotal(T.modal_json), ok = mt === num(T.modal); s.textContent = fmt(mt) + ' / ' + fmt(T.modal) + ' ' + (ok ? '✓' : '✗'); s.parentElement.className = 'px-md py-sm rounded-md border ' + (ok ? 'border-accent-teal/40 bg-status-final-bg text-status-final-text' : 'border-coral-red bg-error-container text-on-error-container'); }
    else { const b = T.bku_json, pt = pfkTotal(T.pfk_json); s.textContent = fmt(pt) + (b && b.S ? ' / ' + fmt(b.S.pajakSetor) + (pt === num(b.S.pajakSetor) ? ' ✓' : ' ✗') : ''); }
  }

  function bind() {
    $('[data-bulan]', el).onchange = async e => {
      if (AS.pending()) await AS.flush();
      curId = e.target.value; T = null; history.replaceState(null, '', '#/' + mode + '/' + curId); render();
    };
    const arr = T[LIST];
    $$('[data-i]', el).forEach(card => {
      const it = arr[+card.dataset.i];
      $$('input[data-k], select[data-k]', card).forEach(inp => inp.addEventListener(inp.tagName === 'SELECT' ? 'change' : 'input', () => {
        const k = inp.dataset.k; it[k] = k === 'jumlah' ? Math.max(1, num(inp.value)) : inp.value;
        if (k === 'jenis') { it.pusat = it.jenis !== 'Pajak Daerah'; if (it.uraian) it.uraian = it.uraian.replace(/^Setor\s+(PPN|PPh\s*\d*(\(2\))?|Pajak Daerah)/i, 'Setor ' + it.jenis); }
        if (k === 'po' || k === 'inv') syncPesanan(T, isModal ? 'modal' : 'pfk');
        if (k === 'ntpn') it.ntpn_auto = false;
        if (k === 'bukti' && !isModal && uraianDariBku(it)) { const ui = $('input[data-k="uraian"]', card); if (ui) ui.value = it.uraian; inp.classList.toggle('border-amber', !it.bukti); }
        if (k === 'uraian') { it.uraian_auto = false; it.uraian_bku_auto = false; }
        it.manual = it.manual || !it.key; markDirty();
        if (k === 'jumlah') $('[data-sat]', card).textContent = rp(hargaSatuan(it));
        const u = $('[data-ur]', card); if (u && (k === 'uraian' || k === 'ntpn' || k === 'bukti')) u.textContent = 'Tercetak: ' + uraianPfk(it);
        const h = $('[data-hint="' + k + '"]', card); if (h) { const hh = pfkHint(it); h.innerHTML = isSiplah(it) ? sipHint(it) : (k === 'ebilling' ? hh.eb : hh.nt); }
        if (inp.tagName === 'SELECT') render();
      }));
      bindNumInputs(card, (k, v) => { it[k] = v; markDirty(); const s = $('[data-sat]', card); if (s) s.textContent = rp(hargaSatuan(it)); $('[data-tot]', card).textContent = rp(v); refreshSum(); });
    });
    $$('[data-del]', el).forEach(btn => btn.onclick = () => { arr.splice(+btn.dataset.del, 1); markDirty(); render(); });
    $('[data-add]', el).onclick = () => {
      arr.push(isModal ? { key: 'M' + Date.now(), manual: true, bukti: '', rek: '5.2.02.', nama: '', jumlah: 1, harga: 0, kib: 'B', tgl_spb: '', po: '', inv: '', tgl_batb: '', bast: '', merk: '', penulis: '', type: '', ukuran: '', bahan: '' }
        : { key: 'P' + Date.now(), manual: true, bukti: '', jenis: 'PPh 23', pusat: true, nilai: 0, uraian: 'Setor PPh 23 ', ebilling: '', ntpn: '' });
      markDirty(); render();
      const last = $$('[data-i]', el).pop(); if (last) last.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    $('[data-save]', el).onclick = e => busy(e.currentTarget, 'Menyimpan…', async () => { await AS.flush(); await save(false); });
    const dokDone = () => { dokChanged = true; markDirty(); render(); };
    bindDokChips(el, T, dokDone);
    const da = $('[data-dokall]', el); if (da) da.onchange = async () => { if (!da.files.length) return; const n = await unggahDokSiplah(T, da.files); if (n) dokDone(); };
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

  async function save(silent) {
    if (!T) return true;
    const v = ver, b0 = bkuChanged, d0 = dokChanged, orig = trxById(T.id);
    // gabungkan dengan data terbaru agar daftar di halaman lain tidak tertimpa
    const merged = { modal_json: jget(orig, 'modal_json', []), pfk_json: jget(orig, 'pfk_json', []) };
    merged[LIST] = T[LIST];
    merged.kw_json = jget(orig, 'kw_json', []);
    if (b0) { merged.modal_json = T.modal_json; merged.pfk_json = T.pfk_json; merged.kw_json = jget(T, 'kw_json', []); }
    // dokumen terbaru (mungkin baru diunggah di menu lain) → selalu terapkan ke daftar yang akan disimpan
    merged.dok_json = d0 ? T.dok_json : jget(orig, 'dok_json', {});
    terapkanDok(merged);
    syncPesanan(merged, isModal ? 'modal' : 'pfk');
    const row = Object.assign({}, orig, { modal_json: JSON.stringify(merged.modal_json), pfk_json: JSON.stringify(merged.pfk_json), kw_json: JSON.stringify(merged.kw_json), bku_json: T.bku_json ? JSON.stringify(T.bku_json) : (orig.bku_json || '') });
    if (d0) row.dok_json = JSON.stringify(T.dok_json);
    row.pecahan = pecahanOf(orig);
    const res = await api('saveTrx', { row });
    if (!res.success) { if (!silent) toast(res.message || 'Gagal menyimpan.', 'error'); return false; }
    upsertLocal('trx', res.data.row);
    if (ver === v) {
      dirty = false; bkuChanged = false; dokChanged = false;
      // hasil tersimpan berbeda dari tampilan (mis. NTPN/dokumen dari menu lain) → tampilkan yang terbaru
      const f = trxById(T.id);
      if (silent && (JSON.stringify(jget(f, LIST, [])) !== JSON.stringify(T[LIST]) || JSON.stringify(jget(f, 'dok_json', {})) !== JSON.stringify(T.dok_json || {}))) { T = null; lastState = 'saved'; render(); }
    }
    if (silent) return true;
    T = null; lastState = 'saved';
    const t = trxById(curId), ok = modalTotal(jget(t, 'modal_json', [])) === num(t.modal);
    toast(isModal ? (ok ? 'Rekap Belanja Modal tersimpan.' : 'Tersimpan, tetapi total Rekap Modal belum sama dengan SPTJM.') : 'Rekap PFK / NTPN tersimpan.', isModal && !ok ? 'warning' : 'success', 4000);
    render();
    return true;
  }

  return {
    title: isModal ? 'Rekap Belanja Modal' : 'Rekap PFK / NTPN', filters: true,
    show(node, p) {
      el = node;
      if (T && !AS.pending()) T = null;   // muat ulang dari data terbaru (mungkin diubah di menu lain)
      if (p[0] && trxById(p[0])) { const t = trxById(p[0]); if (t.dana !== AppState.dana) setDana(t.dana); if (+t.tahun !== AppState.tahun) setTahun(+t.tahun); if (curId !== t.id) { curId = t.id; T = null; } }
      else if (T && (T.dana !== AppState.dana || +T.tahun !== AppState.tahun)) { curId = ''; T = null; }
      render();
    }
  };
}
registerPage('modal', makeRincianPage('modal'));
registerPage('pfk', makeRincianPage('pfk'));
registerPage('rincian', { title: 'Rekap Belanja Modal', filters: true, show(node, p) { location.replace('#/modal' + (p[0] ? '/' + p[0] : '')); } });
