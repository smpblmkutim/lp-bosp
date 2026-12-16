/* ============================================================================
   core.js — state, cache perangkat, api() tahan jaringan, router SPA, UI helper
   Pola gas-instant-ux-pro: SWR + freshness TTL, timeout+retry, reqId idempoten,
   login mengembalikan bootstrap, tombol simpan terkunci selama proses.
   ========================================================================== */
const GAS_URL = (window.APP_CONFIG || {}).GAS_URL || '';
const LS_PREFIX = 'lpbosp:v1:';
const FRESH_MS = 60000;

const AppState = { token: '', user: null, boot: null, dana: 'REG', tahun: new Date().getFullYear(), page: '' };

/* ---------------------------------------------------------------- penyimpanan perangkat */
const Store = {
  get(k, d) { try { const v = localStorage.getItem(LS_PREFIX + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(LS_PREFIX + k, JSON.stringify(v)); } catch (e) { /* tetap jalan tanpa cache */ } },
  del(k) { try { localStorage.removeItem(LS_PREFIX + k); } catch (e) {} }
};
function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h + ':' + s.length; }

/* ---------------------------------------------------------------- pengukur */
const Perf = {
  rows: [],
  add(action, total, server) { this.rows.push({ action, total, server: server ?? null, net: server != null ? total - server : null }); if (this.rows.length > 100) this.rows.shift(); },
  table() { console.table(this.rows.slice(-30)); }
};

/* ---------------------------------------------------------------- API */
const READ_ACTIONS = /^(boot|ocr|login)$/;
async function apiOnce(action, data, timeout, reqId) {
  if (!GAS_URL || GAS_URL.indexOf('XXXX') > -1) return { success: false, message: 'URL server belum diisi di js/config.js.' };
  const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), timeout), t0 = performance.now();
  try {
    const res = await fetch(GAS_URL, {
      method: 'POST', redirect: 'follow', cache: 'no-store', signal: ctrl.signal,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },              // tanpa CORS preflight
      body: JSON.stringify({ action, token: AppState.token || '', reqId, data: data || {} })
    });
    const text = await res.text();
    try { const j = JSON.parse(text); Perf.add(action, Math.round(performance.now() - t0), j.ms); return j; }
    catch (e) { return { success: false, network: true, retryable: res.status >= 500 || res.status === 429, message: 'Server membalas HTTP ' + res.status + ' (bukan JSON).' }; }
  } catch (err) {
    return { success: false, network: true, retryable: true, message: err.name === 'AbortError' ? 'Server terlalu lama merespons.' : 'Koneksi terputus. Periksa internet Anda.' };
  } finally { clearTimeout(timer); }
}
async function api(action, data, opt = {}) {
  const isRead = READ_ACTIONS.test(action);
  const reqId = isRead ? '' : (opt.reqId || (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random()));
  const tries = isRead ? 3 : 2;                     // tulis aman diulang karena reqId sama (idempoten di server)
  let res;
  for (let i = 0; i < tries; i++) {
    if (i) { await new Promise(r => setTimeout(r, 1200 * i)); if (navigator.onLine === false) await waitOnline(15000); }
    res = await apiOnce(action, data, isRead ? (i ? 40000 : 25000) : 90000, reqId);
    if (res.success || !(res.retryable || (res.data && res.data.retryable))) break;
  }
  if (!res.success && res.data && res.data.code === 'AUTH' && action !== 'login') onSessionExpired();
  return res;
}
function waitOnline(ms) { return new Promise(r => { if (navigator.onLine !== false) return r(); const t = setTimeout(done, ms); function done() { clearTimeout(t); removeEventListener('online', done); r(); } addEventListener('online', done); }); }
let lastWarm = 0;
function warmUpServer() { if (!GAS_URL || Date.now() - lastWarm < 120000) return; lastWarm = Date.now(); fetch(GAS_URL + '?ping=' + Date.now(), { mode: 'no-cors', cache: 'no-store' }).catch(() => {}); }

/* ---------------------------------------------------------------- data lokal */
function persistBoot() { Store.set('boot', { t: Date.now(), h: hashStr(JSON.stringify(AppState.boot)), data: AppState.boot }); }
function setBoot(boot) { AppState.boot = boot; normalizeBoot(); persistBoot(); }
function normalizeBoot() {
  const b = AppState.boot; if (!b) return;
  ['dana', 'pejabat', 'periodik', 'format', 'kop', 'libur', 'trx'].forEach(k => { if (!Array.isArray(b[k])) b[k] = []; });
  b.profil = b.profil || {}; b.logos = b.logos || {};
  b.trx.forEach(t => { if (typeof t.pecahan === 'string') t.pecahan = pecahanOf(t); });
}
function upsertLocal(coll, row, key = 'id') {
  const arr = AppState.boot[coll]; const i = arr.findIndex(x => x[key] === row[key]);
  if (coll === 'trx' && typeof row.pecahan === 'string') row.pecahan = pecahanOf(row);
  if (i > -1) arr[i] = row; else arr.push(row);
  persistBoot();
}
function removeLocal(coll, id, key = 'id') { AppState.boot[coll] = AppState.boot[coll].filter(x => x[key] !== id); persistBoot(); }

/** Segarkan bootstrap di latar (SWR). Render ulang hanya bila data berubah. */
async function refreshBoot(force) {
  const c = Store.get('boot', null);
  if (!force && c && Date.now() - c.t < FRESH_MS) return;
  const res = await api('boot', {});
  if (!res.success) return;
  if (res.data.user) { AppState.user = res.data.user; Store.set('user', AppState.user); }
  const h = hashStr(JSON.stringify(res.data.boot));
  if (!c || c.h !== h) { setBoot(res.data.boot); fillDanaSelect(); rerender(); }
  else Store.set('boot', Object.assign(c, { t: Date.now() }));
}

/* ---------------------------------------------------------------- ikon (subset, inline SVG) */
const ICONS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
  printer: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  wallet: '<path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/>',
  arrowIn: '<line x1="17" y1="7" x2="7" y2="17"/><polyline points="17 17 7 17 7 7"/>',
  receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 17.5v-11"/>',
  calCheck: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="m9 16 2 2 4-4"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  arrowRight: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  checkCircle: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
  xCircle: '<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>',
  info: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/>',
  pencil: '<path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  sheet: '<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><path d="M8 13h2"/><path d="M8 17h2"/><path d="M14 13h2"/><path d="M14 17h2"/>',
  download: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><polyline points="9 15 12 18 15 15"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  up: '<polyline points="18 15 12 9 6 15"/>',
  down: '<polyline points="6 9 12 15 18 9"/>',
  grip: '<circle cx="9" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="18" r="1"/>',
  refresh: '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
  phone: '<rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
  more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  alignL: '<line x1="17" y1="10" x2="3" y2="10"/><line x1="21" y1="6" x2="3" y2="6"/><line x1="21" y1="14" x2="3" y2="14"/><line x1="17" y1="18" x2="3" y2="18"/>',
  alignC: '<line x1="18" y1="10" x2="6" y2="10"/><line x1="21" y1="6" x2="3" y2="6"/><line x1="21" y1="14" x2="3" y2="14"/><line x1="18" y1="18" x2="6" y2="18"/>',
  alignR: '<line x1="21" y1="10" x2="7" y2="10"/><line x1="21" y1="6" x2="3" y2="6"/><line x1="21" y1="14" x2="3" y2="14"/><line x1="21" y1="18" x2="7" y2="18"/>'
};
function ic(name, cls = 'w-4 h-4', sw = 1.8) { return '<svg class="' + cls + ' shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + sw + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>'; }
const SPIN = '<svg class="animate-spin h-4 w-4 shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg>';

/* ---------------------------------------------------------------- UI helper */
function $(sel, root) { return (root || document).querySelector(sel); }
function $$(sel, root) { return Array.from((root || document).querySelectorAll(sel)); }

function toast(message, type = 'success', ms = 3200) {
  const map = { success: ['bg-status-final-bg border-accent-teal/40 text-status-final-text', 'checkCircle'], error: ['bg-error-container border-coral-red text-on-error-container', 'xCircle'],
    warning: ['bg-warning-container border-amber text-on-warning-container', 'alert'], info: ['bg-surface border-primary/40 text-primary-hover', 'info'] };
  const [cls, icn] = map[type] || map.info;
  const el = document.createElement('div');
  el.className = 'toast pointer-events-auto flex items-start gap-sm px-md py-sm rounded-md border shadow-lg text-body-sm font-semibold max-w-sm ' + cls;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.innerHTML = ic(icn, 'w-4 h-4 mt-0.5', 2.2) + '<span>' + esc(message) + '</span>';
  $('#toasts').appendChild(el);
  setTimeout(() => { el.classList.add('toast-out'); setTimeout(() => el.remove(), 250); }, ms);
}

/**
 * Jalankan proses simpan dengan tombol TERKUNCI sampai selesai.
 * Klik berulang selama proses diabaikan (data-busy), tombol disabled + spinner.
 */
async function busy(btn, label, fn) {
  if (!btn) return fn();
  if (btn.dataset.busy === '1') return;
  btn.dataset.busy = '1';
  const html = btn.innerHTML, w = btn.offsetWidth;
  btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.style.minWidth = w + 'px';
  btn.innerHTML = '<span class="inline-flex items-center justify-center gap-sm">' + SPIN + '<span>' + esc(label || 'Menyimpan…') + '</span></span>';
  try { return await fn(); }
  finally { btn.dataset.busy = ''; btn.disabled = false; btn.removeAttribute('aria-busy'); btn.style.minWidth = ''; btn.innerHTML = html; }
}

function openModal(html, opt = {}) {
  const root = $('#modal-root');
  const wrap = document.createElement('div');
  wrap.className = 'fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-on-surface/40 p-0 sm:p-md modal-in';
  wrap.innerHTML = '<div class="bg-surface w-full ' + (opt.wide ? 'sm:max-w-2xl' : 'sm:max-w-md') + ' rounded-t-lg sm:rounded-lg shadow-xl max-h-[92vh] overflow-auto">' + html + '</div>';
  if (!opt.locked) wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
  root.appendChild(wrap);
  function close() { wrap.remove(); opt.onClose && opt.onClose(); }
  wrap.close = close;
  return wrap;
}
function confirmBox({ title, message, okText = 'Ya', danger = false, onOk }) {
  return new Promise(resolve => {
    const m = openModal('<div class="p-lg flex flex-col gap-md"><h3 class="text-title-md font-semibold">' + esc(title) + '</h3><p class="text-body-md text-on-surface-muted">' + message + '</p>' +
      '<div class="flex justify-end gap-sm pt-sm"><button type="button" data-no class="btn-ghost">Batal</button><button type="button" data-ok class="' + (danger ? 'btn-danger' : 'btn-primary') + '">' + esc(okText) + '</button></div></div>', { onClose: () => resolve(false) });
    $('[data-no]', m).onclick = () => { m.remove(); resolve(false); };
    $('[data-ok]', m).onclick = async (e) => {
      if (onOk) { const ok = await busy(e.currentTarget, 'Memproses…', onOk); if (ok === false) return; }
      m.remove(); resolve(true);
    };
  });
}

/** Input angka ber-format ribuan. */
function numField(name, value, cls = '') {
  return '<div class="relative flex items-center"><span class="text-body-sm text-on-surface-muted absolute left-3 pointer-events-none">Rp</span>' +
    '<input type="text" inputmode="numeric" data-num="' + name + '" value="' + fmt(value) + '" class="input pl-9 text-right font-semibold tabular-nums ' + cls + '"></div>';
}
function bindNumInputs(root, onChange) {
  $$('input[data-num]', root).forEach(inp => {
    inp.addEventListener('input', () => {
      const pos = inp.value.length - inp.selectionStart;
      const raw = inp.value.replace(/[^\d]/g, '');
      inp.value = raw ? fmt(+raw) : '';
      try { inp.setSelectionRange(inp.value.length - pos, inp.value.length - pos); } catch (e) {}
      onChange && onChange(inp.dataset.num, num(inp.value.replace(/\./g, '')));
    });
    inp.addEventListener('focus', () => { if (inp.value === '0') inp.select(); });
  });
}
function numVal(inp) { return +String(inp.value || '').replace(/[^\d]/g, '') || 0; }

const _scripts = {};
/** Muat pustaka sekali saja; bila gagal (sinyal putus), percobaan berikutnya mencoba lagi. */
function loadScript(src) {
  if (_scripts[src]) return _scripts[src];
  return (_scripts[src] = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src;
    s.onload = res;
    s.onerror = () => { s.remove(); delete _scripts[src]; rej(new Error('Gagal memuat pustaka. Periksa koneksi internet lalu coba lagi.')); };
    document.head.appendChild(s);
  }));
}

/* ---------------------------------------------------------------- router SPA */
const Pages = {};
function registerPage(name, def) { Pages[name] = def; }
function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }
function rerender() { if (AppState.page && Pages[AppState.page]) route(true); }
function route(soft) {
  if (!AppState.token) return;
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  const name = Pages[parts[0]] ? parts[0] : 'dashboard';
  const param = parts.slice(1).map(decodeURIComponent);
  const def = Pages[name];
  let el = document.querySelector('.page[data-page="' + name + '"]');
  if (!el) { el = document.createElement('section'); el.className = 'page'; el.dataset.page = name; $('#pages').appendChild(el); }
  $$('.page').forEach(p => { p.hidden = p !== el; });
  AppState.page = name;
  $('#page-title').textContent = def.title;
  $('#hdr-filters').hidden = !def.filters;
  $$('[data-nav]').forEach(a => { const on = a.dataset.nav === name; a.classList.toggle('nav-on', on); a.setAttribute('aria-current', on ? 'page' : 'false'); });
  def.show(el, param, !!soft);
  if (!soft) window.scrollTo(0, 0);
}

/* ---------------------------------------------------------------- shell */
function fillDanaSelect() {
  const sel = $('#hdr-dana'); if (!sel || !AppState.boot) return;
  const list = danaAktif();
  if (!list.find(d => d.kode === AppState.dana) && list[0]) AppState.dana = list[0].kode;
  sel.innerHTML = list.map(d => '<option value="' + esc(d.kode) + '"' + (d.kode === AppState.dana ? ' selected' : '') + '>' + esc(d.nama) + '</option>').join('');
  const ty = $('#hdr-tahun'), now = new Date().getFullYear();
  const years = new Set([now + 1, now, now - 1, now - 2]); (B().trx || []).forEach(t => years.add(+t.tahun));
  ty.innerHTML = Array.from(years).sort((a, b) => b - a).map(y => '<option value="' + y + '"' + (y === AppState.tahun ? ' selected' : '') + '>' + y + '</option>').join('');
  $('#side-sekolah').textContent = profil('nama_sekolah', 'Sekolah');
}
function setDana(kode) { AppState.dana = kode; Store.set('dana', kode); const s = $('#hdr-dana'); if (s) s.value = kode; }
function setTahun(y) { AppState.tahun = +y; Store.set('tahun', +y); const s = $('#hdr-tahun'); if (s) s.value = y; }

function showApp() {
  $('#view-login').hidden = true; $('#view-app').hidden = false; $('#splash') && $('#splash').remove();
  $('#user-name').textContent = (AppState.user && AppState.user.username) || 'Bendahara';
  fillDanaSelect();
  route();
  if (AppState.user && AppState.user.mustChange) forceChangePassword();
}
function showLogin(msg) {
  $('#view-app').hidden = true; $('#view-login').hidden = false; $('#splash') && $('#splash').remove();
  const e = $('#login-alert');
  if (msg) { e.className = 'alert-warning'; e.innerHTML = ic('alert') + '<span>' + esc(msg) + '</span>'; e.hidden = false; } else e.hidden = true;
  setTimeout(() => $('#login-user') && $('#login-user').focus(), 50);
}
function onSessionExpired() {
  if (!AppState.token) return;
  AppState.token = ''; Store.del('token');
  showLogin('Sesi berakhir. Silakan masuk kembali.');
}
function logout() {
  AppState.token = ''; AppState.boot = null; Store.del('token'); Store.del('boot'); Store.del('user');
  $('#pages').innerHTML = '';
  showLogin();
}

async function doLogin(e) {
  e.preventDefault();
  const btn = $('#login-btn'), alertEl = $('#login-alert');
  const username = $('#login-user').value.trim(), password = $('#login-pass').value, remember = $('#login-remember').checked;
  if (!username || !password) { alertEl.className = 'alert-error'; alertEl.innerHTML = ic('xCircle') + '<span>Isi nama pengguna dan kata sandi.</span>'; alertEl.hidden = false; return; }
  await busy(btn, 'Memproses…', async () => {
    const res = await api('login', { username, password, remember });
    if (!res.success) {
      const locked = res.data && res.data.code === 'LOCKED';
      alertEl.className = locked ? 'alert-warning' : 'alert-error';
      alertEl.innerHTML = ic(locked ? 'lock' : 'xCircle') + '<span>' + esc(res.message) + '</span>'; alertEl.hidden = false;
      $$('#login-form .input').forEach(i => i.classList.toggle('input-error', !locked && !res.network));
      return;
    }
    alertEl.hidden = true;
    AppState.token = res.data.token; AppState.user = res.data.user;
    Store.set('token', AppState.token); Store.set('user', AppState.user);
    setBoot(res.data.boot);
    $('#login-pass').value = '';
    if (!location.hash || location.hash === '#/') location.hash = '#/dashboard';
    showApp();
  });
}

function forceChangePassword() {
  const m = openModal('<form class="p-lg flex flex-col gap-md" id="fcp"><div class="flex items-center gap-sm"><span class="w-9 h-9 rounded bg-amber/20 text-on-warning-container flex items-center justify-center">' + ic('lock', 'w-5 h-5') + '</span><h3 class="text-title-md font-semibold">Ganti Kata Sandi</h3></div>' +
    '<p class="text-body-sm text-on-surface-muted">Ini login pertama. Demi keamanan, ganti kata sandi bawaan sebelum melanjutkan.</p>' +
    '<label class="field"><span>Kata sandi saat ini</span><input type="password" name="old" class="input" autocomplete="current-password" required></label>' +
    '<label class="field"><span>Kata sandi baru (min. 8 karakter)</span><input type="password" name="pw" class="input" autocomplete="new-password" minlength="8" required></label>' +
    '<label class="field"><span>Ulangi kata sandi baru</span><input type="password" name="pw2" class="input" autocomplete="new-password" required></label>' +
    '<p class="text-label-sm text-on-error-container" data-err hidden></p><button class="btn-primary w-full h-11" type="submit">Simpan Kata Sandi</button></form>', { locked: true });
  $('#fcp', m).addEventListener('submit', async ev => {
    ev.preventDefault(); const f = ev.target, err = $('[data-err]', m);
    if (f.pw.value !== f.pw2.value) { err.textContent = 'Ulangan kata sandi tidak sama.'; err.hidden = false; return; }
    await busy($('button[type=submit]', f), 'Menyimpan…', async () => {
      const res = await api('changePassword', { old: f.old.value, password: f.pw.value });
      if (!res.success) { err.textContent = res.message; err.hidden = false; return; }
      AppState.user = res.data.user; Store.set('user', AppState.user); m.close(); toast(res.message);
    });
  });
}

function openUserMenu(btn) {
  const old = $('#user-menu'); if (old) { old.remove(); return; }
  const r = btn.getBoundingClientRect();
  const el = document.createElement('div'); el.id = 'user-menu';
  el.className = 'fixed z-40 bg-surface border border-border rounded-md shadow-lg py-xs w-56 text-body-sm';
  el.style.top = (r.bottom + 6) + 'px'; el.style.right = Math.max(8, innerWidth - r.right) + 'px';
  el.innerHTML = '<div class="px-md py-sm border-b border-border"><div class="font-semibold">' + esc((AppState.user || {}).username || '') + '</div><div class="text-label-sm text-on-surface-muted">Bendahara · Admin</div></div>' +
    '<a href="#/kop" class="menu-item">' + ic('file') + 'Kop Surat</a><a href="#/pengaturan" class="menu-item">' + ic('settings') + 'Pengaturan</a>' +
    '<button type="button" data-pwa-install hidden class="menu-item w-full">' + ic('phone') + 'Instal aplikasi</button>' +
    '<button type="button" class="menu-item w-full" data-act="refresh">' + ic('refresh') + 'Muat ulang data</button>' +
    '<button type="button" class="menu-item w-full text-on-error-container" data-act="logout">' + ic('logout') + 'Keluar</button>';
  document.body.appendChild(el);
  if (window.PWA) $$('[data-pwa-install]', el).forEach(b => { b.hidden = !PWA.canInstall; b.onclick = () => PWA.install(); });
  el.addEventListener('click', async e => {
    const a = e.target.closest('[data-act]');
    if (a && a.dataset.act === 'logout') logout();
    if (a && a.dataset.act === 'refresh') { toast('Memuat ulang data…', 'info', 1500); await refreshBoot(true); toast('Data terbaru sudah dimuat.'); }
    el.remove();
  });
  setTimeout(() => document.addEventListener('click', function h(ev) { if (!el.contains(ev.target) && ev.target !== btn) { el.remove(); document.removeEventListener('click', h); } }), 0);
}

/* ---------------------------------------------------------------- mulai */
function initApp() {
  AppState.token = Store.get('token', '');
  AppState.user = Store.get('user', null);
  AppState.dana = Store.get('dana', 'REG');
  AppState.tahun = Store.get('tahun', new Date().getFullYear());
  const c = Store.get('boot', null);

  $('#login-form').addEventListener('submit', doLogin);
  $('#login-eye').addEventListener('click', () => { const p = $('#login-pass'); p.type = p.type === 'password' ? 'text' : 'password'; $('#login-eye').innerHTML = ic(p.type === 'password' ? 'eye' : 'eyeOff', 'w-[18px] h-[18px]'); });
  $('#hdr-dana').addEventListener('change', e => { setDana(e.target.value); rerender(); });
  $('#hdr-tahun').addEventListener('change', e => { setTahun(e.target.value); rerender(); });
  $('#user-btn').addEventListener('click', e => openUserMenu(e.currentTarget));
  $('#side-logout').addEventListener('click', logout);
  addEventListener('hashchange', () => route());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && AppState.token) { warmUpServer(); refreshBoot(); } });

  warmUpServer();
  if (AppState.token && c && c.data) {          // tampil instan dari cache perangkat, segarkan di latar
    AppState.boot = c.data; normalizeBoot();
    showApp();
    refreshBoot();
  } else if (AppState.token) {
    api('boot', {}).then(res => {
      if (res.success) { AppState.user = res.data.user; setBoot(res.data.boot); showApp(); }
      else if (res.data && res.data.code === 'AUTH') showLogin('Sesi berakhir. Silakan masuk kembali.');
      else showLogin(res.message);
    });
  } else showLogin();
}
document.addEventListener('DOMContentLoaded', initApp);

/* ---------- versi aplikasi (yang benar-benar berjalan) ---------- */
const APP_JS_VERSION = '1.6.0';
function showAppVersion() {
  const e = document.getElementById('app-ver'); if (!e) return;
  const cfg = (window.APP_CONFIG && window.APP_CONFIG.APP_VERSION) || '';
  e.textContent = 'v' + APP_JS_VERSION;
  e.title = 'Versi aplikasi ' + APP_JS_VERSION + (cfg && cfg !== APP_JS_VERSION ? ' — versi ' + cfg + ' tersedia, muat ulang halaman' : '');
  if (cfg && cfg !== APP_JS_VERSION) e.classList.add('!text-coral-red', '!border-coral-red');
}
document.addEventListener('DOMContentLoaded', showAppVersion);

/* ---------- simpan otomatis ---------- */
/**
 * Penyimpan otomatis: schedule() setelah ada perubahan (debounce), flush() saat berpindah halaman.
 * doSave(silent) → Promise<boolean>. onState('saving'|'saved'|'error').
 */
function autoSaver(doSave, onState, page) {
  let tm = null, running = null, again = false;
  const run = async () => {
    tm = null;
    if (running) { again = true; return running; }
    onState('saving');
    running = (async () => { let ok = false; try { ok = await doSave(true); } catch (e) { ok = false; } return ok; })();
    const ok = await running; running = null;
    onState(ok ? 'saved' : 'error');
    // tersimpan saat pengguna sudah di menu lain → segarkan menu yang sedang tampil
    if (ok && page && AppState.page !== page) { try { rerender(); } catch (e) {} }
    if (again) { again = false; schedule(600); }
    return ok;
  };
  const schedule = (ms = 1800) => { clearTimeout(tm); tm = setTimeout(run, ms); };
  const flush = () => { if (tm) { clearTimeout(tm); return run(); } return running || Promise.resolve(true); };
  return { schedule, flush, pending: () => !!tm || !!running };
}
const _autoSavers = [];
function registerAutoSaver(a) { _autoSavers.push(a); return a; }
window.addEventListener('hashchange', () => _autoSavers.forEach(a => { if (a.pending()) a.flush().then(() => { try { rerender(); } catch (e) {} }); }));
window.addEventListener('beforeunload', e => { if (_autoSavers.some(a => a.pending())) { _autoSavers.forEach(a => a.flush()); e.preventDefault(); e.returnValue = ''; } });
