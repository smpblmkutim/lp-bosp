/* ============================================================================
   bku.js — membaca Buku Kas Umum (BKU) ARKAS (PDF) untuk:
   1) memeriksa ulang angka SPTJM (saldo awal, penerimaan, belanja per jenis, sisa, bank, tunai)
   2) mengisi otomatis rincian belanja (pegawai/operasional/modal + rincian modal per KIB)
   3) menyiapkan daftar Rekap Belanja Modal dan Rekapitulasi PFK (pajak/NTPN)
   ========================================================================== */
const KIB = [
  { k: 'A', nama: 'KIB A Tanah', pre: '5.2.01' },
  { k: 'B', nama: 'KIB B Peralatan Mesin', pre: '5.2.02' },
  { k: 'C', nama: 'KIB C Gedung dan Bangunan', pre: '5.2.03' },
  { k: 'D', nama: 'KIB D Jalan Irigasi dan Jaringan', pre: '5.2.04' },
  { k: 'E', nama: 'KIB E Aset Tetap Lainnya', pre: '5.2.05' },
  { k: 'F', nama: 'KIB F KDP', pre: '5.2.06' }
];
function kibOf(rek) { const r = KIB.find(x => String(rek || '').indexOf(x.pre) === 0); return r ? r.k : 'B'; }
const DATE_RE = /^\d{2}-\d{2}-\d{4}$/, NUM_RE = /^\d{1,3}(\.\d{3})*$|^0$/;

async function readBkuPdf(file) {
  await loadScript(PDFJS_URL);
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_URL.replace('pdf.min.js', 'pdf.worker.min.js');
  const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p), vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    pages.push(tc.items.filter(i => (i.str || '').trim()).map(i => ({ s: i.str.trim(), x: i.transform[4], w: i.width || 0, y: vp.height - i.transform[5] })));
  }
  return parseBkuPages(pages);
}

/** Pisahkan baris transaksi memakai baris nomor kolom "1 2 3 … 8" di kepala tabel tiap halaman. */
function parseBkuPages(pages) {
  const all = pages.flat(), text = all.map(i => i.s).join(' ');
  let cols = null;
  const rows = [], closing = {};
  pages.forEach(items => {
    // kepala kolom: item "1".."8" pada y yang sama
    const ones = items.filter(i => i.s === '1');
    for (const one of ones) {
      const same = items.filter(i => Math.abs(i.y - one.y) < 2 && /^[1-8]$/.test(i.s));
      if (same.length >= 8) { cols = { y: one.y, c: {} }; same.forEach(i => { cols.c[i.s] = i.x + i.w / 2; }); break; }
    }
    if (!cols) return;
    const c = cols.c, top = ones.length ? Math.max(...items.filter(i => Math.abs(i.y - cols.y) < 2).map(i => i.y)) : 0;
    const jumlah = items.find(i => i.s === 'Jumlah' && i.x > c['4'] && i.x < c['6']);
    const bottom = jumlah ? jumlah.y - 3 : Math.max(...items.map(i => i.y)) - 25;
    const body = items.filter(i => i.y > top + 2 && i.y < bottom);
    const anchors = body.filter(i => DATE_RE.test(i.s) && Math.abs(i.x + i.w / 2 - c['1']) < 30).sort((a, b) => a.y - b.y);
    const uraianX = c['4'] + 18, amountX = (c['5'] + c['6']) / 2;
    const groups = anchors.map(a => ({ a, items: [] }));
    body.forEach(i => {
      if (anchors.includes(i) || !groups.length) return;
      let g = groups[0], d = Infinity;
      groups.forEach(x => { const dd = Math.abs(x.a.y - i.y); if (dd < d) { d = dd; g = x; } });
      g.items.push(i);
    });
    groups.forEach(g => {
      const its = g.items.slice().sort((a, b) => a.y - b.y || a.x - b.x);
      const near = (i, k) => Math.abs(i.x + i.w / 2 - c[k]);
      const left = its.filter(i => i.x < uraianX);
      const pick = k => left.filter(i => ['2', '3', '4'].reduce((best, kk) => near(i, kk) < near(i, best) ? kk : best, '2') === k).map(i => i.s).join('');
      const nums = its.filter(i => i.x >= amountX && NUM_RE.test(i.s)).sort((a, b) => a.x - b.x).slice(-3);
      const uraian = its.filter(i => i.x >= uraianX && i.x < amountX).map(i => i.s).join(' ').replace(/\s+/g, ' ').trim();
      const v = nums.map(n => +n.s.replace(/\./g, ''));
      rows.push({ tgl: g.a.s, kegiatan: pick('2'), rek: pick('3'), bukti: pick('4'), uraian, terima: v.length === 3 ? v[0] : 0, keluar: v.length === 3 ? v[1] : 0, saldo: v.length ? v[v.length - 1] : 0 });
    });
    // penutupan buku
    const lab = (re) => items.find(i => re.test(i.s));
    const val = (l) => { if (!l) return undefined; const m = items.filter(i => Math.abs(i.y - l.y) < 2 && /Rp/.test(i.s)).map(i => i.s.match(/Rp\.?\s*([\d.]+)/)).find(Boolean); return m ? +m[1].replace(/\./g, '') : undefined; };
    const sb = val(lab(/Saldo Buku Kas Umum/i)), bk = val(lab(/^-?\s*Saldo Bank$/i)), tn = val(lab(/Saldo Kas Tunai/i));
    if (sb !== undefined) closing.saldo = sb; if (bk !== undefined) closing.bank = bk; if (tn !== undefined) closing.tunai = tn;
  });
  const pm = text.match(/BULAN\s*:\s*([A-Za-z]+)\s+TAHUN\s*:\s*(\d{4})/i);
  const sd = text.match(/Sumber Dana\s*:?\s*:\s*([^:]+?)(?=\s+\d|\s+TANGGAL|$)/i) || text.match(/:\s*(BOSP?[^:]*?)\s+TANGGAL/i);
  const bIdx = pm ? BULAN.findIndex(b => b.toLowerCase() === pm[1].toLowerCase()) : -1;
  return { rows, closing, bulan: bIdx > -1 ? bIdx + 1 : 0, tahun: pm ? +pm[2] : 0, sumber: sd ? sd[1].trim() : '' };
}

/** Kelompokkan baris BKU → ringkasan angka, daftar belanja modal, daftar setoran pajak (PFK). */
function analyzeBku(bku) {
  const S = { bankAwal: 0, tunaiAwal: 0, terima: 0, pegawai: 0, operasional: 0, modal: 0, modal_pm: 0, modal_atl: 0, modal_gb: 0, kib: {}, pajakTerima: 0, pajakSetor: 0 };
  const modal = [], pfk = [], belanja = [];
  bku.rows.forEach((r, idx) => {
    const u = r.uraian;
    if (/^Saldo Bank Bulan/i.test(u)) { S.bankAwal += r.terima; return; }
    if (/^Saldo Tunai Bulan/i.test(u)) { S.tunaiAwal += r.terima; return; }
    if (/^(Tarik Tunai|Pergeseran|Setor Tunai|Bunga Bank|Pajak Bunga)/i.test(u)) return;
    if (/^Terima\b/i.test(u) && r.terima && (r.rek || /\b(PPN|PPh|Pajak)\b/i.test(u))) { S.pajakTerima += r.terima; return; }   // pungutan pajak (PFK) masuk
    if (/^Setor\b/i.test(u) && r.keluar) { S.pajakSetor += r.keluar; pfk.push(pfkFrom(r, idx)); return; }
    if (/^5\./.test(r.rek) && r.keluar) {
      belanja.push(Object.assign({ idx }, r));
      if (/^5\.1\.01/.test(r.rek)) S.pegawai += r.keluar;
      else if (/^5\.2/.test(r.rek)) {
        S.modal += r.keluar; const k = kibOf(r.rek); S.kib[k] = (S.kib[k] || 0) + r.keluar;
        if (k === 'B') S.modal_pm += r.keluar; else if (k === 'C') S.modal_gb += r.keluar; else S.modal_atl += r.keluar;
        modal.push(modalFrom(r));
      } else S.operasional += r.keluar;
      return;
    }
    if (r.terima && !r.rek) S.terima += r.terima;                                                  // penerimaan dana (tahap)
  });
  S.saldoAwal = S.bankAwal + S.tunaiAwal;
  S.keluar = S.pegawai + S.operasional + S.modal;
  S.sisa = bku.closing.saldo !== undefined ? bku.closing.saldo : (bku.rows.length ? bku.rows[bku.rows.length - 1].saldo : 0);
  S.bank = bku.closing.bank; S.tunai = bku.closing.tunai;
  // hubungkan setoran pajak dengan belanja terkait (rekening sama, setelah setoran) → No. BKU & nama barang
  const words = t => String(t || '').toLowerCase().replace(/\(.*?\)/g, ' ').split(/[^a-z0-9]+/).filter(w => w.length > 2 && !/^(setor|terima|ppn|pph|pajak|belanja|transaksi|siplah|pengadaan)$/.test(w));
  pfk.forEach(p => {
    // Cari belanja asal pajak: rekening sama (bila ada), kemiripan uraian, lalu yang paling dekat sebelumnya.
    const pw = words(p.uraian_bku);
    const cand = belanja.filter(x => !p.rek || x.rek === p.rek);
    const score = x => { const xw = words(x.uraian); const same = pw.filter(w => xw.includes(w)).length; const d = x.idx - p._idx; return same * 10 - (d < 0 ? -d : d + 0.5) * (p.siplah ? 0.1 : 1); };
    const b = (cand.length ? cand : belanja).slice().sort((a, z) => score(z) - score(a))[0];
    if (b) {
      p.bukti = b.bukti; p.barang = namaBarang(b.uraian);
      if (p.siplah) p.uraian = 'Setor ' + p.jenis + ' Belanja ' + p.barang + ' sesuai belanja siplah nomor pesanan';
    }
    if (!p.siplah) p.uraian = String(p.uraian_bku || '').replace(/\s*\(Transaksi.*?\)\s*/i, ' ').trim();   // Non-SIPLah: uraian setoran dari BKU apa adanya
    delete p._idx;
  });
  // Kwitansi: satu per No. BKU (beberapa baris belanja dengan No. BKU sama → 1 kwitansi). SIPLah bila tertaut setoran pajak SIPLah.
  const grp = {}, urut = [];
  belanja.forEach(b => { const g = b.bukti || ('#' + b.idx); if (!grp[g]) { grp[g] = []; urut.push(g); } grp[g].push(b); });
  const kw = urut.map(g => kwGroup(grp[g], pfk.some(p => p.siplah && p.bukti === grp[g][0].bukti)));
  return { S, modal, pfk, kw };
}
function namaBarang(u) { return String(u || '').split(/-|:/)[0].trim(); }
function modalFrom(r) {
  return { key: r.bukti + '|' + r.rek + '|' + r.keluar, bukti: r.bukti, tgl_bku: r.tgl, rek: r.rek, nama: namaBarang(r.uraian), uraian_bku: r.uraian, jumlah: 1, harga: r.keluar, kib: kibOf(r.rek),
    tgl_spb: '', po: '', inv: '', tgl_batb: '', bast: '', merk: '', penulis: '', type: '', ukuran: '', bahan: '' };
}
function pfkFrom(r, idx) {
  const u = r.uraian, siplah = /siplah/i.test(u);
  const jenis = /PPh\s*21/i.test(u) ? 'PPh 21' : /PPh\s*22/i.test(u) ? 'PPh 22' : /PPh\s*23/i.test(u) ? 'PPh 23' : /PPh\s*4/i.test(u) ? 'PPh 4(2)' : /(Pajak Daerah|PB1|Restoran|Hotel|Reklame)/i.test(u) ? 'Pajak Daerah' : 'PPN';
  return { key: r.tgl + '|' + r.rek + '|' + r.keluar, _idx: idx, tgl_bku: r.tgl, rek: r.rek, bukti: '', barang: '', uraian: u, uraian_bku: u, siplah, jenis, pusat: jenis !== 'Pajak Daerah', nilai: r.keluar,
    ebilling: siplah ? 'Belanja Siplah' : '', ntpn: '', po: '', inv: '' };
}

function dmyToYmd(s) { const m = String(s || '').match(/^(\d{2})-(\d{2})-(\d{4})$/); return m ? m[3] + '-' + m[2] + '-' + m[1] : ''; }
function isNamaOrang(u) { return !/-/.test(u) && /^[A-Z][A-Za-z'.]+(\s+[A-Z][A-Za-z'.,]*){1,5}$/.test(String(u || '').trim()); }
function kwFrom(b, siplah) {
  const orang = isNamaOrang(b.uraian);
  return { honor: orang, penerima_auto: orang ? b.uraian.trim() : '', key: b.bukti + '|' + b.rek + '|' + b.keluar, bukti: b.bukti, rek: b.rek, tgl_bku: dmyToYmd(b.tgl), tgl_bayar: dmyToYmd(b.tgl), uraian_bku: b.uraian, nama: namaBarang(b.uraian),
    detail: String(b.uraian).split('-').slice(1).join('-').trim(), jumlah: b.keluar, siplah: !!siplah, penerima: orang ? b.uraian.trim() : '', uraian: '', po: '', tgl_pesanan: '', no: '' };
}
function gabungNama(a) { a = a.filter((x, i) => x && a.indexOf(x) === i); return a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' dan ' + a[a.length - 1]; }
/** Gabungkan baris belanja ber-No. BKU sama menjadi satu kwitansi. */
function kwGroup(list, siplah) {
  const k = kwFrom(list[0], siplah);
  k.key = 'B|' + (list[0].bukti || list[0].idx);
  if (list.length < 2) return k;
  const rek = list.map(b => b.rek).filter((x, i, a) => a.indexOf(x) === i);
  return Object.assign(k, { honor: false, penerima: '', penerima_auto: '', rek: rek.join(', '), jumlah: list.reduce((a, b) => a + num(b.keluar), 0),
    nama: gabungNama(list.map(b => namaBarang(b.uraian))), detail: '', uraian_bku: list.map(b => b.uraian).join(' | '),
    rinci: list.map(b => ({ nama: String(b.uraian || '').trim(), rek: b.rek, total: num(b.keluar) })) });
}
/** Daftar rincian untuk lampiran kwitansi: barang di Surat Pesanan, atau baris BKU yang digabung. */
function kwRinci(k, t) {
  const x = dokOf(t, k.bukti);
  if (x.sp && (x.sp.it || []).length) return spItems(x.sp);
  if (x.bast && (x.bast.it || []).length) return bastItems(x.bast).map(i => ({ nama: i.nama, qty: i.terima || i.qty, sat: '', harga: 0, total: 0 }));
  return (k.rinci || []).map(r => ({ nama: r.nama, qty: 1, sat: '', harga: r.total, total: r.total, rek: r.rek }));
}
function kwSiplah(k, t) { const x = dokOf(t, k.bukti); return !!(k.siplah || x.sp || x.bast); }
const KW_LAMPIRAN_MIN = 4;   // rincian ≥ 4 barang → ditulis "(rincian terlampir)" dan dicetak lampiran

/** Uraian kwitansi otomatis. SIPLah: "Belanja … pada belanja Siplah sesuai pesanan nomor PO… tanggal dd/mm/yyyy". */
function kwPo(k, t) {
  if (k.po) return k.po;
  const x = dokOf(t, k.bukti); if (x.sp && x.sp.no) return x.sp.no; if (x.bast && x.bast.ref) return x.bast.ref;
  const p = jget(t, 'pfk_json', []).find(x => x.bukti && x.bukti === k.bukti); const m = jget(t, 'modal_json', []).find(x => x.bukti && x.bukti === k.bukti);
  return (p && poOf(p)) || (m && m.po) || '';
}
function kwTglPesanan(k, t) { if (k.tgl_pesanan) return k.tgl_pesanan; const x = dokOf(t, k.bukti); if (x.sp && x.sp.tgl) return x.sp.tgl; if (x.bast && x.bast.tgl_ref) return x.bast.tgl_ref; const m = jget(t, 'modal_json', []).find(x => x.bukti && x.bukti === k.bukti); return (m && m.tgl_spb) || ''; }
function kwUraianAuto(k, t) {
  if (k.honor) return 'Pembayaran honorarium a.n. ' + String(k.nama || '').trim();
  const R = kwRinci(k, t), x = dokOf(t, k.bukti);
  let nama = String(k.nama || '').trim();
  if (x.sp && R.length && R.length < KW_LAMPIRAN_MIN) nama = gabungNama(R.map(i => i.nama + (num(i.qty) > 1 ? ' ' + i.qty + ' ' + (i.sat || 'buah') : '')));
  const bel0 = /^(belanja|pembayaran|honor|biaya)/i.test(nama) && !(x.sp && /^pembayaran/i.test(nama)) ? nama : (!x.sp && /^(tagihan|perjalanan|jasa|langganan)/i.test(nama) ? 'Pembayaran ' : 'Belanja ') + nama.replace(/^pembayaran\s+/i, '');
  const bel = bel0 + (R.length >= KW_LAMPIRAN_MIN ? ' sebanyak ' + R.length + ' jenis (rincian terlampir)' : '');
  if (kwSiplah(k, t)) {
    const po = kwPo(k, t), tg = kwTglPesanan(k, t), d = parseYmd(tg);
    return bel + ' pada belanja Siplah' + (po ? ' sesuai pesanan nomor ' + po : '') + (d ? ' tanggal ' + pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear() : '');
  }
  return bel + (k.detail ? ' ' + k.detail : '');
}
function kwUraian(k, t) { return k.uraian || kwUraianAuto(k, t); }
const KW_MANUAL = ['penerima', 'uraian', 'tgl_bayar', 'tgl_lunas', 'tgl_pesanan', 'no', 'po', 'nama', 'jumlah'];

/** Gabungkan hasil BKU baru dengan isian manual yang sudah ada (kunci sama → isian manual dipertahankan). */
function mergeItems(oldList, newList, manualKeys) {
  return newList.map(n => {
    const o = (oldList || []).find(x => x.key === n.key);
    if (!o) return n;
    const m = Object.assign({}, n); manualKeys.forEach(k => { if (o[k] !== undefined && o[k] !== '') m[k] = o[k]; });
    return m;
  }).concat((oldList || []).filter(o => o.manual && !newList.find(n => n.key === o.key)));
}
const MODAL_MANUAL = ['nama', 'jumlah', 'kib', 'tgl_spb', 'po', 'inv', 'tgl_batb', 'bast', 'merk', 'penulis', 'type', 'ukuran', 'bahan'];
const PFK_MANUAL = ['uraian', 'jenis', 'pusat', 'siplah', 'ebilling', 'ntpn', 'ntpn_auto', 'inv_no', 'uraian_auto', 'uraian_bku_auto', 'po', 'inv', 'bukti', 'barang'];

/** Bandingkan ringkasan BKU dengan angka laporan (SPTJM). */
function bkuChecks(S, t) {
  const c = (label, bku, lap) => ({ label, bku, lap, ok: bku === undefined || num(bku) === num(lap), skip: bku === undefined });
  return [
    c('Saldo awal', S.saldoAwal, t.saldo_awal),
    c('Penerimaan dana', S.terima, t.jml_terima),
    c('Belanja pegawai', S.pegawai, t.pegawai),
    c('Belanja operasional', S.operasional, t.operasional),
    c('Belanja modal', S.modal, t.modal),
    c('Jumlah belanja', S.keluar, t.jml_keluar),
    c('Saldo akhir', S.sisa, t.sisa),
    c('Saldo bank', S.bank, t.bank),
    c('Saldo kas tunai', S.tunai, t.tunai)
  ];
}

/** SIPLah atau bukan ditentukan dari baris BKU ("(Transaksi SIPLah)"); untuk isian manual dari uraiannya. */
function isSiplah(p) { return /siplah/i.test(p.uraian_bku || p.uraian || ''); }
/** Nomor pesanan untuk uraian SIPLah: dari NTPN (…/INV/PO…) atau dari isian lama. */
function poOf(p) { const m = String(p.ntpn || '').match(/\/INV\/(\S+)$/i); return (m && m[1]) || p.po || ''; }

/* ---------------------------------------------------------- helper data JSON di transaksi */
function jget(t, k, d) { if (!t || !t[k]) return d; if (typeof t[k] === 'object') return t[k]; try { return JSON.parse(t[k]); } catch (e) { return d; } }
function modalTotal(list) { return (list || []).reduce((a, m) => a + num(m.harga), 0); }
function hargaSatuan(m) { return num(m.jumlah || 1) ? Math.round(num(m.harga) / num(m.jumlah || 1)) : num(m.harga); }
function pfkTotal(list, pusat) { return (list || []).filter(p => pusat === undefined || !!p.pusat === pusat).reduce((a, p) => a + num(p.nilai), 0); }
