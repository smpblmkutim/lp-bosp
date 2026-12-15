/* ============================================================================
   Dokumen SIPLah: Surat Pesanan (SP/PO) & Berita Acara Serah Terima (BAST)
   Pembaca umum untuk berbagai marketplace SIPLah (Toko Ladang, Eurekabookhouse,
   dll): membaca teks PDF beserta posisinya, lalu mencari nomor, tanggal,
   penyedia, total/pajak, dan tabel rincian barang memakai kolom kepala tabel.
   Disimpan di trx.dok_json = { [No. BKU]: { sp: {...}, bast: {...} } }.
   ========================================================================== */
const BLN_ID = { januari: 1, februari: 2, maret: 3, april: 4, mei: 5, juni: 6, juli: 7, agustus: 8, september: 9, oktober: 10, november: 11, desember: 12,
  jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, agu: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 };
const pad2s = n => (n < 10 ? '0' : '') + n;

/** Rupiah dari teks: "Rp. 2,616,600" · "Rp102.000" · "Rp 1.500.000,00" → angka. */
function rupiah(s) {
  let t = String(s || '').replace(/Rp\.?/i, '').replace(/\s/g, '');
  if (/[.,]\d{2}$/.test(t) && /[.,]\d{3}[.,]\d{2}$/.test(t)) t = t.slice(0, -3);   // buang sen ",00"
  t = t.replace(/[^\d]/g, '');
  return t ? +t : 0;
}
/** Tanggal dari teks → "yyyy-mm-dd". */
function tglDari(s) {
  s = String(s || '');
  let m = s.match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/); if (m) return m[3] + '-' + pad2s(+m[2]) + '-' + pad2s(+m[1]);
  m = s.match(/(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
  m = s.match(/(\d{1,2})\s*(?:bulan\s+)?([A-Za-z]{3,9})\.?\s*(?:tahun\s+)?(\d{4})/i);
  if (m && BLN_ID[m[2].toLowerCase()]) return m[3] + '-' + pad2s(BLN_ID[m[2].toLowerCase()]) + '-' + pad2s(+m[1]);
  return '';
}

async function readSiplahPdf(file) {
  await loadScript(PDFJS_URL);
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_URL.replace('pdf.min.js', 'pdf.worker.min.js');
  const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  const pages = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p), vp = page.getViewport({ scale: 1 }), tc = await page.getTextContent();
    pages.push(tc.items.filter(i => (i.str || '').trim()).map(i => ({ s: i.str.trim(), x: i.transform[4], w: i.width || 0, y: vp.height - i.transform[5] })));
  }
  const d = parseSiplah(pages);
  d.file = file.name;
  return d;
}

/** Inti pembaca (tanpa browser, bisa diuji di node). pages = [[{s,x,y,w}]] */
function parseSiplah(pages) {
  // 1) gabungkan "Rp" yang terpisah dari angkanya, lalu susun baris teks per halaman
  const P = pages.map((items, pi) => {
    const it = items.map(i => Object.assign({ p: pi }, i)).sort((a, b) => a.y - b.y || a.x - b.x);
    for (let i = 0; i < it.length - 1; i++) {
      const a = it[i], b = it[i + 1];
      if (/^Rp\.?$/i.test(a.s) && Math.abs(a.y - b.y) < 3 && /^[\d.,]+$/.test(b.s)) { a.s = a.s + ' ' + b.s; b.s = ''; }
    }
    return it.filter(i => i.s);
  });
  const lines = [];
  P.forEach(items => {
    let cur = null;
    items.forEach(i => { if (cur && Math.abs(i.y - cur.y) < 3) cur.t.push(i); else { cur = { y: i.y, p: i.p, t: [i] }; lines.push(cur); } });
  });
  lines.forEach(l => {
    l.t.sort((a, b) => a.x - b.x); l.s = l.t.map(i => i.s).join(' ').replace(/\s+/g, ' ');
    // sel/kolom: token yang berjarak > 40pt dianggap kolom lain (mis. "Dari" | "Untuk")
    l.seg = []; let c = null, glue = false;
    l.t.forEach(t => { const end = t.x + (t.w || t.s.length * 4.5), g = glue || /^:/.test(t.s); glue = t.s === ':' || (/:$/.test(t.s) && t.s.length < 40); if (c && (g || t.x - c.end < 40)) { c.s += ' ' + t.s; c.end = end; c.t.push(t); } else { c = { s: t.s, x: t.x, end, t: [t] }; l.seg.push(c); } });
  });
  const all = lines.map(l => l.s).join('\n');

  const head = lines.slice(0, 30).map(l => l.s).join('\n');
  const isBast = /BERITA\s+ACARA\s+SERAH\s+TERIMA|\bBAST\b/i.test(all.slice(0, 600)) && !/^\s*SURAT\s+PESANAN/i.test(all.slice(0, 120));
  const isInv = !isBast && /^(?:.*\s)?INVOICE\b/im.test(head) && !/SURAT\s+PESANAN/i.test(lines.slice(0, 12).map(l => l.s).join(' '));
  const isSp = !isBast && !isInv && /SURAT\s+PESANAN|PURCHASE\s+ORDER|\bSPK\b|\bPO\b/i.test(all);
  // cari di tiap sel dulu (kolom kiri/kanan terpisah), lalu di baris utuh
  const find = re => { for (const l of lines) { for (const g of l.seg) { const m = g.s.match(re); if (m) return m; } const m = l.s.match(re); if (m) return m; } return null; };
  /** Nilai label: … termasuk baris lanjutan di kolom yang sama (mis. "BERKAT ANDA" + "JAYA (PT)"). */
  const kv = re => {
    for (let li = 0; li < lines.length; li++) for (const g of lines[li].seg) {
      const m = g.s.match(re); if (!m) continue;
      let v = String(m[m.length - 1]).trim();
      const ci = g.t.findIndex(t => /:$/.test(t.s) || t.s === ':'), vt = ci > -1 && g.t[ci].s === ':' ? g.t[ci + 1] : (ci > -1 && g.t[ci + 1]) || null;
      if (vt) for (let k = li + 1; k < Math.min(li + 4, lines.length) && lines[k].p === lines[li].p; k++) {
        const L = lines[k], same = L.seg.find(z => Math.abs(z.x - vt.x) < 4), left = L.seg.find(z => z.x < vt.x - 10 && z.x >= g.x - 10 && z.end > g.x);
        // nilai multi-baris milik label berikutnya (dicetak di tengah-tengah label) → berhenti
        const nextLabel = lines.slice(k, k + 3).some(z => z.p === L.p && z.y >= L.y - 1 && z.y <= L.y + 10 && z.seg.some(q => Math.abs(q.x - g.x) < 10));
        if (!same || left || nextLabel || /:/.test(same.s)) break;
        v += ' ' + same.s;
      }
      return v.trim();
    }
    return '';
  };
  const findLast = re => { let r = null; lines.forEach(l => { const m = l.s.match(re); if (m) r = m; }); return r; };
  const val = m => (m ? String(m[m.length - 1]).trim() : '');

  const d = { jenis: isBast ? 'bast' : isInv ? 'inv' : isSp ? 'sp' : '', tgl_bayar: '', dpp_pph: 0, wakil: '', jabatan: '', no: '', tgl: '', ref: '', tgl_ref: '', penyedia: '', npwp: '', toko: '', items: [], total: 0, ppn: 0, pph: 0, pph_jenis: '', dpp: 0, ongkir: 0 };
  // marketplace
  const host = all.match(/https?:\/\/(?:[\w-]+\.)*?(?:siplah\.)?([\w-]+)\.(?:co\.id|com|id|net|org)/i);
  const mitra = find(/(?:mitra|penyedia)\s+SIPLah\s+(?!Tanggal|Nomor|Kepada)([A-Za-z0-9.]+(?:\s+(?!Kepada|Nomor|No\b|Tanggal)[A-Z][A-Za-z0-9.]*)?)/i);
  d.toko = val(mitra) || (host ? host[1] : '');
  d.toko = d.toko.replace(/\.co\.id$|\.com$/i, '');

  if (d.jenis === 'sp') {
    d.no = val(find(/(?:Nomor|No\.?)\s*(?:Surat\s+Pesanan|SP|PO|Pesanan|Order)\s*[:.]?\s*([A-Z0-9][\w\-\/.]{4,})/i)) || val(find(/\b(PO[0-9A-F]{8,})\b/));
    d.tgl = tglDari(val(find(/Tanggal\s*(?:Surat\s+Pesanan|SP|PO|Pesanan|Pemesanan|Order)\s*[:.]?\s*(.+)$/i)));
  } else if (d.jenis === 'inv') {
    d.no = val(find(/Invoice\s*No\.?\s*[:.]?\s*([A-Z0-9][\w\-\/.]{4,})/i)) || val(find(/^(?:NO|Nomor)\s*(?:Invoice)?\s*[:.]\s*(\S+)/i)) || val(find(/\b(\S*\/INV\/\S*)/));
    d.tgl = tglDari(val(find(/Tanggal\s+(?:Dokumen|Invoice|Faktur)\s*[:.]?\s*(.+)$/i)));
    d.tgl_bayar = tglDari(val(find(/Tanggal\s+Pembayaran\s*[:.]?\s*(.+)$/i))) || tglDari(val(find(/Pembayaran\s+Terverifikasi\s*[:.]?\s*(.+)$/i)));
    d.tgl_ref = tglDari(val(find(/Tanggal\s+(?:Pemesanan|Pesanan|Order)\s*[:.]?\s*(.+)$/i)));
    d.ref = val(find(/nomor\s+pesanan\s*[:.]?\s*([A-Z0-9][\w\-\/.]{5,})/i)) || ((d.no.match(/\b(PO[0-9A-F]{8,})\b/) || [])[1] || '');
    const kontak = kv(/^Kontak\s+Penyedia\s*:?\s*(.*)$/i);
    const nm = kontak.replace(/[\d+\-\s()]+$/, '').replace(/\s*-\s*$/, '').trim(); if (nm && /[A-Za-z]/.test(nm)) d.wakil = nm;
  } else if (d.jenis === 'bast') {
    d.no = val(find(/^(?:NO|Nomor)\s*(?:BAST)?\s*[:.]\s*(\S+)/i)) || val(find(/\b(\S*BAST\S*)/));
    d.ref = val(find(/Nomor\s+Surat\s+Pesanan\s*[:.]?\s*([A-Z0-9][\w\-\/.]{4,})/i)) || val(find(/\b(PO[0-9A-F]{8,})\b/));
    d.tgl_ref = tglDari(val(find(/Tanggal\s+(?:Pemesanan|Pesanan)\s*[:.]?\s*(.+)$/i)));
    d.tgl = tglDari(val(find(/Tanggal\s+(?:Barang\s+)?(?:di)?terima\s*[:.]?\s*(.+)$/i)))
      || tglDari(val(find(/Pada\s+hari\s+ini.*?[Tt]anggal\s+(.+?)(?:,|sesuai|$)/i)))
      || tglDari(val(findLast(/,\s*(\d{1,2}\s+[A-Za-z]+\s+\d{4})\s*$/)));
    if (!d.tgl_ref) { const t = find(/^Tanggal\s*[:.]\s*(.+)$/i); if (t) d.tgl_ref = tglDari(t[1]); }
  }
  d.penyedia = (kv(/^Nama\s+(?:Penyedia|Perusahaan|Toko|Mitra)(?:\s*\([^)]*\))?\s*[:.]\s*(.+)$/i) || val(find(/Nama\s+(?:Penyedia|Perusahaan|Toko|Mitra)\s*[:.]\s*(.+)$/i))).replace(/\s+(?:Nama|Alamat|NPWP|Kontak|Jabatan)\b.*$/i, '').trim();
  if (!d.penyedia) { const i = lines.findIndex(l => /^Penyedia$/i.test(l.s)); if (i > -1 && lines[i + 1] && !/:/.test(lines[i + 1].s)) d.penyedia = lines[i + 1].s.replace(/\s{2,}.*/, ''); }
  // wakil penyedia (pemilik toko / direktur = PIHAK PERTAMA)
  const jab = /^(Pemilik|Direktur|Owner|Manager|Manajer|Pimpinan|Kuasa|Penanggung|Admin|Staf|Marketing|Sales|Jabatan|NIP|NPWP)/i;
  if (d.jenis === 'bast') {
    const i = lines.findIndex(l => /^1\.?\s*Nama\s*:/i.test(l.s));
    if (i > -1) { d.wakil = lines[i].s.replace(/^1\.?\s*Nama\s*:\s*/i, '').trim(); const j = lines[i + 1] && lines[i + 1].s.match(/^Jabatan\s*:\s*(.+)$/i); if (j) d.jabatan = j[1].trim(); }
  }
  if (!d.wakil) {
    let si = -1; lines.forEach((l, i) => { if (/^Penyedia$/i.test(l.t[0].s)) si = i; });
    if (si > -1) {
      const L = lines[si], bx = L.t[1] ? (L.t[0].x + L.t[1].x) / 2 : L.t[0].x + 200;
      const cand = [];
      for (let k = si + 1; k < lines.length && lines[k].p === L.p && lines[k].y < L.y + 160; k++) {
        if (/https?:\/\//.test(lines[k].s)) break;
        const left = lines[k].t.filter(t => t.x < bx).map(t => t.s).join(' ').trim();
        if (left) cand.push(left);
      }
      const ti = cand.findIndex(c => jab.test(c));
      const names = cand.filter(c => !jab.test(c) && !/^(Pelaksana|Pembeli)$/i.test(c));
      d.wakil = ti > 0 && !jab.test(cand[ti - 1]) ? cand[ti - 1] : (names[names.length - 1] || '');
      if (ti > -1) d.jabatan = cand[ti];
      if (!d.penyedia && names.length > 1) d.penyedia = names[0];
    }
  }
  d.npwp = val(find(/NPWP\s+Penyedia\s*[:.]?\s*([\d.\-]{10,})/i)).replace(/\D/g, '');

  // ringkasan nilai (ambil yang terakhir = bagian bawah tabel)
  const money = re => { const m = findLast(re); return m ? rupiah(m[m.length - 1]) : 0; };
  const sumAll = re => { let n = 0, any = null; lines.forEach(l => { const m = l.s.match(re); if (m) { n += rupiah(m[m.length - 1]); any = m; } }); return [n, any]; };
  if (d.jenis === 'inv') {
    d.ppn = sumAll(/^PPN\b[^:]*?(Rp\.?\s*[\d.,]+)\s*$/i)[0];
    const [ph, pm] = sumAll(/^(PPh(?:\s*Pasal)?\s*(\d+)?)\s*(?:\([^)]*\))?\s*(Rp\.?\s*[\d.,]+)\s*$/i);
    if (pm) { d.pph = ph; d.pph_jenis = pm[2] ? 'PPh ' + pm[2] : 'PPh 22'; }
    d.dpp_pph = money(/^DPP\s+PPh(?:\s*Pasal\s*\d+)?\s*(?:\((?:Barang)[^)]*\))?\s*(Rp\.?\s*[\d.,]+)\s*$/i);
  } else {
    d.ppn = money(/^PPN\b[^:]*?(Rp\.?\s*[\d.,]+)\s*$/i);
    const pph = findLast(/^(PPh(?:\s*Pasal)?\s*(\d+)?)\s*(Rp\.?\s*[\d.,]+)\s*$/i);
    if (pph) { d.pph = rupiah(pph[3]); d.pph_jenis = pph[2] ? 'PPh ' + pph[2] : 'PPh 22'; }
  }
  d.dpp = money(/^DPP\s+(?:Nilai\s+Lain)\s*(Rp\.?\s*[\d.,]+)\s*$/i);
  d.ongkir = money(/^(?:Biaya\s+)?(?:Pengiriman|Ongkos\s+Kirim)\s*(Rp\.?\s*[\d.,]+)\s*$/i);
  d.total = money(/^(?:GRAND\s+TOTAL|Total\s+(?:Pembayaran|Bayar|Tagihan))\s*:?\s*(Rp\.?\s*[\d.,]+)\s*$/i);
  // "Total" dan "Pembayaran" bisa terpisah baris
  if (!d.total) { const i = lines.findIndex(l => /^Total$/i.test(l.s)); if (i > -1) for (let j = i + 1; j < Math.min(i + 4, lines.length); j++) { const m = lines[j].s.match(/(Rp\.?\s*[\d.,]+)\s*$/); if (m) { d.total = rupiah(m[1]); break; } } }
  const sub = money(/^(?:Sub\s*total|Total\s+Harga)\s*(Rp\.?\s*[\d.,]+)\s*$/i);

  d.items = parseTabel(lines, d.jenis);
  if (!d.total) d.total = (sub || d.items.reduce((a, i) => a + (i.total || 0), 0)) + d.ongkir;
  return d;
}

/** Tabel rincian: baris dimulai dengan nomor urut 1, 2, 3 … di kolom "No". */
function parseTabel(lines, jenis) {
  const hi = lines.findIndex(l => /^No\.?$/i.test(l.t[0].s) && /(Uraian|Nama\s+Barang|Barang\s*\/\s*Jasa|Nama\s+Produk|Produk)/i.test(l.s));
  if (hi < 0) return [];
  const H = lines[hi], noX = H.t[0].x;
  // kepala tabel bisa 2-3 baris; kumpulkan token kepala
  const head = lines.filter(l => l.p === H.p && l.y >= H.y - 14 && l.y <= H.y + 30).flatMap(l => l.t);
  const nameH = head.find(t => /(Uraian|Nama|Barang|Produk)/i.test(t.s)) || H.t[1] || H.t[0];
  const colH = head.filter(t => t.x > nameH.x + 20 && /^(Harga|Kuantitas|Jumlah|QTY|Qty|Volume|Satuan|PPN|Total|Banyak)/i.test(t.s)).sort((a, b) => a.x - b.x);
  const qtyH = head.filter(t => /^(Jumlah|QTY|Kuantitas|Volume|Banyak|Qty)/i.test(t.s) && !/Total|Harga/i.test(t.s)).sort((a, b) => a.x - b.x)[0];
  const nameEnd = colH.length ? colH[0].x : (qtyH ? qtyH.x : 9999);
  const toks = [];
  lines.forEach((l, li) => { if (li > hi || (l.p > H.p)) l.t.forEach(t => toks.push(Object.assign({ li }, t))); });
  const stop = /^(Sub\s*total|Total|GRAND\s+TOTAL|Terbilang|Pada\s+hari|Berita\s+Acara\s+Serah|Demikian|PIHAK|Hak\s+dan|Catatan|Keterangan\s*:|DPP\b|PPN\b|PPh\b|Biaya\s+Pengiriman|INVOICE|DARI$|UNTUK$|Bank\b|Metode|Pembayaran)/i;
  const footer = /https?:\/\/|^\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}|^Halaman\b|^Page\s+\d/i;
  const starts = []; let n = 1;
  toks.forEach((t, i) => { if (t.s === String(n) && Math.abs(t.x - noX) < 22) { starts.push(i); n++; } });
  const items = [];
  starts.forEach((si, k) => {
    const st = toks[si], endI = k + 1 < starts.length ? starts[k + 1] : toks.length;
    let reg = toks.slice(si + 1, endI).filter(t => t.p === st.p && t.y < st.y + 120 && !footer.test(lines[t.li].s));
    const cut = reg.findIndex(t => t.y > st.y + 2 && stop.test(lines[t.li].s) && !/^(DPP|PPN|PPh)[^:]{0,30}:/i.test(lines[t.li].s));
    if (cut > -1) reg = reg.slice(0, cut);
    const nameT = reg.filter(t => t.x < nameEnd - 3 && t.x > noX + 4 && !/^(DPP|PPN|PPh)\b|^Kode\s+Barang|^\d{6,}$|^\d+\s*[xX]\s*Rp|^=\s*Rp|^Rp/i.test(t.s));
    const right = reg.filter(t => t.x >= nameEnd - 12).sort((a, b) => (Math.abs(a.y - b.y) < 3 ? a.x - b.x : a.y - b.y));
    const nama = nameT.sort((a, b) => a.y - b.y || a.x - b.x).map(t => t.s).join(' ').replace(/\s+/g, ' ').trim();
    const ints = [], mon = []; let sat = '';
    right.forEach(t => {
      if (/^Rp/i.test(t.s)) mon.push(rupiah(t.s));
      else if (/^\d+([.,]\d+)?$/.test(t.s)) ints.push(+t.s.replace(',', '.'));
      else { const m = t.s.match(/^(\d+)\s+([A-Za-z].*)$/); if (m) { ints.push(+m[1]); sat = sat || m[2]; } else if (!sat && /^[A-Za-z][A-Za-z ./]*$/.test(t.s)) sat = t.s; }
    });
    if (!nama) return;
    if (jenis === 'inv') {
      if (/^(Biaya|Ongkos)\s+Kirim/i.test(nama) && !mon.some(v => v)) return;
      items.push({ nama, qty: ints[0] || 1, terima: ints.length > 1 ? ints[1] : (ints[0] || 1), harga: mon[0] || 0, ppn: mon.length >= 3 ? mon[1] : 0, total: mon.length ? mon[mon.length - 1] : 0 });
    } else if (jenis === 'bast') items.push({ nama, qty: ints[0] || 0, terima: ints.length > 1 ? ints[1] : (ints[0] || 0), rusak: ints[2] || 0 });
    else items.push({ nama, qty: ints[0] || 1, sat, harga: mon.length > 1 ? mon[mon.length - 2] : (mon[0] || 0), total: mon.length ? mon[mon.length - 1] : 0 });
  });
  return items;
}

/* ---------- simpan ringkas & pencocokan ---------- */
/** Bentuk ringkas untuk disimpan (hemat ruang sel Sheets). */
function dokRingkas(d) {
  const o = { no: d.no, tgl: d.tgl, toko: d.toko, penyedia: d.penyedia, wakil: d.wakil || '', jabatan: d.jabatan || '', total: d.total, file: d.file || '' };
  if (d.jenis === 'sp') Object.assign(o, { npwp: d.npwp, ppn: d.ppn, pph: d.pph, pph_jenis: d.pph_jenis, ongkir: d.ongkir, it: d.items.map(i => [i.nama, i.qty, i.sat, i.harga, i.total]) });
  else if (d.jenis === 'inv') Object.assign(o, { ref: d.ref, tgl_ref: d.tgl_ref, tgl_bayar: d.tgl_bayar, npwp: d.npwp, ppn: d.ppn, pph: d.pph, pph_jenis: d.pph_jenis, dpp_pph: d.dpp_pph, it: d.items.map(i => [i.nama, i.qty, i.terima, i.harga, i.ppn, i.total]) });
  else Object.assign(o, { ref: d.ref, tgl_ref: d.tgl_ref, it: d.items.map(i => [i.nama, i.qty, i.terima, i.rusak]) });
  if (d.file_id) o.file_id = d.file_id;
  return o;
}
function spItems(sp) { return (sp && sp.it || []).map(a => ({ nama: a[0], qty: a[1], sat: a[2], harga: a[3], total: a[4] })); }
function invItems(v) { return (v && v.it || []).map(a => ({ nama: a[0], qty: a[1], terima: a[2], harga: a[3], ppn: a[4], total: a[5] })); }
function bastItems(b) { return (b && b.it || []).map(a => ({ nama: a[0], qty: a[1], terima: a[2], rusak: a[3] })); }
function dokOf(t, bukti) { return (bukti && jget(t, 'dok_json', {})[bukti]) || {}; }

/** Angka sama panjang ≥6 di kedua nomor (mis. "SP-260512981543" ~ "BAST-981543-…"). */
function nomorMirip(a, b) {
  const da = String(a || '').toUpperCase(), db = String(b || '').toUpperCase();
  if (!da || !db) return false; if (da === db || da.includes(db) || db.includes(da)) return true;
  const ga = da.match(/[0-9A-F]{6,}/g) || [], gb = db.match(/[0-9A-F]{6,}/g) || [];
  return ga.some(x => gb.some(y => { for (let L = Math.min(x.length, y.length); L >= 6; L--) for (let i = 0; i + L <= x.length; i++) if (y.includes(x.substr(i, L))) return true; return false; }));
}
function namaMirip(aList, bList) {
  const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const A = aList.map(norm), B = new Set(bList.map(norm));
  return A.length ? A.filter(x => B.has(x)).length / A.length : 0;
}
/** Cari No. BKU yang cocok untuk dokumen d pada transaksi t. Hasil: bukti atau ''. */
function cocokkanDok(t, d) {
  const K = jget(t, 'kw_json', []), D = jget(t, 'dok_json', {});
  const nomor = d.jenis === 'sp' ? d.no : (d.ref || (d.jenis === 'inv' ? d.no : ''));
  // 1) BAST ↔ SP yang sudah ada (nomor atau nama barang)
  if (d.jenis === 'bast' || d.jenis === 'inv') {
    const nm = d.items.map(i => i.nama);
    const hit = Object.keys(D).find(b => (D[b].sp && (nomorMirip(D[b].sp.no, d.ref || d.no) || namaMirip(nm, spItems(D[b].sp).map(i => i.nama)) >= 0.6))
      || (D[b].bast && (nomorMirip(D[b].bast.ref, d.ref || d.no) || namaMirip(nm, bastItems(D[b].bast).map(i => i.nama)) >= 0.6))
      || (D[b].inv && d.jenis === 'bast' && (nomorMirip(D[b].inv.no, d.ref) || nomorMirip(D[b].inv.ref, d.ref))));
    if (hit) return hit;
  }
  // 2) nomor pesanan disebut di uraian BKU / PFK
  if (nomor) {
    const k = K.find(k => String(k.uraian_bku || '').toUpperCase().includes(String(nomor).toUpperCase()));
    if (k) return k.bukti;
    const p = jget(t, 'pfk_json', []).find(p => p.bukti && nomorMirip(poOf(p), nomor)); if (p) return p.bukti;
  }
  // 3) nilai total sama dengan jumlah kwitansi (SP)
  if (d.total) { const c = K.filter(k => num(k.jumlah) === d.total); if (c.length === 1) return c[0].bukti; const s = c.filter(k => k.siplah); if (s.length === 1) return s[0].bukti; }
  return '';
}
/** Pasang dokumen ke No. BKU. */
function pasangDok(t, bukti, d) {
  const D = Object.assign({}, jget(t, 'dok_json', {}));
  D[bukti] = Object.assign({}, D[bukti] || {}, { [d.jenis]: dokRingkas(d) });
  t.dok_json = D;
  terapkanDok(t);
}
function hapusDok(t, bukti, jenis) {
  const D = Object.assign({}, jget(t, 'dok_json', {}));
  if (D[bukti]) { delete D[bukti][jenis]; if (!D[bukti].sp && !D[bukti].bast && !D[bukti].inv) delete D[bukti]; }
  t.dok_json = D;
  terapkanDok(t);
}

/**
 * Sebarkan isi dokumen ke Rekap Modal & PFK:
 *  - Rekap Modal: No./tgl pesanan, No./tgl BAST (bila kosong); baris BKU dipecah per barang SP bila totalnya sama.
 *  - PFK: nomor pesanan untuk setoran pajak SIPLah dengan No. BKU sama (bila kosong).
 */
function terapkanDok(t) {
  const D = jget(t, 'dok_json', {});
  t.modal_json = pecahModal(jget(t, 'modal_json', []), D);
  const M = t.modal_json;
  M.forEach(m => {
    const x = D[m.bukti]; if (!x) return;
    // nama/jenis barang dari dokumen (bila hanya 1 barang dan nama masih bawaan BKU)
    if (!m.dok) {
      const it = x.sp ? spItems(x.sp) : bastItems(x.bast);
      if (it.length === 1) {
        if (namaModalOtomatis(m)) m.nama = it[0].nama;
        const q = num(it[0].qty || it[0].terima); if (q > 1 && num(m.jumlah || 1) <= 1) m.jumlah = q;
        if (it[0].sat && !m.satuan) m.satuan = it[0].sat;
        m.dok_warn = '';
      } else if (it.length > 1 && !x.sp) m.dok_warn = 'BAST berisi ' + it.length + ' barang. Unggah juga Surat Pesanan agar barang terpecah per judul/jenis lengkap dengan harganya.';
    }
    if (x.sp) { if (!m.po) m.po = x.sp.no; if (!m.tgl_spb) m.tgl_spb = x.sp.tgl; }
    if (x.inv) { if (!m.inv) m.inv = invDepan(x.inv.no); if (!m.po && x.inv.ref) m.po = x.inv.ref; }
    if (x.bast) { if (!m.bast) m.bast = x.bast.no; if (!m.tgl_batb) m.tgl_batb = x.bast.tgl; if (!m.po && x.bast.ref) m.po = x.bast.ref; if (!m.tgl_spb && x.bast.tgl_ref) m.tgl_spb = x.bast.tgl_ref; }
  });
  const Pf = jget(t, 'pfk_json', []);
  Pf.forEach(p => { const x = D[p.bukti]; if (!x) { p.inv_no = ''; return; } const no = (x.sp && x.sp.no) || (x.bast && x.bast.ref) || (x.inv && x.inv.ref); if (no && !p.po) p.po = no;
    if (x.inv) { if (!p.inv) p.inv = invDepan(x.inv.no); p.inv_no = x.inv.no; } else p.inv_no = ''; });
  isiNtpn(Pf, D, t.modal_json);
  if (t.kw_json) samakanUraianPfk(Pf, t);
  lengkapiUraianPfk(Pf);
  t.pfk_json = Pf;
  // penerima kwitansi = wakil penyedia (pihak pertama) pada BAST / SP, bila masih kosong
  if (t.kw_json) { const K = jget(t, 'kw_json', []); K.forEach(k => { const w = wakilDok(D[k.bukti]); if (w && !k.penerima) k.penerima = w; }); t.kw_json = K; }
  return t;
}
/** Pecah baris modal (per No. BKU) menjadi per barang SP, bila jumlahnya sama dengan total barang SP. */
function pecahModal(M, D) {
  const out = [], done = new Set();
  M.forEach(m => {
    if (m.dok) { out.push(m); return; }                              // sudah pecahan dokumen
    if (m.bukti && done.has(m.bukti)) return;
    const x = m.bukti && D[m.bukti], it = x && x.sp ? spItems(x.sp) : [];
    if (!it.length) { out.push(m); return; }
    done.add(m.bukti);
    const rows = M.filter(y => y.bukti === m.bukti && !y.dok);
    if (M.some(y => y.dok && y.bukti === m.bukti)) return;            // pecahan sudah ada → baris induk tidak dipakai
    const tot = rows.reduce((a, y) => a + num(y.harga), 0), sum = it.reduce((a, i) => a + num(i.total), 0), sel = tot - sum;
    // selisih kecil (pembulatan) atau sama dengan ongkos kirim → ditambahkan ke barang terakhir
    const okSel = Math.abs(sel) <= 100 || (num(x.sp.ongkir) && Math.abs(sel - num(x.sp.ongkir)) <= 100);
    if (it.length < 2 || !okSel) { rows.forEach(y => { if (it.length >= 2) y.dok_warn = 'Total Surat Pesanan ' + fmt(sum) + ' ≠ belanja BKU ' + fmt(tot) + ' — rincian per barang belum dipecah.'; out.push(y); }); return; }
    it.forEach((i, n) => out.push(Object.assign({}, m, { key: m.bukti + '|' + m.rek + '|d' + (n + 1), dok: true, dok_warn: '', nama: i.nama, jumlah: i.qty || 1,
      harga: (num(i.total) || num(i.harga) * (i.qty || 1)) + (n === it.length - 1 ? sel : 0), satuan: i.sat || '', merk: '', type: '', ukuran: '', bahan: '', penulis: '' })));
  });
  const seen = new Set();
  return out.filter(m => { if (seen.has(m.key)) return false; seen.add(m.key); return true; });
}
/** Nama barang modal masih bawaan BKU (belum diubah pengguna)? */
function namaModalOtomatis(m) { const n = String(m.nama || '').trim(); return !n || n === namaBarang(m.uraian_bku); }
/**
 * Nomor Bukti Setoran (NTPN/STS) setoran pajak SIPLah terisi otomatis bila kosong:
 * nomor Invoice yang diunggah, atau "nomor-invoice/INV/nomor-pesanan" dari BAST / Rekap Modal (format Toko Ladang).
 * Isian yang diketik sendiri (ntpn_auto = false) tidak diubah. Mengembalikan true bila ada yang berubah.
 */
function isiNtpn(P, D, M) {
  let ch = false;
  (P || []).forEach(p => {
    if (!isSiplah(p) || (p.ntpn && !p.ntpn_auto)) return;
    const x = (D || {})[p.bukti] || {};
    let v = x.inv ? x.inv.no : '';
    if (!v) {
      const m = (M || []).find(y => y.bukti && y.bukti === p.bukti && (y.inv || y.bast));
      const bn = (x.bast && x.bast.no) || (m && m.bast) || '', mm = String(bn).match(/^(\d+)\/BAST\/(PO[0-9A-Z]+)/i);
      const inv = p.inv || (m && m.inv) || (mm ? mm[1] : ''), po = poOf(p) || (m && m.po) || (mm ? mm[2] : '');
      if (inv && po) v = inv + '/INV/' + po;
    }
    if (v && v !== p.ntpn) { p.ntpn = v; p.ntpn_auto = true; ch = true; }
    else if (!v && p.ntpn_auto && p.ntpn) { p.ntpn = ''; p.ntpn_auto = false; ch = true; }
  });
  return ch;
}
/**
 * Uraian setoran pajak SIPLah mengikuti uraian kwitansi dengan No. BKU sama:
 * kwitansi "Belanja X pada belanja Siplah sesuai pesanan nomor PO… tanggal dd/mm/yyyy"
 * → PFK "Setor PPN Belanja X pada belanja Siplah sesuai pesanan nomor PO…" (tanpa tanggal).
 * Uraian yang sudah diubah sendiri (uraian_auto = false) tidak disentuh. Mengembalikan true bila berubah.
 */
function samakanUraianPfk(P, t) {
  const K = jget(t, 'kw_json', []); let ch = false;
  (P || []).forEach(p => {
    if (!isSiplah(p) || !p.bukti || p.uraian_auto === false) return;
    const k = K.find(z => z.bukti === p.bukti); if (!k) return;
    const ku = String(kwUraian(k, t) || '').replace(/\s+tanggal\s+\d{1,2}\/\d{1,2}\/\d{4}\s*$/i, '').trim(); if (!ku) return;
    const v = 'Setor ' + (p.jenis || 'PPN') + ' ' + ku;
    if (v !== p.uraian) { p.uraian = v; p.uraian_auto = true; ch = true; }
  });
  return ch;
}
function invDepan(no) { return String(no || '').split('/')[0]; }
/**
 * Validasi dokumen SIPLah satu No. BKU: apakah BAST dan Invoice sesuai dengan Surat Pesanan yang diunggah
 * (nomor pesanan, total, jumlah barang). Tanpa SP → tidak ada validasi. Hasil: [{ ok, txt }]
 */
function validasiDok(t, bukti) {
  const x = dokOf(t, bukti), out = [], sp = x.sp; if (!sp || (!x.bast && !x.inv)) return out;
  const cek = (ok, a, b) => out.push({ ok, txt: a + (ok ? '' : ' — ' + b) });
  const S = spItems(sp), qS = S.reduce((a, i) => a + num(i.qty), 0);
  if (x.inv) {
    const v = x.inv, I = invItems(v), qI = I.reduce((a, i) => a + num(i.qty), 0);
    cek(nomorMirip(sp.no, v.ref || v.no) || nomorMirip(sp.no, v.no), 'Invoice untuk pesanan ' + sp.no, 'invoice ' + (v.ref || v.no));
    if (num(v.total) && num(sp.total)) cek(num(v.total) === num(sp.total), 'Total invoice ' + fmt(v.total) + ' = total SP', 'SP ' + fmt(sp.total));
    if (I.length && S.length) cek(I.length === S.length && qI === qS, 'Barang invoice (' + I.length + ' jenis, ' + qI + ' unit) = SP', 'SP ' + S.length + ' jenis, ' + qS + ' unit');
  }
  if (x.bast) {
    const B = bastItems(x.bast), qB = B.reduce((a, i) => a + num(i.terima), 0);
    if (x.bast.ref) cek(nomorMirip(sp.no, x.bast.ref) || (x.inv && nomorMirip(x.inv.no, x.bast.ref)), 'BAST untuk pesanan ' + sp.no, 'BAST menyebut ' + x.bast.ref);
    if (B.length && S.length) cek(B.length === S.length && qB === qS, 'Barang diterima BAST (' + B.length + ' jenis, ' + qB + ' unit) = SP', 'SP ' + S.length + ' jenis, ' + qS + ' unit');
  }
  return out;
}
function wakilDok(x) { return x ? ((x.bast && x.bast.wakil) || (x.sp && x.sp.wakil) || '') : ''; }
/** Uraian setoran pajak SIPLah: tambahkan nomor pesanan di belakang "… nomor pesanan" (seperti yang tercetak). */
function lengkapiUraianPfk(P) {
  (P || []).forEach(p => { const u = String(p.uraian || '').trim(); if (isSiplah(p) && /nomor pesanan$/i.test(u) && poOf(p)) p.uraian = u + ' ' + poOf(p); });
  return P;
}
/** Ringkasan pendek dokumen untuk tampilan. */
function dokLabel(x) {
  if (!x) return '';
  const tg = s => { const d = parseYmd(s); return d ? pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear() : '-'; };
  return x.no + ' · ' + tg(x.tgl) + ' · ' + (x.it || []).length + ' barang';
}

/* ---------- alur unggah (dipakai menu Kwitansi & Rekap Modal) ---------- */
/** Pilih No. BKU secara manual bila dokumen tidak bisa dicocokkan otomatis. */
function pilihBuktiDok(d, opsi) {
  return new Promise(resolve => {
    const m = openModal('<form class="p-lg flex flex-col gap-md"><h3 class="text-title-md font-semibold">Pasangkan ' + ({ sp: 'Surat Pesanan', bast: 'BAST', inv: 'Invoice' })[d.jenis] + '</h3>' +
      '<p class="text-body-sm text-on-surface-muted">' + esc(d.file || '') + '<br>' + ({ sp: 'Surat Pesanan', bast: 'BAST', inv: 'Invoice' })[d.jenis] + ' nomor <b>' + esc(d.no || '-') + '</b>' + (d.total ? ' · total ' + rp(d.total) : '') + ' · ' + d.items.length + ' barang. Pilih belanja BKU-nya:</p>' +
      '<select name="b" class="input">' + opsi.map(o => '<option value="' + esc(o.bukti) + '">' + esc(o.label) + '</option>').join('') + '</select>' +
      '<div class="flex justify-end gap-sm"><button type="button" class="btn-ghost" data-x>Lewati</button><button class="btn-primary" type="submit">Pasangkan</button></div></form>', { onClose: () => resolve('') });
    $('[data-x]', m).onclick = () => { m.remove(); resolve(''); };
    $('form', m).onsubmit = e => { e.preventDefault(); const v = e.target.b.value; m.remove(); resolve(v); };
  });
}
/**
 * Baca satu/lebih PDF SP/BAST, pasangkan ke No. BKU (bukti tetap bila diberikan, jika tidak dicocokkan otomatis),
 * lalu sebarkan ke Rekap Modal & PFK. Mengembalikan jumlah dokumen yang terpasang.
 */
async function unggahDokSiplah(t, files, bukti) {
  let n = 0;
  const opsi = jget(t, 'kw_json', []).filter(k => k.bukti).map(k => ({ bukti: k.bukti, label: k.bukti + ' · ' + fmt(k.jumlah) + ' · ' + String(k.nama || k.uraian_bku || '').slice(0, 50) + (kwSiplah(k, t) ? ' (SIPLah)' : '') }));
  for (const f of Array.from(files)) {
    if (!/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name)) { toast(f.name + ': hanya PDF dari SIPLah.', 'error', 4500); continue; }
    let d;
    try { d = await readSiplahPdf(f); } catch (e) { toast(f.name + ': gagal dibaca (' + e.message + ').', 'error', 5000); continue; }
    if (!d.jenis) { toast(f.name + ': bukan Surat Pesanan / BAST / Invoice SIPLah (atau PDF hasil scan tanpa teks).', 'error', 6000); continue; }
    const b = bukti || cocokkanDok(t, d) || (opsi.length ? await pilihBuktiDok(d, opsi) : '');
    if (!b) { toast(f.name + ' dilewati.', 'warning'); continue; }
    pasangDok(t, b, d); n++;
    const k = jget(t, 'kw_json', []).find(x => x.bukti === b), jenis = ({ sp: 'SP', bast: 'BAST', inv: 'Invoice' })[d.jenis];
    toast(jenis + ' ' + (d.no || '') + ' → ' + b + ': ' + d.items.length + ' barang' + (d.jenis !== 'bast' && k && d.total && num(k.jumlah) !== d.total ? '. Perhatian: total ' + jenis + ' ' + fmt(d.total) + ' ≠ BKU ' + fmt(k.jumlah) : ''), d.jenis !== 'bast' && k && d.total && num(k.jumlah) !== d.total ? 'warning' : 'info', 5500);
    // simpan file asli ke Drive (latar belakang)
    fileToBase64(f).then(b64 => api('uploadSumber', { base64: b64, mime: 'application/pdf', name: f.name, dana: t.dana, tahun: t.tahun }))
      .then(r => { const x = jget(t, 'dok_json', {})[b]; if (r && r.success && x && x[d.jenis]) x[d.jenis].file_id = r.data.id; }).catch(() => {});
  }
  return n;
}
/** Tampilkan rincian dokumen yang sudah dipasang. */
function lihatDok(t, bukti) {
  const x = dokOf(t, bukti), tg = s => fmtTgl(s) || '-';
  const sp = x.sp, ba = x.bast, V = validasiDok(t, bukti), it = spItems(sp).length ? spItems(sp) : invItems(x.inv), bi = bastItems(ba);
  openModal('<div class="p-lg flex flex-col gap-md"><div class="flex items-start justify-between gap-sm"><h3 class="text-title-md font-semibold">Dokumen SIPLah · ' + esc(bukti) + '</h3><button type="button" class="icon-btn" data-x>' + ic('x') + '</button></div>' +
    (V.length ? '<ul class="flex flex-col gap-1 text-body-sm">' + V.map(z => '<li class="' + (z.ok ? 'text-status-final-text' : 'text-coral-red font-semibold') + '">' + (z.ok ? '✓ ' : '✗ ') + esc(z.txt) + '</li>').join('') + '</ul>' : '') +
    '<div class="grid sm:grid-cols-3 gap-sm text-body-sm">' +
      '<div class="rounded-md border border-border p-sm"><div class="text-label-lg mb-1">Surat Pesanan</div>' + (sp ? 'No. <b>' + esc(sp.no) + '</b><br>Tanggal ' + tg(sp.tgl) + '<br>Penyedia: ' + esc(sp.penyedia || '-') + (sp.wakil ? ' — ' + esc(sp.wakil) : '') + (sp.toko ? ' · ' + esc(sp.toko) : '') + '<br>Total ' + rp(sp.total) + (sp.ppn ? ' · PPN ' + rp(sp.ppn) : '') + (sp.pph ? ' · ' + esc(sp.pph_jenis) + ' ' + rp(sp.pph) : '') : '<span class="text-on-surface-muted">Belum diunggah</span>') + '</div>' +
      '<div class="rounded-md border border-border p-sm"><div class="text-label-lg mb-1">Invoice</div>' + (x.inv ? 'No. <b>' + esc(x.inv.no) + '</b><br>Tanggal ' + tg(x.inv.tgl) + (x.inv.tgl_bayar ? ' · dibayar ' + tg(x.inv.tgl_bayar) : '') + '<br>Penyedia: ' + esc(x.inv.penyedia || '-') + (x.inv.npwp ? ' · NPWP ' + esc(x.inv.npwp) : '') + '<br>Grand total ' + rp(x.inv.total) + ' · PPN ' + rp(x.inv.ppn) + ' · ' + esc(x.inv.pph_jenis || 'PPh 22') + ' ' + rp(x.inv.pph) + (x.inv.dpp_pph ? '<br>DPP PPh ' + rp(x.inv.dpp_pph) : '') : '<span class="text-on-surface-muted">Belum diunggah</span>') + '</div>' +
      '<div class="rounded-md border border-border p-sm"><div class="text-label-lg mb-1">BAST</div>' + (ba ? 'No. <b>' + esc(ba.no) + '</b><br>Tanggal diterima ' + tg(ba.tgl) + '<br>No. pesanan ' + esc(ba.ref || '-') + '<br>Penyedia: ' + esc(ba.penyedia || '-') + (ba.wakil ? ' — ' + esc(ba.wakil) + (ba.jabatan ? ' (' + esc(ba.jabatan) + ')' : '') : '') : '<span class="text-on-surface-muted">Belum diunggah</span>') + '</div></div>' +
    '<div class="max-h-[50vh] overflow-auto border border-border rounded-md"><table class="w-full text-body-sm"><thead><tr><th class="th">No</th><th class="th">Barang</th><th class="th text-right">Qty</th><th class="th text-right">Harga</th><th class="th text-right">Jumlah</th>' + (bi.length ? '<th class="th text-right">Diterima</th>' : '') + '</tr></thead><tbody>' +
      (it.length ? it : bi.map(i => ({ nama: i.nama, qty: i.qty }))).map((i, n) => { const b2 = bi.find(z => z.nama.toLowerCase() === String(i.nama).toLowerCase()) || bi[n]; return '<tr class="border-t border-border"><td class="td">' + (n + 1) + '</td><td class="td">' + esc(i.nama) + '</td><td class="td text-right whitespace-nowrap">' + (i.qty || '') + ' ' + esc(i.sat || '') + '</td><td class="td text-right tabular-nums">' + (i.harga ? fmt(i.harga) : '') + '</td><td class="td text-right tabular-nums">' + (i.total ? fmt(i.total) : '') + '</td>' + (bi.length ? '<td class="td text-right">' + (b2 ? b2.terima + (b2.rusak ? ' (rusak ' + b2.rusak + ')' : '') : '-') + '</td>' : '') + '</tr>'; }).join('') +
    '</tbody></table></div></div>', { wide: true });
  const m = $('#modal-root').lastElementChild; $('[data-x]', m).onclick = () => m.close();
}
/** Potongan HTML: status dokumen + tombol unggah untuk satu No. BKU. */
function dokChips(t, bukti) {
  const x = dokOf(t, bukti), chip = (j, nm) => x[j]
    ? '<span class="inline-flex items-center gap-1 rounded-full border border-accent-teal/40 bg-status-final-bg text-status-final-text px-2 py-0.5 text-[11px] font-semibold"><button type="button" data-dokview="' + esc(bukti) + '" class="hover:underline" title="Lihat rincian">' + nm + ' ' + esc(dokLabel(x[j])) + '</button><button type="button" data-dokdel="' + esc(bukti) + '|' + j + '" class="opacity-70 hover:opacity-100" title="Hapus dokumen">×</button></span>'
    : '<span class="inline-flex items-center rounded-full border border-dashed border-border px-2 py-0.5 text-[11px] text-on-surface-muted">' + nm + ' belum</span>';
  const V = validasiDok(t, bukti), bad = V.filter(z => !z.ok).length;
  const badge = V.length ? '<button type="button" data-dokview="' + esc(bukti) + '" class="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ' + (bad ? 'bg-error-container text-on-error-container' : 'bg-status-final-bg text-status-final-text') + '" title="' + esc(V.map(z => (z.ok ? '✓ ' : '✗ ') + z.txt).join('\n')) + '">' + (bad ? '✗ ' + bad + ' tidak cocok' : '✓ Dokumen cocok') + '</button>' : '';
  return '<div class="flex flex-wrap items-center gap-1 mt-1">' + chip('sp', 'SP') + chip('bast', 'BAST') + chip('inv', 'INV') + badge +
    '<label class="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary px-2 py-0.5 text-[11px] font-semibold cursor-pointer hover:bg-primary/20"><input type="file" accept="application/pdf" multiple class="sr-only" data-dokup="' + esc(bukti) + '">' + ic('upload', 'w-3 h-3') + 'Unggah SP / BAST / Invoice</label></div>';
}
/** Pasang aksi pada potongan dokChips di dalam node. onChange dipanggil setelah dokumen berubah. */
function bindDokChips(node, t, onChange) {
  $$('[data-dokup]', node).forEach(inp => inp.onchange = async () => { const f = inp.files; if (!f.length) return; const n = await unggahDokSiplah(t, f, inp.dataset.dokup); if (n) onChange(); });
  $$('[data-dokview]', node).forEach(b => b.onclick = () => lihatDok(t, b.dataset.dokview));
  $$('[data-dokdel]', node).forEach(b => b.onclick = async () => {
    const [bk, j] = b.dataset.dokdel.split('|');
    if (!(await confirmBox({ title: 'Hapus dokumen', message: 'Hapus ' + ({ sp: 'Surat Pesanan', bast: 'BAST', inv: 'Invoice' })[j] + ' dari ' + esc(bk) + '? Isian yang sudah terisi di Rekap Modal tetap.', okText: 'Hapus', danger: true }))) return;
    hapusDok(t, bk, j); onChange();
  });
}

if (typeof module !== 'undefined') module.exports = { parseSiplah, rupiah, tglDari, nomorMirip, namaMirip };
