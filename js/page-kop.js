/* ============================================================================
   Editor Kop Surat — font, ukuran, tebal/miring/garis bawah, rata, logo, garis
   ========================================================================== */
const FONTS = ['Arial', 'Calibri', 'Cambria', 'Times New Roman', 'Bookman Old Style', 'Tahoma', 'Verdana', 'Georgia', 'Century Gothic', 'Arial Narrow'];
const KOP_DEFAULT = (() => {
  const L = (teks, ukuran, tebal, miring, font) => ({ teks, font: font || 'Calibri', ukuran, tebal: !!tebal, miring: !!miring, garis_bawah: false, rata: 'center', warna: '#000000', spasi: 0 });
  return {
    sekolah: { tipe: 'sekolah', lebar_logo: 25, garis: 'ganda', tebal_garis: 2.5, bingkai: 'Tidak', baris: [L('PEMERINTAH KABUPATEN KUTAI TIMUR', 16, 1), L('DINAS PENDIDIKAN DAN KEBUDAYAAN', 14, 1), L('{nama_sekolah}', 16, 1), L('NPSN {npsn}', 11, 1), L('{alamat}', 11, 1, 1)] },
    dinas: { tipe: 'dinas', lebar_logo: 18, garis: 'tidak', tebal_garis: 1, bingkai: 'Ya', baris: [L('DINAS PENDIDIKAN DAN KEBUDAYAAN KABUPATEN KUTAI TIMUR', 12, 0, 0, 'Arial'), L('SURAT PERMINTAAN PENGESAHAN BELANJA (SP2B)', 12, 0, 0, 'Arial'), L('NOMOR : {nomor_sp2b}', 10, 0, 0, 'Arial')] }
  };
})();

const KopPage = (() => {
  let el, K = null, sel = 0, dirty = false;

  function load(id) {
    const k = (B().kop || []).find(x => x.id === id) || (B().kop || [])[0];
    if (!k) { K = Object.assign({ id: '', nama: 'Kop Baru', logo_kiri: '', logo_kanan: '' }, JSON.parse(JSON.stringify(KOP_DEFAULT.sekolah))); return; }
    let baris = []; try { baris = JSON.parse(k.baris_json || '[]'); } catch (e) {}
    K = Object.assign({}, k, { baris }); sel = Math.min(sel, Math.max(0, baris.length - 1)); dirty = false;
  }
  function sampleCtx() {
    const t = trxList(AppState.dana, AppState.tahun).sort((a, b) => b.bulan - a.bulan)[0];
    const th = t ? +t.tahun : AppState.tahun, bl = t ? +t.bulan : new Date().getMonth() + 1;
    return { sekolah: profil('nama_sekolah'), npsn: profil('npsn'), alamat: profil('alamat'), nomorSP2B: nomorSurat(AppState.dana, 'SP2B', th, bl), nomorSPTJM: nomorSurat(AppState.dana, 'SPTJM', th, bl), dana: danaOf(AppState.dana), th };
  }
  function preview() {
    const c = sampleCtx(), kop = kopHtml(K, c);
    const body = K.tipe === 'dinas' || K.bingkai === 'Ya'
      ? '<table class="sp2b"><tr><td class="kopcell">' + kop + '</td></tr><tr><td>Kepala ' + esc(c.sekolah) + ' memohon kepada</td></tr><tr><td style="height:30mm;color:#9CA3AF">…</td></tr></table>'
      : kop + '<div class="c mt12" style="color:#6B7280"><div class="b u">SURAT PERNYATAAN TANGGUNG JAWAB MUTLAK</div><div>NOMOR : ' + esc(c.nomorSPTJM) + '</div></div><div style="margin-top:12pt;display:flex;flex-direction:column;gap:8px">' + [75, 100, 85, 66, 100, 92].map(w => '<div style="height:9px;background:#E2E8F0;border-radius:4px;width:' + w + '%"></div>').join('') + '</div>';
    const p = $('#kop-prev', el); if (!p) return;
    p.innerHTML = '<div class="doc" style="min-height:auto;padding-bottom:20mm">' + body + '</div>';
    const ln = $('[data-line="' + sel + '"]', p); if (ln) ln.classList.add('kop-sel');
    $$('[data-line]', p).forEach(d => d.style.cursor = 'pointer');
    p.onclick = e => { const d = e.target.closest('[data-line]'); if (d) { sel = +d.dataset.line; render(); } };
    fitPreview();
  }
  function fitPreview() { const p = $('#kop-prev', el), area = $('#kop-area', el); if (!p || !area) return; const cs = getComputedStyle(area); const avail = area.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); p.style.zoom = Math.min(1, Math.max(0.3, avail / 794)); }

  function lineCard(l, i) {
    if (i !== sel) return '<div class="border border-border rounded px-sm py-xs flex items-center justify-between gap-xs bg-surface-subtle/50"><button type="button" data-sel="' + i + '" class="flex items-center gap-xs min-w-0 flex-1 text-left">' + ic('grip', 'w-4 h-4 text-on-surface-muted') + '<span class="text-body-sm font-medium truncate">' + esc(l.teks || '(kosong)') + '</span></button>' + rowBtns(i) + '</div>';
    const tg = (k, label, cls) => '<button type="button" data-tog="' + k + '" aria-pressed="' + !!l[k] + '" class="w-8 h-8 text-label-sm ' + cls + ' ' + (l[k] ? 'bg-primary text-on-primary' : 'bg-surface hover:bg-surface-subtle') + '">' + label + '</button>';
    const al = (v, icn) => '<button type="button" data-align="' + v + '" class="w-8 h-8 flex items-center justify-center ' + ((l.rata || 'center') === v ? 'bg-primary/10 text-primary' : 'bg-surface text-on-surface-muted hover:bg-surface-subtle') + '">' + ic(icn, 'w-3.5 h-3.5', 2) + '</button>';
    return '<div class="border-2 border-primary rounded-md p-sm bg-surface flex flex-col gap-sm"><div class="flex items-center justify-between gap-xs"><span class="text-label-sm font-semibold text-primary">Baris ' + (i + 1) + '</span>' + rowBtns(i) + '</div>' +
      '<input type="text" data-lf="teks" value="' + esc(l.teks) + '" class="input h-9 text-body-sm font-semibold" placeholder="Teks baris">' +
      '<div class="text-[11px] text-on-surface-muted">Kode otomatis: {nama_sekolah} {npsn} {alamat} {nomor_sp2b} {nomor_sptjm} {tahun}</div>' +
      '<div class="grid grid-cols-12 gap-xs items-center"><select data-lf="font" class="col-span-7 select h-9">' + FONTS.map(f => '<option' + (f === l.font ? ' selected' : '') + ' style="font-family:' + f + '">' + f + '</option>').join('') + '</select>' +
      '<div class="col-span-5 h-9 rounded border border-border bg-surface flex items-center justify-between px-xs text-label-sm"><button type="button" data-size="-1" class="px-1.5 text-on-surface-muted hover:text-on-surface" aria-label="Kecilkan">−</button><span class="font-semibold tabular-nums">' + num(l.ukuran) + ' pt</span><button type="button" data-size="1" class="px-1.5 text-on-surface-muted hover:text-on-surface" aria-label="Besarkan">+</button></div></div>' +
      '<div class="flex items-center justify-between gap-xs flex-wrap"><div class="inline-flex rounded border border-border overflow-hidden">' + tg('tebal', 'B', 'font-bold') + tg('miring', 'I', 'italic') + tg('garis_bawah', 'U', 'underline') + '</div>' +
      '<div class="inline-flex rounded border border-border overflow-hidden">' + al('left', 'alignL') + al('center', 'alignC') + al('right', 'alignR') + '</div>' +
      '<label class="flex items-center gap-xs text-[11px] text-on-surface-muted"><input type="color" data-lf="warna" value="' + esc(l.warna || '#000000') + '" class="w-7 h-7 rounded border border-border p-0">Warna</label>' +
      '<label class="flex items-center gap-xs text-[11px] text-on-surface-muted">Spasi<input type="number" min="0" max="30" data-lf="spasi" value="' + num(l.spasi) + '" class="w-14 h-8 rounded border border-border text-right px-xs">px</label></div></div>';
  }
  const rowBtns = i => '<div class="flex items-center shrink-0 text-on-surface-muted"><button type="button" data-mv="-1" data-i="' + i + '" class="p-1 hover:text-on-surface" aria-label="Naik">' + ic('up') + '</button><button type="button" data-mv="1" data-i="' + i + '" class="p-1 hover:text-on-surface" aria-label="Turun">' + ic('down') + '</button><button type="button" data-rm="' + i + '" class="p-1 hover:text-coral-red" aria-label="Hapus">' + ic('x') + '</button></div>';

  function logoSlot(side, label) {
    const id = K['logo_' + side], src = id && (B().logos || {})[id];
    return src ? '<div class="border border-border rounded-md p-sm bg-surface-subtle flex flex-col gap-xs"><span class="text-label-sm font-semibold">' + label + '</span><div class="flex items-center gap-sm"><img src="' + src + '" alt="" class="w-11 h-11 object-contain bg-surface border border-border rounded"><div class="flex flex-col gap-0.5"><label class="text-label-sm font-semibold text-primary hover:underline cursor-pointer">Ganti<input type="file" accept="image/*" data-logo="' + side + '" class="sr-only"></label><button type="button" data-unlogo="' + side + '" class="text-left text-label-sm text-on-error-container hover:underline">Hapus</button></div></div></div>'
      : '<label class="border-2 border-dashed border-border hover:border-primary rounded-md p-sm flex flex-col items-center justify-center text-center gap-xs cursor-pointer min-h-[76px]"><span class="text-label-sm font-semibold text-on-surface-muted">' + label + '</span><span class="text-label-sm text-primary font-medium" data-logo-st="' + side + '">+ Unggah Logo</span><input type="file" accept="image/*" data-logo="' + side + '" class="sr-only"></label>';
  }

  function render() {
    const kops = B().kop || [];
    const l = K.baris[sel] || null;
    el.innerHTML = '<div class="flex flex-col min-h-[calc(100vh-64px)]">' +
      '<nav class="px-md lg:px-lg flex items-center gap-lg border-b border-border bg-surface scroll-x">' + kops.map(k => '<button type="button" data-kop="' + k.id + '" class="tab ' + (k.id === K.id ? 'on' : '') + '">' + esc(k.nama) + '</button>').join('') +
        '<button type="button" data-kop="__new" class="tab text-primary font-semibold ' + (!K.id ? 'on' : '') + '">+ Varian Baru</button></nav>' +
      '<div class="flex-1 flex flex-col lg:flex-row lg:items-stretch">' +
      '<aside class="lg:w-[420px] shrink-0 bg-background lg:border-r border-border p-md flex flex-col gap-md">' +
        '<section class="card p-md flex flex-col gap-sm"><h2 class="card-h">Varian</h2><label class="field field-sm"><span>Nama varian</span><input type="text" data-k="nama" value="' + esc(K.nama) + '" class="input h-9"></label>' +
          '<div class="grid grid-cols-2 gap-sm"><label class="field field-sm"><span>Tipe</span><select data-k="tipe" class="select h-9"><option value="sekolah"' + (K.tipe !== 'dinas' ? ' selected' : '') + '>Kop Sekolah</option><option value="dinas"' + (K.tipe === 'dinas' ? ' selected' : '') + '>Kop Dinas (berbingkai)</option></select></label>' +
          '<div class="field field-sm"><span>Dipakai untuk</span><div class="text-body-sm pt-1">' + (profil('kop_sptjm') === K.id ? '<span class="pill-final mr-1">SPTJM</span>' : '') + (profil('kop_sp2b') === K.id ? '<span class="pill-final">SP2B</span>' : '') + (profil('kop_sptjm') !== K.id && profil('kop_sp2b') !== K.id ? '<span class="text-on-surface-muted">—</span>' : '') + '</div></div></div>' +
          (K.id ? '<div class="flex flex-wrap gap-sm pt-xs"><button type="button" class="btn-outline btn-sm" data-use="kop_sptjm">Pakai untuk SPTJM</button><button type="button" class="btn-outline btn-sm" data-use="kop_sp2b">Pakai untuk SP2B</button></div>' : '') + '</section>' +
        '<section class="card p-md flex flex-col gap-sm"><h2 class="card-h">Logo</h2><div class="grid grid-cols-2 gap-sm">' + logoSlot('kiri', 'Logo Kiri') + logoSlot('kanan', 'Logo Kanan') + '</div>' +
          '<label class="flex flex-col gap-xs pt-xs"><div class="flex items-center justify-between text-label-sm"><span class="text-on-surface-muted">Lebar logo</span><span class="font-semibold tabular-nums" id="lw">' + num(K.lebar_logo) + ' mm</span></div><input type="range" min="10" max="40" value="' + num(K.lebar_logo) + '" data-k="lebar_logo" class="w-full accent-primary"></label></section>' +
        '<section class="card p-md flex flex-col gap-sm"><div class="flex items-center justify-between pb-xs border-b border-border"><h2 class="font-headline text-title-md">Baris Teks</h2><span class="text-label-sm text-on-surface-muted">' + K.baris.length + ' baris</span></div>' +
          '<div class="flex flex-col gap-xs">' + K.baris.map(lineCard).join('') + '</div><button type="button" data-act="add" class="w-full h-9 rounded-md border border-dashed border-border hover:border-primary text-primary text-label-sm font-semibold">+ Tambah Baris</button></section>' +
        '<section class="card p-md flex flex-col gap-sm"><h2 class="card-h">Garis Pemisah</h2><div class="grid grid-cols-3 gap-1 p-0.5 rounded-md border border-border bg-background text-label-sm">' +
          ['tidak', 'tunggal', 'ganda'].map(g => '<button type="button" data-garis="' + g + '" class="py-1 rounded ' + (K.garis === g ? 'bg-surface text-primary font-semibold shadow-sm' : 'text-on-surface-muted') + '">' + kapital(g) + '</button>').join('') + '</div>' +
          '<label class="flex flex-col gap-xs"><div class="flex items-center justify-between text-label-sm"><span class="text-on-surface-muted">Ketebalan garis</span><span class="font-semibold tabular-nums" id="tg">' + num(K.tebal_garis) + ' pt</span></div><input type="range" min="0.5" max="5" step="0.5" value="' + num(K.tebal_garis) + '" data-k="tebal_garis" class="w-full accent-primary"></label></section>' +
      '</aside>' +
      '<main id="kop-area" class="flex-1 min-w-0 bg-preview-canvas p-md lg:p-xl"><div class="paper-shadow bg-white mx-auto" style="width:max-content"><div id="kop-prev"></div></div><p class="text-center text-label-sm text-on-surface-muted mt-md">Ketuk baris pada pratinjau untuk mengeditnya.</p></main></div>' +
      '<div class="sticky-bar"><button type="button" class="btn-ghost mr-auto" data-act="reset">Reset ke Default</button>' + (K.id && profil('kop_sptjm') !== K.id && profil('kop_sp2b') !== K.id ? '<button type="button" class="btn-ghost text-on-error-container" data-act="del">Hapus Varian</button>' : '') +
        '<button type="button" class="btn-outline" data-act="preview">Pratinjau Dokumen</button><button type="button" class="btn-primary px-lg" data-act="save">Simpan Kop</button></div></div>';
    preview(); bind();
  }

  function bind() {
    const ch = () => { dirty = true; preview(); };
    $$('[data-kop]', el).forEach(b => b.onclick = async () => {
      if (dirty && !(await confirmBox({ title: 'Perubahan belum disimpan', message: 'Tinggalkan perubahan pada kop ini?', okText: 'Tinggalkan', danger: true }))) return;
      if (b.dataset.kop === '__new') { K = Object.assign({ id: '', nama: 'Kop Baru', logo_kiri: '', logo_kanan: '' }, JSON.parse(JSON.stringify(KOP_DEFAULT.sekolah))); sel = 0; dirty = true; } else { load(b.dataset.kop); sel = 0; }
      render();
    });
    $$('[data-k]', el).forEach(i => i.addEventListener('input', () => {
      const k = i.dataset.k; K[k] = i.type === 'range' ? +i.value : i.value;
      if (k === 'lebar_logo') $('#lw', el).textContent = i.value + ' mm';
      if (k === 'tebal_garis') $('#tg', el).textContent = i.value + ' pt';
      if (k === 'tipe') K.bingkai = i.value === 'dinas' ? 'Ya' : 'Tidak';
      ch();
    }));
    $$('[data-sel]', el).forEach(b => b.onclick = () => { sel = +b.dataset.sel; render(); });
    $$('[data-mv]', el).forEach(b => b.onclick = () => { const i = +b.dataset.i, j = i + +b.dataset.mv; if (j < 0 || j >= K.baris.length) return; [K.baris[i], K.baris[j]] = [K.baris[j], K.baris[i]]; sel = j; dirty = true; render(); });
    $$('[data-rm]', el).forEach(b => b.onclick = () => { K.baris.splice(+b.dataset.rm, 1); sel = Math.max(0, sel - 1); dirty = true; render(); });
    const l = K.baris[sel];
    if (l) {
      $$('[data-lf]', el).forEach(i => i.addEventListener('input', () => { const f = i.dataset.lf; l[f] = f === 'spasi' ? num(i.value) : i.value; ch(); }));
      $$('[data-tog]', el).forEach(b => b.onclick = () => { l[b.dataset.tog] = !l[b.dataset.tog]; dirty = true; render(); });
      $$('[data-align]', el).forEach(b => b.onclick = () => { l.rata = b.dataset.align; dirty = true; render(); });
      $$('[data-size]', el).forEach(b => b.onclick = () => { l.ukuran = Math.max(6, Math.min(36, num(l.ukuran) + +b.dataset.size)); dirty = true; render(); });
    }
    $('[data-act="add"]', el).onclick = () => { K.baris.push({ teks: 'Teks baru', font: (l && l.font) || 'Arial', ukuran: 11, tebal: false, miring: false, garis_bawah: false, rata: 'center', warna: '#000000', spasi: 0 }); sel = K.baris.length - 1; dirty = true; render(); };
    $$('[data-garis]', el).forEach(b => b.onclick = () => { K.garis = b.dataset.garis; dirty = true; render(); });
    $$('[data-logo]', el).forEach(i => i.onchange = () => i.files[0] && uploadLogo(i.dataset.logo, i.files[0]));
    $$('[data-unlogo]', el).forEach(b => b.onclick = () => { K['logo_' + b.dataset.unlogo] = ''; dirty = true; render(); });
    $$('[data-use]', el).forEach(b => b.onclick = e => busy(e.currentTarget, 'Menyimpan…', async () => {
      if (dirty) { toast('Simpan kop terlebih dahulu.', 'warning'); return; }
      const res = await api('saveProfil', { data: { [b.dataset.use]: K.id } });
      if (!res.success) return toast(res.message, 'error');
      B().profil[b.dataset.use] = K.id; persistBoot(); toast('Kop dipakai untuk ' + (b.dataset.use === 'kop_sptjm' ? 'SPTJM' : 'SP2B') + '.'); render();
    }));
    $('[data-act="reset"]', el).onclick = () => { const d = JSON.parse(JSON.stringify(KOP_DEFAULT[K.tipe === 'dinas' ? 'dinas' : 'sekolah'])); Object.assign(K, d); sel = 0; dirty = true; render(); toast('Kop dikembalikan ke bawaan. Tekan Simpan Kop untuk menyimpan.', 'info'); };
    $('[data-act="preview"]', el).onclick = () => go('#/cetak');
    $('[data-act="save"]', el).onclick = e => busy(e.currentTarget, 'Menyimpan…', save);
    const del = $('[data-act="del"]', el);
    if (del) del.onclick = () => confirmBox({ title: 'Hapus varian kop?', message: 'Varian <b>' + esc(K.nama) + '</b> akan dihapus.', okText: 'Hapus', danger: true,
      onOk: async () => { const res = await api('deleteKop', { id: K.id }); if (!res.success) { toast(res.message, 'error'); return false; } removeLocal('kop', K.id); load(profil('kop_sptjm')); render(); toast('Varian dihapus.'); } });
  }

  async function uploadLogo(side, file) {
    const st = $('[data-logo-st="' + side + '"]', el); if (st) st.innerHTML = '<span class="inline-flex items-center gap-xs">' + SPIN + 'Mengunggah…</span>';
    $$('[data-logo]', el).forEach(i => i.disabled = true);
    try {
      const dataUrl = await compressImage(file, 600, 0.92, 'image/png');
      const res = await api('uploadLogo', { name: file.name.replace(/\.\w+$/, '') + '.png', dataUrl });
      if (!res.success) throw new Error(res.message);
      B().logos[res.data.id] = dataUrl; persistBoot();
      K['logo_' + side] = res.data.id; dirty = true; render();
      toast('Logo diunggah. Tekan Simpan Kop untuk menyimpan.', 'info');
    } catch (err) { toast('Gagal mengunggah logo: ' + err.message, 'error'); render(); }
  }

  async function save() {
    if (!K.nama.trim()) { toast('Nama varian wajib diisi.', 'error'); return; }
    const row = { id: K.id, nama: K.nama, tipe: K.tipe || 'sekolah', logo_kiri: K.logo_kiri || '', logo_kanan: K.logo_kanan || '', lebar_logo: num(K.lebar_logo), garis: K.garis, tebal_garis: num(K.tebal_garis), bingkai: K.bingkai || 'Tidak', baris_json: JSON.stringify(K.baris) };
    const res = await api('saveKop', { row });
    if (!res.success) { toast(res.message, 'error'); return; }
    upsertLocal('kop', res.data.row);
    load(res.data.row.id); toast('Kop surat tersimpan.'); render();
  }

  return { title: 'Editor Kop Surat', filters: false, show(node) { el = node; if (!K || (K.id && !(B().kop || []).find(x => x.id === K.id))) load(profil('kop_sptjm', 'KOP_SEK')); render(); } };
})();
registerPage('kop', KopPage);
