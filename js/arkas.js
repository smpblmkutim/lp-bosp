/* ============================================================================
   arkas.js — membaca ANGKA dari SPTJM unduhan ARKAS
   • PDF  → dibaca langsung di browser (pdf.js, memakai posisi teks) — cepat & akurat
   • Gambar → OCR Google Drive di server (aksi "ocr"), lalu dicocokkan per baris
   Hanya angka yang diambil: saldo awal, penerimaan, pengeluaran, sisa dana.
   ========================================================================== */
const PDFJS_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';

const ARKAS_LABELS = [
  ['saldo_awal', /saldo\s+awal/i],
  ['terima1', /\btahap\s+i\b/i],
  ['terima2', /\btahap\s+ii\b/i],
  ['jml_terima', /jumlah\s+penerimaan/i],
  ['operasi_arkas', /belanja\s+operasi/i],
  ['modal', /belanja\s+modal/i],
  ['jml_keluar', /jumlah\s+pengeluaran/i],
  ['tunai', /kas\s+tunai/i],
  ['bank', /di\s+bank/i]
];
const RP_RE = /Rp\.?\s*([\d.]+(?:,\d{1,2})?|-)/i;
function rpToNum(s) { if (!s || s === '-') return 0; return +String(s).split(',')[0].replace(/\./g, '') || 0; }

async function readArkasPdf(file) {
  await loadScript(PDFJS_URL);
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_URL.replace('pdf.min.js', 'pdf.worker.min.js');
  const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  const items = [];
  for (let p = 1; p <= Math.min(pdf.numPages, 2); p++) {
    const page = await pdf.getPage(p), vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    tc.items.forEach(it => { const s = (it.str || '').trim(); if (s) items.push({ s, x: it.transform[4], y: (p - 1) * 2000 + vp.height - it.transform[5] }); });
  }
  const text = items.slice().sort((a, b) => a.y - b.y || a.x - b.x).map(i => i.s).join(' ');
  return Object.assign(parseArkasItems(items), detectPeriode(text));
}

/** Cocokkan label dengan angka "Rp" terdekat pada baris yang sama (selisih y kecil, posisi x di kanan). */
function parseArkasItems(items) {
  const amounts = items.filter(i => RP_RE.test(i.s)).map(i => Object.assign({}, i, { v: rpToNum(i.s.match(RP_RE)[1]) }));
  const values = {}, found = [];
  ARKAS_LABELS.forEach(([key, re]) => {
    const lab = items.find(i => re.test(i.s) && !(key === 'terima1' && /\btahap\s+ii\b/i.test(i.s)));
    if (!lab) return;
    let own = lab.s.match(RP_RE);
    if (own) { values[key] = rpToNum(own[1]); found.push(key); return; }
    const cand = amounts.filter(a => Math.abs(a.y - lab.y) <= 6 && a.x > lab.x).sort((a, b) => Math.abs(a.y - lab.y) - Math.abs(b.y - lab.y) || a.x - b.x);
    if (cand.length) { values[key] = cand[0].v; found.push(key); }
  });
  return finishArkas(values, found);
}

/** Untuk teks hasil OCR (tanpa posisi): cari label per baris, ambil angka Rp pada baris itu atau 2 baris berikutnya. */
function parseArkasText(text) {
  const lines = String(text || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const values = {}, found = [];
  ARKAS_LABELS.forEach(([key, re]) => {
    const i = lines.findIndex(l => re.test(l) && !(key === 'terima1' && /\btahap\s+ii\b/i.test(l)));
    if (i < 0) return;
    for (let k = i; k < Math.min(lines.length, i + 3); k++) {
      const m = lines[k].match(RP_RE);
      if (m) { values[key] = rpToNum(m[1]); found.push(key); break; }
    }
  });
  return Object.assign(finishArkas(values, found), detectPeriode(text));
}

function finishArkas(v, found) {
  if (v.jml_terima === undefined && (v.terima1 !== undefined || v.terima2 !== undefined)) v.jml_terima = (v.terima1 || 0) + (v.terima2 || 0);
  if (v.jml_keluar === undefined && (v.operasi_arkas !== undefined || v.modal !== undefined)) v.jml_keluar = (v.operasi_arkas || 0) + (v.modal || 0);
  if (v.terima1 === undefined && v.terima2 === undefined && v.jml_terima !== undefined) v.terima1 = v.jml_terima;
  return { values: v, found };
}
function detectPeriode(text) {
  const m = String(text).match(/pada\s+(?:bulan\s+)?([A-Za-z]+)\s+tahun\s+anggaran\s+(\d{4})/i);
  if (!m) return {};
  const b = BULAN.findIndex(x => x.toLowerCase() === m[1].toLowerCase());
  return b > -1 ? { bulan: b + 1, tahun: +m[2] } : {};
}

/* ---------------------------------------------------------------- berkas → base64 */
function fileToBase64(file) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(file); });
}
/** Perkecil gambar sebelum dikirim (hemat kuota & waktu). */
function compressImage(file, maxSide = 2000, quality = 0.85, mime = 'image/jpeg') {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, maxSide / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      const g = c.getContext('2d'); if (mime === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
      g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      res(c.toDataURL(mime, quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Gambar tidak dapat dibaca.')); };
    img.src = url;
  });
}
