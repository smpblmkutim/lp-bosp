/* ============================================================================
   Data Bulanan — tabel per dana/tahun, filter, unduh Excel/PDF
   ========================================================================== */
const XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';

const DataPage = (() => {
  let el, filt = { dana: null, status: 'all', range: 'all', q: '' };

  function rowsFor() {
    const th = AppState.tahun, dana = filt.dana || AppState.dana;
    let list;
    if (dana === 'ALL') list = trxList(null, th).sort((a, b) => a.bulan - b.bulan || a.dana.localeCompare(b.dana)).map(t => ({ b: +t.bulan, t, dana: t.dana }));
    else list = BULAN.map((_, i) => ({ b: i + 1, t: trxOf(dana, th, i + 1), dana }));
    return list.filter(r => {
      const st = r.t ? (r.t.status === 'Final' ? 'final' : 'draf') : 'belum';
      if (filt.status !== 'all' && st !== filt.status) return false;
      if (filt.range === 's1' && r.b > 6) return false;
      if (filt.range === 's2' && r.b < 7) return false;
      if (filt.q && !(BULAN[r.b - 1] + ' ' + danaOf(r.dana).nama).toLowerCase().includes(filt.q.toLowerCase())) return false;
      return true;
    });
  }

  function render() {
    const dana = filt.dana || AppState.dana, th = AppState.tahun, rows = rowsFor(), all = dana === 'ALL';
    const tot = k => rows.reduce((a, r) => a + (r.t ? num(r.t[k]) : 0), 0);
    const chips = [{ kode: 'ALL', nama: 'Semua' }].concat(danaAktif()).map(d => '<button type="button" data-dana="' + d.kode + '" class="px-sm py-1.5 rounded-full text-label-sm ' + (d.kode === dana ? 'bg-primary text-on-primary font-semibold' : 'font-medium text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle') + '">' + esc(d.nama) + '</button>').join('');
    const body = rows.map(r => {
      const t = r.t;
      if (!t) return '<tr class="border-t border-border"><td class="td px-md font-semibold">' + BULAN[r.b - 1] + '</td>' + (all ? '<td class="td"></td>' : '') + '<td class="td text-right text-on-surface-muted" colspan="7">—</td><td class="td text-center"><span class="pill-belum">Belum</span></td><td class="td px-md text-right"><a href="#/impor/baru/' + r.dana + '/' + th + '/' + r.b + '" class="text-label-sm font-semibold text-primary hover:underline">Isi data</a></td></tr>';
      return '<tr class="border-t border-border hover:bg-surface-subtle group"><td class="td px-md font-semibold">' + BULAN[r.b - 1] + '</td>' + (all ? '<td class="td">' + esc(danaOf(t.dana).nama) + '</td>' : '') +
        '<td class="td text-right tabular-nums text-on-surface-muted">' + fmt(t.saldo_awal) + '</td><td class="td text-right tabular-nums">' + fmt(t.jml_terima) + '</td><td class="td text-right tabular-nums text-on-surface-muted">' + fmt(t.pegawai) + '</td><td class="td text-right tabular-nums text-on-surface-muted">' + fmt(t.operasional) +
        '</td><td class="td text-right tabular-nums text-on-surface-muted">' + fmt(t.modal) + '</td><td class="td text-right tabular-nums font-medium">' + fmt(t.jml_keluar) + '</td><td class="td text-right tabular-nums font-semibold">' + fmt(t.sisa) + '</td>' +
        '<td class="td text-center">' + (t.status === 'Final' ? '<span class="pill-final">Final</span>' : '<span class="pill-draf">Draf</span>') + '</td>' +
        '<td class="td px-md"><div class="flex items-center justify-end gap-xs lg:opacity-60 group-hover:opacity-100"><a class="icon-btn" title="Lihat" href="#/cetak/' + t.id + '">' + ic('eye') + '</a><a class="icon-btn" title="Ubah" href="#/impor/edit/' + t.id + '">' + ic('pencil') + '</a><a class="icon-btn" title="Rekap Belanja Modal" href="#/modal/' + t.id + '">' + ic('receipt') + '</a><a class="icon-btn" title="Rekap PFK / NTPN" href="#/pfk/' + t.id + '">' + ic('wallet') + '</a><a class="icon-btn" title="Kwitansi Dinas" href="#/kwitansi/' + t.id + '">' + ic('file') + '</a>' +
        (t.sumber_id ? '<a class="icon-btn" title="Berkas sumber ARKAS" target="_blank" rel="noopener" href="https://drive.google.com/file/d/' + t.sumber_id + '/view">' + ic('file') + '</a>' : '') +
        '<button type="button" class="icon-btn hover:!text-coral-red" title="Hapus" data-del="' + t.id + '">' + ic('trash') + '</button></div></td></tr>';
    }).join('');
    const filled = rows.filter(r => r.t);
    const first = filled[0], last = filled[filled.length - 1];

    el.innerHTML = '<div class="p-md lg:p-lg flex flex-col gap-md lg:gap-lg">' +
      '<div class="flex flex-wrap items-center justify-between gap-sm"><p class="text-body-sm text-on-surface-muted">' + (all ? 'Semua dana' : esc(danaOf(dana).nama)) + ' · Tahun ' + th + '</p><div class="flex flex-wrap items-center gap-sm">' +
        '<button type="button" class="btn-outline btn-sm" data-act="xlsx">' + ic('sheet', 'w-4 h-4 text-status-final-text') + 'Unduh Excel</button><button type="button" class="btn-outline btn-sm" data-act="pdf">' + ic('file', 'w-4 h-4 text-coral-red') + 'Unduh PDF</button><a href="#/impor" class="btn-primary btn-sm">' + ic('plus') + 'Impor SPTJM & BKU</a></div></div>' +
      '<section class="card p-md flex flex-wrap items-center justify-between gap-md"><div class="flex items-center gap-xs flex-wrap" role="tablist">' + chips + '</div>' +
        '<div class="flex items-center gap-sm flex-wrap"><select data-fl="range" class="select h-9"><option value="all">Bulan: Jan – Des</option><option value="s1">Semester 1</option><option value="s2">Semester 2</option></select>' +
        '<select data-fl="status" class="select h-9"><option value="all">Status: Semua</option><option value="final">Final</option><option value="draf">Draf</option><option value="belum">Belum</option></select>' +
        '<div class="relative flex items-center">' + ic('search', 'w-4 h-4 text-on-surface-muted absolute left-2.5 pointer-events-none') + '<input type="search" data-fl="q" value="' + esc(filt.q) + '" placeholder="Cari bulan…" class="input h-9 w-40 pl-8"></div></div></section>' +
      (rows.length ? '<section class="card overflow-hidden"><div class="scroll-x"><table class="w-full min-w-[880px] text-left"><thead><tr><th class="th px-md text-left">Bulan</th>' + (all ? '<th class="th text-left">Dana</th>' : '') +
        '<th class="th text-right">Saldo Awal</th><th class="th text-right">Penerimaan</th><th class="th text-right">Pegawai</th><th class="th text-right">Operasional</th><th class="th text-right">Modal</th><th class="th text-right">Total Belanja</th><th class="th text-right">Saldo Akhir</th><th class="th">Status</th><th class="th px-md text-right">Aksi</th></tr></thead>' +
        '<tbody>' + body + '</tbody><tfoot><tr class="bg-background border-t border-border font-bold text-body-sm"><td class="td px-md">Jumlah ' + th + '</td>' + (all ? '<td></td>' : '') +
        '<td class="td text-right tabular-nums">' + (first ? fmt(first.t.saldo_awal) : '-') + '</td><td class="td text-right tabular-nums">' + fmt(tot('jml_terima')) + '</td><td class="td text-right tabular-nums">' + fmt(tot('pegawai')) + '</td><td class="td text-right tabular-nums">' + fmt(tot('operasional')) +
        '</td><td class="td text-right tabular-nums">' + fmt(tot('modal')) + '</td><td class="td text-right tabular-nums">' + fmt(tot('jml_keluar')) + '</td><td class="td text-right tabular-nums">' + (last ? fmt(last.t.sisa) : '-') + '</td><td></td><td></td></tr></tfoot></table></div>' +
        '<div class="px-md py-sm border-t border-border text-label-sm text-on-surface-muted">' + filled.length + ' laporan tersimpan · ' + rows.length + ' baris ditampilkan</div></section>'
      : '<section class="card p-xl flex flex-col items-center text-center gap-sm"><svg width="72" height="58" viewBox="0 0 72 58" fill="none" aria-hidden="true"><rect x="6" y="14" width="60" height="38" rx="6" fill="#F4F6FA" stroke="#E2E8F0" stroke-width="2"/><path d="M6 16C6 12.7 8.7 10 12 10H24L29 15H60C63.3 15 66 17.7 66 21V24H6V16Z" fill="#DBE1FF"/><rect x="24" y="4" width="24" height="30" rx="3" fill="#fff" stroke="#1E5EEA" stroke-width="1.8"/><line x1="29" y1="12" x2="43" y2="12" stroke="#2BBFA4" stroke-width="2" stroke-linecap="round"/></svg><p class="font-semibold">Tidak ada data yang cocok dengan filter</p><a href="#/impor" class="btn-primary btn-sm">Impor SPTJM & BKU</a></section>') +
      '</div>';

    $$('[data-fl]', el).forEach(i => { i.value = filt[i.dataset.fl]; i.addEventListener(i.tagName === 'INPUT' ? 'input' : 'change', debounce(() => { filt[i.dataset.fl] = i.value; render(); if (i.tagName === 'INPUT') { const n = $('[data-fl="q"]', el); n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, i.tagName === 'INPUT' ? 250 : 0)); });
    $$('[data-dana]', el).forEach(b => b.onclick = () => { filt.dana = b.dataset.dana; if (filt.dana !== 'ALL') setDana(filt.dana); render(); });
    $$('[data-del]', el).forEach(b => b.onclick = () => hapus(b.dataset.del));
    $('[data-act="xlsx"]', el).onclick = e => busy(e.currentTarget, 'Menyiapkan…', exportXlsx);
    $('[data-act="pdf"]', el).onclick = exportPdf;
  }

  function hapus(id) {
    const t = trxById(id); if (!t) return;
    confirmBox({ title: 'Hapus data bulanan?', message: 'Data <b>' + esc(danaOf(t.dana).nama) + ' ' + BULAN[t.bulan - 1] + ' ' + t.tahun + '</b> akan dihapus permanen. Berkas sumber di Drive tidak ikut terhapus.', okText: 'Hapus', danger: true,
      onOk: async () => { const res = await api('deleteTrx', { id }); if (!res.success) { toast(res.message, 'error'); return false; } removeLocal('trx', id); toast('Data dihapus.'); render(); } });
  }

  function tableData() {
    const all = (filt.dana || AppState.dana) === 'ALL';
    const head = ['Bulan'].concat(all ? ['Dana'] : [], ['Saldo Awal', 'Penerimaan Tahap I', 'Penerimaan Tahap II', 'Jumlah Penerimaan', 'Belanja Pegawai', 'Belanja Operasional', 'Belanja Modal', 'Total Belanja', 'Saldo Akhir', 'Kas Tunai', 'Bank', 'Status', 'Tanggal TTD']);
    const rows = rowsFor().filter(r => r.t).map(r => { const t = r.t; return [BULAN[r.b - 1]].concat(all ? [danaOf(t.dana).nama] : [], [num(t.saldo_awal), num(t.terima1), num(t.terima2), num(t.jml_terima), num(t.pegawai), num(t.operasional), num(t.modal), num(t.jml_keluar), num(t.sisa), num(t.tunai), num(t.bank), t.status, fmtTgl(t.tgl_ttd)]); });
    return { head, rows };
  }
  async function exportXlsx() {
    try { await loadScript(XLSX_URL); } catch (e) { toast('Gagal memuat pustaka Excel. Periksa internet.', 'error'); return; }
    const { head, rows } = tableData();
    const title = 'Data Bulanan ' + ((filt.dana || AppState.dana) === 'ALL' ? 'Semua Dana' : danaOf(filt.dana || AppState.dana).nama) + ' ' + AppState.tahun;
    const ws = XLSX.utils.aoa_to_sheet([[title], [profil('nama_sekolah')], [], head].concat(rows));
    ws['!cols'] = head.map((h, i) => ({ wch: i === 0 ? 12 : 16 }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Data Bulanan');
    XLSX.writeFile(wb, title.replace(/\s+/g, '_') + '.xlsx');
    toast('File Excel diunduh.');
  }
  function exportPdf() {
    const { head, rows } = tableData();
    const title = 'DATA BULANAN ' + ((filt.dana || AppState.dana) === 'ALL' ? 'SEMUA DANA' : danaOf(filt.dana || AppState.dana).label) + ' TAHUN ' + AppState.tahun;
    const html = '<div class="doc land" style="font-size:9pt"><div class="c b" style="font-size:12pt">' + esc(title) + '</div><div class="c">' + esc(profil('nama_sekolah')) + '</div>' +
      '<table class="dt mt12"><thead><tr>' + head.map(h => '<th>' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' +
      rows.map(r => '<tr>' + r.map(v => '<td class="' + (typeof v === 'number' ? 'r' : '') + '">' + (typeof v === 'number' ? dash(v) : esc(v)) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
    printDocs(html, profil('kertas', 'A4'));
  }

  return { title: 'Data Bulanan', filters: true, show(node) { el = node; filt.dana = filt.dana === 'ALL' ? 'ALL' : AppState.dana; render(); } };
})();
function debounce(fn, ms) { if (!ms) return fn; let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
registerPage('data', DataPage);
