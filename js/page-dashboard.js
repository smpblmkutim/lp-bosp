/* ============================================================================
   Dashboard — KPI, status 12 bulan, grafik, peringatan data periodik
   ========================================================================== */
function niceMax(v) { if (v <= 0) return 1e6; const p = Math.pow(10, Math.floor(Math.log10(v))); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; }
function jt(v) { return v >= 1e6 ? (Math.round(v / 1e5) / 10).toString().replace('.', ',') + ' jt' : v >= 1e3 ? Math.round(v / 1e3) + ' rb' : String(v); }

function chartLine(vals) {
  const W = 520, H = 200, x0 = 46, x1 = 504, y0 = 20, y1 = 155;
  const max = niceMax(Math.max(...vals.map(v => v || 0)));
  const X = i => x0 + 16 + i * ((x1 - x0 - 32) / 11), Y = v => y1 - (v / max) * (y1 - y0);
  let g = '';
  for (let k = 0; k <= 3; k++) { const y = y0 + k * (y1 - y0) / 3; g += '<line x1="' + x0 + '" y1="' + y + '" x2="' + x1 + '" y2="' + y + '" stroke="#E2E8F0"' + (k < 3 ? ' stroke-dasharray="3 3"' : '') + '/><text x="' + (x0 - 6) + '" y="' + (y + 4) + '" text-anchor="end" font-size="10" fill="#555F6F">' + jt(max * (3 - k) / 3) + '</text>'; }
  const pts = vals.map((v, i) => v == null ? null : [X(i), Y(v)]).filter(Boolean);
  const line = pts.length ? '<polyline fill="none" stroke="#1E5EEA" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="' + pts.map(p => p.join(',')).join(' ') + '"/>' : '';
  const dots = vals.map((v, i) => v == null ? '' : '<circle cx="' + X(i) + '" cy="' + Y(v) + '" r="4" fill="#F5B42A" stroke="#fff" stroke-width="1.5"><title>' + BULAN[i] + ': ' + rp(v) + '</title></circle>').join('');
  const lbl = BULAN3.map((b, i) => '<text x="' + X(i) + '" y="176" text-anchor="middle" font-size="10" fill="#555F6F">' + b + '</text>').join('');
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="w-full h-auto" role="img" aria-label="Grafik saldo akhir per bulan">' + g + line + dots + lbl + '</svg>';
}
function chartStack(rows) {
  const W = 520, H = 200, x0 = 46, x1 = 504, y0 = 20, y1 = 155, C = ['#1A3C9E', '#1E5EEA', '#2BBFA4'];
  const max = niceMax(Math.max(...rows.map(r => r.reduce((a, b) => a + b, 0))));
  const X = i => x0 + 16 + i * ((x1 - x0 - 32) / 11);
  let g = '';
  for (let k = 0; k <= 3; k++) { const y = y0 + k * (y1 - y0) / 3; g += '<line x1="' + x0 + '" y1="' + y + '" x2="' + x1 + '" y2="' + y + '" stroke="#E2E8F0"' + (k < 3 ? ' stroke-dasharray="3 3"' : '') + '/><text x="' + (x0 - 6) + '" y="' + (y + 4) + '" text-anchor="end" font-size="10" fill="#555F6F">' + jt(max * (3 - k) / 3) + '</text>'; }
  rows.forEach((r, i) => {
    let base = y1;
    r.forEach((v, k) => { if (!v) return; const h = v / max * (y1 - y0); base -= h; g += '<rect x="' + (X(i) - 10) + '" y="' + base + '" width="20" height="' + h + '" fill="' + C[k] + '"><title>' + BULAN[i] + ' — ' + ['Pegawai', 'Operasional', 'Modal'][k] + ': ' + rp(v) + '</title></rect>'; });
  });
  BULAN3.forEach((b, i) => { g += '<text x="' + X(i) + '" y="176" text-anchor="middle" font-size="10" fill="#555F6F">' + b + '</text>'; });
  return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="w-full h-auto" role="img" aria-label="Grafik komposisi belanja per bulan">' + g + '</svg>';
}
function chartDonut(parts) {
  const tot = parts.reduce((a, p) => a + p.v, 0), C = 2 * Math.PI * 42;
  let off = 0, arcs = '';
  parts.forEach(p => { if (!p.v) return; const len = p.v / tot * C; arcs += '<circle cx="60" cy="60" r="42" fill="none" stroke="' + p.c + '" stroke-width="16" stroke-dasharray="' + len + ' ' + C + '" stroke-dashoffset="' + (-off) + '"/>'; off += len; });
  return '<svg viewBox="0 0 120 120" class="w-28 h-28 -rotate-90" role="img" aria-label="Donut komposisi belanja"><circle cx="60" cy="60" r="42" fill="none" stroke="#E2E8F0" stroke-width="16"/>' + arcs + '</svg>';
}

registerPage('dashboard', {
  title: 'Dashboard', filters: true,
  show(el) {
    const dana = AppState.dana, th = AppState.tahun, d = danaOf(dana);
    const rows = trxList(dana, th).sort((a, b) => a.bulan - b.bulan);
    const byB = {}; rows.forEach(r => { byB[r.bulan] = r; });
    const last = rows[rows.length - 1];
    const totT = rows.reduce((a, r) => a + num(r.jml_terima), 0), totK = rows.reduce((a, r) => a + num(r.jml_keluar), 0);
    const nFinal = rows.filter(r => r.status === 'Final').length, nDraf = rows.filter(r => r.status !== 'Final').length;
    const peg = rows.reduce((a, r) => a + num(r.pegawai), 0), ops = rows.reduce((a, r) => a + num(r.operasional), 0), mod = rows.reduce((a, r) => a + num(r.modal), 0);
    const now = new Date(), curB = th === now.getFullYear() ? now.getMonth() + 1 : 12;
    const checkB = Array.from(new Set(rows.map(r => +r.bulan).concat([curB])));
    const kosong = periodikKosong(dana, th, checkB);

    const kpi = (label, val, sub, icon, tone, subCls = 'text-on-surface-muted') =>
      '<article class="card p-md flex flex-col justify-between gap-sm"><div class="flex items-center justify-between gap-sm"><span class="text-label-sm text-on-surface-muted">' + label + '</span><span class="w-8 h-8 rounded flex items-center justify-center ' + tone + '">' + ic(icon) + '</span></div>' +
      '<div class="font-kpi text-title-md sm:text-kpi-value tabular-nums text-right">' + val + '</div><span class="text-label-sm ' + subCls + '">' + sub + '</span></article>';

    const tiles = BULAN3.map((b, i) => {
      const r = byB[i + 1];
      const pill = !r ? '<span class="pill-belum">Belum</span>' : r.status === 'Final' ? '<span class="pill-final">Final</span>' : '<span class="pill-draf">Draf</span>';
      const href = r ? '#/cetak/' + r.id : '#/impor/baru/' + dana + '/' + th + '/' + (i + 1);
      return '<a href="' + href + '" class="border border-border rounded p-sm ' + (r ? 'bg-surface-subtle/60' : 'bg-surface') + ' flex items-center justify-between gap-xs hover:border-primary transition-colors" title="' + BULAN[i] + ' ' + th + '"><span class="text-body-sm font-semibold">' + b + '</span>' + pill + '</a>';
    }).join('');

    const alerts = [];
    kosong.forEach(k => alerts.push('<div class="alert-warning">' + ic('alert') + '<div class="flex-1"><b>' + JENIS_P[k.jenis].label + '</b> belum diatur untuk ' + k.bulan.map(b => BULAN[b - 1]).join(', ') + ' ' + th + '.</div><a href="#/pengaturan/periodik" class="font-semibold underline whitespace-nowrap">Atur</a></div>'));
    rows.filter(r => r.status !== 'Final').forEach(r => alerts.push('<div class="alert-info">' + ic('info') + '<div class="flex-1">Laporan <b>' + BULAN[r.bulan - 1] + '</b> masih <b>Draf</b>.</div><a href="#/impor/edit/' + r.id + '" class="font-semibold underline whitespace-nowrap">Lengkapi</a></div>'));
    if (!resolvePejabat('Bendahara', dana, th, curB)) alerts.push('<div class="alert-warning">' + ic('alert') + '<div class="flex-1">Bendahara untuk <b>' + esc(d.nama) + '</b> belum diatur.</div><a href="#/pengaturan/pejabat" class="font-semibold underline">Atur</a></div>');

    const semua = danaAktif().map(x => {
      const rr = trxList(x.kode, th).sort((a, b) => a.bulan - b.bulan), l = rr[rr.length - 1];
      return '<tr class="border-t border-border"><td class="td font-semibold">' + esc(x.nama) + '</td><td class="td text-center tabular-nums">' + rr.length + '/12</td><td class="td">' + (l ? BULAN[l.bulan - 1] : '-') + '</td><td class="td text-right tabular-nums font-semibold">' + (l ? fmt(l.sisa) : '-') + '</td></tr>';
    }).join('');

    el.innerHTML = '<div class="p-md lg:p-lg flex flex-col gap-md lg:gap-lg">' +
      '<section class="grid grid-cols-2 lg:grid-cols-4 gap-sm lg:gap-md">' +
        kpi('Saldo Akhir' + (last ? ' (' + BULAN3[last.bulan - 1] + ')' : ''), last ? rp(last.sisa) : '—', last ? 'Kas per ' + fmtTgl(last.tgl_ttd) : 'Belum ada laporan', 'wallet', 'bg-status-final-bg text-status-final-text', 'text-status-final-text font-medium') +
        kpi('Total Penerimaan ' + th, rp(totT), esc(d.nama), 'arrowIn', 'bg-primary/10 text-primary') +
        kpi('Total Belanja ' + th, rp(totK), rows.length ? 'Akumulasi ' + BULAN3[rows[0].bulan - 1] + '–' + BULAN3[last.bulan - 1] : '-', 'receipt', 'bg-dark-navy/10 text-dark-navy') +
        kpi('Bulan Dilaporkan', rows.length + '/12', nFinal + ' final · ' + nDraf + ' draf', 'calCheck', 'bg-status-draft-bg text-status-draft-text', nDraf ? 'text-status-draft-text font-medium' : 'text-on-surface-muted') +
      '</section>' +
      '<section class="card p-md lg:p-lg flex flex-col gap-md"><div class="flex flex-wrap items-center justify-between gap-sm"><h2 class="font-headline text-title-md">Status Laporan ' + th + ' · ' + esc(d.nama) + '</h2>' +
        '<div class="flex items-center gap-md text-label-sm text-on-surface-muted"><span class="inline-flex items-center gap-xs"><span class="w-2 h-2 rounded-full bg-accent-teal"></span>' + nFinal + ' Final</span><span class="inline-flex items-center gap-xs"><span class="w-2 h-2 rounded-full bg-amber"></span>' + nDraf + ' Draf</span><span class="inline-flex items-center gap-xs"><span class="w-2 h-2 rounded-full bg-on-surface-muted"></span>' + (12 - rows.length) + ' Belum</span></div></div>' +
        '<div class="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-sm">' + tiles + '</div></section>' +
      (rows.length ? '<section class="grid grid-cols-1 lg:grid-cols-2 gap-md">' +
        '<article class="card p-md lg:p-lg flex flex-col gap-md"><div class="flex items-center justify-between"><h2 class="font-headline text-title-md">Saldo Akhir per Bulan</h2><span class="text-label-sm text-on-surface-muted">Rupiah</span></div>' + chartLine(BULAN.map((_, i) => byB[i + 1] ? num(byB[i + 1].sisa) : null)) + '</article>' +
        '<article class="card p-md lg:p-lg flex flex-col gap-md"><div class="flex flex-wrap items-center justify-between gap-sm"><h2 class="font-headline text-title-md">Komposisi Belanja per Bulan</h2><div class="flex items-center gap-md text-label-sm text-on-surface-muted"><span class="inline-flex items-center gap-xs"><span class="w-2.5 h-2.5 rounded-sm bg-dark-navy"></span>Pegawai</span><span class="inline-flex items-center gap-xs"><span class="w-2.5 h-2.5 rounded-sm bg-primary"></span>Operasional</span><span class="inline-flex items-center gap-xs"><span class="w-2.5 h-2.5 rounded-sm bg-accent-teal"></span>Modal</span></div></div>' +
          chartStack(BULAN.map((_, i) => { const r = byB[i + 1]; return r ? [num(r.pegawai), num(r.operasional), num(r.modal)] : [0, 0, 0]; })) + '</article></section>'
      : '<section class="card p-xl flex flex-col items-center text-center gap-sm"><img src="icons/logo.svg" class="w-16 h-16 opacity-90" alt=""><p class="font-semibold">Belum ada laporan ' + esc(d.nama) + ' tahun ' + th + '</p><p class="text-body-sm text-on-surface-muted">Mulai dengan mengunggah SPTJM hasil unduhan ARKAS.</p><a href="#/impor" class="btn-primary mt-sm">' + ic('upload') + 'Impor SPTJM & BKU pertama</a></section>') +
      '<section class="grid grid-cols-1 lg:grid-cols-12 gap-md items-start">' +
        '<article class="lg:col-span-5 card p-md lg:p-lg flex flex-col gap-md"><h2 class="font-headline text-title-md">Komposisi Belanja ' + th + '</h2>' +
          ((peg + ops + mod) ? '<div class="flex items-center gap-lg"><div class="relative w-28 h-28 shrink-0">' + chartDonut([{ v: peg, c: '#1A3C9E' }, { v: ops, c: '#1E5EEA' }, { v: mod, c: '#2BBFA4' }]) + '</div><div class="flex-1 flex flex-col gap-sm">' +
            [['Pegawai', peg, 'bg-dark-navy'], ['Operasional', ops, 'bg-primary'], ['Modal', mod, 'bg-accent-teal']].map(p => '<div class="flex items-center justify-between gap-sm"><span class="inline-flex items-center gap-xs text-body-sm"><span class="w-2.5 h-2.5 rounded-sm ' + p[2] + '"></span>' + p[0] + '</span><span class="text-right"><span class="text-body-sm font-semibold tabular-nums">' + Math.round(p[1] / (peg + ops + mod) * 100) + '%</span><span class="block text-label-sm text-on-surface-muted tabular-nums">' + fmt(p[1]) + '</span></span></div>').join('') + '</div></div>'
            : '<p class="text-body-sm text-on-surface-muted">Belum ada belanja tercatat.</p>') + '</article>' +
        '<div class="lg:col-span-7 flex flex-col gap-md">' +
          (alerts.length ? '<div class="flex flex-col gap-sm">' + alerts.join('') + '</div>' : '<div class="alert-info">' + ic('checkCircle') + '<span>Semua data periodik dan pejabat untuk ' + esc(d.nama) + ' sudah lengkap.</span></div>') +
          '<article class="card overflow-hidden"><div class="px-md py-sm border-b border-border font-semibold text-body-md">Ringkasan Semua Dana ' + th + '</div><table class="w-full"><thead><tr><th class="th text-left">Dana</th><th class="th">Laporan</th><th class="th text-left">Terakhir</th><th class="th text-right">Saldo</th></tr></thead><tbody>' + semua + '</tbody></table></article>' +
        '</div></section></div>';
  }
});
