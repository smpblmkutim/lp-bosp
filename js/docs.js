/* ============================================================================
   docs.js — konteks dokumen + template cetak (HTML siap print A4/F4)
   Urutan dokumen: SP2B → Rekapitulasi → SPTJM → LRA → Register Kas → BA Kas
   ========================================================================== */
const DOCS = [
  { id: 'cov_utama', nama: 'Cover Utama SPJ Fisik (logo, per semester)', singkat: 'Cover Utama', land: false, def: false },
  { id: 'cov_spj', nama: 'Cover Laporan Pertanggungjawaban (bulanan)',  singkat: 'Cover SPJ', land: false, def: false },
  { id: 'cov_tu',  nama: 'Cover Laporan Penatausahaan (bulanan)',       singkat: 'Cover Penatausahaan', land: false, def: false },
  { id: 'sp2b',   nama: 'Surat Permintaan Pengesahan Belanja (SP2B)', singkat: 'SP2B', land: false, def: true },
  { id: 'rekap',  nama: 'Rekapitulasi Laporan Realisasi',             singkat: 'Rekapitulasi', land: true, def: true },
  { id: 'sptjm',  nama: 'Surat Pernyataan Tanggung Jawab Mutlak',     singkat: 'SPTJM', land: false, def: true },
  { id: 'lra',    nama: 'Laporan Realisasi Penerimaan',               singkat: 'LRA', land: false, def: true },
  { id: 'regkas', nama: 'Register Penutupan Kas (BOS-K7b)',           singkat: 'Register Kas', land: false, def: true },
  { id: 'bakas',  nama: 'Berita Acara Pemeriksaan Kas (BOS-K7C)',     singkat: 'BA Kas', land: false, def: true },
  { id: 'modal',  nama: 'Rekap Belanja Modal',                       singkat: 'Rekap Modal', land: true, def: true },
  { id: 'pfk',    nama: 'Rekapitulasi PFK / NTPN',                   singkat: 'Rekap PFK', land: true, def: true },
  { id: 'kw',     nama: 'Kwitansi Dinas (semua, opsional)',          singkat: 'Kwitansi', land: false, def: false },
  { id: 'regsp2b', nama: 'Register SP2B Tahunan (opsional)',          singkat: 'Register SP2B', land: true, def: false }
];

/** Kumpulkan semua nilai yang dibutuhkan dokumen untuk satu transaksi bulanan. */
function docCtx(t) {
  const dana = danaOf(t.dana), th = +t.tahun, bl = +t.bulan;
  const P = j => resolveP(j, t.dana, th, bl);
  const missing = [];
  const need = (j) => { const r = P(j); if (!r) missing.push(JENIS_P[j].label); return r || { nilai1: '', nilai2: '' }; };
  const kepsek = resolvePejabat('Kepala Sekolah', t.dana, th, bl);
  const bend = resolvePejabat('Bendahara', t.dana, th, bl);
  if (!kepsek) missing.push('Pejabat Kepala Sekolah');
  if (!bend) missing.push('Pejabat Bendahara ' + dana.nama);

  const prevRows = trxList(t.dana, th).filter(x => +x.bulan < bl);
  const sumPrev = k => prevRows.reduce((a, x) => a + num(x[k]), 0);
  const prevTrx = bl > 1 ? trxOf(t.dana, th, bl - 1) : trxOf(t.dana, th - 1, 12);
  const tgl = t.tgl_ttd || defaultTTD(th, bl);
  const tglLalu = t.tgl_tutup_lalu || (prevTrx && prevTrx.tgl_ttd) || (bl > 1 ? defaultTTD(th, bl - 1) : defaultTTD(th - 1, 12));
  const pec = pecahanOf(t);
  const kertas = DENOM_K.reduce((a, d) => a + d * num(pec['k' + d]), 0);
  const logam = DENOM_L.reduce((a, d) => a + d * num(pec['l' + d]), 0);
  const kas = num(t.tunai) + num(t.bank) + num(t.surat_berharga);
  const d = parseYmd(tgl);

  return {
    t, dana, th, bl, bulan: BULAN[bl - 1], missing,
    sekolah: profil('nama_sekolah'), npsn: profil('npsn'), alamat: profil('alamat'),
    kotaDinas: profil('kota_ttd_dinas', 'Kutai Timur'), kotaSekolah: profil('kota_ttd_sekolah', profil('kota_ttd_dinas')),
    tgl, tglF: fmtTgl(tgl), hari: d ? HARI[d.getDay()] : '', tglLaluF: fmtTgl(tglLalu),
    nomorSP2B: nomorSurat(t.dana, 'SP2B', th, bl), nomorSPTJM: nomorSurat(t.dana, 'SPTJM', th, bl),
    skKepsek: need('SK_KEPSEK'), skBend: need('SK_BENDAHARA'), dpa: need('DPA'), program: need('PROGRAM'),
    org: need('KODE_ORG'), rekT: need('REK_TERIMA'), rekB: need('REK_BELANJA'), dasar: need('DASAR'), penerima: need('PENERIMA'),
    kepsek: kepsek || { nama: '…………………………', pakai_nip: 'Tidak' }, bend: bend || { nama: '…………………………', pakai_nip: 'Tidak' },
    saldo: num(t.saldo_awal), terima: num(t.jml_terima), totTerima: num(t.saldo_awal) + num(t.jml_terima),
    pegawai: num(t.pegawai), operasional: num(t.operasional), modal: num(t.modal), keluar: num(t.jml_keluar), sisa: num(t.sisa),
    tunai: num(t.tunai), bank: num(t.bank), sb: num(t.surat_berharga), kas, kertas, logam, pec,
    prev: { terima: sumPrev('jml_terima'), pegawai: sumPrev('pegawai'), operasional: sumPrev('operasional'), modal_pm: sumPrev('modal_pm'), modal_atl: sumPrev('modal_atl'), modal_gb: sumPrev('modal_gb'), keluar: sumPrev('jml_keluar') }
  };
}

/* ---------------------------------------------------------------- potongan */
function rpCell(v, fn = dash2, bold) { return '<div class="rpc' + (bold ? ' b' : '') + '"><span>Rp</span><span>' + fn(v) + '</span></div>'; }
function nipLine(p) { return p && p.pakai_nip === 'Ya' ? '<div>NIP. ' + esc(p.nip || '') + '</div>' : ''; }
function ttd(kotaTgl, jabatan, p) {
  return '<div class="ttd"><div>' + kotaTgl + '</div><div>' + jabatan + '</div><div class="ttd-sp"></div><div class="ttd-n">' + esc(p.nama) + '</div>' + nipLine(p) + '</div>';
}
function ttd2(c, kiriJudul, kiriJab, kiriP, kananJudul, kananJab, kananP, kota) {
  const col = (j1, j2, p) => '<td><div>' + j1 + '</div><div>' + j2 + '</div><div class="ttd-sp"></div><div class="ttd-n">' + esc(p.nama) + '</div>' + nipLine(p) + '</td>';
  return '<div class="r mt8">' + esc(kota) + ', ' + c.tglF + '</div><table class="ttd2"><tr>' + col(kiriJudul, kiriJab, kiriP) + col(kananJudul, kananJab, kananP) + '</tr></table>';
}
function tok(s, c) {
  return String(s || '').replace(/\{nama_sekolah\}/g, c.sekolah).replace(/\{npsn\}/g, c.npsn).replace(/\{alamat\}/g, c.alamat)
    .replace(/\{nomor_sp2b\}/g, c.nomorSP2B).replace(/\{nomor_sptjm\}/g, c.nomorSPTJM).replace(/\{label\}/g, c.dana.label).replace(/\{tahun\}/g, c.th);
}

/** Render kop surat dari pengaturan (font, ukuran, tebal, miring, logo, garis). */
function kopHtml(kopOrId, c) {
  const k = typeof kopOrId === 'object' ? kopOrId : (B().kop || []).find(x => x.id === kopOrId);
  if (!k) return '';
  let lines = k.baris; if (!lines) { try { lines = JSON.parse(k.baris_json || '[]'); } catch (e) { lines = []; } }
  const logos = B().logos || {}, w = num(k.lebar_logo) || 22;
  const img = id => id && logos[id] ? '<img src="' + logos[id] + '" alt="" style="width:' + w + 'mm;max-width:none;height:auto;display:block;margin:0 auto">' : '';
  const L = img(k.logo_kiri), R = img(k.logo_kanan);
  const txt = lines.map((l, i) => '<div data-line="' + i + '" style="font-family:' + esc(l.font || 'Arial') + ',Carlito,Arial,sans-serif;font-size:' + num(l.ukuran || 11) + 'pt;font-weight:' + (l.tebal ? 700 : 400) +
    ';font-style:' + (l.miring ? 'italic' : 'normal') + ';text-decoration:' + (l.garis_bawah ? 'underline' : 'none') + ';text-align:' + (l.rata || 'center') + ';color:' + esc(l.warna || '#000') +
    ';margin-bottom:' + num(l.spasi) + 'px;line-height:1.25">' + esc(tok(l.teks, c)) + '</div>').join('');
  const tb = num(k.tebal_garis) || 1;
  const garis = k.garis === 'ganda' ? '<div style="border-top:' + tb + 'pt solid #000;margin-top:4pt"></div><div style="border-top:0.75pt solid #000;margin-top:1.5pt"></div>'
    : k.garis === 'tunggal' ? '<div style="border-top:' + tb + 'pt solid #000;margin-top:4pt"></div>' : '';
  // Sel logo diberi lebar tetap; bila hanya ada satu logo, sisi lain diberi sel kosong selebar logo
  // agar teks kop tetap berada di tengah halaman berapa pun lebar logonya.
  const cw = 'width:' + (w + 4) + 'mm;min-width:' + (w + 4) + 'mm;max-width:' + (w + 4) + 'mm';
  const side = html => '<td style="' + cw + '">' + html + '</td>';
  const kiri = L ? side(L) : (R ? side('') : '');
  const kanan = R ? side(R) : (L ? side('') : '');
  return '<div class="kop"><table class="kop-t"><tr>' + kiri + '<td>' + txt + '</td>' + kanan + '</tr></table>' + garis + '</div>';
}

/* ---------------------------------------------------------------- 1. SP2B */
function docSP2B(c) {
  const kop = kopHtml(profil('kop_sp2b', 'KOP_DIN'), c);
  return '<div class="doc" data-doc="sp2b"><table class="sp2b">' +
    '<tr><td colspan="4" class="kopcell">' + kop + '</td></tr>' +
    '<tr><td colspan="4">Kepala ' + esc(c.sekolah) + ' memohon kepada</td></tr>' +
    '<tr><td colspan="4">' + esc(c.penerima.nilai1) + '</td></tr>' +
    '<tr><td colspan="4">agar mengesahkan dan membukukan pendapatan dan belanja ' + esc(c.dana.label) + ' sejumlah</td></tr>' +
    '<tr><td colspan="4" class="inner"><table class="amt">' +
      '<tr><td class="i1">1. Saldo Awal</td><td class="rpx b">Rp</td><td class="n b">' + dash2(c.saldo) + '</td></tr>' +
      '<tr><td class="i1">2. Penerimaan</td><td class="rpx b">Rp</td><td class="n b">' + dash2(c.terima) + '</td></tr>' +
      '<tr><td class="i1">3. Belanja</td><td class="rpx b">Rp</td><td class="n b">' + dash2(c.keluar) + '</td></tr>' +
      '<tr><td class="i2">a) Belanja Pegawai</td><td class="rpx">Rp</td><td class="n">' + dash2(c.pegawai) + '</td></tr>' +
      '<tr><td class="i2">b) Belanja Operasional</td><td class="rpx">Rp</td><td class="n">' + dash2(c.operasional) + '</td></tr>' +
      '<tr><td class="i2">c) Belanja Modal</td><td class="rpx">Rp</td><td class="n">' + dash2(c.modal) + '</td></tr>' +
      '<tr><td class="i1">4. Saldo Akhir</td><td class="rpx b">Rp</td><td class="n b">' + dash2(c.sisa) + '</td></tr></table></td></tr>' +
    '<tr><td colspan="4">Untuk bulan ' + c.bulan + ' Tahun ' + c.th + '</td></tr>' +
    '<tr><td colspan="4">Dasar Pengesahan: ' + esc(c.dasar.nilai1) + (c.dasar.nilai2 ? ' Tanggal ' + fmtTgl(c.dasar.nilai2) : '') + '</td></tr>' +
    '<tr><td colspan="4">Nomor : ' + esc(c.dpa.nilai1) + '&nbsp; Tanggal ' + fmtTgl(c.dpa.nilai2) + '</td></tr>' +
    '<tr><td colspan="4" class="c">Program, Kegiatan<br>' + esc(c.program.nilai1) + (c.program.nilai2 ? ' — ' + esc(c.program.nilai2) : '') + '</td></tr>' +
    '<tr><td colspan="2" class="c">PENERIMAAN</td><td colspan="2" class="c">BELANJA</td></tr>' +
    '<tr><td class="c w25">Kode Rekening</td><td class="c">Jumlah</td><td class="c w25">Kode Rekening</td><td class="c">Jumlah</td></tr>' +
    '<tr><td rowspan="3" class="top">' + esc(c.rekT.nilai1) + '</td><td rowspan="3" class="top">' + rpCell(c.terima) + '</td><td rowspan="3" class="top">' + esc(c.rekB.nilai1) + '</td><td class="nb">' + rpCell(c.operasional) + '</td></tr>' +
    '<tr><td class="nb">' + rpCell(c.modal) + '</td></tr><tr><td class="nb">' + rpCell(c.pegawai) + '</td></tr>' +
    '<tr><td>Jumlah Penerimaan</td><td>' + rpCell(c.terima) + '</td><td>Jumlah Belanja</td><td>' + rpCell(c.keluar, dash2, true) + '</td></tr>' +
    '<tr><td colspan="4" class="sig"><div class="sigbox"><div>' + esc(c.kotaDinas) + ', ' + c.tglF + '</div><div>Kepala ' + esc(c.sekolah) + '</div><div class="ttd-sp"></div><div class="ttd-n">' + esc(c.kepsek.nama) + '</div>' + nipLine(c.kepsek) + '</div></td></tr>' +
    '</table><div class="ket">keterangan :<br><span style="display:inline-block;min-width:42mm">' + esc(c.rekB.nilai1) + '</span>' + esc(c.rekB.nilai2) + '</div></div>';
}

/* ---------------------------------------------------------------- 2. Rekapitulasi */
function docRekap(c) {
  return '<div class="doc land" data-doc="rekap" style="font-family:Calibri,Carlito,Arial,sans-serif">' +
    '<h1 class="ttl">REKAPITULASI LAPORAN REALISASI PENERIMAAN DAN BELANJA DANA ' + esc(c.dana.label) + '</h1>' +
    '<table class="kv mt12"><tr><td style="width:40mm">Nomor SP2B</td><td>: ' + esc(c.nomorSP2B) + '</td></tr><tr><td>Tanggal SP2B</td><td>: ' + c.tglF + '</td></tr><tr><td>Bulan</td><td>: ' + c.bulan + '</td></tr></table>' +
    '<table class="dt rekap mt12"><thead><tr><th rowspan="2">NO</th><th rowspan="2">NAMA SEKOLAH</th><th colspan="3">PENERIMAAN</th><th colspan="4">BELANJA</th><th rowspan="2">SALDO AKHIR (Rp)</th></tr>' +
    '<tr><th>SALDO AWAL (Rp)</th><th>PENERIMAAN (Rp)</th><th>TOTAL PENERIMAAN (Rp)</th><th>BELANJA PEGAWAI (Rp)</th><th>BELANJA OPERASIONAL (Rp)</th><th>BELANJA MODAL (Rp)</th><th>TOTAL BELANJA (Rp)</th></tr>' +
    '<tr class="nums"><th>1</th><th>2</th><th>3</th><th>4</th><th>5=3+4</th><th>6</th><th>7</th><th>8</th><th>9=6+7+8</th><th>10=5-9</th></tr></thead>' +
    '<tbody><tr class="row"><td class="c">1</td><td class="c">' + esc(c.sekolah) + '</td><td class="r">' + dash2(c.saldo) + '</td><td class="r">' + dash2(c.terima) + '</td><td class="r">' + dash2(c.totTerima) +
    '</td><td class="r">' + dash2(c.pegawai) + '</td><td class="r">' + dash2(c.operasional) + '</td><td class="r">' + dash2(c.modal) + '</td><td class="r">' + dash2(c.keluar) + '</td><td class="r">' + dash2(c.sisa) + '</td></tr>' +
    '<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td><td></td></tr></tbody></table>' +
    '<div class="flex-end mt12">' + ttd(esc(c.kotaDinas) + ', ' + c.tglF, 'Kepala ' + esc(c.sekolah), c.kepsek) + '</div></div>';
}

/* ---------------------------------------------------------------- 3. SPTJM */
function docSPTJM(c) {
  const s = esc(c.dana.sebutan || 'BOSP'), L = esc(c.dana.label);
  const row = (a, b, v, cls = '', fn = dash2) => '<tr class="' + cls + '"><td class="lt">' + a + '</td><td>' + b + '</td><td class="rpx">Rp</td><td class="n">' + fn(v) + '</td></tr>';
  return '<div class="doc" data-doc="sptjm" style="font-family:Calibri,Carlito,Arial,sans-serif">' + kopHtml(profil('kop_sptjm', 'KOP_SEK'), c) +
    '<div class="c mt12"><div class="b u">SURAT PERNYATAAN TANGGUNG JAWAB MUTLAK</div><div>NOMOR : ' + esc(c.nomorSPTJM) + '</div></div>' +
    '<table class="kv mt12"><tr><td style="width:62mm">1. Nama Sekolah</td><td>: ' + esc(c.sekolah) + '</td></tr>' +
    '<tr><td>2. Kode Organisasi</td><td>: ' + esc(c.org.nilai1) + (c.org.nilai2 ? ' - ' + esc(c.org.nilai2) : '') + '</td></tr>' +
    '<tr><td>3. Nomor / Tanggal DPA - SKPD</td><td>: ' + esc(c.dpa.nilai1) + '&nbsp; Tanggal ' + fmtTgl(c.dpa.nilai2) + '</td></tr>' +
    '<tr><td>4. Kegiatan Dana BOS</td><td>: ' + L + '</td></tr></table>' +
    '<p class="j mt12">Yang bertanda tangan di bawah ini menyatakan bahwa bertanggung jawab secara formal dan material atas kebenaran realisasi penerimaan dan pengeluaran Dana ' + L +
    ' serta kebenaran perhitungan dan setoran pajak yang telah dipungut atas penggunaan Dana ' + L + ' pada Bulan ' + c.bulan + ' tahun anggaran ' + c.th + ' dengan rincian sebagai berikut :</p>' +
    '<table class="sp mt8">' +
    row('A.', '<b>Saldo Awal Dana ' + s + '</b>', c.saldo, 'b') +
    '<tr><td class="lt">B.</td><td colspan="3">Penerimaan Dana ' + s + '</td></tr>' +
    row('', '<span class="ind">1.&nbsp; PENERIMAAN ' + s.toUpperCase() + '</span>', c.terima, 'ul') +
    row('', '<span class="ind b">Jumlah Penerimaan</span>', c.terima, 'b') +
    '<tr><td colspan="4">&nbsp;</td></tr><tr><td class="lt">C.</td><td colspan="3">Pengeluaran Dana ' + s + '</td></tr>' +
    row('', '<span class="ind">1.&nbsp; Jenis Belanja Pegawai</span>', c.pegawai) +
    row('', '<span class="ind">2.&nbsp; Jenis Belanja Operasional</span>', c.operasional) +
    row('', '<span class="ind">3.&nbsp; Jenis Belanja Modal</span>', c.modal, 'ul') +
    row('', '<span class="ind b">Jumlah Pengeluaran</span>', c.keluar, 'b') +
    '<tr><td colspan="4">&nbsp;</td></tr>' +
    row('D.', '<b>Sisa Dana ' + s + ' (A+B-C)</b>', c.sisa, 'b') +
    '<tr><td></td><td colspan="3">Terdiri atas :</td></tr>' +
    row('', '<span class="ind">1.&nbsp; Sisa Kas Tunai</span>', c.tunai) +
    row('', '<span class="ind">2.&nbsp; Sisa di Bank</span>', c.bank + c.sb) + '</table>' +
    '<p class="j mt12">Bukti-bukti atas belanja tersebut pada huruf B disimpan pada Satuan Pendidikan ' + esc(c.sekolah) + ' untuk kelengkapan Administrasi dan keperluan pemeriksaan sesuai peraturan perundang-undangan. ' +
    'Apabila bukti-bukti tersebut tidak benar yang mengakibatkan kerugian daerah, saya bertanggungjawab sepenuhnya atas kerugian daerah dimaksud sesuai kewenangan saya berdasarkan ketentuan peraturan perundang-undangan.</p>' +
    '<div class="flex-end mt12">' + ttd(esc(c.kotaDinas) + ', ' + c.tglF, 'Kepala ' + esc(c.sekolah), c.kepsek) + '</div></div>';
}

/* ---------------------------------------------------------------- 4. LRA */
function docLRA(c) {
  const t = c.t, ang = num(t.anggaran);
  const r = (no, uraian, a, prev, now, cls = '') => {
    const tot = num(prev) + num(now);
    return '<tr class="' + cls + '"><td class="c">' + no + '</td><td>' + uraian + '</td><td class="r">' + dash(a) + '</td><td class="r">' + dash(prev) + '</td><td class="r">' + dash(now) + '</td><td class="r">' + dash(tot) + '</td><td class="r">' + (num(a) ? fmt(num(a) - tot) : '-') + '</td></tr>';
  };
  const sub = (txt) => '<tr><td></td><td class="ind2">' + txt + '</td><td></td><td></td><td></td><td></td><td></td></tr>';
  const L = esc(c.dana.label), p = c.prev;
  return '<div class="doc" data-doc="lra"><div class="c b">LAPORAN REALISASI PENERIMAAN ' + L + '<br>' + esc(c.sekolah).toUpperCase() + '<br>TAHUN ' + c.th + '</div>' +
    '<p class="j mt12">Bersama ini kami laporkan realisasi atas penggunaan Dana ' + L + ' untuk bulan ' + c.bulan + ' Tahun ' + c.th + ' sebagai berikut :</p>' +
    '<table class="dt lra mt8"><thead><tr><th>No</th><th>Uraian</th><th>Jumlah Anggaran</th><th>Realisasi s/d Bulan Sebelumnya (Rp)</th><th>Realisasi Bulan ini (Rp)</th><th>Jumlah Realisasi s/d Bulan ini (Rp)</th><th>Selisih/ (Kurang)</th></tr></thead><tbody>' +
    '<tr><td class="c">1</td><td>Saldo awal</td><td class="r">-</td><td class="r">-</td><td class="r">' + dash(c.saldo) + '</td><td class="r">' + dash(c.saldo) + '</td><td class="r">-</td></tr>' +
    r('2', 'Penerimaan<br>' + L, ang, p.terima, c.terima) +
    '<tr class="b"><td></td><td>Jumlah Penerimaan</td><td class="r">' + dash(ang) + '</td><td class="r">' + dash(p.terima) + '</td><td class="r">' + dash(c.terima) + '</td><td class="r">' + dash(p.terima + c.terima) + '</td><td class="r">-</td></tr>' +
    '<tr><td class="c">3</td><td>Pengeluaran</td><td></td><td></td><td></td><td></td><td></td></tr>' +
    sub('a. Belanja Pegawai') + r('', '<span class="ind3">' + L + '</span>', 0, p.pegawai, c.pegawai) +
    sub('b. Belanja Operasional') + r('', '<span class="ind3">' + L + '</span>', 0, p.operasional, c.operasional) +
    sub('c. Belanja Modal') +
    sub('&nbsp;&nbsp;1. Belanja Modal Peralatan dan Mesin') + r('', '<span class="ind3">' + L + '</span>', 0, p.modal_pm, t.modal_pm) +
    sub('&nbsp;&nbsp;2. Belanja Modal Aset Tetap Lainnya') + r('', '<span class="ind3">' + L + '</span>', 0, p.modal_atl, t.modal_atl) +
    sub('&nbsp;&nbsp;3. Belanja Modal Gedung dan Bangunan') + r('', '<span class="ind3">' + L + '</span>', 0, p.modal_gb, t.modal_gb) +
    '<tr class="b"><td></td><td>Jumlah Pengeluaran</td><td class="r">-</td><td class="r">' + dash(p.keluar) + '</td><td class="r">' + dash(c.keluar) + '</td><td class="r">' + dash(p.keluar + c.keluar) + '</td><td class="r">-</td></tr>' +
    '<tr class="b"><td></td><td>Saldo akhir</td><td class="r">-</td><td class="r">-</td><td class="r">' + dash(c.sisa) + '</td><td class="r">' + dash(c.sisa) + '</td><td class="r">-</td></tr></tbody></table>' +
    '<p class="j mt12">Laporan realisasi yang disampaikan telah sesuai dengan sasaran penggunaan yang ditetapkan dengan peraturan perundang-undangan dan telah didukung oleh kelengkapan dokumen yang sah sesuai ketentuan yang berlaku dan bertanggung jawab atas kebenarannya.</p>' +
    '<p>Demikian Laporan realisasi ini dibuat untuk digunakan sebagaimana mestinya.</p>' +
    '<div class="flex-end mt12">' + ttd(esc(c.kotaDinas) + ', ' + c.tglF, 'Kepala ' + esc(c.sekolah), c.kepsek) + '</div></div>';
}

/* ---------------------------------------------------------------- 5. Register Penutupan Kas */
function docRegKas(c) {
  const A = c.totTerima - c.keluar, Bk = c.kas, beda = A - Bk;
  const kv = (a, b) => '<tr><td style="width:78mm">' + a + '</td><td style="width:4mm">:</td><td>' + b + '</td></tr>';
  const kvR = (a, v) => '<tr><td style="width:78mm">' + a + '</td><td style="width:4mm">:</td><td><div class="rpc" style="width:45mm"><span>Rp</span><span>' + dash(v) + '</span></div></td></tr>';
  const denomRow = (pre, label, d, q, unit) => '<tr><td style="width:6mm">' + pre + '</td><td style="width:42mm">' + label + '</td><td style="width:8mm">Rp</td><td class="r" style="width:18mm">' + fmt(d) + '</td><td class="r" style="width:12mm">' + (num(q) ? fmt(q) : '-') + '</td><td style="width:16mm">&nbsp;' + unit + '</td><td style="width:8mm">Rp</td><td class="r">' + dash(d * num(q)) + '</td></tr>';
  let tb = '<table class="denom">';
  DENOM_K.forEach((d, i) => { tb += denomRow(i === 0 ? '1.' : '', 'Lembaran uang kertas', d, c.pec['k' + d], 'Lembar'); });
  tb += '<tr><td></td><td colspan="5">Sub Jumlah 1</td><td>Rp</td><td class="r b bt">' + dash(c.kertas) + '</td></tr>';
  DENOM_L.forEach((d, i) => { tb += denomRow(i === 0 ? '2.' : '', 'Keping uang logam', d, c.pec['l' + d], 'Keping'); });
  tb += '<tr><td></td><td colspan="5">Sub Jumlah 2</td><td>Rp</td><td class="r b bt">' + dash(c.logam) + '</td></tr>';
  tb += '<tr><td>3.</td><td colspan="5">Saldo Bank, Surat Berharga dll.</td><td>Rp</td><td class="r">' + dash(c.bank + c.sb) + '</td></tr>';
  tb += '<tr><td></td><td colspan="5">Sub Jumlah 3</td><td>Rp</td><td class="r b bt">' + dash(c.bank + c.sb) + '</td></tr>';
  tb += '<tr><td></td><td colspan="5" class="b">Jumlah (1 + 2 + 3)</td><td>Rp</td><td class="r b bt">' + dash(c.kertas + c.logam + c.bank + c.sb) + '</td></tr></table>';
  return '<div class="doc" data-doc="regkas"><div class="r" style="font-size:9pt">Formulir BOS-K7b</div><div class="c b mt8" style="font-size:13pt">REGISTER PENUTUPAN KAS</div>' +
    '<table class="kv mt12">' + kv('Tanggal Penutupan Kas', c.tglF) + kv('Nama Penutup Kas (Pemegang Kas)', esc(c.bend.nama)) + kv('Tanggal Penutupan Kas Yang Lalu', c.tglLaluF) +
    kvR('Jumlah Total Penerimaan (D)', c.totTerima) + kvR('Jumlah Total Pengeluaran (K)', c.keluar) + kvR('Saldo Buku (A = D - K)', A) + kvR('Saldo Kas (B)', Bk) + '</table>' +
    '<div class="mt8">Saldo kas B terdiri dari :</div>' + tb +
    '<table class="kv mt8">' + kvR('Perbedaan (A-B)', beda) + kv('Penjelasan Perbedaan', esc(c.t.penjelasan || '')) + '</table>' +
    ttd2(c, 'Yang diperiksa,', 'Bendahara/Pemegang Kas', c.bend, 'Yang Memeriksa,', 'Kepala Sekolah', c.kepsek, c.kotaSekolah) + '</div>';
}

/* ---------------------------------------------------------------- 6. BA Pemeriksaan Kas */
function docBAKas(c) {
  const d = parseYmd(c.tgl), A = c.totTerima - c.keluar;
  const tanggal = d ? terbilang(d.getDate()) : '', tahunT = d ? terbilang(d.getFullYear()) : '';
  const kv = (a, b) => '<tr><td style="width:30mm">' + a + '</td><td>: ' + b + '</td></tr>';
  const amt = (a, v, cls = '') => '<tr class="' + cls + '"><td>' + a + '</td><td style="width:8mm">Rp.</td><td class="r" style="width:38mm">' + dash(v) + '</td></tr>';
  const jabBend = 'Bendahara ' + kapital(String(c.dana.label || '').toLowerCase()).replace(/\bBosp\b/g, 'BOSP').replace(/\bBos\b/g, 'BOS');
  return '<div class="doc" data-doc="bakas"><div class="r" style="font-size:9pt">Formulir BOS-K7C</div><div class="c b u mt8" style="font-size:13pt">BERITA ACARA PEMERIKSAAN KAS</div>' +
    '<p class="j mt12">Pada hari ini ' + c.hari + ' tanggal ' + tanggal + ' bulan ' + c.bulan + ' tahun ' + tahunT + ' yang bertanda tangan di bawah ini, kami Kepala Sekolah yang ditunjuk berdasarkan Surat Keputusan No. ' +
    esc(c.skKepsek.nilai1) + ' tanggal ' + fmtTgl(c.skKepsek.nilai2) + '</p>' +
    '<table class="kv">' + kv('Nama', esc(c.kepsek.nama)) + kv('Jabatan', 'Kepala Sekolah') + '</table>' +
    '<p class="mt8">melakukan pemeriksaan kas kepada:</p><table class="kv">' + kv('Nama', esc(c.bend.nama)) + kv('Jabatan', esc(jabBend)) + '</table>' +
    '<p class="j mt8">Yang berdasarkan surat keputusan No. ' + esc(c.skBend.nilai1) + ' tanggal ' + fmtTgl(c.skBend.nilai2) + ' ditugaskan dengan pengurusan uang ' + esc(c.dana.label) + '</p>' +
    '<p class="j">Berdasarkan pemeriksaan kas serta bukti-bukti dalam pengurusan itu, kami menemui kenyataan sebagai berikut:</p>' +
    '<p>Jumlah uang yang dihitung di hadapan Bendahara/Pemegang Kas adalah:</p>' +
    '<table class="amt2">' + amt('a) Uang Kertas Bank, Uang Logam', c.tunai) + amt('b) Saldo Bank', c.bank) + amt('c) Surat Berharga dll', c.sb, 'ul') +
    amt('<b>Jumlah</b>', c.kas, 'b') + amt('Saldo uang menurut Buku Kas Umum', A) + amt('Perbedaan antara saldo kas dan saldo buku', A - c.kas) + '</table>' +
    ttd2(c, '&nbsp;', 'Bendahara/Pemegang Kas', c.bend, '&nbsp;', 'Kepala Sekolah', c.kepsek, c.kotaSekolah) + '</div>';
}

/* ---------------------------------------------------------------- 7. Register SP2B tahunan */
function docRegSP2B(c) {
  const rows = [];
  for (let b = 1; b <= 12; b++) {
    const t = trxOf(c.t.dana, c.th, b);
    if (!t) { rows.push('<tr><td class="c">' + b + '</td><td>' + fmtTgl(defaultTTD(c.th, b)) + '</td><td colspan="9"></td><td>' + BULAN[b - 1] + '</td><td class="c">' + c.th + '</td><td class="r">-</td><td class="r">-</td><td class="r">-</td><td class="r">-</td><td class="r">-</td><td class="r">-</td><td class="r">-</td><td class="r">-</td></tr>'); continue; }
    const x = docCtx(t);
    rows.push('<tr><td class="c">' + b + '</td><td>' + x.tglF + '</td><td>' + esc(x.nomorSP2B) + '</td><td>' + esc(x.nomorSPTJM) + '</td><td>' + esc(x.dana.label) + '</td><td>' + esc(x.sekolah) + '</td><td>' + esc(x.alamat) + '</td><td>' + esc(x.npsn) +
      '</td><td>' + esc(x.kepsek.nama) + '</td><td>' + (x.kepsek.pakai_nip === 'Ya' ? esc(x.kepsek.nip) : '') + '</td><td>' + esc(x.bend.nama) + '</td><td>' + x.bulan + '</td><td class="c">' + x.th +
      '</td><td class="r">' + dash(x.saldo) + '</td><td class="r">' + dash(t.terima1) + '</td><td class="r">' + dash(t.terima2) + '</td><td class="r">' + dash(x.pegawai) + '</td><td class="r">' + dash(x.operasional) + '</td><td class="r">' + dash(x.modal) + '</td><td class="r">' + dash(t.aset_buku) + '</td><td class="r">' + dash(x.sisa) + '</td></tr>');
  }
  return '<div class="doc land reg-doc" data-doc="regsp2b" style="font-size:7pt"><div class="c b" style="font-size:11pt">REGISTER SP2B ' + esc(c.dana.label) + ' TAHUN ' + c.th + '</div>' +
    '<table class="dt reg mt8">' + '<colgroup><col style="width:1.87%"><col style="width:4.98%"><col style="width:8.1%"><col style="width:8.1%"><col style="width:4.36%"><col style="width:6.23%"><col style="width:9.35%"><col style="width:3.74%"><col style="width:5.61%"><col style="width:3.12%"><col style="width:5.61%"><col style="width:3.74%"><col style="width:2.49%"><col style="width:4.67%"><col style="width:4.36%"><col style="width:3.74%"><col style="width:3.43%"><col style="width:4.36%"><col style="width:4.36%"><col style="width:3.12%"><col style="width:4.67%"></colgroup>' + '<thead><tr><th>No</th><th>Tanggal</th><th>Nomor SP2B</th><th>Nomor SPTJM</th><th>BOSP/BOSDA/ BOSP KINERJA</th><th>Sekolah</th><th>Alamat</th><th>NPSN</th><th>Nama Kepsek</th><th>NIP</th><th>Bendahara</th><th>Bulan</th><th>Tahun</th><th>Saldo Awal</th><th>Pendapatan 1</th><th>Pendapatan 2</th><th>Belanja Pegawai</th><th>Operasional</th><th>Modal</th><th>Aset Lainnya (Buku)</th><th>Saldo</th></tr></thead><tbody>' +
    rows.join('') + '</tbody></table></div>';
}

/* ---------------------------------------------------------------- 8. Rekap Belanja Modal */
function bastOf(m) { return m.bast || (m.inv && m.po ? m.inv + '/BAST/' + m.po : ''); }
function ntpnOf(p) { return p.ntpn || (isSiplah(p) && p.inv_no) || (isSiplah(p) && p.inv && p.po ? p.inv + '/INV/' + p.po : ''); }
function uraianPfk(p) { const u = String(p.uraian || '').trim(); return isSiplah(p) && /nomor pesanan$/i.test(u) && poOf(p) ? u + ' ' + poOf(p) : u; }
function docModal(c) {
  const items = jget(c.t, 'modal_json', []), tw = Math.ceil(c.bl / 3), pb = resolvePejabat('Pengurus Barang', c.t.dana, c.th, c.bl) || { nama: '…………………………', pakai_nip: 'Tidak' };
  const tot = {}; KIB.forEach(k => { tot[k.k] = 0; }); items.forEach(m => { tot[m.kib || 'B'] += num(m.harga); });
  const rp = v => num(v) ? 'Rp ' + fmt(v) : '';
  const rows = items.length ? items.map((m, i) => '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(c.sekolah) + '</td><td>' + esc(profil('kecamatan', c.kotaSekolah)) + '</td><td class="c">' + tw + '</td><td class="c">' + (m.tgl_spb ? fmtTglNum(m.tgl_spb) : '') + '</td><td class="c">' + esc(m.po) +
    '</td><td class="c">' + (m.tgl_batb ? fmtTglNum(m.tgl_batb) : '') + '</td><td class="c">' + esc(bastOf(m)) + '</td><td class="c">' + esc(m.rek) + '</td><td>' + esc(m.nama) + '</td><td>' + esc(m.merk) + '</td><td>' + esc(m.penulis) + '</td><td class="c">' + esc(m.type) + '</td><td>' + esc(m.ukuran) +
    '</td><td>' + esc(m.bahan) + '</td><td class="c">' + fmt(num(m.jumlah || 1)) + '</td><td class="r">' + rp(hargaSatuan(m)) + '</td>' + KIB.map(k => '<td class="r">' + ((m.kib || 'B') === k.k ? rp(m.harga) : '') + '</td>').join('') + '</tr>').join('')
    : '<tr><td colspan="23" class="c" style="padding:8pt">NIHIL — tidak ada belanja modal pada bulan ' + c.bulan + '</td></tr>';
  return '<div class="doc land modal-doc" data-doc="modal" style="font-family:Calibri,Carlito,Arial,sans-serif">' +
    '<div class="c b" style="font-size:13pt">REKAPAN BELANJA MODAL ' + esc(c.dana.label) + ' BULAN ' + c.bulan.toUpperCase() + ' TAHUN ' + c.th + '</div>' +
    '<table class="dt rm mt8"><colgroup>' + [3, 9, 7, 3, 6, 9, 6, 11, 8, 6, 5, 5, 6, 6, 5, 4, 8, 4, 8, 5, 5, 6, 4].map(w => '<col style="width:' + w + '%">').join('') + '</colgroup><thead>' +
    '<tr><th rowspan="2">No.</th><th rowspan="2">NAMA SEKOLAH</th><th rowspan="2">KECAMATAN</th><th rowspan="2">TRI-<br>WULAN</th><th rowspan="2">Tanggal Pembelian SPB</th><th rowspan="2">NO. SPB</th><th rowspan="2">TGL BATB</th><th rowspan="2">NO. BAST</th><th rowspan="2">KODE REKENING</th><th rowspan="2">Nama/jenis Barang</th><th rowspan="2">Merk</th><th rowspan="2">Penulis BUKU</th><th rowspan="2">Type Barang</th><th colspan="2">Spesifikasi Barang</th><th rowspan="2">Jumlah Barang</th><th rowspan="2">Harga Satuan</th><th colspan="6">K I B</th></tr>' +
    '<tr><th>Ukuran</th><th>Bahan/No</th>' + KIB.map(k => '<th>' + esc(k.nama) + '</th>').join('') + '</tr>' +
    '<tr class="nums"><th>1</th><th>2</th><th>3</th><th>4</th><th>5</th><th>6</th><th>7</th><th>8</th><th>9</th><th>10</th><th>11</th><th></th><th>12</th><th>13</th><th>14</th><th>15<br>a</th><th>16<br>b</th><th colspan="6">c = a x b (dikelompokkan ke KIB) · 17–22</th></tr></thead><tbody>' + rows + '</tbody>' +
    '<tfoot><tr class="tot"><td colspan="17" class="c b">TOTAL</td>' + KIB.map(k => '<td class="r b">' + (tot[k.k] ? fmt(tot[k.k]) + ',00' : '-') + '</td>').join('') + '</tr>' +
    '<tr class="tot"><td colspan="17" class="c b">GRAND TOTAL</td><td colspan="6" class="c b">' + fmt(modalTotal(items)) + '</td></tr></tfoot></table>' +
    '<table class="ttd2 mt12"><tr><td><div>Mengetahui,</div><div>Kepala Sekolah</div><div class="ttd-sp"></div><div class="ttd-n">' + esc(c.kepsek.nama) + '</div>' + nipLine(c.kepsek) + '</td>' +
    '<td><div>' + esc(c.kotaSekolah) + ', ' + c.tglF + '</div><div>Pengurus Barang Sekolah</div><div class="ttd-sp"></div><div class="ttd-n">' + esc(pb.nama) + '</div>' + nipLine(pb) + '</td></tr></table></div>';
}
function fmtTglNum(s) { const d = parseYmd(s); return d ? pad2(d.getDate()) + '-' + pad2(d.getMonth() + 1) + '-' + d.getFullYear() : ''; }

/* ---------------------------------------------------------------- 9. Rekapitulasi PFK / NTPN */
function docPFK(c) {
  const items = jget(c.t, 'pfk_json', []);
  const rows = items.length ? items.map((p, i) => '<tr><td class="c">' + (i + 1) + '</td><td>' + esc(p.bukti) + '</td><td>' + esc(uraianPfk(p)) + '</td><td class="c">' + esc(isSiplah(p) ? (p.ebilling || 'Belanja Siplah') : p.ebilling) + '</td><td class="c">' + esc(ntpnOf(p)) + '</td>' +
    (p.pusat !== false ? '<td class="c">' + esc(p.jenis) + '</td><td class="r">' + fmt(p.nilai) + '</td><td></td><td></td>' : '<td></td><td></td><td class="c">' + esc(p.jenis) + '</td><td class="r">' + fmt(p.nilai) + '</td>') + '</tr>').join('')
    : '<tr><td colspan="9" class="c" style="padding:8pt">NIHIL — tidak ada setoran pajak/PFK pada bulan ' + c.bulan + '</td></tr>';
  const tp = pfkTotal(items, true), td = pfkTotal(items, false);
  return '<div class="doc land pfk-doc" data-doc="pfk">' +
    '<div class="c b" style="font-size:12pt">REKAPITULASI PFK ' + esc(c.dana.label) + ' BULAN ' + c.bulan.toUpperCase() + ' TAHUN ' + c.th + '</div>' +
    '<div class="b mt12" style="font-size:10pt">OPD&nbsp; : ' + esc(c.sekolah) + '</div>' +
    '<table class="dt pf"><colgroup>' + [4, 7, 30, 11, 22, 6, 8, 6, 6].map(w => '<col style="width:' + w + '%">').join('') + '</colgroup><thead>' +
    '<tr><th rowspan="2">No</th><th rowspan="2">No. BKU</th><th rowspan="2">Uraian Pengeluaran</th><th rowspan="2">Nomor E-Billing PFK<br>(NTPN / STS)</th><th rowspan="2">Nomor Bukti Setoran PFK<br>(NTPN / STS)</th><th colspan="2">Pajak Pusat</th><th colspan="2">Pajak Daerah</th></tr>' +
    '<tr><th>Jenis</th><th>Nilai</th><th>Jenis</th><th>Nilai</th></tr></thead><tbody>' + rows + '</tbody>' +
    '<tfoot><tr class="tot"><td colspan="5" class="c b">TOTAL</td><td></td><td class="r b">' + (tp ? fmt(tp) : '-') + '</td><td></td><td class="r b">' + (td ? fmt(td) : '-') + '</td></tr>' +
    '<tr class="tot"><td colspan="5" class="c b">TOTAL KESELURUHAN</td><td colspan="4" class="c b">' + fmt(tp + td) + '</td></tr></tfoot></table>' +
    '<table class="ttd2 mt12"><tr><td><div>Mengetahui,</div><div>Kepala Sekolah</div><div class="ttd-sp"></div><div class="ttd-n">' + esc(c.kepsek.nama) + '</div>' + nipLine(c.kepsek) + '</td>' +
    '<td><div>' + esc(c.kotaSekolah) + ', ' + c.tglF + '</div><div>Bendahara</div><div class="ttd-sp"></div><div class="ttd-n">' + esc(c.bend.nama) + '</div>' + nipLine(c.bend) + '</td></tr></table></div>';
}

/* ---------------------------------------------------------------- 10. Kwitansi Dinas */
function terbilangRp(n) { return kapital(terbilang(n)) + ' Rupiah'; }
function kwNo(t, idx) {
  const list = jget(t, 'kw_json', []), k = list[idx];
  if (k && k.no) return k.no;
  const before = trxList(t.dana, +t.tahun).filter(x => +x.bulan < +t.bulan).reduce((a, x) => a + jget(x, 'kw_json', []).length, 0);
  return before + idx + 1;
}
function kwitansiBox(c, k) {
  const sb = esc(c.dana.sebutan || 'BOSP'), tg = fmtTgl(k.tgl_bayar || k.tgl_bku || c.tgl), tgL = fmtTgl(k.tgl_lunas || k.tgl_bayar || k.tgl_bku || c.tgl);
  return '<div class="kw">' +
    '<div class="kw-head"><div class="b u">UNTUK DINAS</div><table class="kw-meta"><tr><td>Tahun Anggaran</td><td>: ' + c.th + '</td></tr><tr><td>Nomor BKU</td><td>: ' + esc(k.bukti) + '</td></tr><tr><td>Kode Rekening</td><td>: ' + esc(k.rek) + '</td></tr></table></div>' +
    '<div class="c b u kw-title">KWITANSI / BUKTI PEMBAYARAN</div>' +
    '<table class="kw-body"><colgroup><col style="width:33mm"><col style="width:4mm"><col></colgroup><tr><td class="kw-l">Sudah terima dari</td><td class="kw-c">:</td><td>Bendahara ' + sb + ' ' + esc(c.sekolah) + '</td></tr>' +
    '<tr><td class="kw-l">Terbilang</td><td class="kw-c">:</td><td><div class="kw-terbilang">' + terbilangRp(k.jumlah) + '</div></td></tr>' +
    '<tr><td class="kw-l">Untuk Pembayaran</td><td class="kw-c">:</td><td>' + esc(kwUraian(k, c.t)) + '</td></tr></table>' +
    '<div class="kw-mid"><div class="kw-jml"><span class="kw-l">Jumlah Uang</span><span>: </span><span class="kw-rp"><b>Rp</b><b>' + fmt(k.jumlah) + '</b></span></div>' +
    '<div class="kw-terima"><div>' + esc(c.kotaSekolah) + ', ' + tg + '</div><div>Yang menerima</div><div class="kw-sp"></div><div class="u">' + esc(k.penerima || '……………………………') + '</div></div></div>' +
    '<div class="kw-line"></div><div class="r kw-lunas">Setuju dan lunas dibayar tanggal, ' + tgL + '</div>' +
    '<table class="kw-ttd"><tr><td><div>Mengetahui/ Menyetujui</div><div>Kepala ' + esc(c.sekolah) + '</div><div class="kw-sp"></div><div class="b u">' + esc(c.kepsek.nama) + '</div>' + nipLine(c.kepsek) + '</td>' +
    '<td><div>&nbsp;</div><div>Bendahara ' + sb + '</div><div class="kw-sp"></div><div class="b u">' + esc(c.bend.nama) + '</div>' + nipLine(c.bend) + '</td></tr></table></div>';
}
/** Halaman kwitansi: 1 atau 2 kwitansi per lembar A4/F4. */
/** Lampiran rincian kwitansi (barang di Surat Pesanan atau baris BKU yang digabung). */
function kwLampiran(c, k) {
  const R = kwRinci(k, c.t), x = dokOf(c.t, k.bukti), idx = jget(c.t, 'kw_json', []).findIndex(x => x === k || (k.key && x.key === k.key)), tot = R.reduce((a, i) => a + num(i.total), 0);
  const tg = s => fmtTgl(s) || '-', po = kwPo(k, c.t), tp = kwTglPesanan(k, c.t);
  return '<div class="doc kw-doc kw-lamp" data-doc="kw">' +
    '<div class="c b u" style="font-size:11pt">LAMPIRAN KWITANSI</div><div class="c" style="margin-bottom:4mm">Rincian Belanja ' + esc(k.bukti || '') + '</div>' +
    '<table class="kw-meta" style="margin-bottom:3mm"><tr><td>No. Urut Kwitansi</td><td>: ' + (idx > -1 ? kwNo(c.t, idx) : (k.no || '-')) + '</td></tr><tr><td>Nomor BKU</td><td>: ' + esc(k.bukti || '-') + '</td></tr><tr><td>Kode Rekening</td><td>: ' + esc(k.rek || '-') + '</td></tr>' +
      (po ? '<tr><td>Nomor Pesanan</td><td>: ' + esc(po) + (tp ? ', tanggal ' + tg(tp) : '') + '</td></tr>' : '') +
      (x.bast ? '<tr><td>Nomor BAST</td><td>: ' + esc(x.bast.no) + ', tanggal ' + tg(x.bast.tgl) + '</td></tr>' : '') +
      ((x.sp && x.sp.penyedia) || (x.bast && x.bast.penyedia) ? '<tr><td>Penyedia</td><td>: ' + esc((x.sp && x.sp.penyedia) || x.bast.penyedia) + ((x.sp && x.sp.toko) ? ' (SIPLah ' + esc(x.sp.toko) + ')' : '') + '</td></tr>' : '') + '</table>' +
    '<table class="tbl kw-tbl"><thead><tr><th style="width:8mm">No</th><th>Uraian Barang/Jasa</th><th style="width:22mm">Banyaknya</th><th style="width:27mm">Harga Satuan</th><th style="width:29mm">Jumlah</th></tr></thead><tbody>' +
      R.map((i, n) => '<tr><td class="c">' + (n + 1) + '</td><td>' + esc(i.nama) + '</td><td class="c">' + (i.qty || '') + ' ' + esc(i.sat || '') + '</td><td class="r">' + (i.harga ? fmt(i.harga) : '') + '</td><td class="r">' + (i.total ? fmt(i.total) : '') + '</td></tr>').join('') +
      '<tr><td colspan="4" class="r b">Jumlah</td><td class="r b">' + fmt(tot || k.jumlah) + '</td></tr></tbody></table>' +
    (tot && tot !== num(k.jumlah) ? '<p style="margin-top:2mm;font-size:8pt">Catatan: jumlah rincian ' + fmt(tot) + ' berbeda dengan jumlah kwitansi ' + fmt(k.jumlah) + '.</p>' : '') +
    '<table class="kw-ttd" style="margin-top:8mm"><tr><td></td><td><div>' + esc(c.kotaSekolah) + ', ' + fmtTgl(k.tgl_bayar || k.tgl_bku || c.tgl) + '</div><div>Bendahara ' + esc(c.dana.sebutan || 'BOSP') + '</div><div class="kw-sp"></div><div class="b u">' + esc(c.bend.nama) + '</div>' + nipLine(c.bend) + '</td></tr></table></div>';
}
function kwPerluLampiran(k, t) { return kwRinci(k, t).length >= KW_LAMPIRAN_MIN; }
function kwitansiPages(c, items, perPage, opt = {}) {
  const per = perPage === 1 ? 1 : 2, out = [];
  for (let i = 0; i < items.length; i += per) out.push('<div class="doc kw-doc" data-doc="kw">' + items.slice(i, i + per).map(k => kwitansiBox(c, k)).join('<div class="kw-cut"></div>') + '</div>');
  if (opt.lampiran !== false) items.filter(k => kwPerluLampiran(k, c.t)).forEach(k => out.push(kwLampiran(c, k)));
  return out.join('') || '<div class="doc kw-doc" data-doc="kw"><p class="c" style="margin-top:40mm">Belum ada data kwitansi bulan ' + c.bulan + '. Unggah BKU di menu Impor SPTJM & BKU.</p></div>';
}
function docKw(c) { return kwitansiPages(c, jget(c.t, 'kw_json', []), 2); }

const DOC_FN = { cov_utama: docCovUtama, cov_spj: docCovSpj, cov_tu: docCovTu, kw: docKw, modal: docModal, pfk: docPFK, sp2b: docSP2B, rekap: docRekap, sptjm: docSPTJM, lra: docLRA, regkas: docRegKas, bakas: docBAKas, regsp2b: docRegSP2B };

/** Cetak: salin dokumen ke #print-root, atur ukuran kertas, panggil dialog cetak browser. */
/* ---------------------------------------------------------------- cover */
const COVER_WARNA = { cov_utama: '#00B0F0', cov_spj: '#9DC3E6', cov_tu: '#BDD7EE' };
const SATUAN_ANGKA = ['', 'SATU', 'DUA', 'TIGA', 'EMPAT'];
function coverWarna(id) { return profil('cover_warna_' + id, COVER_WARNA[id]) || COVER_WARNA[id]; }
/** Logo cover: logo cover yang diunggah, atau logo pada kop SPTJM (kop sekolah). */
function coverLogoSrc() {
  const L = B().logos || {}, own = profil('cover_logo');
  if (own && L[own]) return L[own];
  const k = (B().kop || []).find(x => x.id === profil('kop_sptjm')) || {};
  return L[k.logo_kiri] || L[k.logo_kanan] || '';
}
/** Semester & rentang bulan cover utama: isian Pengaturan Cover, atau otomatis dari bulan laporan. */
function coverPeriode(c) {
  const sem = +profil('cover_semester') || (c.bl <= 6 ? 1 : 2);
  const dari = +profil('cover_dari') || (sem === 1 ? 1 : 7), sampai = +profil('cover_sampai') || (sem === 1 ? 6 : 12);
  return { sem, dari, sampai };
}
function coverProgram(c) {
  const jenis = String(c.dana.nama || '').replace(/^\s*BOSP\s*/i, '').trim();
  return { sebut: (c.dana.sebutan || 'BOSP').toUpperCase(), jenis: jenis.toUpperCase() };
}
function coverFrame(id, inner) {
  return '<div class="doc cov-doc" data-doc="' + id + '"><div class="cov-frame"><div class="cov-in" style="background:' + esc(coverWarna(id)) + '">' + inner + '</div></div></div>';
}
function docCovBulan(c, judul, id) {
  const P = coverProgram(c);
  return coverFrame(id, '<div class="cov-top">LAPORAN<br>' + judul + '<br>BANTUAN OPERASIONAL<br>SATUAN PENDIDIKAN (' + esc(P.sebut) + ')' + (P.jenis ? '<br>' + esc(P.jenis) : '') + '</div>' +
    '<div class="cov-mid">BULAN ' + esc(c.bulan.toUpperCase()) + '</div><div class="cov-bot">TAHUN ANGGARAN ' + c.th + '</div>');
}
function docCovSpj(c) { return docCovBulan(c, 'PERTANGGUNG JAWABAN', 'cov_spj'); }
function docCovTu(c) { return docCovBulan(c, 'PENATAUSAHAAN', 'cov_tu'); }
function docCovUtama(c) {
  const P = coverProgram(c), R = coverPeriode(c), logo = coverLogoSrc();
  const kec = profil('kecamatan'), kab = profil('kabupaten', 'Kutai Timur'), prov = profil('provinsi', 'Kalimantan Timur');
  return coverFrame('cov_utama', '<div class="cov-top cov-u">LAPORAN<br>PERTANGGUNG JAWABAN<br>BANTUAN OPERASIONAL SATUAN<br>PENDIDIKAN (' + esc(P.sebut) + ')' + (P.jenis ? ' ' + esc(P.jenis) : '') +
      '<br>SEMESTER ' + R.sem + ' ( ' + (SATUAN_ANGKA[R.sem] || R.sem) + ' )<br>BULAN ' + BULAN[R.dari - 1].toUpperCase() + ' S/D ' + BULAN[R.sampai - 1].toUpperCase() + '<br>TAHUN ' + c.th + '</div>' +
    '<div class="cov-logo">' + (logo ? '<img src="' + logo + '" alt="">' : '<div class="cov-nologo">Logo sekolah<br>(unggah di Pengaturan Cover)</div>') + '</div>' +
    '<div class="cov-bot cov-u2">' + esc(String(c.sekolah || '').toUpperCase()) + '<br>' + (kec ? 'KEC. ' + esc(kec.toUpperCase()) + '<br>' : '') + (kab ? 'KAB. ' + esc(kab.toUpperCase().replace(/^KAB(UPATEN)?\.?\s*/, '')) + '<br>' : '') + (prov ? 'PROVINSI ' + esc(prov.toUpperCase().replace(/^PROV(INSI)?\.?\s*/, '')) : '') + '</div>');
}

function printDocs(html, paper) {
  const root = $('#print-root');
  root.className = 'paper-' + (paper || 'A4').toLowerCase();
  root.innerHTML = html;
  let st = $('#page-style'); if (!st) { st = document.createElement('style'); st.id = 'page-style'; document.head.appendChild(st); }
  const size = paper === 'F4' ? '215mm 330mm' : 'A4', sizeL = paper === 'F4' ? '330mm 215mm' : 'A4 landscape';
  st.textContent = '@page{size:' + size + ';margin:0}@page land{size:' + sizeL + ';margin:0}';
  const done = () => { root.innerHTML = ''; removeEventListener('afterprint', done); };
  addEventListener('afterprint', done);
  setTimeout(() => window.print(), 80);
}
