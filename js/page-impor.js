/* ============================================================================
   Impor SPTJM & BKU + Periksa & Lengkapi (juga dipakai untuk mengubah data)
   Rute: #/impor · #/impor/edit/ID · #/impor/baru/DANA/TAHUN/BULAN
   ========================================================================== */
const ImporPage = (() => {
  let F = null, key = '', el = null;
  const NUMS = ['saldo_awal', 'terima1', 'terima2', 'operasi_arkas', 'pegawai', 'operasional', 'modal', 'modal_pm', 'modal_atl', 'modal_gb', 'tunai', 'bank', 'surat_berharga', 'aset_buku', 'anggaran'];

  function blank(dana, th, bl) {
    const f = { id: '', dana, tahun: th, bulan: bl, status: 'Draf', tgl_ttd: '', tgl_manual: '', tgl_tutup_lalu: '', pecahan: {}, penjelasan: '', sumber_id: '', sumber_nama: '', _arkas: {}, _read: {} };
    NUMS.forEach(k => { f[k] = 0; });
    const prev = bl > 1 ? trxOf(dana, th, bl - 1) : trxOf(dana, th - 1, 12);
    if (prev) { f.saldo_awal = num(prev.sisa); f._arkas.saldo_awal = 'bulan lalu'; }
    const pa = trxList(dana, th).find(t => num(t.anggaran)); if (pa) f.anggaran = num(pa.anggaran);
    return f;
  }
  function fromTrx(t) {
    const f = Object.assign({}, t, { pecahan: Object.assign({}, pecahanOf(t)), _arkas: {}, _read: {} });
    NUMS.forEach(k => { f[k] = num(t[k]); });
    return f;
  }
  /** Periode yang sudah pernah disimpan → muat datanya (pecahan, BKU, rekap ikut), agar tidak tertimpa kosong. */
  function formFor(dana, th, bl) { const ex = trxOf(dana, th, bl); return ex ? fromTrx(ex) : blank(dana, th, bl); }
  const hasPec = p => Object.keys(p || {}).some(k => num(p[k]) > 0);
  function nextBulan(dana, th) {
    const done = new Set(trxList(dana, th).map(t => +t.bulan));
    const now = new Date(); let b = th === now.getFullYear() ? now.getMonth() + 1 : 1;
    for (let i = 1; i <= 12; i++) if (!done.has(i)) { if (i >= b - 1) return i; }
    return Math.min(12, b);
  }

  /* ---------------------------------------------------------- hitung & validasi */
  function calc() {
    F.jml_terima = num(F.terima1) + num(F.terima2);
    F.jml_keluar = num(F.operasi_arkas) + num(F.modal);
    F.sisa = num(F.saldo_awal) + F.jml_terima - F.jml_keluar;
    F._pecahan = DENOM_K.reduce((a, d) => a + d * num(F.pecahan['k' + d]), 0) + DENOM_L.reduce((a, d) => a + d * num(F.pecahan['l' + d]), 0);
    if (!F.tgl_manual) F.tgl_ttd = defaultTTD(+F.tahun, +F.bulan);
  }
  function checks() {
    const c = [];
    const ok = (cond, txt, bad, lvl = 'err') => c.push({ ok: cond, txt, bad, lvl });
    // belum ada SPTJM / angka sama sekali → validasi menunggu, jangan centang hijau
    const ada = !!(F.sumber_nama || F.id || NUMS.some(k => k !== 'saldo_awal' && k !== 'anggaran' && num(F[k])));
    if (!ada) {
      c.push({ ok: false, lvl: 'wait', txt: 'Menunggu SPTJM', bad: 'Unggah SPTJM ' + BULAN[F.bulan - 1] + ' ' + F.tahun + ' (atau isi angka manual). Validasi rekonsiliasi tampil setelah angka terisi.' });
      const bk0 = jget(F, 'bku_json', null);
      ok(!!(bk0 && bk0.S), 'BKU bulan ini sudah diunggah', 'Unggah PDF BKU ' + BULAN[F.bulan - 1] + ' ' + F.tahun + ' dari ARKAS (wajib).');
      return c;
    }
    ok(num(F.pegawai) + num(F.operasional) === num(F.operasi_arkas), 'Belanja Pegawai + Operasional = Belanja Operasi ARKAS', 'Selisih ' + rp(num(F.pegawai) + num(F.operasional) - num(F.operasi_arkas)) + ' — periksa rincian belanja operasi.');
    ok(num(F.modal_pm) + num(F.modal_atl) + num(F.modal_gb) === num(F.modal), 'Rincian Belanja Modal = Belanja Modal ARKAS', 'Selisih ' + rp(num(F.modal_pm) + num(F.modal_atl) + num(F.modal_gb) - num(F.modal)) + ' — periksa rincian belanja modal.');
    ok(F.sisa === num(F.tunai) + num(F.bank) + num(F.surat_berharga), 'Saldo Awal + Penerimaan − Pengeluaran = Tunai + Bank', 'Sisa dana ' + rp(F.sisa) + ' tidak sama dengan kas ' + rp(num(F.tunai) + num(F.bank) + num(F.surat_berharga)) + '.');
    ok(F._pecahan === num(F.tunai), 'Rincian pecahan = Sisa Kas Tunai', 'Total pecahan ' + rp(F._pecahan) + ', kas tunai ' + rp(F.tunai) + '.');
    const prev = +F.bulan > 1 ? trxOf(F.dana, +F.tahun, +F.bulan - 1) : trxOf(F.dana, +F.tahun - 1, 12);
    if (prev) ok(num(prev.sisa) === num(F.saldo_awal), 'Saldo awal = sisa dana bulan lalu (' + rp(prev.sisa) + ')', 'Saldo awal berbeda dengan sisa ' + BULAN[prev.bulan - 1] + ' ' + rp(prev.sisa) + '.', 'warn');
    if (F._read.jml_terima !== undefined) ok(F._read.jml_terima === F.jml_terima, 'Jumlah Penerimaan sesuai ARKAS', 'ARKAS mencatat ' + rp(F._read.jml_terima) + '.', 'warn');
    if (F._read.jml_keluar !== undefined) ok(F._read.jml_keluar === F.jml_keluar, 'Jumlah Pengeluaran sesuai ARKAS', 'ARKAS mencatat ' + rp(F._read.jml_keluar) + '.', 'warn');
    const bk = jget(F, 'bku_json', null);
    ok(!!(bk && bk.S), 'BKU bulan ini sudah diunggah', 'Unggah PDF BKU ' + BULAN[F.bulan - 1] + ' ' + F.tahun + ' dari ARKAS (wajib).');
    if (bk && bk.bulan && bk.tahun) ok(+bk.bulan === +F.bulan && +bk.tahun === +F.tahun, 'Periode BKU sama dengan SPTJM', 'BKU yang diunggah bulan ' + BULAN[bk.bulan - 1] + ' ' + bk.tahun + '.');
    if (F.bku_json && F.bku_json.S) {
      const bad = bkuChecks(F.bku_json.S, F).filter(x => !x.ok && !x.skip);
      ok(!bad.length, 'Angka sesuai dengan BKU', 'Berbeda: ' + bad.map(x => x.label + ' (BKU ' + fmt(x.bku) + ')').join(', ') + '.', 'warn');
      const mt = modalTotal(jget(F, 'modal_json', []));
      ok(mt === num(F.modal), 'Total Rekap Belanja Modal = Belanja Modal SPTJM', 'Rekap Modal ' + rp(mt) + ' ≠ SPTJM ' + rp(F.modal) + '.', 'warn');
    }
    return c;
  }

  /* ---------------------------------------------------------- tampilan */
  const tag = k => F._arkas[k] ? '<span class="tag-arkas" data-tag="' + k + '">' + (F._arkas[k] === true ? 'dari ARKAS' : esc(F._arkas[k])) + '</span>' : '<span data-tag="' + k + '"></span>';
  const fieldNum = (k, label, small) => '<label class="field field-sm"><span class="flex items-center justify-between gap-xs">' + label + tag(k) + '</span>' + numField(k, F[k], small ? 'text-body-sm' : '') + '</label>';

  function render() {
    calc();
    const dup = !F.id && trxOf(F.dana, +F.tahun, +F.bulan);
    const yrs = []; for (let y = new Date().getFullYear() + 1; y >= new Date().getFullYear() - 3; y--) yrs.push(y);
    const denomRow = (pre, d) => { const q = num(F.pecahan[pre + d]); return '<div class="grid grid-cols-12 items-center gap-xs text-body-sm"><span class="col-span-4 tabular-nums">' + fmt(d) + '</span><input type="number" min="0" inputmode="numeric" data-pec="' + pre + d + '" value="' + (q || '') + '" placeholder="0" class="col-span-3 h-9 px-xs rounded border border-border text-body-sm tabular-nums text-right focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"><span class="col-span-5 tabular-nums text-right font-medium" data-sub="' + pre + d + '">' + fmt(q * d) + '</span></div>'; };

    el.innerHTML = '<div class="p-md lg:p-lg flex flex-col gap-md lg:gap-lg">' +
      '<nav aria-label="Tahapan" class="card px-md lg:px-lg py-md"><ol class="grid grid-cols-3 gap-sm items-center text-label-sm">' +
        '<li class="flex items-center gap-sm"><span class="w-7 h-7 rounded-full bg-status-final-bg text-status-final-text flex items-center justify-center">' + ic('check', 'w-4 h-4', 2.4) + '</span><span class="font-semibold text-status-final-text hidden sm:inline">1 Pilih Periode</span></li>' +
        '<li class="flex items-center gap-sm"><span class="w-7 h-7 rounded-full flex items-center justify-center ' + (F.sumber_nama || F.id ? 'bg-status-final-bg text-status-final-text' : 'bg-primary/10 text-primary font-bold') + '">' + (F.sumber_nama || F.id ? ic('check', 'w-4 h-4', 2.4) : '2') + '</span><span class="font-semibold hidden sm:inline ' + (F.sumber_nama || F.id ? 'text-status-final-text' : 'text-primary') + '">2 Unggah File</span></li>' +
        '<li class="flex items-center gap-sm"><span class="w-7 h-7 rounded-full bg-primary text-on-primary flex items-center justify-center font-bold">3</span><span class="font-semibold text-primary hidden sm:inline">3 Periksa &amp; Lengkapi</span></li></ol></nav>' +
      '<div class="grid grid-cols-1 lg:grid-cols-12 gap-md lg:gap-lg items-start">' +
      /* ----- kiri: sumber file */
      '<section class="lg:col-span-5 card p-md lg:p-lg flex flex-col gap-md lg:sticky lg:top-20">' +
        '<h2 class="card-h">' + (F.id ? 'Ubah Data Bulanan' : 'Sumber File') + '</h2>' +
        '<div class="grid grid-cols-1 gap-sm"><label class="field field-sm"><span>Jenis Dana</span><select data-f="dana" class="input">' + danaAktif().map(d => '<option value="' + d.kode + '"' + (d.kode === F.dana ? ' selected' : '') + '>' + esc(d.nama) + '</option>').join('') + '</select></label>' +
        '<div class="grid grid-cols-2 gap-sm"><label class="field field-sm"><span>Bulan</span><select data-f="bulan" class="input">' + BULAN.map((b, i) => '<option value="' + (i + 1) + '"' + (i + 1 === +F.bulan ? ' selected' : '') + '>' + b + '</option>').join('') + '</select></label>' +
        '<label class="field field-sm"><span>Tahun</span><select data-f="tahun" class="input tabular-nums">' + yrs.map(y => '<option' + (y === +F.tahun ? ' selected' : '') + '>' + y + '</option>').join('') + '</select></label></div></div>' +
        (dup ? '<div class="alert-warning">' + ic('alert') + '<div class="flex-1">Data ' + BULAN[F.bulan - 1] + ' ' + F.tahun + ' sudah ada. Menyimpan akan <b>menimpa</b> data lama. <a class="underline font-semibold" href="#/impor/edit/' + dup.id + '">Ubah data lama</a></div></div>' : '') +
        '<label id="drop" class="border-2 border-dashed border-border hover:border-primary rounded-md p-md bg-surface-subtle/60 transition-colors flex flex-col gap-sm cursor-pointer">' +
          '<input type="file" id="file-in" accept="application/pdf,image/*" class="sr-only">' +
          (F.sumber_nama ? '<div class="flex items-center justify-between gap-sm bg-surface border border-border rounded p-sm"><div class="flex items-center gap-sm min-w-0"><span class="w-8 h-8 rounded bg-error-container text-coral-red flex items-center justify-center">' + ic('file') + '</span><div class="min-w-0"><div class="text-body-sm font-semibold truncate">' + esc(F.sumber_nama) + '</div><div class="text-label-sm text-on-surface-muted" id="up-status">' + (F.sumber_id ? 'Tersimpan di Drive' : (F._uploading ? 'Mengunggah ke Drive…' : '')) + '</div></div></div><span class="pill-final shrink-0">' + (F._foundN != null ? F._foundN + '/9 terbaca' : 'Terbaca') + '</span></div>' +
            '<div class="flex items-center justify-between text-label-sm text-on-surface-muted"><span>Seret / ketuk untuk ganti file</span><span class="text-primary font-semibold">Ganti file</span></div>'
          : '<div class="flex flex-col items-center text-center gap-xs py-md"><span class="w-11 h-11 rounded-full bg-primary/10 text-primary flex items-center justify-center">' + ic('upload', 'w-5 h-5') + '</span><span class="text-body-md font-semibold">Unggah SPTJM dari ARKAS</span><span class="text-label-sm text-on-surface-muted">PDF (disarankan) atau foto/gambar · seret ke sini atau ketuk</span></div>') +
        '</label>' +
        '<div id="read-status"></div>' +
        (F._thumb ? '<img src="' + F._thumb + '" alt="Pratinjau berkas" class="w-full max-h-72 object-contain border border-border rounded-md bg-surface-subtle">' : '') +
        '<div class="pt-sm border-t border-border flex flex-col gap-sm"><div class="flex items-center justify-between"><span class="text-label-lg">BKU <span class="text-label-sm text-coral-red font-semibold">(wajib)</span></span>' + (F.bku_json ? '<span class="flex gap-sm' + (F.id ? '' : ' hidden') + '"><a href="#/modal/' + (F.id || '') + '" class="text-label-sm text-primary font-semibold">Rekap Modal →</a><a href="#/pfk/' + (F.id || '') + '" class="text-label-sm text-primary font-semibold">PFK →</a><a href="#/kwitansi/' + (F.id || '') + '" class="text-label-sm text-primary font-semibold">Kwitansi →</a></span>' : '') + '</div>' +
          '<label id="bku-drop" class="border-2 border-dashed ' + (F.bku_json ? 'border-border' : 'border-amber') + ' hover:border-primary rounded-md p-sm bg-surface-subtle/60 flex items-center gap-sm cursor-pointer"><input type="file" id="bku-in" accept="application/pdf" class="sr-only"><span class="w-8 h-8 rounded bg-primary/10 text-primary flex items-center justify-center">' + ic('file') + '</span><span class="text-body-sm"><b>' + (F.bku_json ? 'Ganti BKU' : 'Unggah BKU (PDF)') + '</b><span class="block text-label-sm text-on-surface-muted">Mencocokkan angka SPTJM & mengisi rincian belanja, Rekap Modal, PFK, dan Kwitansi</span></span></label>' +
          '<div id="bku-st"></div>' + (F.bku_json ? bkuCheckHtml(Object.assign({}, F, { jml_terima: num(F.terima1) + num(F.terima2), jml_keluar: num(F.operasi_arkas) + num(F.modal), sisa: num(F.saldo_awal) + num(F.terima1) + num(F.terima2) - num(F.operasi_arkas) - num(F.modal) })) : '') + '</div>' +
        '<p class="text-label-sm text-on-surface-muted">Hanya angka yang diambil dari SPTJM ARKAS (saldo awal, penerimaan, pengeluaran, sisa dana). Identitas sekolah, DPA, SK, dan pejabat diambil dari menu Pengaturan. Anda juga bisa mengisi angka secara manual tanpa file.</p>' +
      '</section>' +
      /* ----- kanan */
      '<div class="lg:col-span-7 flex flex-col gap-md lg:gap-lg">' +
        '<section class="card p-md lg:p-lg flex flex-col gap-lg"><div class="flex items-center justify-between gap-sm pb-sm border-b border-border"><h2 class="font-headline text-title-md">Periksa &amp; Lengkapi</h2><span class="text-label-sm text-on-surface-muted">' + BULAN[F.bulan - 1] + ' ' + F.tahun + ' · ' + esc(danaOf(F.dana).nama) + '</span></div>' +
          '<div class="flex flex-col gap-sm"><h3 class="text-label-lg pb-xs border-b border-border">A. Saldo Awal</h3>' + fieldNum('saldo_awal', 'Saldo Awal Bulan ' + BULAN[F.bulan - 1]) + '</div>' +
          '<div class="flex flex-col gap-sm"><h3 class="text-label-lg pb-xs border-b border-border">B. Penerimaan</h3><div class="grid grid-cols-1 sm:grid-cols-3 gap-sm">' + fieldNum('terima1', 'Tahap I', 1) + fieldNum('terima2', 'Tahap II', 1) +
            '<div class="field field-sm"><span>Jumlah Penerimaan</span><div class="h-10 px-sm rounded-md bg-surface-subtle border border-border flex items-center justify-end font-bold tabular-nums" data-out="jml_terima">' + rp(F.jml_terima) + '</div></div></div></div>' +
          '<div class="flex flex-col gap-md"><h3 class="text-label-lg pb-xs border-b border-border">C. Pengeluaran</h3>' +
            '<div class="flex flex-col gap-sm bg-surface-subtle/60 border border-border rounded-md p-sm sm:p-md">' + fieldNum('operasi_arkas', 'Belanja Operasi (ARKAS)') +
              '<div class="grid grid-cols-2 gap-sm">' + fieldNum('pegawai', 'Belanja Pegawai', 1) + fieldNum('operasional', 'Belanja Operasional', 1) + '</div></div>' +
            '<div class="flex flex-col gap-sm bg-surface-subtle/60 border border-border rounded-md p-sm sm:p-md">' + fieldNum('modal', 'Belanja Modal (ARKAS)') +
              '<div class="grid grid-cols-1 sm:grid-cols-3 gap-sm">' + fieldNum('modal_pm', 'Peralatan &amp; Mesin', 1) + fieldNum('modal_atl', 'Aset Tetap Lainnya', 1) + fieldNum('modal_gb', 'Gedung &amp; Bangunan', 1) + '</div></div>' +
            '<div class="flex items-center justify-between gap-md"><span class="text-body-md font-semibold">Jumlah Pengeluaran</span><span class="text-title-md font-bold tabular-nums" data-out="jml_keluar">' + rp(F.jml_keluar) + '</span></div></div>' +
          '<div class="flex flex-col gap-sm"><h3 class="text-label-lg pb-xs border-b border-border flex items-center justify-between">D. Sisa Dana <span class="tabular-nums" data-out="sisa">' + rp(F.sisa) + '</span></h3><div class="grid grid-cols-2 gap-sm">' + fieldNum('tunai', 'Kas Tunai', 1) + fieldNum('bank', 'Bank', 1) + '</div></div>' +
        '</section>' +
        '<section class="card p-md lg:p-lg flex flex-col gap-md"><div class="flex items-center justify-between gap-sm pb-sm border-b border-border"><h2 class="font-headline text-title-md">Rincian Pecahan Kas Tunai</h2><span class="text-label-sm text-on-surface-muted">jumlah lembar / keping</span></div>' +
          '<div class="grid grid-cols-1 sm:grid-cols-2 gap-lg"><div class="flex flex-col gap-xs"><span class="text-label-sm text-on-surface-muted pb-xs border-b border-border">Uang Kertas (lembar)</span>' + DENOM_K.map(d => denomRow('k', d)).join('') + '</div>' +
          '<div class="flex flex-col gap-xs"><span class="text-label-sm text-on-surface-muted pb-xs border-b border-border">Uang Logam (keping)</span>' + DENOM_L.map(d => denomRow('l', d)).join('') + '</div></div>' +
          '<div class="pt-sm border-t border-border flex justify-end"><span id="pec-total" class="pill text-label-lg px-md py-xs tabular-nums"></span></div></section>' +
        '<section class="card p-md lg:p-lg flex flex-col gap-md"><h2 class="card-h">Validasi Rekonsiliasi</h2><ul id="checks" class="flex flex-col gap-sm"></ul>' +
          '<div class="pt-sm border-t border-border flex flex-wrap items-center justify-between gap-md"><div class="flex flex-col gap-xs"><span class="text-label-lg">Tanggal Tanda Tangan</span><span class="text-label-sm text-on-surface-muted" id="ttd-hint"></span></div>' +
          '<div class="flex items-center gap-md"><span class="text-body-md font-semibold tabular-nums" id="ttd-show"></span><input type="date" id="ttd-in" class="input h-9 w-44" hidden><button type="button" id="ttd-btn" class="text-label-sm font-semibold text-primary hover:underline"></button></div></div></section>' +
        '<details class="card p-md lg:p-lg group"' + (num(F.anggaran) || num(F.surat_berharga) || num(F.aset_buku) || F.penjelasan ? ' open' : '') + '><summary class="cursor-pointer font-headline text-title-md list-none flex items-center justify-between">Data Tambahan (opsional)' + ic('down', 'w-4 h-4 group-open:rotate-180 transition-transform') + '</summary>' +
          '<div class="grid grid-cols-1 sm:grid-cols-2 gap-sm mt-md">' + fieldNum('anggaran', 'Jumlah Anggaran Tahunan (LRA)', 1) + fieldNum('surat_berharga', 'Surat Berharga dll', 1) + fieldNum('aset_buku', 'Aset Lainnya (Buku) — Register SP2B', 1) +
          '<label class="field field-sm"><span>Tanggal Penutupan Kas Yang Lalu</span><input type="date" data-f="tgl_tutup_lalu" value="' + esc(F.tgl_tutup_lalu) + '" class="input"></label>' +
          '<label class="field field-sm sm:col-span-2"><span>Penjelasan Perbedaan Kas (Register Penutupan Kas)</span><input type="text" data-f="penjelasan" value="' + esc(F.penjelasan) + '" class="input" placeholder="Kosongkan bila tidak ada perbedaan"></label></div></details>' +
      '</div></div></div>' +
      '<div class="sticky-bar"><span class="mr-auto text-label-sm text-on-surface-muted hidden sm:inline" id="save-hint"></span><button type="button" class="btn-ghost" data-act="batal">Batal</button><button type="button" class="btn-outline" data-act="draf">Simpan sebagai Draf</button><button type="button" class="btn-primary px-lg" data-act="final">Simpan Final</button></div>';

    bind();
    refresh();
  }

  function refresh() {
    calc();
    const set = (k, v) => { const e = $('[data-out="' + k + '"]', el); if (e) e.textContent = v; };
    set('jml_terima', rp(F.jml_terima)); set('jml_keluar', rp(F.jml_keluar)); set('sisa', rp(F.sisa));
    const pt = $('#pec-total', el), okP = F._pecahan === num(F.tunai), kosong = !F.sumber_nama && !F.id && !num(F.tunai) && !F._pecahan;
    pt.className = 'pill text-label-lg px-md py-xs tabular-nums ' + (kosong ? 'bg-surface-subtle text-on-surface-muted' : okP ? 'bg-status-final-bg text-status-final-text' : 'bg-error-container text-on-error-container');
    pt.textContent = 'Total ' + fmt(F._pecahan) + (kosong ? ' · menunggu SPTJM' : okP ? ' = Sisa Kas Tunai ✓' : ' ≠ Sisa Kas Tunai (' + fmt(F.tunai) + ')');
    const cs = checks();
    $('#checks', el).innerHTML = cs.map(c => c.ok
      ? '<li class="flex items-center gap-sm px-md py-sm rounded bg-status-final-bg text-status-final-text">' + ic('checkCircle', 'w-4 h-4', 2.2) + '<span class="text-body-sm font-semibold">' + c.txt + ' ✓</span></li>'
      : c.lvl === 'wait' ? '<li class="flex items-start gap-sm px-md py-sm rounded border border-border bg-surface-subtle text-on-surface-muted">' + ic('info', 'w-4 h-4 mt-0.5', 2.2) + '<div><div class="text-body-sm font-semibold">' + c.txt + '</div><div class="text-label-sm">' + c.bad + '</div></div></li>'
      : '<li class="flex items-start gap-sm px-md py-sm rounded border ' + (c.lvl === 'warn' ? 'border-amber bg-warning-container text-on-warning-container' : 'border-coral-red bg-error-container text-on-error-container') + '">' + ic(c.lvl === 'warn' ? 'alert' : 'xCircle', 'w-4 h-4 mt-0.5', 2.2) + '<div><div class="text-body-sm font-semibold">' + c.txt + '</div><div class="text-label-sm">' + c.bad + '</div></div></li>').join('');
    const errs = cs.filter(c => !c.ok && c.lvl !== 'warn').length;
    $('#save-hint', el).textContent = errs ? errs + ' validasi belum sesuai — hanya bisa disimpan sebagai Draf' : 'Semua validasi sesuai';
    $('#ttd-show', el).textContent = fmtTgl(F.tgl_ttd);
    $('#ttd-hint', el).textContent = F.tgl_manual ? 'Diatur manual' : 'Otomatis: hari kerja terakhir (' + profil('hari_kerja', '5') + ' hari kerja)';
    $('#ttd-btn', el).textContent = F.tgl_manual ? 'Kembali otomatis' : 'Ubah manual';
    const ti = $('#ttd-in', el); ti.hidden = !F.tgl_manual; ti.value = F.tgl_ttd; $('#ttd-show', el).hidden = !!F.tgl_manual;
    $$('[data-num]', el).forEach(inp => { inp.classList.toggle('input-error', false); });
    if (cs[0].lvl === 'wait') return;
    if (!cs[0].ok) ['pegawai', 'operasional'].forEach(k => $('[data-num="' + k + '"]', el).classList.add('input-error'));
    if (!cs[1].ok) ['modal_pm', 'modal_atl', 'modal_gb'].forEach(k => $('[data-num="' + k + '"]', el).classList.add('input-error'));
    if (!cs[2].ok) ['tunai', 'bank'].forEach(k => $('[data-num="' + k + '"]', el).classList.add('input-error'));
  }
  function setNum(k, v) { F[k] = v; const i = $('[data-num="' + k + '"]', el); if (i && document.activeElement !== i) i.value = fmt(v); }

  function bind() {
    bindNumInputs(el, (k, v) => {
      F[k] = v; F._arkas[k] = F._arkas[k] && F._arkas[k] !== true ? F._arkas[k] : F._arkas[k];
      if (k === 'operasi_arkas' || k === 'pegawai') setNum('operasional', Math.max(0, num(F.operasi_arkas) - num(F.pegawai)));
      if (k === 'modal' || k === 'modal_atl' || k === 'modal_gb') setNum('modal_pm', Math.max(0, num(F.modal) - num(F.modal_atl) - num(F.modal_gb)));
      refresh();
    });
    $$('[data-pec]', el).forEach(inp => inp.addEventListener('input', () => {
      const k = inp.dataset.pec, q = Math.max(0, parseInt(inp.value || '0', 10) || 0); F.pecahan[k] = q;
      $('[data-sub="' + k + '"]', el).textContent = fmt(q * +k.slice(1)); refresh();
    }));
    $$('[data-f]', el).forEach(s => s.addEventListener('change', () => {
      const k = s.dataset.f; F[k] = (k === 'bulan' || k === 'tahun') ? +s.value : s.value;
      if (k === 'dana' || k === 'bulan' || k === 'tahun') {          // ganti periode → saldo awal dari bulan lalu
        const keep = F, ex = trxOf(F.dana, +F.tahun, +F.bulan);
        const park = () => { key = F.id ? 'edit/' + F.id : 'baru/' + F.dana + '/' + F.tahun + '/' + F.bulan; history.replaceState(null, '', '#/impor/' + key); $('#page-title').textContent = F.id ? 'Ubah Data ' + BULAN[F.bulan - 1] + ' ' + F.tahun : 'Impor SPTJM & BKU'; render(); };
        if (ex) { F = fromTrx(ex); toast('Data ' + BULAN[ex.bulan - 1] + ' ' + ex.tahun + ' yang sudah tersimpan dimuat.', 'info'); return park(); }
        if (keep.id) { F = blank(F.dana, +F.tahun, +F.bulan); return park(); }   // dari bulan tersimpan ke bulan kosong → formulir baru
        F = Object.assign(blank(F.dana, +F.tahun, +F.bulan), pickNums(keep), { pecahan: keep.pecahan, _read: keep._read, _arkas: keep._arkas, sumber_nama: keep.sumber_nama, sumber_id: keep.sumber_id, _thumb: keep._thumb, _foundN: keep._foundN, _upload: keep._upload });
        if (!keep._arkas.saldo_awal || keep._arkas.saldo_awal === 'bulan lalu') { const b = blank(F.dana, +F.tahun, +F.bulan); F.saldo_awal = b.saldo_awal; F._arkas.saldo_awal = b._arkas.saldo_awal; }
        park();
      }
    }));
    $('#ttd-btn', el).onclick = () => { F.tgl_manual = F.tgl_manual ? '' : 'Y'; refresh(); if (F.tgl_manual) $('#ttd-in', el).focus(); };
    $('#ttd-in', el).onchange = e => { if (e.target.value) { F.tgl_ttd = e.target.value; refresh(); } };
    const fin = $('#file-in', el), drop = $('#drop', el);
    fin.onchange = () => fin.files[0] && onFile(fin.files[0]);
    drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('border-primary'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('border-primary'));
    drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('border-primary'); e.dataTransfer.files[0] && onFile(e.dataTransfer.files[0]); });
    $('#bku-in', el).onchange = e => e.target.files[0] && onBku(e.target.files[0]);
    $('[data-act="batal"]', el).onclick = () => { F = null; key = ''; history.length > 1 ? history.back() : go('#/data'); };
    $('[data-act="draf"]', el).onclick = e => save('Draf', e.currentTarget);
    $('[data-act="final"]', el).onclick = e => save('Final', e.currentTarget);
  }
  function pickNums(f) { const o = {}; NUMS.filter(k => k !== 'saldo_awal').forEach(k => { o[k] = f[k]; }); o.saldo_awal = f.saldo_awal; return o; }

  /* ---------------------------------------------------------- baca berkas */
  async function onFile(file) {
    const st = $('#read-status', el);
    const isPdf = /pdf/i.test(file.type) || /\.pdf$/i.test(file.name), isImg = /^image\//.test(file.type);
    if (!isPdf && !isImg) { toast('Gunakan berkas PDF atau gambar.', 'error'); return; }
    st.innerHTML = '<div class="alert-info">' + SPIN + '<span>' + (isPdf ? 'Membaca PDF ARKAS…' : 'Membaca gambar (OCR) di server… ±5–15 detik') + '</span></div>';
    try {
      let r, upload;
      if (isPdf) {
        r = await readArkasPdf(file);
        upload = fileToBase64(file).then(b64 => api('uploadSumber', { base64: b64, mime: 'application/pdf', name: file.name, dana: F.dana, tahun: F.tahun }));
        F._thumb = '';
      } else {
        const dataUrl = await compressImage(file, 2000, 0.85);
        F._thumb = dataUrl;
        const b64 = dataUrl.split(',')[1];
        const res = await api('ocr', { base64: b64, mime: 'image/jpeg' });
        if (!res.success) throw new Error(res.message);
        r = parseArkasText(res.data.text);
        upload = api('uploadSumber', { base64: b64, mime: 'image/jpeg', name: file.name.replace(/\.\w+$/, '') + '.jpg', dana: F.dana, tahun: F.tahun });
      }
      applyRead(r, file.name);
      F._uploading = true; F._upload = upload.then(res => { F._uploading = false; if (res.success) { F.sumber_id = res.data.id; const u = $('#up-status', el); if (u) u.textContent = 'Tersimpan di Drive'; } return res; });
    } catch (err) {
      st.innerHTML = '<div class="alert-error">' + ic('xCircle') + '<span>Gagal membaca berkas: ' + esc(err.message) + '. Silakan isi angka secara manual.</span></div>';
    }
  }
  function applyRead(r, name) {
    const v = r.values || {};
    if (r.bulan && r.tahun && !F.id && (r.bulan !== +F.bulan || r.tahun !== +F.tahun)) {
      const keep = F, nf = formFor(F.dana, r.tahun, r.bulan);
      if (hasPec(keep.pecahan) || !hasPec(nf.pecahan)) nf.pecahan = keep.pecahan;
      if (keep.bku_json && !nf.bku_json) ['bku_json', 'modal_json', 'pfk_json', 'kw_json'].forEach(k => { nf[k] = keep[k]; });
      F = nf;
      toast('Periode disesuaikan dengan isi SPTJM: ' + BULAN[r.bulan - 1] + ' ' + r.tahun, 'info');
    }
    F._read = { jml_terima: v.jml_terima, jml_keluar: v.jml_keluar }; F._arkas = {};
    ['saldo_awal', 'terima1', 'terima2', 'operasi_arkas', 'modal', 'tunai', 'bank'].forEach(k => { if (v[k] !== undefined) { F[k] = v[k]; F._arkas[k] = true; } });
    F.pegawai = 0; F.operasional = num(F.operasi_arkas);
    F.modal_pm = num(F.modal); F.modal_atl = 0; F.modal_gb = 0;
    F.sumber_nama = name; F._foundN = (r.found || []).length;
    render();
    const miss = 9 - F._foundN;
    $('#read-status', el).innerHTML = miss > 0
      ? '<div class="alert-warning">' + ic('alert') + '<span>' + F._foundN + ' dari 9 angka terbaca. Periksa dan lengkapi angka yang kosong.</span></div>'
      : '<div class="alert-info">' + ic('checkCircle') + '<span>Semua angka terbaca. Periksa kembali, lalu isi rincian pecahan kas tunai.</span></div>';
  }

  async function onBku(file) {
    const st = $('#bku-st', el);
    st.innerHTML = '<div class="alert-info">' + SPIN + '<span>Membaca BKU…</span></div>';
    try {
      const bku = await readBkuPdf(file);
      if (!bku.rows.length) throw new Error('baris transaksi tidak ditemukan — pastikan ini PDF BKU dari ARKAS');
      const a = analyzeBku(bku), S = a.S;
      applyBkuTo(F, bku, a, file.name); F._bkuNew = true;
      // rincian belanja dari BKU (pegawai / operasional / modal per KIB)
      F.pegawai = S.pegawai; F.operasional = S.operasional; F.modal_pm = S.modal_pm; F.modal_atl = S.modal_atl; F.modal_gb = S.modal_gb;
      if (!F.operasi_arkas && !F.modal) { F.operasi_arkas = S.pegawai + S.operasional; F.modal = S.modal; }
      render();
      toast('BKU terbaca: rincian belanja terisi, ' + a.modal.length + ' barang modal & ' + a.pfk.length + ' setoran pajak disiapkan.', 'info', 4500);
      fileToBase64(file).then(b64 => api('uploadSumber', { base64: b64, mime: 'application/pdf', name: file.name, dana: F.dana, tahun: F.tahun })).then(r => { if (r && r.success && F.bku_json) F.bku_json.file_id = r.data.id; });
    } catch (err) { st.innerHTML = '<div class="alert-error">' + ic('xCircle') + '<span>Gagal membaca BKU: ' + esc(err.message) + '</span></div>'; }
  }

  /* ---------------------------------------------------------- simpan */
  async function save(status, btn) {
    calc();
    const errs = checks().filter(c => !c.ok && c.lvl !== 'warn');
    const bk = jget(F, 'bku_json', null);
    if (!bk || !bk.S) { toast('BKU wajib diunggah sebelum menyimpan.', 'error', 4500); $('#bku-drop', el).scrollIntoView({ behavior: 'smooth', block: 'center' }); $('#bku-drop', el).classList.add('ring-2', 'ring-coral-red'); return; }
    if (status === 'Final' && errs.length) { toast(errs.length + ' validasi belum sesuai. Perbaiki dulu, atau simpan sebagai Draf.', 'error', 4500); $('#checks', el).scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    const other = $('[data-act="' + (status === 'Final' ? 'draf' : 'final') + '"]', el);
    other.disabled = true; $('[data-act="batal"]', el).disabled = true;
    await busy(btn, 'Menyimpan…', async () => {
      if (F._upload) { try { await Promise.race([F._upload, new Promise(r => setTimeout(r, 20000))]); } catch (e) {} }
      const row = { id: F.id || '', dana: F.dana, tahun: +F.tahun, bulan: +F.bulan, status, tgl_ttd: F.tgl_ttd, tgl_manual: F.tgl_manual || '', tgl_tutup_lalu: F.tgl_tutup_lalu || '',
        jml_terima: F.jml_terima, jml_keluar: F.jml_keluar, sisa: F.sisa, pecahan: F.pecahan, penjelasan: F.penjelasan || '', sumber_id: F.sumber_id || '', sumber_nama: F.sumber_nama || '',
        bku_json: F.bku_json ? JSON.stringify(jget(F, 'bku_json', null)) : '', modal_json: JSON.stringify(jget(F, 'modal_json', [])), pfk_json: JSON.stringify(jget(F, 'pfk_json', [])), kw_json: JSON.stringify(jget(F, 'kw_json', [])), dok_json: JSON.stringify(jget((F.id && trxById(F.id)) || F, 'dok_json', {})) };
      NUMS.forEach(k => { row[k] = num(F[k]); });
      // BKU tidak diganti di sesi ini → pakai rekap terbaru (mungkin sudah diubah di menu Rekap Modal / PFK / Kwitansi)
      const cur = F.id && trxById(F.id);
      if (cur && !F._bkuNew) ['bku_json', 'modal_json', 'pfk_json', 'kw_json'].forEach(k => { if (cur[k]) row[k] = typeof cur[k] === 'string' ? cur[k] : JSON.stringify(cur[k]); });
      let res = await api('saveTrx', { row, overwrite: !!(!F.id && trxOf(F.dana, +F.tahun, +F.bulan)) });
      if (!res.success && res.data && res.data.code === 'DUPLICATE') {
        const yes = await confirmBox({ title: 'Data sudah ada', message: res.message + ' Timpa dengan data baru?', okText: 'Timpa', danger: true });
        if (!yes) return;
        res = await api('saveTrx', { row, overwrite: true });
      }
      if (!res.success) { toast(res.message || 'Gagal menyimpan.', 'error', 5000); return; }
      if (res.data.replacedId) removeLocal('trx', res.data.replacedId);
      upsertLocal('trx', res.data.row);
      setDana(F.dana); setTahun(+F.tahun);
      toast(status === 'Final' ? 'Data final tersimpan. Siap dicetak.' : 'Draf tersimpan.');
      const id = res.data.row.id; F = null; key = '';
      go(status === 'Final' ? '#/cetak/' + id : '#/data');
    });
    if (other.isConnected) { other.disabled = false; $('[data-act="batal"]', el).disabled = false; }
  }

  return {
    title: 'Impor SPTJM & BKU', filters: false,
    show(node, p) {
      el = node;
      const k = p.join('/') || 'baru';
      if (!F || k !== key) {
        key = k;
        if (p[0] === 'edit' && trxById(p[1])) F = fromTrx(trxById(p[1]));
        else if (p[0] === 'baru' && p[1]) F = blank(p[1], +p[2], +p[3]);
        else F = blank(AppState.dana, AppState.tahun, nextBulan(AppState.dana, AppState.tahun));
        const ex = !F.id && trxOf(F.dana, +F.tahun, +F.bulan);
        if (ex) F = fromTrx(ex);
      }
      $('#page-title').textContent = F.id ? 'Ubah Data ' + BULAN[F.bulan - 1] + ' ' + F.tahun : 'Impor SPTJM & BKU';
      render();
    }
  };
})();
registerPage('impor', ImporPage);
