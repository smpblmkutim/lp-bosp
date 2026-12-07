/* ============================================================================
   util.js — tanggal, angka, terbilang, pencarian data periodik & pejabat
   ========================================================================== */
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const BULAN3 = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

const JENIS_P = {
  SK_KEPSEK:    { label: 'SK Kepala Sekolah',   n1: 'Nomor SK',               n2: 'Tanggal SK',      t2: 'date', dipakai: 'BA Pemeriksaan Kas' },
  SK_BENDAHARA: { label: 'SK Bendahara',        n1: 'Nomor SK',               n2: 'Tanggal SK',      t2: 'date', dipakai: 'BA Pemeriksaan Kas' },
  DPA:          { label: 'Nomor/Tanggal DPA',   n1: 'Nomor DPA',              n2: 'Tanggal DPA',     t2: 'date', dipakai: 'SP2B, SPTJM' },
  PROGRAM:      { label: 'Program/Kegiatan',    n1: 'Kode Program, Kegiatan', n2: 'Nama (opsional)', dipakai: 'SP2B' },
  KODE_ORG:     { label: 'Kode Organisasi',     n1: 'Kode Organisasi',        n2: 'Nama Organisasi', dipakai: 'SPTJM' },
  REK_TERIMA:   { label: 'Rekening Penerimaan', n1: 'Kode Rekening',          n2: 'Keterangan',      dipakai: 'SP2B' },
  REK_BELANJA:  { label: 'Rekening Belanja',    n1: 'Kode Rekening',          n2: 'Keterangan',      dipakai: 'SP2B' },
  DASAR:        { label: 'Dasar Pengesahan',    n1: 'Peraturan',              n2: 'Tanggal',         t2: 'date', dipakai: 'SP2B' },
  PENERIMA:     { label: 'Penerima SP2B',       n1: 'Ditujukan kepada',       n2: '',                dipakai: 'SP2B' }
};

const DENOM_K = [100000, 50000, 20000, 10000, 5000, 2000, 1000];
const DENOM_L = [1000, 500, 200, 100, 50, 25, 5];

/* ---------------------------------------------------------------- angka */
function num(v) { if (typeof v === 'number') return isFinite(v) ? v : 0; const s = String(v == null ? '' : v).replace(/[^\d,-]/g, '').replace(',', '.'); const n = parseFloat(s); return isFinite(n) ? n : 0; }
function fmt(n) { n = Math.round(num(n)); const neg = n < 0; const s = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); return (neg ? '-' : '') + s; }
function rp(n) { return 'Rp ' + fmt(n); }
function dash(n) { return num(n) ? fmt(n) : '-'; }                     // 0 → "-"
function dash2(n) { return num(n) ? fmt(n) + ',00' : '-'; }            // gaya SP2B: 13.140.000,00
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

/* ---------------------------------------------------------------- tanggal */
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function parseYmd(s) { const p = String(s || '').split('-'); if (p.length < 3) return null; return new Date(+p[0], +p[1] - 1, +p[2]); }
function fmtTgl(s) { const d = parseYmd(s); return d ? d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear() : ''; }
function fmtYm(ym) { const p = String(ym || '').split('-'); return p.length === 2 ? BULAN[+p[1] - 1] + ' ' + p[0] : ''; }
function ymKey(t, b) { return t + '-' + pad2(b); }
function perNum(ym) { const p = String(ym || '').split('-'); return p.length >= 2 ? (+p[0]) * 100 + (+p[1]) : 0; }

/** Hari kerja terakhir bulan tsb (5 hari: Sen–Jum, 6 hari: Sen–Sab), melompati hari libur. */
function tanggalTTD(tahun, bulan, hariKerja, liburList) {
  const libur = new Set((liburList || []).map(x => x.tanggal));
  const d = new Date(tahun, bulan, 0);
  for (let i = 0; i < 15; i++) {
    const w = d.getDay();
    if (w === 0 || (String(hariKerja) !== '6' && w === 6) || libur.has(ymd(d))) d.setDate(d.getDate() - 1);
    else break;
  }
  return ymd(d);
}

/* ---------------------------------------------------------------- terbilang */
function terbilang(n) {
  n = Math.floor(Math.abs(num(n)));
  const s = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
  if (n < 12) return s[n];
  if (n < 20) return s[n - 10] + ' belas';
  if (n < 100) return (s[Math.floor(n / 10)] + ' puluh ' + s[n % 10]).trim();
  if (n < 200) return ('seratus ' + terbilang(n - 100)).trim();
  if (n < 1000) return (s[Math.floor(n / 100)] + ' ratus ' + terbilang(n % 100)).trim();
  if (n < 2000) return ('seribu ' + terbilang(n - 1000)).trim();
  if (n < 1e6) return (terbilang(Math.floor(n / 1000)) + ' ribu ' + terbilang(n % 1000)).trim();
  if (n < 1e9) return (terbilang(Math.floor(n / 1e6)) + ' juta ' + terbilang(n % 1e6)).trim();
  if (n < 1e12) return (terbilang(Math.floor(n / 1e9)) + ' milyar ' + terbilang(n % 1e9)).trim();
  return (terbilang(Math.floor(n / 1e12)) + ' triliun ' + terbilang(n % 1e12)).trim();
}
function kapital(s) { return String(s || '').replace(/\b\w/g, c => c.toUpperCase()); }

/* ---------------------------------------------------------------- data referensi */
function B() { return AppState.boot || {}; }
function danaOf(kode) { return (B().dana || []).find(d => d.kode === kode) || { kode, nama: kode, label: kode, sebutan: 'Dana' }; }
function danaAktif() { return (B().dana || []).filter(d => d.aktif !== 'Tidak'); }

/** Versi data periodik yang berlaku untuk dana + bulan. Dana spesifik diutamakan atas "SEMUA". */
function resolveP(jenis, dana, tahun, bulan) {
  const per = tahun * 100 + bulan;
  const cand = (B().periodik || []).filter(r => r.jenis === jenis && (r.dana === dana || r.dana === 'SEMUA') &&
    perNum(r.mulai) <= per && (!r.sampai || perNum(r.sampai) >= per));
  cand.sort((a, b) => (a.dana === 'SEMUA') - (b.dana === 'SEMUA') || perNum(b.mulai) - perNum(a.mulai));
  return cand[0] || null;
}
function resolvePejabat(peran, dana, tahun, bulan) {
  const per = tahun * 100 + bulan;
  const cand = (B().pejabat || []).filter(r => r.peran === peran && (r.dana === dana || r.dana === 'SEMUA') &&
    (!r.mulai || perNum(r.mulai) <= per) && (!r.sampai || perNum(r.sampai) >= per));
  cand.sort((a, b) => (a.dana === 'SEMUA') - (b.dana === 'SEMUA') || perNum(b.mulai) - perNum(a.mulai));
  return cand[0] || null;
}
function polaNomor(dana, dok) {
  const f = (B().format || []);
  const r = f.find(x => x.dana === dana && x.dokumen === dok) || f.find(x => x.dana === 'SEMUA' && x.dokumen === dok);
  return r ? r.pola : '{no2}/' + dok + '-{label}/{romawi}/{tahun}';
}
function nomorSurat(dana, dok, tahun, bulan) {
  const d = danaOf(dana);
  return polaNomor(dana, dok).replace(/\{no2\}/g, pad2(bulan)).replace(/\{no\}/g, bulan).replace(/\{romawi\}/g, ROMAWI[bulan - 1])
    .replace(/\{tahun\}/g, tahun).replace(/\{label\}/g, d.label).replace(/\{bulan\}/g, BULAN[bulan - 1]);
}
function profil(k, d) { const v = (B().profil || {})[k]; return v === undefined || v === '' ? (d || '') : v; }
function defaultTTD(tahun, bulan) { return tanggalTTD(tahun, bulan, profil('hari_kerja', '5'), B().libur); }

function trxList(dana, tahun) { return (B().trx || []).filter(t => (!dana || t.dana === dana) && (!tahun || +t.tahun === +tahun)); }
function trxOf(dana, tahun, bulan) { return (B().trx || []).find(t => t.dana === dana && +t.tahun === +tahun && +t.bulan === +bulan) || null; }
function trxById(id) { return (B().trx || []).find(t => t.id === id) || null; }
function pecahanOf(t) { if (!t || !t.pecahan) return {}; if (typeof t.pecahan === 'object') return t.pecahan; try { return JSON.parse(t.pecahan) || {}; } catch (e) { return {}; } }

/** Bulan-bulan dalam tahun yang belum punya data periodik wajib (untuk peringatan). */
function periodikKosong(dana, tahun, bulanList) {
  const out = [];
  Object.keys(JENIS_P).forEach(j => {
    const miss = bulanList.filter(b => !resolveP(j, dana, tahun, b));
    if (miss.length) out.push({ jenis: j, bulan: miss });
  });
  return out;
}
