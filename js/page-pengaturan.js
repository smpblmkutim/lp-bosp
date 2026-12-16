/* ============================================================================
   Pengaturan — Profil, Jenis Dana, Pejabat, Data Periodik, Format Nomor, Libur, Keamanan
   ========================================================================== */
const SetPage = (() => {
  let el, tab = 'profil', pd = { dana: null, tahun: null };
  const TABS = [['profil', 'Profil Sekolah'], ['dana', 'Jenis Dana'], ['pejabat', 'Pejabat'], ['periodik', 'Data Periodik'], ['format', 'Format Nomor'], ['libur', 'Hari Libur'], ['keamanan', 'Keamanan']];
  const danaOpts = (v, withAll = true) => (withAll ? '<option value="SEMUA"' + (v === 'SEMUA' ? ' selected' : '') + '>Semua Dana</option>' : '') + (B().dana || []).map(d => '<option value="' + d.kode + '"' + (d.kode === v ? ' selected' : '') + '>' + esc(d.nama) + '</option>').join('');
  const danaName = k => k === 'SEMUA' ? 'Semua Dana' : danaOf(k).nama;

  function render() {
    el.innerHTML = '<div class="flex flex-col"><nav class="px-md lg:px-lg flex items-center gap-lg border-b border-border bg-surface scroll-x">' +
      TABS.map(t => '<a href="#/pengaturan/' + t[0] + '" class="tab ' + (t[0] === tab ? 'on' : '') + '">' + t[1] + '</a>').join('') + '<a href="#/kop" class="tab lg:hidden">Kop Surat</a></nav>' +
      '<div class="p-md lg:p-lg" id="set-body"></div></div>';
    const body = $('#set-body', el);
    ({ profil: tProfil, dana: tDana, pejabat: tPejabat, periodik: tPeriodik, format: tFormat, libur: tLibur, keamanan: tKeamanan })[tab](body);
  }

  /* ---------------------------------------------------------- Profil */
  function tProfil(body) {
    const p = B().profil || {};
    const f = (k, label, ph = '', full) => '<label class="field' + (full ? ' sm:col-span-2' : '') + '"><span>' + label + '</span><input type="text" name="' + k + '" value="' + esc(p[k] || '') + '" placeholder="' + ph + '" class="input"></label>';
    body.innerHTML = '<form class="card p-md lg:p-lg max-w-3xl flex flex-col gap-md"><h2 class="card-h">Profil Sekolah</h2><div class="grid grid-cols-1 sm:grid-cols-2 gap-md">' +
      f('nama_sekolah', 'Nama Sekolah', '', 1) + f('npsn', 'NPSN') + f('kota_ttd_dinas', 'Kota TTD (SP2B, SPTJM, LRA, Rekap)', 'Kutai Timur') + f('alamat', 'Alamat', '', 1) + f('kota_ttd_sekolah', 'Kota TTD (Register Kas, BA Kas, Rekap Modal, PFK)', 'Sangatta Utara') + f('kecamatan', 'Kecamatan (Rekap Modal & Cover)', 'Sangatta Utara') + f('kabupaten', 'Kabupaten / Kota (Cover)', 'Kutai Timur') + f('provinsi', 'Provinsi (Cover)', 'Kalimantan Timur') +
      '<div class="field"><span>Hari kerja</span><div class="seg w-max" data-seg="hari_kerja"><button type="button" data-v="5" class="' + (p.hari_kerja !== '6' ? 'on' : '') + '">5 hari (Sen–Jum)</button><button type="button" data-v="6" class="' + (p.hari_kerja === '6' ? 'on' : '') + '">6 hari (Sen–Sab)</button></div><span class="text-label-sm text-on-surface-muted font-normal">Menentukan tanggal tanda tangan = hari kerja terakhir bulan itu.</span></div>' +
      '<div class="field"><span>Kertas bawaan</span><div class="seg w-max" data-seg="kertas"><button type="button" data-v="A4" class="' + (p.kertas !== 'F4' ? 'on' : '') + '">A4</button><button type="button" data-v="F4" class="' + (p.kertas === 'F4' ? 'on' : '') + '">F4</button></div></div></div>' +
      '<div class="alert-info">' + ic('info') + '<span>Contoh: ' + BULAN.slice(0, 12).filter((_, i) => i === 4 || i === 10).map((b, j) => { const m = j ? 11 : 5; return b + ' ' + AppState.tahun + ' → <b>' + fmtTgl(tanggalTTD(AppState.tahun, m, p.hari_kerja || '5', B().libur)) + '</b>'; }).join(' · ') + '</span></div>' +
      '<div class="flex justify-end"><button type="submit" class="btn-primary px-lg">Simpan Profil</button></div></form>';
    const form = $('form', body), segv = { hari_kerja: p.hari_kerja || '5', kertas: p.kertas || 'A4' };
    $$('[data-seg]', body).forEach(s => $$('button', s).forEach(b => b.onclick = () => { segv[s.dataset.seg] = b.dataset.v; $$('button', s).forEach(x => x.classList.toggle('on', x === b)); }));
    form.onsubmit = e => { e.preventDefault(); busy($('button[type=submit]', form), 'Menyimpan…', async () => {
      const data = Object.assign({}, segv); $$('input[name]', form).forEach(i => { data[i.name] = i.value.trim(); });
      const res = await api('saveProfil', { data }); if (!res.success) return toast(res.message, 'error');
      Object.assign(B().profil, data); persistBoot(); fillDanaSelect(); toast(res.message); render();
    }); };
  }

  /* ---------------------------------------------------------- Jenis Dana */
  function tDana(body) {
    let list = JSON.parse(JSON.stringify(B().dana || []));
    const draw = () => {
      body.innerHTML = '<div class="card max-w-4xl overflow-hidden"><div class="p-md border-b border-border flex items-center justify-between"><h2 class="font-headline text-title-md">Jenis Dana</h2><button type="button" class="btn-outline btn-sm" data-add>' + ic('plus') + 'Tambah</button></div>' +
        '<div class="scroll-x"><table class="w-full min-w-[720px]"><thead><tr><th class="th text-left">Kode</th><th class="th text-left">Nama</th><th class="th text-left">Label di Dokumen</th><th class="th text-left">Sebutan</th><th class="th">Aktif</th><th class="th"></th></tr></thead><tbody>' +
        list.map((d, i) => '<tr class="border-t border-border"><td class="td"><input data-i="' + i + '" data-k="kode" value="' + esc(d.kode) + '" class="input h-9 w-24 uppercase"></td><td class="td"><input data-i="' + i + '" data-k="nama" value="' + esc(d.nama) + '" class="input h-9"></td>' +
          '<td class="td"><input data-i="' + i + '" data-k="label" value="' + esc(d.label) + '" class="input h-9" placeholder="BOSP REGULER"></td><td class="td"><input data-i="' + i + '" data-k="sebutan" value="' + esc(d.sebutan) + '" class="input h-9 w-28" placeholder="BOSP"></td>' +
          '<td class="td text-center"><input type="checkbox" data-i="' + i + '" data-k="aktif"' + (d.aktif !== 'Tidak' ? ' checked' : '') + ' class="w-4 h-4 rounded-sm border-border text-primary"></td><td class="td"><button type="button" class="icon-btn hover:!text-coral-red" data-rm="' + i + '">' + ic('trash') + '</button></td></tr>').join('') +
        '</tbody></table></div><div class="p-md border-t border-border flex flex-wrap items-center justify-between gap-sm"><p class="text-label-sm text-on-surface-muted">Label dipakai di judul dokumen (mis. "Dana BOSP REGULER"); sebutan dipakai di SPTJM (mis. "Saldo Awal Dana BOSP").</p><button type="button" class="btn-primary" data-save>Simpan Jenis Dana</button></div></div>';
      $$('input[data-i]', body).forEach(inp => inp.addEventListener('input', () => { const d = list[+inp.dataset.i]; d[inp.dataset.k] = inp.type === 'checkbox' ? (inp.checked ? 'Ya' : 'Tidak') : inp.value; }));
      $$('input[type=checkbox][data-i]', body).forEach(inp => inp.addEventListener('change', () => { list[+inp.dataset.i].aktif = inp.checked ? 'Ya' : 'Tidak'; }));
      $$('[data-rm]', body).forEach(b => b.onclick = () => { const d = list[+b.dataset.rm]; if (trxList(d.kode).length) return toast('Dana ' + d.nama + ' sudah punya data bulanan. Nonaktifkan saja.', 'warning'); list.splice(+b.dataset.rm, 1); draw(); });
      $('[data-add]', body).onclick = () => { list.push({ kode: '', nama: '', label: '', sebutan: 'Dana', aktif: 'Ya' }); draw(); };
      $('[data-save]', body).onclick = e => busy(e.currentTarget, 'Menyimpan…', async () => {
        const res = await api('saveDana', { list }); if (!res.success) return toast(res.message, 'error');
        B().dana = res.data.list; persistBoot(); fillDanaSelect(); toast(res.message); draw();
      });
    };
    draw();
  }

  /* ---------------------------------------------------------- Pejabat */
  function tPejabat(body) {
    const rows = (B().pejabat || []).slice().sort((a, b) => a.peran.localeCompare(b.peran) || perNum(b.mulai) - perNum(a.mulai));
    body.innerHTML = '<div class="card max-w-5xl overflow-hidden"><div class="p-md border-b border-border flex items-center justify-between"><h2 class="font-headline text-title-md">Pejabat Penanda Tangan</h2><button type="button" class="btn-primary btn-sm" data-add>' + ic('plus') + 'Tambah Pejabat</button></div>' +
      '<div class="scroll-x"><table class="w-full min-w-[720px]"><thead><tr><th class="th text-left">Peran</th><th class="th text-left">Dana</th><th class="th text-left">Nama</th><th class="th text-left">NIP</th><th class="th text-left">Berlaku</th><th class="th"></th></tr></thead><tbody>' +
      (rows.length ? rows.map(r => '<tr class="border-t border-border"><td class="td font-semibold">' + esc(r.peran) + '</td><td class="td">' + esc(danaName(r.dana)) + '</td><td class="td">' + esc(r.nama) + '</td><td class="td">' + (r.pakai_nip === 'Ya' ? esc(r.nip) : '<span class="text-on-surface-muted">tidak ditampilkan</span>') + '</td>' +
        '<td class="td">' + (fmtYm(r.mulai) || 'awal') + ' – ' + (r.sampai ? fmtYm(r.sampai) : '<span class="text-status-final-text font-medium">sekarang</span>') + '</td><td class="td"><div class="flex justify-end gap-xs"><button type="button" class="icon-btn" data-ed="' + r.id + '">' + ic('pencil') + '</button><button type="button" class="icon-btn hover:!text-coral-red" data-del="' + r.id + '">' + ic('trash') + '</button></div></td></tr>').join('')
        : '<tr><td colspan="6" class="td text-center text-on-surface-muted py-lg">Belum ada pejabat.</td></tr>') + '</tbody></table></div>' +
      '<div class="p-md border-t border-border text-label-sm text-on-surface-muted">Kepala Sekolah dan Pengurus Barang biasanya "Semua Dana". Bendahara bisa berbeda per jenis dana. Pengurus Barang menandatangani Rekap Belanja Modal. Saat pejabat berganti, isi "Sampai" pada pejabat lama dan tambah pejabat baru.</div></div>';
    $('[data-add]', body).onclick = () => formPejabat({ peran: 'Bendahara', dana: AppState.dana, pakai_nip: 'Tidak', mulai: ymKey(AppState.tahun, 1) });
    $$('[data-ed]', body).forEach(b => b.onclick = () => formPejabat(Object.assign({}, (B().pejabat || []).find(x => x.id === b.dataset.ed))));
    $$('[data-del]', body).forEach(b => b.onclick = () => { const r = (B().pejabat || []).find(x => x.id === b.dataset.del);
      confirmBox({ title: 'Hapus pejabat?', message: '<b>' + esc(r.nama) + '</b> (' + esc(r.peran) + ') akan dihapus.', okText: 'Hapus', danger: true, onOk: async () => { const res = await api('deletePejabat', { id: r.id }); if (!res.success) { toast(res.message, 'error'); return false; } removeLocal('pejabat', r.id); toast(res.message); render(); } }); });
  }
  function formPejabat(r) {
    const m = openModal('<form class="p-lg flex flex-col gap-md"><h3 class="text-title-md font-semibold">' + (r.id ? 'Ubah' : 'Tambah') + ' Pejabat</h3>' +
      '<div class="grid grid-cols-2 gap-sm"><label class="field field-sm"><span>Peran</span><select name="peran" class="input"><option' + (r.peran === 'Kepala Sekolah' ? ' selected' : '') + '>Kepala Sekolah</option><option' + (r.peran === 'Bendahara' ? ' selected' : '') + '>Bendahara</option><option' + (r.peran === 'Pengurus Barang' ? ' selected' : '') + '>Pengurus Barang</option></select></label>' +
      '<label class="field field-sm"><span>Jenis Dana</span><select name="dana" class="input">' + danaOpts(r.dana || 'SEMUA') + '</select></label></div>' +
      '<label class="field field-sm"><span>Nama lengkap &amp; gelar</span><input name="nama" value="' + esc(r.nama || '') + '" class="input" required></label>' +
      '<label class="inline-flex items-center gap-sm"><input type="checkbox" name="pakai_nip"' + (r.pakai_nip === 'Ya' ? ' checked' : '') + ' class="w-4 h-4 rounded-sm border-border text-primary"><span class="text-body-md">Tampilkan NIP di bawah nama</span></label>' +
      '<label class="field field-sm" data-nip><span>NIP</span><input name="nip" value="' + esc(r.nip || '') + '" class="input tabular-nums" inputmode="numeric"></label>' +
      '<div class="grid grid-cols-2 gap-sm"><label class="field field-sm"><span>Berlaku mulai</span><input type="month" name="mulai" value="' + esc(r.mulai || '') + '" class="input"></label><label class="field field-sm"><span>Sampai (kosong = masih)</span><input type="month" name="sampai" value="' + esc(r.sampai || '') + '" class="input"></label></div>' +
      '<div class="flex justify-end gap-sm pt-sm"><button type="button" class="btn-ghost" data-x>Batal</button><button type="submit" class="btn-primary">Simpan</button></div></form>');
    const f = $('form', m), nip = () => { $('[data-nip]', m).hidden = !f.pakai_nip.checked; };
    f.pakai_nip.onchange = nip; nip();
    $('[data-x]', m).onclick = () => m.close();
    f.onsubmit = e => { e.preventDefault(); busy($('button[type=submit]', f), 'Menyimpan…', async () => {
      const row = { id: r.id || '', peran: f.peran.value, dana: f.dana.value, nama: f.nama.value.trim(), pakai_nip: f.pakai_nip.checked ? 'Ya' : 'Tidak', nip: f.nip.value.trim(), mulai: f.mulai.value, sampai: f.sampai.value };
      if (!row.nama) return toast('Nama wajib diisi.', 'error');
      const res = await api('savePejabat', { row }); if (!res.success) return toast(res.message, 'error');
      upsertLocal('pejabat', res.data.row); m.close(); toast(res.message); render();
    }); };
  }

  /* ---------------------------------------------------------- Data Periodik */
  function tPeriodik(body) {
    const dana = pd.dana || AppState.dana, th = pd.tahun || AppState.tahun;
    const colors = ['bg-primary text-on-primary', 'bg-accent-teal text-white', 'bg-dark-navy text-white', 'bg-amber text-on-surface'];
    const verIdx = {};
    Object.keys(JENIS_P).forEach(j => { (B().periodik || []).filter(r => r.jenis === j).sort((a, b) => perNum(a.mulai) - perNum(b.mulai)).forEach((r, i) => { verIdx[r.id] = i; }); });
    const kosong = [];
    const rowsMap = Object.keys(JENIS_P).map(j => {
      const segs = []; let cur = null;
      for (let b = 1; b <= 12; b++) {
        const r = resolveP(j, dana, th, b), id = r ? r.id : '';
        if (!r) kosong.push([j, b]);
        if (cur && cur.id === id) cur.n++; else { cur = { id, r, n: 1, start: b }; segs.push(cur); }
      }
      const cells = segs.map(s => s.r
        ? '<button type="button" data-ed="' + s.r.id + '" style="grid-column:span ' + s.n + '" class="h-8 rounded-md px-sm text-[11px] font-semibold truncate text-left ' + colors[(verIdx[s.r.id] || 0) % colors.length] + ' hover:opacity-90" title="' + esc(s.r.nilai1) + '">v' + ((verIdx[s.r.id] || 0) + 1) + ' · ' + esc(s.r.nilai1) + (s.r.dana === 'SEMUA' ? '' : ' (' + esc(danaOf(s.r.dana).nama) + ')') + '</button>'
        : '<button type="button" data-new="' + j + '" data-m="' + s.start + '" style="grid-column:span ' + s.n + '" class="h-8 rounded-md stripe-empty border border-amber/60 text-on-warning-container text-[11px] font-semibold flex items-center justify-center gap-1">' + ic('alert', 'w-3.5 h-3.5') + 'Kosong</button>').join('');
      return '<div class="grid grid-cols-[150px_1fr] gap-sm items-center"><div class="text-label-sm font-semibold truncate">' + JENIS_P[j].label + '</div><div class="grid grid-cols-12 gap-1">' + cells + '</div></div>';
    }).join('');
    const versions = (B().periodik || []).filter(r => r.dana === dana || r.dana === 'SEMUA').sort((a, b) => Object.keys(JENIS_P).indexOf(a.jenis) - Object.keys(JENIS_P).indexOf(b.jenis) || perNum(a.mulai) - perNum(b.mulai));
    const aktif = r => { const now = new Date(), per = now.getFullYear() * 100 + now.getMonth() + 1; return perNum(r.mulai) <= per && (!r.sampai || perNum(r.sampai) >= per); };
    const byJ = {}; kosong.forEach(([j, b]) => { (byJ[j] = byJ[j] || []).push(BULAN[b - 1]); });

    body.innerHTML = '<div class="flex flex-col gap-md lg:gap-lg">' +
      (kosong.length ? '<div class="alert-warning">' + ic('alert') + '<div>' + Object.keys(byJ).map(j => '<div><b>' + JENIS_P[j].label + '</b> kosong: ' + byJ[j].join(', ') + ' ' + th + '</div>').join('') + '</div></div>' : '<div class="alert-info">' + ic('checkCircle') + '<span>Semua data periodik ' + esc(danaOf(dana).nama) + ' ' + th + ' sudah terisi untuk 12 bulan.</span></div>') +
      '<div class="flex flex-wrap items-center justify-between gap-sm"><div class="flex items-center gap-sm"><select data-pd="dana" class="select h-9">' + danaOpts(dana, false) + '</select><select data-pd="tahun" class="select h-9 tabular-nums">' + [th + 1, th, th - 1, th - 2].map(y => '<option' + (y === th ? ' selected' : '') + '>' + y + '</option>').join('') + '</select></div>' +
        '<button type="button" class="btn-primary btn-sm" data-add>' + ic('plus') + 'Tambah Data</button></div>' +
      '<section class="card p-md lg:p-lg flex flex-col gap-md"><div class="flex flex-wrap items-center justify-between gap-sm"><h2 class="font-headline text-title-md">Peta Masa Berlaku ' + th + '</h2><div class="flex items-center gap-md text-label-sm text-on-surface-muted"><span class="inline-flex items-center gap-xs"><span class="w-3 h-3 rounded-sm bg-primary"></span>Versi 1</span><span class="inline-flex items-center gap-xs"><span class="w-3 h-3 rounded-sm bg-accent-teal"></span>Perubahan</span><span class="inline-flex items-center gap-xs"><span class="w-3 h-3 rounded-sm stripe-empty border border-amber/60"></span>Kosong</span></div></div>' +
        '<div class="scroll-x"><div class="min-w-[760px] flex flex-col gap-sm"><div class="grid grid-cols-[150px_1fr] gap-sm"><div class="text-[11px] uppercase tracking-wider font-semibold text-on-surface-muted">Jenis Data</div><div class="grid grid-cols-12 gap-1">' + BULAN3.map(b => '<div class="text-center text-[11px] font-semibold text-on-surface-muted">' + b + '</div>').join('') + '</div></div>' + rowsMap + '</div></div>' +
        '<p class="text-label-sm text-on-surface-muted">Ketuk balok untuk mengubah, atau ketuk "Kosong" untuk mengisi. Laporan setiap bulan otomatis memakai versi yang berlaku di bulan itu.</p></section>' +
      '<section class="card overflow-hidden"><div class="px-md py-sm border-b border-border font-semibold">Daftar Versi</div><div class="scroll-x"><table class="w-full min-w-[820px]"><thead><tr><th class="th text-left">Jenis Data</th><th class="th text-left">Nilai</th><th class="th text-left">Tanggal / Ket.</th><th class="th text-left">Dana</th><th class="th text-left">Mulai</th><th class="th text-left">Sampai</th><th class="th">Status</th><th class="th text-right">Aksi</th></tr></thead><tbody>' +
        versions.map(r => '<tr class="border-t border-border"><td class="td font-semibold whitespace-nowrap">' + (JENIS_P[r.jenis] || { label: r.jenis }).label + '</td><td class="td max-w-[260px] break-words">' + esc(r.nilai1) + '</td><td class="td">' + (JENIS_P[r.jenis] && JENIS_P[r.jenis].t2 ? fmtTgl(r.nilai2) : esc(r.nilai2)) + '</td><td class="td">' + esc(danaName(r.dana)) + '</td><td class="td whitespace-nowrap">' + fmtYm(r.mulai) + '</td><td class="td whitespace-nowrap">' + (r.sampai ? fmtYm(r.sampai) : '—') + '</td>' +
          '<td class="td text-center">' + (aktif(r) ? '<span class="pill-final">Aktif</span>' : '<span class="pill-belum">' + (perNum(r.mulai) > (new Date().getFullYear() * 100 + new Date().getMonth() + 1) ? 'Akan datang' : 'Berakhir') + '</span>') + '</td>' +
          '<td class="td"><div class="flex justify-end gap-xs"><button type="button" class="icon-btn" title="Buat versi baru" data-ver="' + r.id + '">' + ic('copy') + '</button><button type="button" class="icon-btn" title="Ubah" data-ed="' + r.id + '">' + ic('pencil') + '</button><button type="button" class="icon-btn hover:!text-coral-red" title="Hapus" data-del="' + r.id + '">' + ic('trash') + '</button></div></td></tr>').join('') +
        '</tbody></table></div></section></div>';

    $$('[data-pd]', body).forEach(s => s.onchange = () => { pd[s.dataset.pd] = s.dataset.pd === 'tahun' ? +s.value : s.value; render(); });
    $('[data-add]', body).onclick = () => formPeriodik({ jenis: 'DPA', dana: 'SEMUA', mulai: ymKey(th, 1) });
    $$('[data-new]', body).forEach(b => b.onclick = () => formPeriodik({ jenis: b.dataset.new, dana: 'SEMUA', mulai: ymKey(th, +b.dataset.m) }));
    $$('[data-ed]', body).forEach(b => b.onclick = () => formPeriodik(Object.assign({}, (B().periodik || []).find(x => x.id === b.dataset.ed))));
    $$('[data-ver]', body).forEach(b => b.onclick = () => { const o = (B().periodik || []).find(x => x.id === b.dataset.ver); const now = new Date(); formPeriodik(Object.assign({}, o, { id: '', nilai1: '', nilai2: '', sampai: '', mulai: ymKey(now.getFullYear(), now.getMonth() + 1) }), o); });
    $$('[data-del]', body).forEach(b => b.onclick = () => { const r = (B().periodik || []).find(x => x.id === b.dataset.del);
      confirmBox({ title: 'Hapus versi data?', message: '<b>' + JENIS_P[r.jenis].label + '</b>: ' + esc(r.nilai1) + ' akan dihapus. Bulan yang memakai versi ini akan kosong.', okText: 'Hapus', danger: true,
        onOk: async () => { const res = await api('deletePeriodik', { id: r.id }); if (!res.success) { toast(res.message, 'error'); return false; } removeLocal('periodik', r.id); toast(res.message); render(); } }); });
  }
  function formPeriodik(r, old) {
    const J = () => JENIS_P[$('[name=jenis]', m).value];
    const m = openModal('<form class="p-lg flex flex-col gap-md"><h3 class="text-title-md font-semibold">' + (old ? 'Buat Versi Baru — ' + JENIS_P[old.jenis].label : r.id ? 'Ubah Data Periodik' : 'Tambah Data Periodik') + '</h3>' +
      (old ? '<div class="bg-surface-subtle border border-border rounded-md p-sm text-label-sm">Versi lama: <b>' + esc(old.nilai1) + '</b> (' + fmtYm(old.mulai) + ' – ' + (old.sampai ? fmtYm(old.sampai) : 'sekarang') + ')</div>' : '') +
      '<div class="grid grid-cols-1 sm:grid-cols-2 gap-sm"><label class="field field-sm"><span>Jenis Data</span><select name="jenis" class="input"' + (old ? ' disabled' : '') + '>' + Object.keys(JENIS_P).map(j => '<option value="' + j + '"' + (j === r.jenis ? ' selected' : '') + '>' + JENIS_P[j].label + '</option>').join('') + '</select></label>' +
      '<label class="field field-sm"><span>Berlaku untuk</span><select name="dana" class="input">' + danaOpts(r.dana || 'SEMUA') + '</select></label></div>' +
      '<label class="field field-sm"><span data-l1></span><input name="nilai1" value="' + esc(r.nilai1 || '') + '" class="input" required></label>' +
      '<label class="field field-sm" data-w2><span data-l2></span><input name="nilai2" value="' + esc(r.nilai2 || '') + '" class="input"></label>' +
      '<div class="grid grid-cols-2 gap-sm"><label class="field field-sm"><span>Berlaku mulai</span><input type="month" name="mulai" value="' + esc(r.mulai || '') + '" class="input" required></label><label class="field field-sm"><span>Sampai (kosong = masih)</span><input type="month" name="sampai" value="' + esc(r.sampai || '') + '" class="input"></label></div>' +
      '<p class="text-label-sm text-on-surface-muted" data-hint></p>' +
      '<div class="flex justify-end gap-sm pt-sm"><button type="button" class="btn-ghost" data-x>Batal</button><button type="submit" class="btn-primary">Simpan Versi</button></div></form>', { wide: false });
    const f = $('form', m);
    const sync = () => { const j = J(); $('[data-l1]', m).textContent = j.n1; $('[data-l2]', m).textContent = j.n2 || ''; $('[data-w2]', m).hidden = !j.n2; f.nilai2.type = j.t2 === 'date' ? 'date' : 'text';
      $('[data-hint]', m).textContent = 'Dipakai di: ' + j.dipakai + '.' + (old && f.mulai.value ? ' Versi lama otomatis berakhir ' + fmtYm(prevYm(f.mulai.value)) + '.' : ''); };
    f.jenis.onchange = sync; f.mulai.oninput = sync; sync();
    $('[data-x]', m).onclick = () => m.close();
    f.onsubmit = e => { e.preventDefault(); busy($('button[type=submit]', f), 'Menyimpan…', async () => {
      const row = { id: r.id || '', jenis: f.jenis.value, dana: f.dana.value, nilai1: f.nilai1.value.trim(), nilai2: f.nilai2.value.trim(), mulai: f.mulai.value, sampai: f.sampai.value, catatan: r.catatan || '' };
      if (row.sampai && perNum(row.sampai) < perNum(row.mulai)) return toast('Bulan "sampai" tidak boleh sebelum bulan mulai.', 'error');
      const res = await api('savePeriodik', { row, closeId: old ? old.id : '' }); if (!res.success) return toast(res.message, 'error');
      res.data.rows.forEach(x => upsertLocal('periodik', x)); m.close(); toast(res.message); render();
    }); };
  }
  function prevYm(ym) { const p = ym.split('-'); let y = +p[0], mm = +p[1] - 1; if (mm < 1) { mm = 12; y--; } return ymKey(y, mm); }

  /* ---------------------------------------------------------- Format Nomor */
  function tFormat(body) {
    const fl = B().format || [], now = new Date(), th = AppState.tahun, bl = now.getMonth() + 1;
    const scopes = ['SEMUA'].concat(danaAktif().map(d => d.kode));
    const get = (dana, dok) => (fl.find(x => x.dana === dana && x.dokumen === dok) || {}).pola || '';
    body.innerHTML = '<div class="card p-md lg:p-lg max-w-4xl flex flex-col gap-md"><h2 class="card-h">Format Nomor Surat</h2>' +
      '<p class="text-label-sm text-on-surface-muted">Kode otomatis: <code>{no2}</code> nomor bulan 2 digit (11) · <code>{no}</code> nomor bulan (11) · <code>{romawi}</code> bulan Romawi (XI) · <code>{tahun}</code> · <code>{label}</code> label dana (BOSP REGULER). Pola per dana mengalahkan pola "Semua Dana"; kosongkan untuk memakai pola "Semua Dana".</p>' +
      scopes.map(s => '<div class="border border-border rounded-md p-md flex flex-col gap-sm"><div class="font-semibold">' + esc(danaName(s)) + '</div>' + ['SP2B', 'SPTJM'].map(dok => '<label class="field field-sm"><span>' + dok + '</span><input data-s="' + s + '" data-d="' + dok + '" value="' + esc(get(s, dok)) + '" class="input font-mono text-body-sm" placeholder="' + (s === 'SEMUA' ? '{no2}/' + dok + '-{label}/{romawi}/{tahun}' : 'kosong = ikut Semua Dana') + '"><span class="text-label-sm text-on-surface-muted" data-pv="' + s + dok + '"></span></label>').join('') + '</div>').join('') +
      '<div class="flex justify-end"><button type="button" class="btn-primary" data-save>Simpan Format</button></div></div>';
    const pv = () => $$('[data-s]', body).forEach(i => {
      const pola = i.value || (i.dataset.s !== 'SEMUA' ? ($('[data-s="SEMUA"][data-d="' + i.dataset.d + '"]', body) || {}).value : '') || '';
      const d = i.dataset.s === 'SEMUA' ? danaOf(AppState.dana) : danaOf(i.dataset.s);
      $('[data-pv="' + i.dataset.s + i.dataset.d + '"]', body).textContent = 'Contoh ' + BULAN[bl - 1] + ' ' + th + ': ' + pola.replace(/\{no2\}/g, pad2(bl)).replace(/\{no\}/g, bl).replace(/\{romawi\}/g, ROMAWI[bl - 1]).replace(/\{tahun\}/g, th).replace(/\{label\}/g, d.label);
    });
    $$('[data-s]', body).forEach(i => i.addEventListener('input', pv)); pv();
    $('[data-save]', body).onclick = e => busy(e.currentTarget, 'Menyimpan…', async () => {
      const list = $$('[data-s]', body).filter(i => i.value.trim()).map(i => ({ dana: i.dataset.s, dokumen: i.dataset.d, pola: i.value.trim() }));
      const res = await api('saveFormat', { list }); if (!res.success) return toast(res.message, 'error');
      B().format = res.data.list; persistBoot(); toast(res.message);
    });
  }

  /* ---------------------------------------------------------- Hari Libur */
  function tLibur(body) {
    let list = (B().libur || []).slice().sort((a, b) => a.tanggal.localeCompare(b.tanggal));
    const draw = () => {
      body.innerHTML = '<div class="card max-w-3xl overflow-hidden"><div class="p-md border-b border-border"><h2 class="font-headline text-title-md">Hari Libur Nasional &amp; Cuti Bersama</h2><p class="text-label-sm text-on-surface-muted mt-xs">Bila hari kerja terakhir bulan jatuh pada tanggal ini, tanggal tanda tangan mundur ke hari kerja sebelumnya.</p></div>' +
        '<div class="p-md flex flex-wrap items-end gap-sm border-b border-border"><label class="field field-sm"><span>Tanggal</span><input type="date" id="lb-t" class="input h-9"></label><label class="field field-sm flex-1 min-w-[180px]"><span>Keterangan</span><input id="lb-k" class="input h-9" placeholder="mis. Hari Raya Natal"></label><button type="button" class="btn-outline btn-sm" data-add>' + ic('plus') + 'Tambah</button></div>' +
        '<ul class="divide-y divide-border">' + (list.length ? list.map((l, i) => '<li class="px-md py-sm flex items-center justify-between gap-sm"><div><div class="font-semibold text-body-sm">' + HARI[parseYmd(l.tanggal).getDay()] + ', ' + fmtTgl(l.tanggal) + '</div><div class="text-label-sm text-on-surface-muted">' + esc(l.keterangan) + '</div></div><button type="button" class="icon-btn hover:!text-coral-red" data-rm="' + i + '">' + ic('trash') + '</button></li>').join('') : '<li class="p-md text-center text-on-surface-muted text-body-sm">Belum ada hari libur.</li>') + '</ul>' +
        '<div class="p-md border-t border-border flex justify-end"><button type="button" class="btn-primary" data-save>Simpan Hari Libur</button></div></div>';
      $('[data-add]', body).onclick = () => { const t = $('#lb-t', body).value; if (!t) return toast('Pilih tanggal.', 'warning'); list.push({ tanggal: t, keterangan: $('#lb-k', body).value.trim() }); list.sort((a, b) => a.tanggal.localeCompare(b.tanggal)); draw(); };
      $$('[data-rm]', body).forEach(b => b.onclick = () => { list.splice(+b.dataset.rm, 1); draw(); });
      $('[data-save]', body).onclick = e => busy(e.currentTarget, 'Menyimpan…', async () => {
        const res = await api('saveLibur', { list }); if (!res.success) return toast(res.message, 'error');
        B().libur = res.data.list; persistBoot(); toast(res.message);
      });
    };
    draw();
  }

  /* ---------------------------------------------------------- Keamanan */
  function tKeamanan(body) {
    body.innerHTML = '<div class="grid grid-cols-1 lg:grid-cols-2 gap-md lg:gap-lg max-w-5xl">' +
      '<form id="f-user" class="card p-md lg:p-lg flex flex-col gap-md"><h2 class="card-h">Ganti Nama Pengguna</h2><p class="text-body-sm text-on-surface-muted">Saat ini: <b>' + esc((AppState.user || {}).username || '') + '</b></p>' +
        '<label class="field field-sm"><span>Nama pengguna baru</span><input name="username" class="input" autocomplete="username" autocapitalize="none" required></label><label class="field field-sm"><span>Kata sandi saat ini</span><input type="password" name="password" class="input" autocomplete="current-password" required></label>' +
        '<div class="flex justify-end"><button class="btn-primary" type="submit">Simpan</button></div></form>' +
      '<form id="f-pass" class="card p-md lg:p-lg flex flex-col gap-md"><h2 class="card-h">Ganti Kata Sandi</h2>' +
        '<label class="field field-sm"><span>Kata sandi saat ini</span><input type="password" name="old" class="input" autocomplete="current-password" required></label><label class="field field-sm"><span>Kata sandi baru (min. 8 karakter)</span><input type="password" name="pw" minlength="8" class="input" autocomplete="new-password" required></label><label class="field field-sm"><span>Ulangi kata sandi baru</span><input type="password" name="pw2" class="input" autocomplete="new-password" required></label>' +
        '<div class="flex justify-end"><button class="btn-primary" type="submit">Simpan</button></div></form>' +
      '<div class="card p-md lg:p-lg flex flex-col gap-md lg:col-span-2"><h2 class="card-h">Sesi</h2><p class="text-body-sm text-on-surface-muted">Keluarkan akun dari semua perangkat (HP, laptop) yang pernah login. Anda perlu masuk kembali di perangkat ini.</p><div class="flex flex-wrap gap-sm"><button type="button" class="btn-danger" data-all>' + ic('logout') + 'Keluar dari semua perangkat</button><button type="button" class="btn-outline" data-me>Keluar dari perangkat ini</button></div></div></div>';
    const fu = $('#f-user', body), fp = $('#f-pass', body);
    fu.onsubmit = e => { e.preventDefault(); busy($('button[type=submit]', fu), 'Menyimpan…', async () => {
      const res = await api('changeUsername', { username: fu.username.value, password: fu.password.value }); if (!res.success) return toast(res.message, 'error');
      AppState.user = res.data.user; AppState.token = res.data.token; Store.set('user', AppState.user); Store.set('token', AppState.token); $('#user-name').textContent = AppState.user.username; toast(res.message); render();
    }); };
    fp.onsubmit = e => { e.preventDefault(); if (fp.pw.value !== fp.pw2.value) return toast('Ulangan kata sandi tidak sama.', 'error'); busy($('button[type=submit]', fp), 'Menyimpan…', async () => {
      const res = await api('changePassword', { old: fp.old.value, password: fp.pw.value }); if (!res.success) return toast(res.message, 'error');
      fp.reset(); toast(res.message);
    }); };
    $('[data-all]', body).onclick = () => confirmBox({ title: 'Keluar dari semua perangkat?', message: 'Semua sesi akan berakhir, termasuk perangkat ini.', okText: 'Keluarkan semua', danger: true,
      onOk: async () => { const res = await api('logoutAll', {}); if (!res.success) { toast(res.message, 'error'); return false; } toast(res.message); setTimeout(logout, 300); } });
    $('[data-me]', body).onclick = logout;
  }

  return { title: 'Pengaturan', filters: false, show(node, p) { el = node; tab = TABS.find(t => t[0] === p[0]) ? p[0] : (tab || 'profil'); render(); } };
})();
registerPage('pengaturan', SetPage);
