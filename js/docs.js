/* ============================================================================
   docs.js — konteks dokumen + template cetak (HTML siap print A4/F4)
   Urutan dokumen: SP2B → Rekapitulasi → SPTJM → LRA → Register Kas → BA Kas
   ========================================================================== */
const DOCS = [
  { id: 'sp2b',   nama: 'Surat Permintaan Pengesahan Belanja (SP2B)', singkat: 'SP2B', land: false, def: true },
  { id: 'rekap',  nama: 'Rekapitulasi Laporan Realisasi',             singkat: 'Rekapitulasi', land: true, def: true },
  { id: 'sptjm',  nama: 'Surat Pernyataan Tanggung Jawab Mutlak',     singkat: 'SPTJM', land: false, def: true },
  { id: 'lra',    nama: 'Laporan Realisasi Penerimaan',               singkat: 'LRA', land: false, def: true },
  { id: 'regkas', nama: 'Register Penutupan Kas (BOS-K7b)',           singkat: 'Register Kas', land: false, def: true },
  { id: 'bakas',  nama: 'Berita Acara Pemeriksaan Kas (BOS-K7C)',     singkat: 'BA Kas', land: false, def: true },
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

const DOC_FN = { sp2b: docSP2B, rekap: docRekap, sptjm: docSPTJM, lra: docLRA, regkas: docRegKas, bakas: docBAKas, regsp2b: docRegSP2B };

/** Cetak: salin dokumen ke #print-root, atur ukuran kertas, panggil dialog cetak browser. */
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
