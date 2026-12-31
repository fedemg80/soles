'use strict';
const $ = id => document.getElementById(id);
if (!$('readM')) { // pantalla vieja con código nuevo: avisar en vez de mostrar la app vacía
  document.body.textContent = 'Soles se está actualizando. Tus libros siguen guardados. Cerrá la app y volvé a abrirla en unos minutos.';
  document.body.style.padding = '32px';
  throw new Error('versiones mezcladas');
}
const STATES = { pendiente: 'Pendiente', leyendo: 'Leyendo', leido: 'Leído' };
const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const readText = d => { const [y, m] = String(d || '').split('-'); return y ? (m ? MONTHS[m - 1].toLowerCase() + ' de ' : '') + y : ''; }; // d: "2026-03" o "2026"
const OWN = { propio: 'Propio', prestado: 'Prestado' };
const FIELDS = ['title', 'author', 'summary', 'publisher', 'year', 'pages', 'isbn', 'review', 'lent', 'from'];
const SUN = '<svg class="sun" viewBox="0 0 24 24" aria-hidden="true" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="5" stroke="none"/><path d="M12 1.8v2.4M12 19.8v2.4M1.8 12h2.4M19.8 12h2.4M4.8 4.8l1.7 1.7M17.5 17.5l1.7 1.7M4.8 19.2l1.7-1.7M17.5 6.5l1.7-1.7"/></svg>';
const BOOK = '<svg viewBox="0 0 150 120" aria-hidden="true"><g transform="translate(43 4) scale(2.7)" class="sun" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="5" stroke="none"/><path d="M12 1.8v2.4M1.8 12h2.4M19.8 12h2.4M4.8 4.8l1.7 1.7M17.5 6.5l1.7-1.7"/></g><path d="M75 62C58 48 34 46 12 52v52c22-6 46-4 63 10 17-14 41-16 63-10V52c-22-6-46-4-63 10Z" fill="#fffafc" stroke="#8fb39a" stroke-width="2.5" stroke-linejoin="round"/><path d="M75 62v52M26 64c13-2 25-1 36 5M26 77c13-2 25-1 36 5M26 90c13-2 25-1 36 5M124 64c-13-2-25-1-36 5M124 77c-13-2-25-1-36 5M124 90c-13-2-25-1-36 5" fill="none" stroke="#c9dccd" stroke-width="2" stroke-linecap="round"/></svg>';
const CLOTH = ['#f5cdd7', '#bfe0dd', '#d3e3c5', '#c8deef', '#f9e4b2', '#f9d6c3'];
const SPINES = [[17, 58, 1], [13, 48, 0], [20, 64, 2], [12, 52, 4], [16, 60, 3], [22, 46, 5], [14, 62, 0], [18, 54, 1], [12, 66, 3], [19, 50, 4], [15, 59, 2], [21, 55, 5]];
const COLORS = { // fondo, texto, texto suave, borde, sol apagado, encabezado, muestra
  salvia: ['Salvia', '#f0f1f0', '#3d4a43', '#5f6a64', '#c3dcc9', '#d3d8d4', '#dcebdf', '#c3dcc9'],
  rosa: ['Rosa', '#f2f0f0', '#54404a', '#735e67', '#f3c9d1', '#d9d3d4', '#f9e1e4', '#f3c9d1'],
  celeste: ['Celeste', '#eff1f2', '#3a4958', '#5b6977', '#bfdaec', '#d1d7dc', '#dcebf5', '#bfdaec'],
};
const color = () => Object.hasOwn(COLORS, conf('color')) ? conf('color') : 'salvia';
const MODES = { claro: 'Clara', oscuro: 'Oscura', auto: 'Automática' }, night = matchMedia('(prefers-color-scheme:dark)');
const mode = () => Object.hasOwn(MODES, conf('mode')) ? conf('mode') : 'claro';
const isDark = () => mode() === 'oscuro' || mode() === 'auto' && night.matches;
night.addEventListener('change', () => applyColor());
function applyColor() {
  document.documentElement.dataset.mode = isDark() ? 'dark' : 'light';
  chips($('modes'), Object.entries(MODES), mode(), k => { conf('mode', k); applyColor(); });
  document.documentElement.dataset.color = color();
  document.querySelector('meta[name=theme-color]').content = isDark() ? getComputedStyle(document.documentElement).getPropertyValue('--head').trim() : COLORS[color()][6];
  chips($('colors'), Object.entries(COLORS).map(([k, c]) => [k, c[0]]), color(), k => { conf('color', k); applyColor(); });
  [...$('colors').children].forEach((b, i) => b.style.setProperty('--c', Object.values(COLORS)[i][7]));
}
const cloth = b => CLOTH[[...String(b.title || '')].reduce((n, c) => (n * 31 + c.codePointAt(0)) >>> 0, 7) % CLOTH.length];
let books = [], filter = 'todos', view = 'lib', cur = null, dirty = false, job = 0;

/* ---------- guardado en el celular ---------- */
const dbReady = new Promise((ok, no) => {
  const r = indexedDB.open('soles', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('books', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function store(mode, fn) {
  const db = await dbReady;
  return new Promise((ok, no) => {
    const t = db.transaction('books', mode), r = fn(t.objectStore('books'));
    t.oncomplete = () => ok(r && r.result);
    t.onerror = t.onabort = () => no(t.error);
  });
}
const conf = (k, v) => {
  try { if (v === undefined) return localStorage.getItem(k) || ''; localStorage.setItem(k, v); } catch { return ''; }
};

/* ---------- utilidades ---------- */
let toastT;
function toast(m) { $('toast').textContent = m; $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => $('toast').hidden = true, 3500); }
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const soles = n => n + (n === 1 ? ' Sol' : ' Soles');
const safeCover = c => typeof c === 'string' && /^(data:image\/(jpeg|png|webp|gif);base64,|https:\/\/)/.test(c) ? c : '';

function toIsbn13(raw) {
  const s = String(raw).toUpperCase().replace(/[^0-9X]/g, '');
  const check = d => (10 - [...d].reduce((a, c, i) => a + c * (i % 2 ? 3 : 1), 0) % 10) % 10;
  if (/^97[89]\d{10}$/.test(s)) return check(s.slice(0, 12)) === +s[12] ? s : null;
  if (/^\d{9}[\dX]$/.test(s)) {
    const sum = [...s].reduce((a, c, i) => a + (c === 'X' ? 10 : +c) * (10 - i), 0);
    if (sum % 11) return null;
    const d = '978' + s.slice(0, 9);
    return d + check(d);
  }
  return null;
}
function fillCover(el, b) {
  el.replaceChildren(); el.classList.remove('cloth');
  const text = () => { const s = document.createElement('span'); s.textContent = b.title || 'Sin portada'; el.replaceChildren(s); el.classList.add('cloth'); el.style.background = cloth(b); };
  const c = safeCover(b.cover);
  if (!c) return text();
  const i = new Image(); i.alt = ''; i.onerror = text; i.src = c; el.append(i);
}
const readUrl = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
async function shrink(blob) {
  const u = URL.createObjectURL(blob);
  try {
    const i = await loadImg(u), k = Math.min(1, 700 / Math.max(i.width, i.height));
    const c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k);
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', .82);
  } finally { URL.revokeObjectURL(u); }
}

/* ---------- navegación ---------- */
const TITLES = { lib: 'Soles', add: 'Agregar libro', book: 'Libro', share: 'Compartir', set: 'Ajustes' };
function paintTitle(v) {
  document.body.classList.toggle('home', v === 'lib');
  if (v !== 'lib') { $('title').textContent = TITLES[v]; return; }
  const owner = conf('owner'), n = document.createElement('span'); n.textContent = owner || 'Soles';
  if (owner.length > 12) n.style.fontSize = '40px';
  const s = document.createElement('small'); s.textContent = owner ? 'Biblioteca de ' : 'Mi biblioteca';
  $('title').replaceChildren(...(owner ? [s, n] : [n, s]));
}
function paint(v) {
  view = v;
  for (const k in TITLES) $('v-' + k).hidden = k !== v;
  paintTitle(v); $('back').hidden = v === 'lib'; $('gear').hidden = v !== 'lib';
  if (v !== 'add') stopCam();
  if (v === 'lib') { job++; cur = null; dirty = false; renderList(); }
  scrollTo(0, 0);
}
function go(v, replace) { history[replace ? 'replaceState' : 'pushState']({ v }, ''); paint(v); }
addEventListener('popstate', e => {
  if (!$('shot').hidden) return closeShot();
  const to = (e.state && e.state.v) || 'lib';
  if (view === 'book' && to !== 'share' && dirty && !confirm('Hay cambios sin guardar. ¿Salir igual?')) { history.pushState({ v: 'book' }, ''); return; }
  if ((to === 'book' || to === 'share') && !cur) { history.replaceState({ v: 'lib' }, ''); return paint('lib'); }
  paint(to);
  if (to === 'add') startCam();
});
$('back').onclick = () => history.back();

/* ---------- biblioteca ---------- */
function chips(host, items, value, pick) {
  host.replaceChildren(...items.map(([k, t]) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = t;
    b.setAttribute('aria-pressed', k === value); b.onclick = () => pick(k); return b;
  }));
}
function drawShelf() {
  let x = 4, s = '';
  for (let i = 0; x < 392; i++) {
    const [w, h, c] = SPINES[i % 12];
    if (i % 9 === 6) { x += 6; s += `<g transform="rotate(9 ${x} 76)"><rect x="${x}" y="${76 - h}" width="${w}" height="${h}" rx="2" fill="${CLOTH[c]}"/></g>`; x += w + 12; continue; }
    s += `<rect x="${x}" y="${76 - h}" width="${w}" height="${h}" rx="2" fill="${CLOTH[c]}"/><path d="M${x + 3} ${76 - h + 9}h${w - 6}M${x + 3} ${76 - h + 13}h${w - 6}M${x + 3} 66h${w - 6}" stroke="#3f4246" stroke-opacity=".28"/>`;
    x += w + 2;
  }
  $('shelf').innerHTML = s + '<rect x="-400" y="76" width="1200" height="6" rx="2" style="fill:var(--wood)"/>';
}
function renderList() {
  paintSync();
  const is = (b, k) => k === 'todos' || (k === 'preste' ? !!b.lent : k === 'ajeno' ? b.own === 'prestado' : b.status === k);
  chips($('chips'), [['todos', 'Todos'], ['leido', 'Leídos'], ['leyendo', 'Leyendo'], ['pendiente', 'Pendientes'], ['preste', 'Los que presté'], ['ajeno', 'Me prestaron']]
    .map(([k, t]) => [k, t + ' ' + books.filter(b => is(b, k)).length]), filter, k => { filter = k; renderList(); });
  const q = fold($('q').value.trim()), s = $('sort').value;
  const out = books.filter(b => is(b, filter) &&
    (!q || fold([b.title, b.author, b.lent, b.from, b.isbn].join(' ')).includes(q)))
    .sort((a, b) => s === 'az' ? a.title.localeCompare(b.title, 'es') : s === 'sun' ? (b.rating || 0) - (a.rating || 0) || b.added - a.added : b.added - a.added);
  $('list').replaceChildren(...out.map(b => {
    const li = document.createElement('li'), r = document.createElement('button'); r.className = 'row';
    const c = document.createElement('div'); c.className = 'cover'; fillCover(c, b);
    const i = document.createElement('div'); i.className = 'info';
    const t = document.createElement('b'); t.textContent = b.title;
    const a = document.createElement('small'); a.textContent = b.author || 'Autor sin cargar';
    const e = document.createElement('small'); e.textContent = STATES[b.status] + (b.status === 'leido' && b.read ? ', ' + readText(b.read) : '');
    i.append(t, a, e);
    const loan = b.own === 'prestado' ? (b.from ? 'Me lo prestó ' + b.from : 'Me lo prestaron') : b.lent ? 'Se lo presté a ' + b.lent : '';
    if (loan) { const l = document.createElement('span'); l.className = b.own === 'prestado' ? 'tag from' : 'tag'; l.textContent = loan; i.append(l); } r.append(c, i);
    if (b.rating) { const p = document.createElement('div'); p.className = 'score'; p.innerHTML = SUN; p.append(b.rating); p.setAttribute('aria-label', soles(b.rating)); r.append(p); }
    r.onclick = () => openBook(b); li.append(r); return li;
  }));
  $('empty').hidden = out.length > 0;
  $('empty').innerHTML = books.length ? '<h2>Nada por acá</h2>Probá con otra búsqueda o filtro.' : BOOK + '<h2>Tu biblioteca empieza con un libro</h2>Agarrá el que tengas más cerca y escaneá el código de barras.';
}
$('q').oninput = $('sort').onchange = renderList;
$('add').onclick = () => { $('isbn').value = ''; go('add'); startCam(); };
$('gear').onclick = () => { $('keyState').textContent = conf('gkey') ? 'Hay una clave guardada en este celular.' : 'Todavía no hay clave en este celular.'; $('keyState').className = 'note'; $('owner').value = conf('owner'); $('repo').value = conf('repo'); $('token').value = ''; paintSync(); $('key').value = conf('gkey'); const d = conf('backup'); $('lastBk').textContent = d ? 'Última copia: ' + new Date(+d).toLocaleDateString('es-AR') : 'Todavía no hiciste ninguna copia.'; go('set'); };

/* ---------- escáner ---------- */
let stream = null, scanT = 0, camRun = 0;
const video = document.querySelector('#cam video');
function stopCam() { camRun++; clearTimeout(scanT); if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; }
// En celulares con varias cámaras, el navegador puede dar la gran angular, que no enfoca de cerca.
let backCams = [];
async function openCam(zoom, alive) {
  const size = { width: { ideal: 1920 }, height: { ideal: 1080 } };
  const get = id => navigator.mediaDevices.getUserMedia({ video: id ? { deviceId: { exact: id }, ...size } : { facingMode: 'environment', ...size } });
  const stop = x => x.getTracks().forEach(t => t.stop());
  let s;
  const saved = conf('cam');
  try { s = await get(saved); } catch (e) { if (!saved) throw e; conf('cam', ''); s = await get(''); }
  try {
    const all = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
    backCams = all.filter(d => /back|rear|tras|environment/i.test(d.label));
    const main = backCams.find(d => /\b0,/.test(d.label));
    if (!conf('cam') && main && alive() && s.getVideoTracks()[0].getSettings().deviceId !== main.deviceId) {
      stop(s);
      try { s = await get(main.deviceId); } catch { s = await get(''); }
    }
  } catch (e) { if (s.getVideoTracks()[0].readyState === 'ended') throw e; }
  if (!alive()) { stop(s); return null; }
  await tune(s, zoom);
  return s;
}
async function tune(s, zoom, focus = 'continuous') {
  const t = s.getVideoTracks()[0], c = t.getCapabilities ? t.getCapabilities() : {}, o = {};
  if ((c.focusMode || []).includes(focus)) o.focusMode = focus;
  if (c.zoom && c.zoom.max > 1) o.zoom = Math.min(c.zoom.max, Math.max(c.zoom.min, zoom)); // con zoom se sostiene más lejos, donde sí enfoca
  if (Object.keys(o).length) try { await t.applyConstraints({ advanced: [o] }); } catch { /* sigue con el enfoque de fábrica */ }
}
async function refocus(s, zoom) { // tocar la imagen: enfocar de nuevo
  if (!s) return;
  await tune(s, zoom, 'single-shot');
  setTimeout(() => { if (s.active) tune(s, zoom); }, 1800);
}
function nextCam(s) {
  if (backCams.length < 2) return false;
  const now = s && s.getVideoTracks()[0].getSettings().deviceId, i = backCams.findIndex(d => d.deviceId === now);
  conf('cam', backCams[(i + 1) % backCams.length].deviceId);
  return true;
}
video.onclick = () => refocus(stream, 2);
$('camSwap').onclick = () => { if (nextCam(stream)) startCam(); };
$('codePhoto').onclick = () => $('codeFile').click();
$('codeFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  stopCam(); $('scanMsg').className = 'note'; $('scanMsg').textContent = 'Leyendo la foto…';
  const isbn = await readPhoto(f);
  if (view !== 'add') return;
  if (isbn) return lookup(isbn);
  await startCam();
  $('scanMsg').className = 'note err'; $('scanMsg').textContent = 'No pude leer el código en la foto. Probá con más luz, bien derecho, o escribí el ISBN.';
};
async function readPhoto(file) {
  const u = URL.createObjectURL(file);
  try {
    const img = await loadImg(u);
    if ('BarcodeDetector' in window) try {
      const hit = (await new BarcodeDetector({ formats: ['ean_13'] }).detect(img)).map(x => toIsbn13(x.rawValue)).find(Boolean);
      if (hit) return hit;
    } catch { /* se usa el lector incluido */ }
    const Z = window.ZXing, rd = new Z.MultiFormatReader(), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
    rd.setHints(new Map([[Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13]], [Z.DecodeHintType.TRY_HARDER, true]]));
    for (const side of [1200, 2000, 700]) for (const turn of [0, 1]) {
      const k = Math.min(1, side / Math.max(img.width, img.height)), w = Math.round(img.width * k), h = Math.round(img.height * k);
      c.width = turn ? h : w; c.height = turn ? w : h;
      if (turn) { x.translate(h, 0); x.rotate(Math.PI / 2); }
      x.drawImage(img, 0, 0, w, h);
      try { const n = toIsbn13(rd.decodeWithState(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(c)))).getText()); if (n) return n; } catch { /* otra escala */ }
      await new Promise(ok => setTimeout(ok));
    }
  } catch { /* imagen ilegible */ } finally { URL.revokeObjectURL(u); }
  return null;
}
async function makeReader() {
  if ('BarcodeDetector' in window) {
    try {
      if ((await BarcodeDetector.getSupportedFormats()).includes('ean_13')) {
        const d = new BarcodeDetector({ formats: ['ean_13'] });
        return async () => (await d.detect(video)).map(x => x.rawValue);
      }
    } catch { /* se usa el lector incluido */ }
  }
  const Z = window.ZXing, r = new Z.MultiFormatReader(), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
  r.setHints(new Map([[Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13]], [Z.DecodeHintType.TRY_HARDER, true]]));
  return async () => {
    const w = video.videoWidth, h = video.videoHeight, k = Math.min(1, 1000 / w);
    c.width = w * k; c.height = h * .6 * k;
    x.drawImage(video, 0, h * .2, w, h * .6, 0, 0, c.width, c.height);
    try { return [r.decodeWithState(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.HTMLCanvasElementLuminanceSource(c)))).getText()]; }
    catch { return []; }
  };
}
async function startCam() {
  stopCam(); $('noKey').hidden = !!conf('gkey');
  const run = camRun; $('rescan').hidden = true; $('cam').hidden = false;
  $('scanMsg').className = 'note'; $('scanMsg').textContent = 'Apuntá al código de barras a unos 20 cm. Tocá la imagen para enfocar.';
  try {
    if (!navigator.mediaDevices) throw 0;
    const s = await openCam(2, () => run === camRun);
    if (!s) return;
    $('camSwap').hidden = backCams.length < 2;
    stream = s; video.srcObject = s; await video.play();
    const read = await makeReader();
    const tick = async () => {
      if (run !== camRun) return;
      let codes = [];
      if (video.videoWidth) try { codes = await read(); } catch { /* siguiente cuadro */ }
      if (run !== camRun) return;
      const hit = codes.map(toIsbn13).find(Boolean);
      if (hit) { if (navigator.vibrate) navigator.vibrate(60); stopCam(); return lookup(hit); }
      if (codes.length) $('scanMsg').textContent = 'Ese código no es un ISBN. Buscá el que empieza con 978 o 979.';
      scanT = setTimeout(tick, 180);
    };
    tick();
  } catch {
    if (run !== camRun) return;
    stopCam(); $('cam').hidden = true; $('rescan').hidden = false;
    $('scanMsg').className = 'note err'; $('scanMsg').textContent = 'No pude abrir la cámara. Revisá el permiso en el navegador o escribí el ISBN.';
  }
}
$('rescan').onclick = startCam;
$('isbnForm').onsubmit = e => {
  e.preventDefault();
  const n = toIsbn13($('isbn').value);
  if (!n) { $('scanMsg').className = 'note err'; $('scanMsg').textContent = 'Ese ISBN no es válido. Revisá que no falte ni sobre un número.'; return; }
  stopCam(); lookup(n);
};
$('manual').onclick = () => { stopCam(); openBook({}, true); };

/* ---------- datos por ISBN ---------- */
async function getJson(u) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 12000);
  try { const r = await fetch(u, { signal: c.signal }); if (r.status === 404) return null; if (!r.ok) throw new Error(r.status); return await r.json(); }
  finally { clearTimeout(t); }
}
const year = d => (String(d || '').match(/\d{4}/) || [''])[0];
const fromVolume = v => ({ title: [v.title, v.subtitle].filter(Boolean).join(': '), author: (v.authors || []).join(', '), summary: v.description || '', publisher: v.publisher || '', year: year(v.publishedDate), pages: v.pageCount || '', cover: ((v.imageLinks || {}).thumbnail || '').replace(/^http:/, 'https:') });
async function googleItems(q, key) {
  const j = await getJson('https://www.googleapis.com/books/v1/volumes?printType=books&maxResults=10&q=' + encodeURIComponent(q) + '&key=' + encodeURIComponent(key));
  return (j && j.items || []).filter(x => x.volumeInfo && x.volumeInfo.title);
}
async function fromGoogle(isbn) {
  const key = conf('gkey'); if (!key) return null;
  const ids = x => (x.volumeInfo.industryIdentifiers || []).filter(i => /^ISBN/.test(i.type)), same = x => ids(x).some(i => toIsbn13(i.identifier) === isbn);
  const byIsbn = await googleItems('isbn:' + isbn, key);
  const it = byIsbn.find(same) || byIsbn.find(x => !ids(x).length) || (await googleItems(isbn, key)).find(same);
  return it ? fromVolume(it.volumeInfo) : null;
}
async function byTitle(title, author) {
  const g = async () => { const key = conf('gkey'); return key ? (await googleItems((title + ' ' + author).trim(), key)).map(x => fromVolume(x.volumeInfo)) : []; };
  const o = async () => {
    const j = await getJson('https://openlibrary.org/search.json?limit=5&fields=title,author_name,cover_i,first_publish_year&' + (author ? 'title=' + encodeURIComponent(title) + '&author=' + encodeURIComponent(author) : 'q=' + encodeURIComponent(title)));
    return (j && j.docs || []).map(d => ({ title: d.title || '', author: (d.author_name || []).join(', '), year: d.first_publish_year || '', cover: d.cover_i ? 'https://covers.openlibrary.org/b/id/' + d.cover_i + '-L.jpg' : '' }));
  };
  const res = await Promise.allSettled([g(), o()]), seen = new Set();
  const list = res.flatMap(x => x.status === 'fulfilled' ? x.value : []).filter(b => { const k = fold(b.title + '|' + b.author); return b.title && !seen.has(k) && seen.add(k); }).slice(0, 8);
  return { list, failed: res.some(x => x.status === 'rejected') };
}
async function fromOpenLibrary(isbn) {
  const k = 'ISBN:' + isbn, j = await getJson('https://openlibrary.org/api/books?bibkeys=' + k + '&format=json&jscmd=data');
  const v = j && j[k]; if (!v) return null;
  let summary = '';
  try {
    const ed = await getJson('https://openlibrary.org/isbn/' + isbn + '.json');
    let d = ed && ed.description;
    if (!d && ed && ed.works && ed.works[0]) d = (await getJson('https://openlibrary.org' + ed.works[0].key + '.json') || {}).description;
    summary = d ? d.value || d : '';
  } catch { /* sin resumen */ }
  const names = a => (a || []).map(x => x.name).join(', ');
  return { title: [v.title, v.subtitle].filter(Boolean).join(': '), author: names(v.authors), summary: String(summary), publisher: names(v.publishers), year: year(v.publish_date), pages: v.number_of_pages || '', cover: (v.cover && (v.cover.large || v.cover.medium) || '').replace(/^http:/, 'https:') };
}
async function lookup(isbn) {
  const dup = books.find(b => b.isbn && toIsbn13(b.isbn) === isbn);
  if (dup) { toast('Ese libro ya está en tu biblioteca.'); return openBook(dup, true); }
  const me = ++job;
  $('cam').hidden = true; $('scanMsg').className = 'note'; $('scanMsg').textContent = 'Buscando ' + isbn + '…';
  const { b, msg, found } = await fetchBook(isbn);
  if (me !== job || view !== 'add') return;
  openBook(b, true, found || !navigator.onLine ? msg : '');
  if (!found && navigator.onLine) {
    const bad = /No pude consultar/.test(msg);
    $('bookMsg').hidden = !bad; $('bookMsg').textContent = bad ? msg : '';
    $('askT').value = ''; $('askWeb').href = 'https://www.google.com/search?q=' + isbn; $('ask').hidden = false;
  }
  if (b.cover) cacheCover(cur);
}
// Completa portada y resumen con otra edición, solo si coinciden título y autor.
async function enrich(b) {
  if (!b.title || !b.author || b.summary && b.cover) return b;
  const main = t => fold(t).split(/[:(;]/)[0].replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
  const names = t => fold(t).split(/[^a-z]+/).filter(w => w.length > 3), mine = names(b.author), title = main(b.title);
  try {
    for (const c of (await byTitle(title, b.author.split(',')[0])).list) {
      if (main(c.title) !== title || !names(c.author).some(w => mine.includes(w))) continue;
      b.summary = b.summary || c.summary || ''; b.cover = b.cover || c.cover || '';
      if (b.summary && b.cover) break;
    }
  } catch { /* queda como estaba */ }
  return b;
}
async function fetchBook(isbn) {
  const res = await Promise.allSettled([fromGoogle(isbn), fromOpenLibrary(isbn)]);
  const got = res.map(r => r.status === 'fulfilled' ? r.value : null).filter(Boolean), b = { isbn };
  for (const f of got) for (const k in f) if (!b[k]) b[k] = f[k];
  await enrich(b);
  let msg = '';
  if (!got.length) msg = res.some(r => r.status === 'rejected') ? 'No pude consultar los catálogos. Revisá la conexión (o tu clave de Google Books). Podés completar los datos a mano.' : 'Este ISBN no aparece en los catálogos.' + (conf('gkey') ? '' : ' Falta tu clave de Google Books en Ajustes: con ella se encuentran más libros.') + ' Escribí el título y tocá «Buscar datos» para buscarlo por nombre.';
  else if (res[0].status === 'rejected') msg = 'Google Books no respondió. Revisá tu clave en Ajustes. Usé los datos de Open Library.';
  return { b, found: got.length > 0, msg };
}
async function cacheCover(target) { // guarda la imagen para verla sin conexión, si el sitio lo permite
  const url = target.cover;
  try {
    const r = await fetch(url); if (!r.ok) return;
    const d = await shrink(await r.blob());
    if (target.cover === url) { target.cover = d; if (cur === target) fillCover($('bCover'), target); }
    const s = books.find(x => x.id === target.id);
    if (s && s.cover === url) { s.cover = d; await store('readwrite', o => o.put(s)); queue(s.id); }
  } catch { /* queda el enlace */ }
}

/* ---------- ficha ---------- */
function openBook(b, replace, msg) {
  job++;
  cur = Object.assign({ id: '', rating: null, status: 'pendiente', cover: '', own: 'propio', read: '' }, b);
  for (const f of FIELDS) $('f-' + f).value = cur[f] || '';
  dirty = !cur.id; $('cands').hidden = true; $('ask').hidden = true;
  $('del').hidden = !cur.id;
  $('bookMsg').hidden = !msg; $('bookMsg').textContent = msg || '';
  fillCover($('bCover'), cur); drawArc(); drawSeg(); drawOwn(); drawRead(); go('book', replace);
}
function drawOwn() {
  chips($('own'), Object.entries(OWN), cur.own, k => { cur.own = k; dirty = true; drawOwn(); });
  $('lentBox').hidden = cur.own === 'prestado'; $('fromBox').hidden = cur.own !== 'prestado';
}
function drawSeg() { chips($('seg'), Object.entries(STATES), cur.status, k => { cur.status = k; dirty = true; drawSeg(); }); $('readBox').hidden = cur.status !== 'leido'; }
function drawRead() {
  const opts = (el, first, list, val) => { el.replaceChildren(new Option(first, ''), ...list.map(([v, t]) => new Option(t, v))); el.value = val || ''; };
  const [y, m] = cur.read.split('-'), now = new Date().getFullYear(), years = [];
  for (let n = Math.max(now, +y || 0); n >= Math.min(1950, +y || 1950); n--) years.push([String(n), n]);
  opts($('readM'), 'Mes', MONTHS.map((t, n) => [String(n + 1).padStart(2, '0'), t]), m);
  opts($('readY'), 'Año', years, y);
}
function rate(n) {
  cur.rating = Math.min(10, Math.max(1, n)); dirty = true;
  if (cur.status === 'pendiente') { cur.status = 'leido'; drawSeg(); }
  drawArc();
}
$('less').onclick = () => rate((cur.rating || 1.5) - .5);
$('more').onclick = () => rate((cur.rating || .5) + .5);
for (let i = 1; i <= 10; i++) {
  const b = document.createElement('button'), a = Math.PI * (1 - (i - 1) / 9);
  b.type = 'button'; b.innerHTML = SUN.replace('class="sun" ', ''); b.setAttribute('aria-label', soles(i));
  b.style.left = 50 + 43 * Math.cos(a) + '%'; b.style.top = 86 - 72 * Math.sin(a) + '%';
  b.onclick = () => rate(i);
  $('arc').append(b);
}
$('arc').append(document.createElement('output'));
function drawArc() {
  const r = cur.rating || 0;
  $('arc').querySelectorAll('button:not(.step)').forEach((b, i) => { b.classList.toggle('on', i + 1 <= r); b.classList.toggle('half', i + .5 === r); b.setAttribute('aria-pressed', i + 1 === r); });
  const o = $('arc').querySelector('output'), n = document.createElement('b'); n.textContent = r || '–';
  o.replaceChildren(n, r ? (r === 1 ? 'Sol' : 'Soles') : 'Sin calificar');
  $('less').disabled = r <= 1; $('more').disabled = r === 10;
  $('unrate').style.visibility = r ? 'visible' : 'hidden';
}
$('unrate').onclick = () => { cur.rating = null; dirty = true; drawArc(); };
$('v-book').addEventListener('input', () => { dirty = true; });
const shotV = document.querySelector('#shot video');
let shotS = null, shotRun = 0;
function closeShot() { shotRun++; if (shotS) shotS.getTracks().forEach(t => t.stop()); shotS = null; shotV.srcObject = null; $('shot').hidden = true; }
$('photo').onclick = () => { history.pushState({ v: 'book' }, ''); openShot(); };
async function openShot() {
  closeShot();
  const run = shotRun; $('shotGo').disabled = true; $('shot').hidden = false;
  try {
    const s = await openCam(1, () => run === shotRun);
    if (!s) return;
    $('shotSwap').hidden = backCams.length < 2;
    shotS = s; shotV.srcObject = s; await shotV.play();
    if (run === shotRun) $('shotGo').disabled = false;
  } catch {
    if (run !== shotRun) return;
    history.back(); toast('No pude abrir la cámara. Revisá el permiso o elegí una foto de la galería.');
  }
}
shotV.onclick = () => refocus(shotS, 1);
$('shotSwap').onclick = () => { if (nextCam(shotS)) openShot(); };
$('shotNative').onclick = () => { $('shotFile').click(); history.back(); };
$('shotNo').onclick = () => history.back();
$('shotGo').onclick = () => {
  const w = shotV.videoWidth, hh = shotV.videoHeight; if (!w) return;
  // pasa el marco de la pantalla a los píxeles del video (object-fit: cover)
  const v = shotV.getBoundingClientRect(), f = $('frame').getBoundingClientRect(), k = Math.max(v.width / w, v.height / hh);
  const sx = Math.max(0, (f.left - v.left - (v.width - w * k) / 2) / k), sy = Math.max(0, (f.top - v.top - (v.height - hh * k) / 2) / k);
  const sw = Math.min(w - sx, f.width / k), sh = Math.min(hh - sy, f.height / k);
  const c = document.createElement('canvas'); c.height = Math.round(Math.min(800, sh)); c.width = Math.round(c.height * sw / sh);
  c.getContext('2d').drawImage(shotV, sx, sy, sw, sh, 0, 0, c.width, c.height);
  cur.cover = c.toDataURL('image/jpeg', .85); dirty = true; fillCover($('bCover'), cur);
  history.back(); toast('Tapa lista. No te olvides de guardar.');
};
$('gallery').onclick = () => $('photoFile').click();
$('refill').onclick = async () => {
  const isbn = toIsbn13($('f-isbn').value), title = $('f-title').value.trim(), author = $('f-author').value.trim(), t = cur;
  if (!isbn && !title) return toast('Escribí el título o el ISBN para buscar.');
  $('refill').disabled = true; $('refill').textContent = 'Buscando…'; $('cands').hidden = true;
  const { b, found, msg } = isbn ? await fetchBook(isbn) : { b: {}, found: false, msg: '' };
  const enough = found && b.summary && b.cover, more = !enough && title ? await byTitle(title, author) : null;
  $('refill').disabled = false; $('refill').textContent = 'Buscar datos';
  if (t !== cur || view !== 'book') return;
  const n = fillEmpty(b);
  if (more && more.list.length) {
    $('bookMsg').hidden = !more.failed; $('bookMsg').textContent = 'Un catálogo no respondió, así que la lista puede estar incompleta. Revisá tu clave de Google Books.';
    showCands(more.list);
    return toast('Elegí tu libro de la lista.');
  }
  const m = more && !found ? (more.failed ? 'No pude consultar todos los catálogos. Revisá la conexión y tu clave de Google Books.' : 'Tampoco apareció por título. Podés completarlo a mano y sacarle una foto a la tapa.') : msg;
  $('bookMsg').hidden = !m; $('bookMsg').textContent = m;
  toast(n ? 'Completé lo que faltaba. Revisalo y guardá.' : found ? 'No encontré datos nuevos.' : title ? 'No encontré ese libro.' : 'No está por ISBN. Escribí el título y buscá otra vez.');
  if (!found && !title) $('f-title').focus();
};
function fillEmpty(b) { // completa solo lo vacío: nunca pisa lo escrito
  let n = 0;
  for (const f of FIELDS) if (b[f] && !$('f-' + f).value.trim()) { $('f-' + f).value = b[f]; n++; }
  if (b.cover && !cur.cover) { cur.cover = b.cover; fillCover($('bCover'), cur); n++; cacheCover(cur); }
  if (n) dirty = true;
  return n;
}
function showCands(list) {
  $('candList').replaceChildren(...list.map(b => {
    const li = document.createElement('li'), r = document.createElement('button'); r.type = 'button'; r.className = 'row';
    const c = document.createElement('div'); c.className = 'cover'; fillCover(c, b);
    const i = document.createElement('div'); i.className = 'info';
    const t = document.createElement('b'); t.textContent = b.title;
    const s = document.createElement('small'); s.textContent = [b.author, b.publisher, b.year].filter(Boolean).join(', ');
    i.append(t, s); r.append(c, i);
    r.onclick = async () => {
      const t = cur; $('cands').hidden = true; $('ask').hidden = true; dirty = true;
      $('f-title').value = b.title; if (b.author) $('f-author').value = b.author;
      toast('Completando…'); const full = await enrich({ ...b }); if (t !== cur || view !== 'book') return;
      fillEmpty({ ...full, pages: '' }); // puede ser otra edición: las páginas no se copian
      toast('Datos cargados. Revisalos y guardá.'); scrollTo(0, 0);
    };
    li.append(r); return li;
  }));
  $('cands').hidden = false; scrollTo(0, 0);
}
$('ask').onsubmit = async e => {
  e.preventDefault();
  const q = $('askT').value.trim(), t = cur; if (!q) return;
  $('askT').blur(); $('askGo').disabled = true; $('askGo').textContent = 'Buscando…';
  const { list, failed } = await byTitle(q, '');
  $('askGo').disabled = false; $('askGo').textContent = 'Buscar';
  if (t !== cur || view !== 'book') return;
  if (list.length) return showCands(list);
  if (!$('f-title').value.trim()) $('f-title').value = q;
  dirty = true;
  toast(failed ? 'No pude consultar los catálogos. Revisá la conexión y la clave.' : 'No lo encontré. Te dejé el título cargado: sumale una foto de la tapa.');
};
$('candNo').onclick = () => { $('cands').hidden = true; };
$('photoFile').onchange = $('shotFile').onchange = async e => {
  const f = e.target.files[0], t = cur; e.target.value = ''; if (!f) return;
  try { t.cover = await shrink(f); dirty = true; if (t === cur) fillCover($('bCover'), t); } catch { toast('No pude leer esa imagen.'); }
};
async function saveBook() {
  for (const f of FIELDS) cur[f] = $('f-' + f).value.trim();
  cur[cur.own === 'prestado' ? 'lent' : 'from'] = ''; // solo vale el dato que corresponde
  const y = $('readY').value, m = $('readM').value;
  if (cur.status === 'leido' && m && !y) { toast('Elegí también el año.'); $('readY').focus(); return false; }
  cur.read = y ? y + (m ? '-' + m : '') : '';
  if (!cur.title) { toast('Falta el título.'); $('f-title').focus(); return false; }
  const isNew = !cur.id, rec = { ...cur, id: cur.id || newId(), added: cur.added || Date.now() };
  try { await store('readwrite', s => s.put(rec)); }
  catch { toast('No se pudo guardar. Puede faltar espacio en el celular.'); return false; }
  cur.id = rec.id; cur.added = rec.added;
  books = isNew ? [...books, rec] : books.map(b => b.id === rec.id ? rec : b);
  dirty = false; $('del').hidden = false; queue(rec.id);
  if (isNew && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  return true;
}
$('save').onclick = async () => { $('save').disabled = true; const ok = await saveBook(); $('save').disabled = false; if (ok) { toast('Guardado.'); history.back(); } };
$('del').onclick = async () => {
  if (!confirm('¿Borrar «' + cur.title + '» de tu biblioteca?')) return;
  const id = cur.id;
  try { await store('readwrite', s => s.delete(id)); } catch { return toast('No se pudo borrar.'); }
  books = books.filter(b => b.id !== id); dirty = false; queue(id); toast('Libro borrado.'); history.back();
};

/* ---------- compartir ---------- */
let card = null;
function wrap(x, text, w, max) {
  const out = []; let l = '';
  for (let word of String(text).split(/\s+/).filter(Boolean)) {
    while (x.measureText(word).width > w) { let n = word.length; while (x.measureText(word.slice(0, n)).width > w) n--; if (l) { out.push(l); l = ''; } out.push(word.slice(0, n)); word = word.slice(n); }
    const t = l ? l + ' ' + word : word;
    if (x.measureText(t).width > w) { out.push(l); l = word; } else l = t;
  }
  if (l) out.push(l);
  if (out.length > max) { out.length = max; let e = out[max - 1]; while (e && x.measureText(e + '…').width > w) e = e.slice(0, -1); out[max - 1] = e.trimEnd() + '…'; }
  return out;
}
function drawSun(x, cx, cy, r, color) {
  x.fillStyle = x.strokeStyle = color; x.lineWidth = r * .2; x.lineCap = 'round';
  x.beginPath(); x.arc(cx, cy, r * .5, 0, 7); x.fill();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; x.beginPath(); x.moveTo(cx + Math.cos(a) * r * .76, cy + Math.sin(a) * r * .76); x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); x.stroke(); }
}
async function makeCard(b) {
  const W = 1080, H = 1350, c = document.createElement('canvas'), x = c.getContext('2d'), serif = '"Garamond Soles",Garamond,Georgia,serif', [, paper, ink, soft, edge, off] = COLORS[color()], owner = conf('owner');
  try { await Promise.all([document.fonts.load('600 40px "Garamond Soles"'), document.fonts.load('italic 500 40px "Garamond Soles"')]); } catch { /* usa la del sistema */ }
  c.width = W; c.height = H; x.fillStyle = paper; x.fillRect(0, 0, W, H); x.textAlign = 'center';
  x.strokeStyle = edge; x.lineWidth = 3; x.strokeRect(30, 30, W - 60, H - 60); x.lineWidth = 1.5; x.strokeRect(42, 42, W - 84, H - 84);
  let img = null;
  if (b.cover.startsWith('data:')) try { img = await loadImg(b.cover); } catch { /* tapa de tela */ }
  const top = 310, bh = 450, base = top + bh; let bw = 300;
  if (img) bw = Math.min(420, bh * img.width / img.height);
  const bx = (W - bw) / 2;
  if (b.rating) for (let i = 0; i < 10; i++) {
    const a = Math.PI * (1 - i / 9), sx = W / 2 + 405 * Math.cos(a), sy = 560 - 425 * Math.sin(a);
    drawSun(x, sx, sy, 42, i + 1 <= b.rating ? '#f3b94f' : off);
    if (i + .5 === b.rating) { x.save(); x.beginPath(); x.rect(sx - 60, sy - 60, 60, 120); x.clip(); drawSun(x, sx, sy, 42, '#f3b94f'); x.restore(); }
  }
  // estante: libros a los dos lados de la tapa
  const spine = (sx, i) => { const [w, h, k] = SPINES[i % 12], sw = w * 2, sh = h * 2; x.fillStyle = CLOTH[k]; x.fillRect(sx, base - sh, sw, sh); x.fillStyle = '#3f424644'; for (const y of [16, 24, sh - 20]) x.fillRect(sx + 6, base - sh + y, sw - 12, 2); return sw + 4; };
  let n = 0, l = 120; while (l + SPINES[n % 12][0] * 2 < bx - 14) l += spine(l, n++);
  let q = bx + bw + 14; while (q + SPINES[n % 12][0] * 2 < W - 118) q += spine(q, n++);
  x.fillStyle = '#e6cfc0'; x.fillRect(100, base, W - 200, 14);
  x.save(); x.shadowColor = '#3f424640'; x.shadowBlur = 22; x.fillStyle = cloth(b); x.fillRect(bx, top, bw, bh); x.restore();
  if (img) { const k = Math.max(bw / img.width, bh / img.height), sw = bw / k, sh = bh / k; x.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, bx, top, bw, bh); }
  else {
    x.strokeStyle = '#3f424666'; x.lineWidth = 2; x.strokeRect(bx + 30, top + 18, bw - 48, bh - 36);
    x.fillStyle = ink; x.font = '600 46px ' + serif;
    const t = wrap(x, b.title, bw - 80, 7); t.forEach((s, i) => x.fillText(s, W / 2 + 6, top + bh / 2 - (t.length - 1) * 24 + i * 48 + 12));
  }
  let y = 862; const end = owner ? H - 130 : H - 75;
  x.fillStyle = ink;
  if (b.rating) { x.font = '600 66px ' + serif; x.fillText(soles(b.rating) + ' de 10', W / 2, y); y += 74; }
  x.font = '600 56px ' + serif;
  for (const t of wrap(x, b.title, 880, 2)) { x.fillText(t, W / 2, y); y += 58; }
  if (b.author) { x.fillStyle = soft; x.font = '32px system-ui,sans-serif'; x.fillText(wrap(x, b.author, 880, 1)[0], W / 2, y - 6); y += 58; }
  const rows = Math.floor((end - y) / 48) + 1;
  if (b.review && rows > 0) { x.fillStyle = ink; x.font = 'italic 500 42px ' + serif; for (const t of wrap(x, b.review, 840, rows)) { x.fillText(t, W / 2, y); y += 48; } }
  if (owner) { x.fillStyle = soft; x.font = 'italic 500 34px ' + serif; x.fillText('Ex libris ' + owner, W / 2, H - 68); }
  return new Promise((ok, no) => c.toBlob(z => z ? ok(z) : no(), 'image/jpeg', .92));
}
$('share').onclick = async () => {
  $('share').disabled = true;
  try {
    if ((dirty || !cur.id) && !await saveBook()) return;
    const b = { ...cur }, blob = await makeCard(b);
    card = new File([blob], 'soles.jpg', { type: 'image/jpeg' });
    if ($('shareImg').src) URL.revokeObjectURL($('shareImg').src);
    $('shareImg').src = URL.createObjectURL(blob);
    $('shareText').value = [(b.rating >= 7 ? 'Te recomiendo ' : '') + '*' + b.title + '*' + (b.author ? ', de ' + b.author : ''), b.rating ? '☀️ ' + soles(b.rating) + ' de 10' : '', b.review].filter(Boolean).join('\n\n');
    go('share');
  } catch { toast('No pude armar la tarjeta.'); } finally { $('share').disabled = false; }
};
$('shareGo').onclick = async () => {
  const d = { files: [card], text: $('shareText').value };
  if (navigator.canShare && navigator.canShare(d)) { try { await navigator.share(d); } catch (e) { if (e.name !== 'AbortError') toast('No se pudo compartir. Probá con «Solo texto».'); } }
  else { download(card, 'soles.jpg'); toast('Descargué la tarjeta para que la adjuntes en WhatsApp.'); }
};
$('shareTxt').onclick = () => { window.open('https://wa.me/?text=' + encodeURIComponent($('shareText').value), '_blank', 'noopener'); };

/* ---------- respaldo ---------- */
function download(blob, name) { const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000); }
$('exp').onclick = () => {
  if (!books.length) return toast('Todavía no hay libros para exportar.');
  download(new Blob([JSON.stringify({ app: 'soles', version: 1, books })], { type: 'application/json' }), 'soles-' + new Date().toISOString().slice(0, 10) + '.json');
  conf('backup', String(Date.now())); $('lastBk').textContent = 'Última copia: hoy';
};
$('imp').onclick = () => $('impFile').click();
$('impFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    if (j.app !== 'soles' || !Array.isArray(j.books)) throw 0;
    const recs = j.books.map(clean).filter(Boolean);
    if (!confirm('Se van a importar ' + recs.length + ' libros. Los que ya tengas se reemplazan por los del respaldo. ¿Seguimos?')) return;
    await store('readwrite', s => { recs.forEach(r => s.put(r)); });
    books = await store('readonly', s => s.getAll()); queue(...recs.map(x => x.id)); toast('Listo: ' + recs.length + ' libros importados.');
  } catch { toast('Ese archivo no es un respaldo de Soles.'); }
};
$('noKey').onclick = () => { $('gear').onclick(); $('key').scrollIntoView({ block: 'center' }); };
$('saveKey').onclick = async () => {
  const k = $('key').value.trim(), say = (m, bad) => { $('keyState').textContent = m; $('keyState').className = bad ? 'note err' : 'note'; };
  conf('gkey', k);
  if (!k) return say('No hay clave guardada.', true);
  say('Probando la clave…');
  try { say((await googleItems('isbn:9780307474728', k)).length ? 'Clave guardada y funcionando.' : 'Clave guardada. Google respondió, pero sin resultados de prueba.'); }
  catch (e) {
    say(e.message === '429' ? 'Clave guardada, pero se alcanzó el límite de consultas de Google por hoy.' : /^4/.test(e.message) ? 'Google rechazó la clave. Revisá que Books API esté habilitada y que el sitio permitido sea ' + location.origin + '/*' : 'Clave guardada, pero no pude probarla. Revisá la conexión.', true);
  }
};

/* ---------- copia automática en un repositorio privado de GitHub ---------- */
function clean(b) {
  if (!b || !b.title || !b.id) return null;
  const r = { id: /^[\w-]{1,60}$/.test(b.id) ? String(b.id) : newId(), added: +b.added || Date.now(), status: Object.hasOwn(STATES, b.status) ? b.status : 'pendiente', rating: Number.isInteger(b.rating * 2) && b.rating >= 1 && b.rating <= 10 ? b.rating : null, cover: safeCover(b.cover), own: b.own === 'prestado' ? 'prestado' : 'propio', read: /^\d{4}(-(0[1-9]|1[0-2]))?$/.test(b.read) ? b.read : '' };
  for (const k of FIELDS) r[k] = String(b[k] || '');
  return r;
}
let syncing = false, syncErr = '';
const linked = () => !!(conf('repo') && conf('token'));
const pending = () => { try { return JSON.parse(conf('pending') || '[]'); } catch { return []; } };
function queue(...ids) { conf('pending', JSON.stringify([...new Set([...pending(), ...ids])])); paintSync(); flush(); }
const unqueue = id => conf('pending', JSON.stringify(pending().filter(x => x !== id)));
async function gh(path, opt = {}, repo = conf('repo'), token = conf('token')) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 30000);
  try {
    return await fetch('https://api.github.com/repos/' + repo + path, { cache: 'no-store', signal: c.signal, ...opt, headers: { Accept: opt.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', Authorization: 'Bearer ' + token } });
  } finally { clearTimeout(t); }
}
const why = s => s === 401 ? 'La llave de GitHub venció o no es válida.' : s === 403 || s === 404 ? 'GitHub no da acceso. Revisá el repositorio y que la llave tenga permiso para escribir.' : 'GitHub no respondió bien (' + s + ').';
async function pushBook(id) {
  const file = '/contents/books/' + id + '.json', b = books.find(x => x.id === id), old = await gh(file);
  if (!old.ok && old.status !== 404) throw new Error(why(old.status));
  const sha = old.ok ? (await old.json()).sha : undefined;
  if (!b && !sha) return;
  const body = { message: b ? 'Guardar libro' : 'Borrar libro', sha };
  if (b) body.content = (await readUrl(new Blob([JSON.stringify(b)]))).split(',')[1];
  const r = await gh(file, { method: b ? 'PUT' : 'DELETE', body: JSON.stringify(body) });
  if (!r.ok) throw new Error(why(r.status));
}
async function flush() {
  if (syncing || !linked() || !pending().length) return;
  syncing = true; syncErr = ''; paintSync();
  try {
    let ids;
    while ((ids = pending()).length) {
      const id = ids[0], before = JSON.stringify(books.find(x => x.id === id));
      await pushBook(id);
      if (JSON.stringify(books.find(x => x.id === id)) === before) unqueue(id); // si cambió mientras subía, va de nuevo
      paintSync();
    }
    conf('synced', String(Date.now()));
  } catch (e) { syncErr = /GitHub/.test(e.message) ? e.message : 'Sin conexión. Se reintenta solo.'; }
  syncing = false; paintSync();
}
function paintSync() {
  const n = pending().length, on = linked();
  const m = !on ? 'Copia automática apagada: tus libros están solo en este celular.' : syncErr ? syncErr + ' Libros sin copiar: ' + n + '.' : n ? 'Copiando… quedan ' + n + '.' : 'Copia al día.';
  $('syncBar').textContent = m; $('syncBar').hidden = on && !syncErr && !n || !on && !books.length;
  $('syncState').textContent = m; $('syncState').className = syncErr ? 'note err' : 'note';
  $('unlink').hidden = !on; $('retry').hidden = !on || !n || syncing;
}
async function connect() {
  const repo = $('repo').value.trim().replace(/^https:\/\/github\.com\//, '').replace(/(\.git)?\/?$/, ''), token = $('token').value.trim() || conf('token');
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !token) return toast('Completá usuario/repositorio y la llave.');
  $('link').disabled = true; $('link').textContent = 'Conectando…';
  try {
    const r = await gh('', {}, repo, token);
    if (!r.ok) throw new Error(why(r.status));
    if (!(await r.json()).private) throw new Error('Ese repositorio de GitHub es público. Usá uno privado para tus libros.');
    const t = await gh('/git/trees/HEAD?recursive=1', {}, repo, token);
    if (!t.ok && t.status !== 404 && t.status !== 409) throw new Error(why(t.status)); // 404/409: todavía vacío
    const files = t.ok ? (await t.json()).tree.filter(f => /^books\/[\w-]+\.json$/.test(f.path)) : [];
    const there = new Set(files.map(f => f.path.slice(6, -5))), got = [];
    for (const f of files) {
      if (books.some(b => b.id === f.path.slice(6, -5))) continue;
      const x = await gh('/git/blobs/' + f.sha, { raw: true }, repo, token);
      if (!x.ok) throw new Error(why(x.status));
      const b = clean(await x.json()); if (b) got.push(b);
    }
    if (got.length) await store('readwrite', s => { got.forEach(b => s.put(b)); });
    const mine = books.filter(b => !there.has(b.id)).map(b => b.id);
    books = await store('readonly', s => s.getAll());
    conf('repo', repo); conf('token', token); $('token').value = ''; syncErr = '';
    toast(got.length ? 'Conectado. Recuperé ' + got.length + (got.length === 1 ? ' libro.' : ' libros.') : 'Conectado. La copia ya es automática.');
    queue(...mine);
  } catch (e) { toast(/GitHub/.test(e.message) ? e.message : 'No pude conectar. Revisá internet y probá de nuevo.'); }
  $('link').disabled = false; $('link').textContent = 'Conectar';
}
$('link').onclick = connect;
$('retry').onclick = flush;
$('owner').oninput = () => conf('owner', $('owner').value.trim());
$('unlink').onclick = () => { if (!confirm('¿Apagar la copia automática? Lo ya copiado queda en GitHub.')) return; conf('token', ''); paintSync(); };
addEventListener('online', flush);
document.addEventListener('visibilitychange', () => { if (!document.hidden) flush(); });

/* ---------- inicio ---------- */
(async () => {
  history.replaceState({ v: 'lib' }, '');
  try { books = await store('readonly', s => s.getAll()); } catch { toast('El navegador no deja guardar datos. ¿Estás en modo incógnito?'); }
  applyColor(); drawShelf(); paint('lib'); flush();
  if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
