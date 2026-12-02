/* Öğretmen Takip - uygulama kodu
   Veriler yalnızca bu cihazın tarayıcı veri tabanında (IndexedDB) saklanır.
   Hiçbir veri internete gönderilmez. */
'use strict';
(function () {

var APP_VERSION = '1.3.0';
var DB_NAME = 'ogretmenTakipDB';
var DB_VERSION = 3;
var FORMAT = 'ogretmen-takip-yedek';
var NONE = '—'; // —

/* ---------- İşaretleme düzenleri ---------- */
var PRESETS = {
  kd: { label: 'Kitap-Defter (— ✓ ± ✗)', states: [
    { s: NONE, c: 'none', t: 'Henüz işaretlenmedi' },
    { s: '✓', c: 'ok', t: 'Kitap ve defter ikisi de yanında' },
    { s: '±', c: 'half', t: 'Kitap veya defterden biri eksik' },
    { s: '✗', c: 'bad', t: 'Kitap ve defter ikisi de yok' } ] },
  yap: { label: 'Yaptı / Kısmen / Yapmadı (— ✓ ± ✗)', states: [
    { s: NONE, c: 'none', t: 'Henüz işaretlenmedi' },
    { s: '✓', c: 'ok', t: 'Yaptı' },
    { s: '±', c: 'half', t: 'Kısmen yaptı' },
    { s: '✗', c: 'bad', t: 'Yapmadı' } ] },
  var: { label: 'Var / Yok (— ✓ ✗)', states: [
    { s: NONE, c: 'none', t: 'Henüz işaretlenmedi' },
    { s: '✓', c: 'ok', t: 'Var' },
    { s: '✗', c: 'bad', t: 'Yok' } ] },
  artieksi: { label: 'Olumlu / Olumsuz (— + −)', states: [
    { s: NONE, c: 'none', t: 'Henüz işaretlenmedi' },
    { s: '+', c: 'ok', t: 'Olumlu' },
    { s: '−', c: 'bad', t: 'Olumsuz' } ] },
  puan: { label: 'Puan 1-5 (— 1 2 3 4 5)', states: [
    { s: NONE, c: 'none', t: 'Henüz işaretlenmedi' },
    { s: '1', c: 'pt', t: '1 puan' }, { s: '2', c: 'pt', t: '2 puan' },
    { s: '3', c: 'pt', t: '3 puan' }, { s: '4', c: 'pt', t: '4 puan' },
    { s: '5', c: 'pt', t: '5 puan' } ] }
};

var DEFAULT_CLASSES = ['6/A', '6/B', '6/C', '7/A', '7/B'];
var DEFAULT_CRITERIA = [
  { id: 'kd', name: 'Kitap-Defter', preset: 'kd' },
  { id: 'odev', name: 'Ödev', preset: 'yap' },
  { id: 'katilim', name: 'Katılım', preset: 'artieksi' },
  { id: 'davranis', name: 'Davranış', preset: 'artieksi' }
];

/* ---------- Görüş / tutanak türleri ---------- */
var NOTE_TYPES = {
  gorus: { label: 'Öğretmen görüşü', print: 'ÖĞRETMEN GÖRÜŞÜ', tpl: '' },
  gozlem: { label: 'Gözlem notu', print: 'GÖZLEM NOTU', tpl: '' },
  veli: { label: 'Veli görüşmesi', print: 'VELİ GÖRÜŞME TUTANAĞI',
    tpl: 'Görüşme şekli (yüz yüze / telefon): \nGörüşülen veli: \n\nGörüşülen konular:\n\n\nVelinin görüşleri:\n\n\nAlınan kararlar:\n' },
  tutanak: { label: 'Tutanak', print: 'TUTANAK',
    tpl: 'Olayın yeri ve saati: \n\nOlay:\n\n\nYapılan işlem:\n\n\nSonuç / Karar:\n\nİşbu tutanak tarafımızca düzenlenip imza altına alınmıştır.' },
  mektup: { label: 'Mektup / belge', print: 'MEKTUP / BELGE', tpl: '' },
  rapor: { label: 'Rapor / değerlendirme', print: 'ÖĞRENCİ DEĞERLENDİRME RAPORU',
    tpl: 'Akademik durum:\n\n\nSosyal ve duygusal durum:\n\n\nGüçlü yönleri:\n\n\nGeliştirilmesi gereken yönleri:\n\n\nÖneriler:\n' }
};
var NOTE_ORDER = ['gorus', 'gozlem', 'veli', 'tutanak', 'mektup', 'rapor'];
var MAX_PHOTOS = 12;      // bir kayda en fazla fotoğraf
var PHOTO_MAX_SIDE = 2000; // yazı okunabilsin diye uzun kenar en fazla 2000 piksel

/* ---------- Ders programı ---------- */
var DAY_NAMES = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
var DEFAULT_PERIODS = [
  { s: '08:30', e: '09:10' }, { s: '09:20', e: '10:00' }, { s: '10:10', e: '10:50' }, { s: '11:00', e: '11:40' },
  { s: '11:50', e: '12:30' }, { s: '13:10', e: '13:50' }, { s: '14:00', e: '14:40' }, { s: '14:50', e: '15:30' }
];
function defaultSchedule() { return { days: 5, periods: DEFAULT_PERIODS.slice(), slots: {} }; }

var CHART_COLORS = ['#1f6feb', '#1a8a3c', '#c42b2b', '#a15c00', '#7a3fc4', '#0f8a8a', '#c2187a', '#5b6778'];

/* ---------- Yardımcılar ---------- */
function $(s, r) { return (r || document).querySelector(s); }
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function pad(n) { return (n < 10 ? '0' : '') + n; }
function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function today() { return ymd(new Date()); }
function parseYmd(s) { var p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
function addDays(s, n) { var d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); }
function validDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return ymd(parseYmd(s)) === s;
}
function fmtLong(s) {
  try { return parseYmd(s).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' }); }
  catch (e) { return s; }
}
function fmtShort(s) {
  try { return parseYmd(s).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', weekday: 'short' }); }
  catch (e) { return s; }
}
function fmtDateTime(iso) {
  try { return new Date(iso).toLocaleString('tr-TR', { dateStyle: 'long', timeStyle: 'short' }); }
  catch (e) { return String(iso); }
}
function uid(p) {
  try { if (window.crypto && crypto.randomUUID) return p + '_' + crypto.randomUUID(); } catch (e) { /* devam */ }
  return p + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

/* ---------- Durum ---------- */
var db = null;
var S = {
  tab: 'gun', classId: null, date: today(), critId: null, histCount: 20,
  editClassId: null, profileId: null, repClassId: null, repType: 'all', repCount: 30,
  classes: [], students: [], criteria: [], marks: new Map(),
  notes: [], photos: [], schedule: defaultSchedule(), info: {},
  lastBackup: null, seeded: false, updateReady: false
};

function markKey(sid, date, cid) { return sid + '|' + date + '|' + cid; }
function getMark(sid, date, cid) { var m = S.marks.get(markKey(sid, date, cid)); return m ? m.v : NONE; }
function critById(id) { return S.criteria.find(function (c) { return c.id === id; }); }
function presetOf(crit) { return PRESETS[crit.preset] || PRESETS.kd; }
function stateOf(crit, v) {
  var st = presetOf(crit).states.find(function (x) { return x.s === v; });
  return st || { s: v, c: 'unk', t: 'Önceki düzenden: ' + v };
}
function nextSymbol(crit, cur) {
  var states = presetOf(crit).states;
  var i = states.findIndex(function (x) { return x.s === cur; });
  if (i < 0) return states[1].s;
  return states[(i + 1) % states.length].s;
}
function sortStudents(a, b) {
  var na = parseInt(a.no, 10), nb = parseInt(b.no, 10);
  var ha = !isNaN(na), hb = !isNaN(nb);
  if (ha && hb && na !== nb) return na - nb;
  if (ha !== hb) return ha ? -1 : 1;
  return String(a.name).localeCompare(String(b.name), 'tr');
}
function studentsOf(classId) { return S.students.filter(function (s) { return s.classId === classId; }).sort(sortStudents); }
function className(id) { var c = S.classes.find(function (x) { return x.id === id; }); return c ? c.name : '?'; }
function marksOfStudent(sid) {
  var out = [];
  S.marks.forEach(function (m) { if (m.studentId === sid) out.push(m); });
  return out;
}
function sortClasses() {
  S.classes.sort(function (a, b) {
    return (a.order - b.order) || String(a.name).localeCompare(String(b.name), 'tr', { numeric: true });
  });
}
function nextOrder() { return S.classes.reduce(function (m, c) { return Math.max(m, c.order || 0); }, 0) + 1; }

/* ---------- IndexedDB ---------- */
function openDB() {
  return new Promise(function (res, rej) {
    if (!window.indexedDB) { rej(new Error('Bu tarayıcıda IndexedDB yok.')); return; }
    var r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = function () {
      var d = r.result;
      // Eski sürümden gelenlerde var olan tablolara dokunulmaz; yalnızca eksikler eklenir.
      if (!d.objectStoreNames.contains('classes')) d.createObjectStore('classes', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('students')) d.createObjectStore('students', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('marks')) {
        var m = d.createObjectStore('marks', { keyPath: 'key' });
        m.createIndex('date', 'date');
      }
      if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta', { keyPath: 'key' });
      if (!d.objectStoreNames.contains('notes')) d.createObjectStore('notes', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('photos')) d.createObjectStore('photos', { keyPath: 'id' });
    };
    r.onsuccess = function () { res(r.result); };
    r.onerror = function () { rej(r.error || new Error('Veri tabanı açılamadı.')); };
    r.onblocked = function () { rej(new Error('Veri tabanı başka bir sekme tarafından engelleniyor.')); };
  });
}
function run(stores, mode, fn) {
  return new Promise(function (res, rej) {
    var t;
    try { t = db.transaction(stores, mode); } catch (e) { rej(e); return; }
    t.oncomplete = function () { res(); };
    t.onerror = function () { rej(t.error || new Error('Kayıt hatası')); };
    t.onabort = function () { rej(t.error || new Error('Kayıt iptal edildi')); };
    try { fn(t); } catch (e) { try { t.abort(); } catch (e2) { /* devam */ } rej(e); }
  });
}
function getAll(store) {
  return new Promise(function (res, rej) {
    var r = db.transaction(store, 'readonly').objectStore(store).getAll();
    r.onsuccess = function () { res(r.result); };
    r.onerror = function () { rej(r.error); };
  });
}
var queue = Promise.resolve();
function enqueue(fn) { var p = queue.then(fn); queue = p.catch(function () {}); return p; }
function putRecord(store, rec) { return enqueue(function () { return run([store], 'readwrite', function (t) { t.objectStore(store).put(rec); }); }); }

function loadAll() {
  return Promise.all([getAll('classes'), getAll('students'), getAll('marks'), getAll('meta'), getAll('notes'), getAll('photos')]).then(function (r) {
    S.classes = r[0]; sortClasses();
    S.students = r[1];
    S.marks = new Map(r[2].map(function (m) { return [m.key, m]; }));
    S.notes = r[4] || [];
    S.photos = r[5] || [];
    var meta = {};
    r[3].forEach(function (x) { meta[x.key] = x.value; });
    S.criteria = meta.criteria || [];
    S.schedule = cleanSchedule(meta.schedule) || defaultSchedule();
    S.info = (meta.info && typeof meta.info === 'object') ? meta.info : {};
    S.lastBackup = meta.lastBackup || null;
    S.seeded = !!meta.seeded;
  });
}
function seed() {
  return run(['classes', 'meta'], 'readwrite', function (t) {
    DEFAULT_CLASSES.forEach(function (n, i) { t.objectStore('classes').put({ id: uid('c'), name: n, order: i + 1 }); });
    t.objectStore('meta').put({ key: 'criteria', value: DEFAULT_CRITERIA });
    t.objectStore('meta').put({ key: 'seeded', value: true });
  });
}
function saveCriteria() { return putRecord('meta', { key: 'criteria', value: S.criteria }); }
function saveSchedule() { return putRecord('meta', { key: 'schedule', value: S.schedule }); }
function saveInfo() { return putRecord('meta', { key: 'info', value: S.info }); }

/* ---------- Puanlama (rapor ve grafik için) ----------
   ✓ / + / Var = 1, ± = 0,5, ✗ / − / Yok = 0, puan 1-5 → 0..1 */
function scoreOf(crit, v) {
  var st = stateOf(crit, v);
  if (st.c === 'ok') return 1;
  if (st.c === 'half') return 0.5;
  if (st.c === 'bad') return 0;
  if (st.c === 'pt') { var n = Number(st.s); return isFinite(n) ? (n - 1) / 4 : null; }
  return null;
}
function pct(x) { return x == null ? '—' : '%' + Math.round(x * 100); }
function inRange(d, from, to) { return (!from || d >= from) && (!to || d <= to); }
/* Öğrencinin bir aralıktaki özetini çıkarır: ölçüt başına işaret sayıları ve başarı oranı */
function studentSummary(sid, from, to) {
  var out = { byCrit: {}, total: { sum: 0, n: 0 } };
  S.criteria.forEach(function (c) { out.byCrit[c.id] = { counts: {}, n: 0, sum: 0, sn: 0 }; });
  S.marks.forEach(function (m) {
    if (m.studentId !== sid || !inRange(m.date, from, to)) return;
    var b = out.byCrit[m.criterionId], c = critById(m.criterionId);
    if (!b || !c) return;
    b.counts[m.v] = (b.counts[m.v] || 0) + 1; b.n++;
    var sc = scoreOf(c, m.v);
    if (sc != null) { b.sum += sc; b.sn++; out.total.sum += sc; out.total.n++; }
  });
  return out;
}
function rate(b) { return b && b.sn ? b.sum / b.sn : (b && b.n && b.sn === undefined ? b.sum / b.n : null); }
function weekStart(s) { var d = parseYmd(s); var wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return ymd(d); }
/* Haftalık gelişim: her ölçüt için haftalık ortalama başarı (0..1), ayrıca genel ortalama */
function weeklySeries(sid, from, to, maxWeeks) {
  var weeks = {}, any = false;
  S.marks.forEach(function (m) {
    if (m.studentId !== sid || !inRange(m.date, from, to)) return;
    var c = critById(m.criterionId); if (!c) return;
    var sc = scoreOf(c, m.v); if (sc == null) return;
    var w = weekStart(m.date);
    var W = weeks[w] || (weeks[w] = { all: { sum: 0, n: 0 } });
    var b = W[c.id] || (W[c.id] = { sum: 0, n: 0 });
    b.sum += sc; b.n++; W.all.sum += sc; W.all.n++; any = true;
  });
  if (!any) return null;
  var keys = Object.keys(weeks).sort();
  var first = keys[0], last = keys[keys.length - 1], labels = [];
  for (var w = first; w <= last; w = addDays(w, 7)) labels.push(w);
  if (maxWeeks && labels.length > maxWeeks) labels = labels.slice(labels.length - maxWeeks);
  var series = S.criteria.map(function (c, i) {
    return { name: c.name, color: CHART_COLORS[i % CHART_COLORS.length], values: labels.map(function (w) { var b = weeks[w] && weeks[w][c.id]; return b ? b.sum / b.n : null; }) };
  }).filter(function (s) { return s.values.some(function (v) { return v != null; }); });
  var overall = { name: 'Genel', color: '#1b2430', bold: true, values: labels.map(function (w) { var b = weeks[w] && weeks[w].all; return b && b.n ? b.sum / b.n : null; }) };
  return { labels: labels, series: series, overall: overall };
}
function chartSvg(data) {
  var W = 760, H = 280, L = 46, R = 14, T = 14, B = 44;
  var n = data.labels.length;
  var pw = W - L - R, ph = H - T - B;
  function x(i) { return n <= 1 ? L + pw / 2 : L + (pw * i) / (n - 1); }
  function y(v) { return T + ph * (1 - v); }
  var s = '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Haftalık gelişim grafiği">';
  [0, 0.25, 0.5, 0.75, 1].forEach(function (g) {
    s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(g) + '" y2="' + y(g) + '" stroke="#d9dfe8" stroke-width="1"/>' +
      '<text x="' + (L - 6) + '" y="' + (y(g) + 4) + '" text-anchor="end" font-size="12" fill="#5b6778">%' + (g * 100) + '</text>';
  });
  var step = Math.max(1, Math.ceil(n / 10));
  data.labels.forEach(function (w, i) {
    if (i % step !== 0 && i !== n - 1) return;
    var d = parseYmd(w);
    s += '<text x="' + x(i) + '" y="' + (H - B + 18) + '" text-anchor="middle" font-size="12" fill="#5b6778">' + pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '</text>';
  });
  s += '<text x="' + (L + pw / 2) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="12" fill="#5b6778">Hafta başlangıcı (Pazartesi)</text>';
  function line(sr) {
    var out = '', path = '', w = sr.bold ? 3.5 : 2;
    sr.values.forEach(function (v, i) {
      if (v == null) { path += ' '; return; }
      var prev = i > 0 ? sr.values[i - 1] : null;
      path += (prev == null ? 'M' : 'L') + x(i).toFixed(1) + ' ' + y(v).toFixed(1) + ' ';
      out += '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(v).toFixed(1) + '" r="' + (sr.bold ? 4 : 3) + '" fill="' + sr.color + '"/>';
    });
    return '<path d="' + path.trim() + '" fill="none" stroke="' + sr.color + '" stroke-width="' + w + '" stroke-linejoin="round" stroke-linecap="round"' + (sr.bold ? '' : ' opacity=".85"') + '/>' + out;
  }
  data.series.forEach(function (sr) { s += line(sr); });
  s += line(data.overall);
  return s + '</svg>';
}
function chartBlock(data) {
  if (!data) return '<p class="muted">Bu aralıkta grafiğe dönüştürülecek işaretleme yok.</p>';
  var leg = data.series.concat([data.overall]).map(function (sr) {
    return '<span class="lg"><i style="background:' + sr.color + '"></i>' + esc(sr.name) + '</span>';
  }).join('');
  return '<div class="chartwrap">' + chartSvg(data) + '</div><div class="chartlegend">' + leg + '</div>';
}

/* ---------- Görüş / tutanak yardımcıları ---------- */
function notesOf(sid) {
  return S.notes.filter(function (n) { return n.studentId === sid; }).sort(function (a, b) {
    return (b.date || '').localeCompare(a.date || '') || String(b.created || '').localeCompare(String(a.created || ''));
  });
}
function noteType(t) { return NOTE_TYPES[t] || NOTE_TYPES.gorus; }
function nl2br(s) { return esc(s).replace(/\n/g, '<br>'); }

/* ---------- Fotoğraflar (mektup, belge vb.) ----------
   Fotoğraflar küçültülüp JPEG olarak cihazdaki veri tabanında saklanır. */
var photoUrls = new Map();
function photosOf(noteId) {
  return S.photos.filter(function (p) { return p.noteId === noteId; }).sort(function (a, b) { return String(a.created).localeCompare(String(b.created)); });
}
function photoUrl(p) {
  var u = photoUrls.get(p.id);
  if (!u) { u = URL.createObjectURL(p.blob); photoUrls.set(p.id, u); }
  return u;
}
function forgetPhotoUrl(id) { var u = photoUrls.get(id); if (u) { URL.revokeObjectURL(u); photoUrls.delete(id); } }
function loadImage(blob) {
  return new Promise(function (res, rej) {
    var url = URL.createObjectURL(blob), img = new Image();
    img.onload = function () { res({ img: img, url: url }); };
    img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('Resim açılamadı (desteklenmeyen biçim olabilir).')); };
    img.src = url;
  });
}
function canvasBlob(cv) {
  return new Promise(function (res, rej) {
    cv.toBlob(function (b) { if (b) res(b); else rej(new Error('Resim kaydedilemedi.')); }, 'image/jpeg', 0.8);
  });
}
/* Resmi küçült (ve istenirse 90° döndür), JPEG'e çevir */
function processImage(blob, rotate) {
  return loadImage(blob).then(function (o) {
    var w = o.img.naturalWidth, h = o.img.naturalHeight;
    var k = Math.min(1, PHOTO_MAX_SIDE / Math.max(w, h));
    var tw = Math.round(w * k), th = Math.round(h * k);
    var rot = rotate ? ((rotate % 360) + 360) % 360 : 0;
    var cv = document.createElement('canvas');
    cv.width = (rot === 90 || rot === 270) ? th : tw;
    cv.height = (rot === 90 || rot === 270) ? tw : th;
    var g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
    g.translate(cv.width / 2, cv.height / 2);
    g.rotate(rot * Math.PI / 180);
    g.drawImage(o.img, -tw / 2, -th / 2, tw, th);
    URL.revokeObjectURL(o.url);
    return canvasBlob(cv).then(function (b) { return { blob: b, w: cv.width, h: cv.height }; });
  });
}
function makePhotoRecords(files, note) {
  var list = Array.prototype.slice.call(files || []).filter(function (f) { return f && /^image\//.test(f.type || 'image/'); });
  var out = [], i = 0;
  function next() {
    if (i >= list.length) return Promise.resolve(out);
    var f = list[i++];
    return processImage(f, 0).then(function (r) {
      out.push({ id: uid('p'), noteId: note.id, studentId: note.studentId, blob: r.blob, type: 'image/jpeg', w: r.w, h: r.h, created: new Date().toISOString() + '_' + pad(i) });
      return next();
    });
  }
  return next();
}
function blobToDataUrl(blob) {
  return new Promise(function (res, rej) {
    var r = new FileReader();
    r.onload = function () { res(String(r.result)); };
    r.onerror = function () { rej(r.error); };
    r.readAsDataURL(blob);
  });
}
function dataUrlToBlob(d) {
  var m = /^data:(image\/[a-z+.\-]+);base64,(.*)$/i.exec(d);
  if (!m) throw new Error('Fotoğraf verisi bozuk.');
  var bin = atob(m[2]), arr = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: m[1] });
}
function thumbsHtml(noteId, printMode) {
  var ps = photosOf(noteId);
  if (!ps.length) return '';
  if (printMode) return ps.map(function (p) { return '<div class="p-photo"><img src="' + photoUrl(p) + '" alt=""></div>'; }).join('');
  return '<div class="thumbs">' + ps.map(function (p) {
    return '<button class="thumb" data-action="viewPhoto" data-id="' + esc(p.id) + '" aria-label="Fotoğrafı büyüt"><img src="' + photoUrl(p) + '" alt="" loading="lazy"></button>';
  }).join('') + '</div>';
}
function schoolYearStart() {
  var d = new Date(), y = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1;
  return y + '-09-01';
}
function schoolYearLabel() { var y = Number(schoolYearStart().slice(0, 4)); return y + '-' + (y + 1); }

/* ---------- Ders programı yardımcıları ---------- */
function validTime(t) { return typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t); }
function cleanSchedule(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.periods)) return null;
  var periods = o.periods.filter(function (p) { return p && validTime(p.s) && validTime(p.e) && p.s < p.e; }).slice(0, 12)
    .map(function (p) { return { s: p.s, e: p.e }; });
  var days = (o.days === 6 || o.days === 7) ? o.days : 5;
  var slots = {};
  if (o.slots && typeof o.slots === 'object') {
    Object.keys(o.slots).forEach(function (k) {
      var m = /^([1-7])-(\d{1,2})$/.exec(k);
      if (!m || Number(m[2]) < 1 || Number(m[2]) > periods.length || Number(m[1]) > days) return;
      if (typeof o.slots[k] === 'string' && o.slots[k].length <= 100) slots[k] = o.slots[k];
    });
  }
  return { days: days, periods: periods, slots: slots };
}
function nowMinutes(d) { return d.getHours() * 60 + d.getMinutes(); }
function toMin(t) { var p = t.split(':'); return Number(p[0]) * 60 + Number(p[1]); }
function dayIndex(d) { return ((d.getDay() + 6) % 7) + 1; } // Pazartesi = 1
/* Şu an hangi derse girildiğini bulur. Ders başlamadan 15 dakika önceden itibaren o ders sayılır. */
function currentLesson(now) {
  now = now || new Date();
  var sch = S.schedule, day = dayIndex(now), t = nowMinutes(now);
  if (!sch || day > sch.days) return null;
  var best = null;
  sch.periods.forEach(function (p, i) {
    var cid = sch.slots[day + '-' + (i + 1)];
    if (!cid || !S.classes.some(function (c) { return c.id === cid; })) return;
    var s = toMin(p.s), e = toMin(p.e);
    if (t >= s && t < e) best = best && best.now ? best : { now: true, period: i + 1, p: p, classId: cid };
    else if (t < s && s - t <= 15 && !best) best = { now: false, period: i + 1, p: p, classId: cid };
  });
  return best;
}
function nextLessonToday(now) {
  now = now || new Date();
  var sch = S.schedule, day = dayIndex(now), t = nowMinutes(now), out = null;
  if (!sch || day > sch.days) return null;
  sch.periods.forEach(function (p, i) {
    var cid = sch.slots[day + '-' + (i + 1)];
    if (out || !cid || !S.classes.some(function (c) { return c.id === cid; })) return;
    if (toMin(p.s) > t) out = { period: i + 1, p: p, classId: cid };
  });
  return out;
}
function autoSelectClass() {
  var cur = currentLesson();
  if (cur) { S.classId = cur.classId; S.editClassId = cur.classId; return cur; }
  return null;
}

/* ---------- Yazdırma ---------- */
function printDoc(title, body, landscape) {
  var root = $('#print-root');
  if (!root) { root = document.createElement('div'); root.id = 'print-root'; document.body.appendChild(root); }
  root.innerHTML = '<style>@page{size:A4 ' + (landscape ? 'landscape' : 'portrait') + ';margin:14mm}</style>' + body;
  var oldTitle = document.title;
  document.title = title; // PDF olarak kaydedilince dosya adı bu olur
  var restore = function () { document.title = oldTitle; window.removeEventListener('afterprint', restore); };
  window.addEventListener('afterprint', restore);
  if (typeof window.print !== 'function') { toast('Bu cihazda yazdırma desteklenmiyor.', true); return; }
  setTimeout(function () {
    try { window.print(); } catch (e) { toast('Yazdırma açılamadı: ' + (e && e.message ? e.message : e), true); }
  }, 80);
}
function printHeader(title, sub) {
  var info = S.info || {};
  return '<div class="p-head">' + (info.school ? '<div class="p-school">' + esc(info.school) + '</div>' : '') +
    '<div class="p-title">' + esc(title) + '</div>' + (sub ? '<div class="p-sub">' + esc(sub) + '</div>' : '') + '</div>';
}
function signBlock(names) {
  var list = (names && names.length) ? names : [teacherLine()];
  return '<div class="p-signs">' + list.map(function (n) {
    return '<div class="p-sign"><div class="p-signname">' + nl2br(String(n).replace(/,\s*/, '\n')) + '</div><div class="p-signline">İmza</div></div>';
  }).join('') + '</div>';
}
function fmtDot(s) { try { var d = parseYmd(s); return pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear(); } catch (e) { return s; } }
function noteParticipants(n) { return String(n.participants || '').split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean); }
function noteHtml(n, st, standalone, withPhotos) {
  var T = noteType(n.type);
  var h = '';
  if (standalone) {
    h += printHeader(T.print, '');
    h += '<table class="p-info"><tr><th>Öğrencinin adı soyadı</th><td>' + esc(st.name) + '</td><th>Sınıfı / No</th><td>' + esc(className(st.classId)) + (st.no ? ' / ' + esc(st.no) : '') + '</td></tr>' +
      '<tr><th>Tarih</th><td>' + esc(fmtDot(n.date)) + '</td><th>Konu</th><td>' + esc(n.title || '—') + '</td></tr></table>';
    if (n.text) h += '<div class="p-text">' + nl2br(n.text) + '</div>';
    h += signBlock(noteParticipants(n));
    if (photosOf(n.id).length) h += '<div class="p-photos"><h3>Ekler (' + photosOf(n.id).length + ' fotoğraf)</h3>' + thumbsHtml(n.id, true) + '</div>';
  } else {
    h += '<div class="p-note"><div class="p-notehead"><b>' + esc(T.label) + '</b> · ' + esc(fmtDot(n.date)) + (n.title ? ' · ' + esc(n.title) : '') + '</div>' +
      (n.text ? '<div class="p-text">' + nl2br(n.text) + '</div>' : '') +
      (withPhotos ? thumbsHtml(n.id, true) : (photosOf(n.id).length ? '<div class="p-note-s">(' + photosOf(n.id).length + ' fotoğraf eki var)</div>' : '')) + '</div>';
  }
  return h;
}

/* ---------- İşaret yazma (anında ekrana, sıralı kayda) ---------- */
function setMark(sid, date, cid, v) {
  var key = markKey(sid, date, cid);
  var prev = S.marks.get(key);
  var rec = null;
  if (v === NONE) { S.marks.delete(key); }
  else { rec = { key: key, studentId: sid, date: date, criterionId: cid, v: v, updated: new Date().toISOString() }; S.marks.set(key, rec); }
  return enqueue(function () {
    return run(['marks'], 'readwrite', function (t) {
      var os = t.objectStore('marks');
      if (rec) os.put(rec); else os.delete(key);
    });
  }).catch(function (e) {
    if (prev) S.marks.set(key, prev); else S.marks.delete(key);
    render(true);
    toast('Kayıt yapılamadı: ' + (e && e.message ? e.message : e), true);
  });
}

/* ---------- Ekran yardımcıları ---------- */
var toastTimer = null;
function toast(msg, isErr) {
  var el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.className = isErr ? 'error' : '';
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.hidden = true; }, isErr ? 6000 : 2600);
}
var pending = null;
function modal(html, wide) {
  var root = $('#modal-root');
  root.innerHTML = '<div class="backdrop"><div class="dialog' + (wide ? ' wide' : '') + '" role="dialog" aria-modal="true">' + html + '</div></div>';
  var f = root.querySelector('input:not([type=hidden]),textarea,select');
  if (f) setTimeout(function () { try { f.focus(); } catch (e) { /* devam */ } }, 60);
}
function closeModal() { $('#modal-root').innerHTML = ''; pending = null; }
/* Uzun metin yazılan formlarda yanlışlıkla "Vazgeç"e basılırsa yazılanlar kaybolmasın */
function formDirty() {
  if (!pending || pending.kind !== 'form' || !pending.guard) return false;
  var f = $('#mform');
  if (!f) return false;
  return pending.fields.some(function (fd) {
    var inp = f.elements[fd.name];
    return inp && String(inp.value) !== String(fd.value == null ? '' : fd.value);
  });
}
function okToDiscard() { return !formDirty() || window.confirm('Yazdıklarınız kaydedilmeyecek. Çıkmak istediğinize emin misiniz?'); }
function cancelModal() {
  if (!pending) { closeModal(); return; }
  if (!okToDiscard()) return;
  var p = pending; closeModal();
  p.resolve(p.kind === 'form' ? null : false);
}
function confirmBox(o) {
  return new Promise(function (resolve) {
    pending = { kind: 'confirm', resolve: resolve };
    modal('<h2>' + esc(o.title) + '</h2><p>' + (o.html || esc(o.text || '')) + '</p>' +
      '<div class="btnrow"><button class="btn" data-mclose="0">Vazgeç</button>' +
      '<button class="btn ' + (o.danger ? 'danger' : 'primary') + '" data-mclose="1">' + esc(o.ok || 'Tamam') + '</button></div>');
  });
}
function fieldHtml(f) {
  var id = 'f_' + f.name, ctl;
  if (f.type === 'select') {
    ctl = '<select id="' + id + '" name="' + f.name + '">' + f.options.map(function (o) {
      return '<option value="' + esc(o.value) + '"' + (o.value === f.value ? ' selected' : '') + '>' + esc(o.label) + '</option>';
    }).join('') + '</select>';
  } else if (f.type === 'textarea') {
    ctl = '<textarea id="' + id + '" name="' + f.name + '" rows="' + (f.rows || 5) + '" placeholder="' + esc(f.placeholder || '') + '">' + esc(f.value || '') + '</textarea>';
  } else if (f.type === 'photos') {
    ctl = '<input id="' + id + '" name="' + f.name + '" type="file" accept="image/*" multiple>';
  } else if (f.type === 'date') {
    ctl = '<input id="' + id + '" name="' + f.name + '" type="date" value="' + esc(f.value || '') + '">';
  } else {
    ctl = '<input id="' + id + '" name="' + f.name + '" type="text" value="' + esc(f.value || '') + '" placeholder="' + esc(f.placeholder || '') + '" inputmode="' + (f.inputmode || 'text') + '" autocomplete="off">';
  }
  return '<label class="field" for="' + id + '"><span>' + esc(f.label) + '</span>' + ctl + (f.hint ? '<small class="muted">' + esc(f.hint) + '</small>' : '') + '</label>';
}
function formBox(o) {
  return new Promise(function (resolve) {
    pending = { kind: 'form', resolve: resolve, validate: o.validate, fields: o.fields, guard: !!o.guard };
    modal('<h2>' + esc(o.title) + '</h2>' + (o.text ? '<p class="muted">' + esc(o.text) + '</p>' : '') +
      '<form id="mform" novalidate>' + o.fields.map(fieldHtml).join('') +
      '<div class="err" id="merr" hidden></div>' +
      '<div class="btnrow"><button type="button" class="btn" data-mclose="0">Vazgeç</button>' +
      '<button type="submit" class="btn primary">' + esc(o.ok || 'Kaydet') + '</button></div></form>', o.wide);
  });
}

/* ---------- Görünümler ---------- */
function chips(items, activeId, action) {
  return '<div class="chips">' + items.map(function (i) {
    return '<button class="chip' + (i.id === activeId ? ' active' : '') + '" data-action="' + action + '" data-id="' + esc(i.id) + '">' + esc(i.name) + '</button>';
  }).join('') + '</div>';
}
function cellBtn(sid, date, crit) {
  var v = getMark(sid, date, crit.id);
  var st = stateOf(crit, v);
  return '<button class="cell ' + st.c + '" data-action="cycle" data-sid="' + esc(sid) + '" data-date="' + esc(date) + '" data-cid="' + esc(crit.id) + '" aria-label="' + esc(crit.name + ': ' + st.t) + '">' + esc(v) + '</button>';
}
function emptyState(title, text, btnLabel, action, extra) {
  return '<div class="empty card"><h2>' + esc(title) + '</h2><p>' + esc(text) + '</p>' +
    (btnLabel ? '<button class="btn primary" data-action="' + action + '" ' + (extra || '') + '>' + esc(btnLabel) + '</button>' : '') + '</div>';
}
function ensureSelection() {
  if (!S.classes.some(function (c) { return c.id === S.classId; })) S.classId = S.classes.length ? S.classes[0].id : null;
  if (!S.classes.some(function (c) { return c.id === S.editClassId; })) S.editClassId = S.classId;
  if (!S.criteria.some(function (c) { return c.id === S.critId; })) S.critId = S.criteria.length ? S.criteria[0].id : null;
}

function viewGun() {
  if (!S.classes.length) return emptyState('Henüz sınıf yok', 'Önce Düzenle sekmesinden bir sınıf ekleyin.', 'Düzenle sekmesine git', 'tab', 'data-tab="duzenle"');
  if (!S.criteria.length) return emptyState('Hiç ölçüt yok', 'Düzenle sekmesinden bir ölçüt (örn. Kitap-Defter) ekleyin.', 'Düzenle sekmesine git', 'tab', 'data-tab="duzenle"');
  var studs = studentsOf(S.classId);
  var t = today();
  var badge = S.date < t ? '<span class="pastbadge">Geçmiş tarih</span>' : (S.date > t ? '<span class="pastbadge">İleri tarih</span>' : '');
  var h = chips(S.classes, S.classId, 'selClass');
  h += '<div class="daterow"><button class="btn" data-action="prevDay" aria-label="Önceki gün">◀</button>' +
    '<input type="date" id="dateInput" value="' + esc(S.date) + '" data-change="setDate">' +
    '<button class="btn" data-action="nextDay" aria-label="Sonraki gün">▶</button>' +
    '<button class="btn" data-action="todayDay">Bugün</button></div>' +
    '<div class="datelabel">' + esc(fmtLong(S.date)) + badge + '</div>';
  if (S.date === t) {
    var cur = currentLesson();
    if (cur && cur.classId !== S.classId) {
      h += '<div class="hint">Programa göre ' + (cur.now ? 'şu an' : 'birazdan') + ' <b>' + esc(className(cur.classId)) + '</b> (' + cur.period + '. ders, ' + esc(cur.p.s) + '–' + esc(cur.p.e) + ')' +
        ' <button class="btn small" data-action="selClass" data-id="' + esc(cur.classId) + '">Bu sınıfa geç</button></div>';
    }
  }
  if (!studs.length) {
    return h + emptyState(className(S.classId) + ' sınıfında öğrenci yok', 'Düzenle sekmesinden öğrenci ekleyebilirsiniz.', 'Öğrenci eklemeye git', 'gotoEditClass', 'data-id="' + esc(S.classId) + '"');
  }
  h += '<div class="tablewrap"><table><thead><tr><th class="corner" colspan="2">' + esc(className(S.classId)) + ' (' + studs.length + ')</th>';
  S.criteria.forEach(function (c) {
    var counts = {}, unmarked = 0;
    studs.forEach(function (s) { var v = getMark(s.id, S.date, c.id); if (v === NONE) unmarked++; else counts[v] = (counts[v] || 0) + 1; });
    var cnt = Object.keys(counts).map(function (k) { return esc(k) + counts[k]; }).join(' ');
    var fill = presetOf(c).states[1].s;
    h += '<th>' + esc(c.name) + '<div class="cnt">' + cnt + (cnt ? ' · ' : '') + NONE + unmarked + '</div>' +
      '<button class="btn small" data-action="fillAll" data-cid="' + esc(c.id) + '">Boşlar ' + esc(fill) + '</button></th>';
  });
  h += '</tr></thead><tbody>';
  studs.forEach(function (s) {
    h += '<tr><th class="sno">' + esc(s.no || '') + '</th><th class="sname"><button class="namebtn" data-action="profile" data-sid="' + esc(s.id) + '">' + esc(s.name) + '</button></th>';
    S.criteria.forEach(function (c) { h += '<td>' + cellBtn(s.id, S.date, c) + '</td>'; });
    h += '</tr>';
  });
  h += '</tbody></table></div>';
  h += '<div class="legend">';
  S.criteria.forEach(function (c) {
    h += '<div><b>' + esc(c.name) + ':</b> ' + presetOf(c).states.map(function (x) { return esc(x.s) + ' ' + esc(x.t); }).join(' · ') + '</div>';
  });
  h += '<div>Bir kutuya dokundukça sıradaki işarete geçer ve hemen kaydedilir. Öğrenci adına dokunarak profilini açabilirsiniz.</div></div>';
  return h;
}

function viewProfil() {
  var st = S.students.find(function (x) { return x.id === S.profileId; });
  if (!st) { S.profileId = null; return viewGun(); }
  var ms = marksOfStudent(st.id);
  var h = '<div class="back"><button class="btn" data-action="closeProfile">← Geri</button></div>';
  h += '<div class="card"><h2>' + esc(st.name) + '</h2><p class="muted">Sınıf: ' + esc(className(st.classId)) + (st.no ? ' · No: ' + esc(st.no) : '') + '</p>' +
    (st.note ? '<p>' + esc(st.note).replace(/\n/g, '<br>') + '</p>' : '') +
    '<div class="btnrow" style="justify-content:flex-start"><button class="btn" data-action="editStudent" data-sid="' + esc(st.id) + '">Bilgileri düzenle</button>' +
    '<button class="btn primary" data-action="printStudent" data-sid="' + esc(st.id) + '">🖨 Öğrenci raporu yazdır</button></div></div>';

  // Görüş, tutanak ve raporlar
  var notes = notesOf(st.id);
  h += '<div class="card"><h2>Görüş, tutanak ve raporlar</h2><div class="btnrow" style="justify-content:flex-start;margin-top:4px">' +
    NOTE_ORDER.map(function (k) { return '<button class="btn small" data-action="addNote" data-type="' + k + '" data-sid="' + esc(st.id) + '">+ ' + esc(NOTE_TYPES[k].label) + '</button>'; }).join('') + '</div>';
  if (!notes.length) h += '<p class="muted small" style="margin-top:12px">Henüz yazılmış bir görüş, tutanak veya rapor yok. Yukarıdaki düğmelerle ekleyebilirsiniz; tutanak, veli görüşmesi ve rapor için hazır şablon gelir. Mektup, dilekçe gibi kâğıtların fotoğrafını \"Mektup / belge\" ile ekleyebilirsiniz.</p>';
  notes.forEach(function (n) {
    var T = noteType(n.type), txt = String(n.text || ''), long = txt.length > 280;
    h += '<div class="note"><div class="notehead"><span class="ntype t-' + esc(n.type) + '">' + esc(T.label) + '</span> <b>' + esc(fmtDot(n.date)) + '</b>' +
      (n.title ? ' · ' + esc(n.title) : '') + '</div>' +
      (txt ? '<div class="notebody">' + nl2br(long ? txt.slice(0, 280) + '…' : txt) + '</div>' : '') +
      thumbsHtml(n.id) +
      '<div class="btnrow" style="justify-content:flex-start;margin-top:6px">' +
      (long ? '<button class="btn small" data-action="viewNote" data-id="' + esc(n.id) + '">Tamamını oku</button>' : '') +
      '<button class="btn small" data-action="editNote" data-id="' + esc(n.id) + '">Düzenle</button>' +
      '<label class="btn small filebtn">📷 Fotoğraf ekle<input type="file" accept="image/*" multiple data-change="addPhotos" data-id="' + esc(n.id) + '"></label>' +
      '<button class="btn small" data-action="printNote" data-id="' + esc(n.id) + '">🖨 Yazdır</button>' +
      '<button class="btn small" data-action="deleteNote" data-id="' + esc(n.id) + '">Sil</button></div></div>';
  });
  h += '</div>';

  // Gelişim grafiği
  h += '<div class="card"><h2>Gelişim grafiği</h2><p class="muted small">Her nokta o haftadaki ortalama başarıdır (✓/+ = %100, ± = %50, ✗/− = %0; puanlarda 1 = %0, 5 = %100). Kalın siyah çizgi tüm ölçütlerin ortalamasıdır. Son 20 hafta gösterilir.</p>' +
    chartBlock(weeklySeries(st.id, null, null, 20)) + '</div>';

  var sum = studentSummary(st.id, null, null);
  h += '<div class="card"><h2>Özet (tüm kayıtlar)</h2>';
  if (!S.criteria.length) h += '<p class="muted">Ölçüt yok.</p>';
  S.criteria.forEach(function (c) {
    var b = sum.byCrit[c.id];
    var txt = countsText(b, c);
    h += '<p><b>' + esc(c.name) + ':</b> ' + (b.n ? txt + ' <span class="muted">(' + b.n + ' kayıt · başarı ' + pct(rate(b)) + ')</span>' : '<span class="muted">kayıt yok</span>') + '</p>';
  });
  if (sum.total.n) h += '<p><b>Genel başarı: ' + pct(rate(sum.total)) + '</b></p>';
  h += '</div>';
  var dateSet = {};
  ms.forEach(function (m) { dateSet[m.date] = true; });
  var dates = Object.keys(dateSet).sort().reverse();
  h += '<div class="card"><h2>Tarihli geçmiş</h2>';
  if (!dates.length) h += '<p class="muted">Bu öğrenci için henüz kayıt yok.</p>';
  else {
    h += '<div class="tablewrap"><table><thead><tr><th>Tarih</th>' + S.criteria.map(function (c) { return '<th>' + esc(c.name) + '</th>'; }).join('') + '</tr></thead><tbody>';
    dates.forEach(function (d) {
      h += '<tr><th class="sname" style="position:static;min-width:150px"><button class="namebtn" data-action="openDate" data-date="' + esc(d) + '" data-sid="' + esc(st.id) + '">' + esc(fmtShort(d)) + ' ' + esc(d.slice(0, 4)) + '</button></th>';
      S.criteria.forEach(function (c) { h += '<td>' + cellBtn(st.id, d, c) + '</td>'; });
      h += '</tr>';
    });
    h += '</tbody></table></div><p class="muted small">Tarihe dokunursanız o günün sınıf listesi açılır. Kutulara dokunarak yanlış işareti düzeltebilirsiniz.</p>';
  }
  return h + '</div>';
}

function viewGecmis() {
  if (!S.classes.length) return emptyState('Henüz sınıf yok', 'Önce Düzenle sekmesinden sınıf ekleyin.');
  if (!S.criteria.length) return emptyState('Hiç ölçüt yok', 'Önce Düzenle sekmesinden ölçüt ekleyin.');
  var crit = critById(S.critId);
  var studs = studentsOf(S.classId);
  var h = chips(S.classes, S.classId, 'selClass') + chips(S.criteria, S.critId, 'selCrit');
  var ids = {};
  studs.forEach(function (s) { ids[s.id] = true; });
  var dateSet = {};
  S.marks.forEach(function (m) { if (ids[m.studentId] && m.criterionId === crit.id) dateSet[m.date] = true; });
  var all = Object.keys(dateSet).sort().reverse();
  var dates = all.slice(0, S.histCount);
  if (!studs.length) return h + emptyState('Bu sınıfta öğrenci yok', 'Düzenle sekmesinden öğrenci ekleyin.');
  h += '<div class="btnrow" style="justify-content:flex-start;margin:4px 0 8px"><button class="btn primary" data-action="printClass">🖨 ' + esc(className(S.classId)) + ' sınıf raporu yazdır</button></div>';
  if (!dates.length) return h + emptyState('Kayıt yok', esc(className(S.classId)) + ' sınıfı için "' + crit.name + '" ölçütünde henüz işaretleme yapılmamış.');
  h += '<p class="muted small">' + esc(className(S.classId)) + ' · ' + esc(crit.name) + ' · ' + all.length + ' günlük kayıt. Gün başlığına dokunursanız o günün listesi açılır.</p>';
  h += '<div class="tablewrap"><table><thead><tr><th class="corner" colspan="2">Öğrenci</th>';
  dates.forEach(function (d) { h += '<th><button class="btn small" data-action="openDate" data-date="' + esc(d) + '">' + esc(fmtShort(d)) + '</button></th>'; });
  h += '</tr></thead><tbody>';
  studs.forEach(function (s) {
    h += '<tr><th class="sno">' + esc(s.no || '') + '</th><th class="sname"><button class="namebtn" data-action="profile" data-sid="' + esc(s.id) + '">' + esc(s.name) + '</button></th>';
    dates.forEach(function (d) { h += '<td>' + cellBtn(s.id, d, crit) + '</td>'; });
    h += '</tr>';
  });
  h += '</tbody></table></div>';
  if (all.length > dates.length) h += '<div class="btnrow" style="justify-content:center"><button class="btn" data-action="moreHist">Daha eski kayıtları göster</button></div>';
  return h;
}

function viewDuzenle() {
  var I = S.info || {};
  var h = '<div class="card"><h2>Rapor bilgileri</h2><p class="muted small">Yazdırılan rapor ve tutanakların başlığında ve imza yerinde kullanılır.</p>' +
    '<p>Okul: <b>' + esc(I.school || '—') + '</b><br>Öğretmen: <b>' + esc(I.teacher || '—') + '</b>' + (I.branch ? ' · ' + esc(I.branch) : '') + '</p>' +
    '<div class="btnrow" style="justify-content:flex-start"><button class="btn" data-action="editInfo">Rapor bilgilerini düzenle</button></div></div>';
  h += '<div class="card"><h2>Sınıflar</h2>';
  if (!S.classes.length) h += '<p class="muted">Henüz sınıf yok.</p>';
  S.classes.forEach(function (c) {
    var n = studentsOf(c.id).length;
    h += '<div class="row"><div class="grow"><b>' + esc(c.name) + '</b> <span class="muted">(' + n + ' öğrenci)</span></div>' +
      '<button class="btn small" data-action="renameClass" data-id="' + esc(c.id) + '">Adını değiştir</button>' +
      '<button class="btn small" data-action="deleteClass" data-id="' + esc(c.id) + '">Sil</button></div>';
  });
  h += '<div class="btnrow" style="justify-content:flex-start"><button class="btn primary" data-action="addClass">+ Sınıf ekle</button></div></div>';

  h += '<div class="card"><h2>Öğrenciler</h2>';
  if (!S.classes.length) h += '<p class="muted">Önce bir sınıf ekleyin.</p>';
  else {
    h += chips(S.classes, S.editClassId, 'selEditClass');
    var studs = studentsOf(S.editClassId);
    if (!studs.length) h += '<p class="muted">' + esc(className(S.editClassId)) + ' sınıfında öğrenci yok.</p>';
    studs.forEach(function (s) {
      h += '<div class="row"><div class="grow"><span class="no">' + esc(s.no || '') + '</span> ' + esc(s.name) + (s.note ? ' <span class="muted small">· not var</span>' : '') + '</div>' +
        '<button class="btn small" data-action="profile" data-sid="' + esc(s.id) + '">Profil</button>' +
        '<button class="btn small" data-action="editStudent" data-sid="' + esc(s.id) + '">Düzenle</button>' +
        '<button class="btn small" data-action="deleteStudent" data-sid="' + esc(s.id) + '">Sil</button></div>';
    });
    h += '<div class="btnrow" style="justify-content:flex-start"><button class="btn primary" data-action="addStudent">+ Öğrenci ekle</button>' +
      '<button class="btn" data-action="bulkAdd">Toplu öğrenci ekle</button></div>';
  }
  h += '</div>';

  h += '<div class="card"><h2>Ölçütler (işaretleme sütunları)</h2><p class="muted small">Ölçüt adını ve işaret düzenini sonradan değiştirebilirsiniz. Düzen değişince eski işaretler silinmez.</p>';
  S.criteria.forEach(function (c) {
    h += '<div class="row"><div class="grow"><b>' + esc(c.name) + '</b><div class="muted small">' + esc(presetOf(c).label) + '</div></div>' +
      '<button class="btn small" data-action="editCrit" data-id="' + esc(c.id) + '">Düzenle</button>' +
      '<button class="btn small" data-action="deleteCrit" data-id="' + esc(c.id) + '">Sil</button></div>';
  });
  h += '<div class="btnrow" style="justify-content:flex-start"><button class="btn primary" data-action="addCrit">+ Ölçüt ekle</button></div></div>';
  return h;
}

function viewYedek() {
  var nm = S.marks.size;
  var h = '<div class="card"><h2>Verileriniz</h2><div class="statgrid">' +
    '<div class="stat"><b>' + S.classes.length + '</b>sınıf</div><div class="stat"><b>' + S.students.length + '</b>öğrenci</div>' +
    '<div class="stat"><b>' + nm + '</b>işaretleme</div><div class="stat"><b>' + S.notes.length + '</b>görüş / tutanak</div><div class="stat"><b>' + S.photos.length + '</b>fotoğraf</div></div>' +
    '<p>Son yedek: <b>' + (S.lastBackup ? esc(fmtDateTime(S.lastBackup)) : 'hiç alınmadı') + '</b></p></div>';

  h += '<div class="card"><h2>Yedek al</h2><p>Tüm sınıf, öğrenci, işaretleme, görüş/tutanak ve ders programı verilerini tek bir JSON dosyası olarak telefona/tablete indirir (genellikle <b>İndirilenler</b> klasörü).</p>' +
    '<div class="btnrow" style="justify-content:flex-start"><button class="btn primary" data-action="exportBackup">Yedek dosyası oluştur ve indir</button>' +
    (canShareFiles() ? '<button class="btn" data-action="shareBackup">Yedeği başka uygulamaya gönder…</button>' : '') + '</div>' +
    '<p class="muted small">İndirme bitince Dosyalar uygulaması &gt; İndirilenler içinde "ogretmen-takip-yedek-…json" dosyasını görmelisiniz. Görmüyorsanız yedek alınmış sayılmaz.</p></div>';

  h += '<div class="card"><h2>Yedekten geri yükle</h2><div class="warn">Dikkat: Geri yükleme, şu an uygulamadaki <b>tüm verilerin yerine</b> yedekteki verileri koyar. İşlemden önce mevcut verileriniz için otomatik bir güvenlik yedeği indirilir.</div>' +
    '<label class="btn filebtn">Yedek dosyası seç<input type="file" accept=".json,application/json" data-change="restoreFile"></label></div>';

  h += '<div class="card"><h2>Güvenlik ve kişisel veri</h2><ul class="plain">' +
    '<li>Yedek dosyası <b>şifresiz</b>dır ve öğrenci adları gibi kişisel veriler içerir (KVKK kapsamında).</li>' +
    '<li>Görüş, tutanak ve raporlar <b>özel nitelikli</b> bilgiler içerebilir (sağlık, aile durumu gibi). Bunları yazarken yalnızca gerekli olanı yazın; yazdırılan kâğıtları ve PDF\'leri de aynı özenle saklayın.</li>' +
    '<li>Bu dosyayı herkese açık yerlere (GitHub, herkese açık bağlantılı Drive/Dropbox, WhatsApp grupları, sosyal medya) <b>yüklemeyin</b>.</li>' +
    '<li>Yedeği yalnızca size ait güvenli bir yerde saklayın (kendi bilgisayarınız, parola korumalı bir USB bellek gibi). İşiniz bitince tablet İndirilenler klasöründeki kopyayı silin.</li>' +
    '<li>Tabletinize ekran kilidi (PIN/parmak izi) koyun; uygulamanın verilerine tabletin kilidini açan herkes ulaşabilir.</li>' +
    '<li>Tarayıcı verilerini temizlemek, uygulamayı kaldırmak veya "Depolama temizleme" uygulamaları <b>tüm kayıtları siler</b>. Düzenli yedek alın.</li>' +
    '<li>Kurumunuzun kişisel veri kurallarını ayrıca kontrol edin.</li></ul></div>';

  h += '<div class="card"><h2>Uygulama durumu</h2><div id="statusBox" class="small muted">Kontrol ediliyor…</div><p class="muted small">Sürüm ' + APP_VERSION + '</p></div>';
  return h;
}

function viewProgram() {
  var sch = S.schedule, now = new Date(), td = dayIndex(now);
  var h = '<div class="card"><h2>Şu an</h2>';
  var cur = currentLesson(now), nxt = nextLessonToday(now);
  if (!S.classes.length) h += '<p class="muted">Önce Düzenle sekmesinden sınıf ekleyin.</p>';
  else if (cur) {
    h += '<p>' + (cur.now ? 'Şu an' : 'Birazdan') + ' <b>' + cur.period + '. ders (' + esc(cur.p.s) + '–' + esc(cur.p.e) + ')</b>: <b>' + esc(className(cur.classId)) + '</b></p>' +
      '<div class="btnrow" style="justify-content:flex-start"><button class="btn primary" data-action="openLesson" data-id="' + esc(cur.classId) + '">' + esc(className(cur.classId)) + ' günlük listesini aç</button></div>';
  } else if (nxt) {
    h += '<p>Şu an derste değilsiniz. Sıradaki: <b>' + nxt.period + '. ders (' + esc(nxt.p.s) + ')</b> · <b>' + esc(className(nxt.classId)) + '</b></p>';
  } else {
    h += '<p class="muted">Bugün için programda başka ders yok.</p>';
  }
  h += '<p class="muted small">Uygulamayı açtığınızda, o saatteki dersin sınıfı Günlük sekmesinde kendiliğinden seçilir (ders başlamadan 15 dakika önceden itibaren).</p></div>';

  h += '<div class="card"><h2>Haftalık ders programı</h2>';
  if (!sch.periods.length) h += '<p class="muted">Ders saati tanımlı değil.</p>';
  else {
    h += '<div class="tablewrap prog"><table><thead><tr><th class="corner">Ders</th>';
    for (var d = 1; d <= sch.days; d++) h += '<th' + (d === td ? ' class="today"' : '') + '>' + DAY_NAMES[d - 1] + '</th>';
    h += '</tr></thead><tbody>';
    sch.periods.forEach(function (p, i) {
      h += '<tr><th class="ptime"><b>' + (i + 1) + '. ders</b><div class="muted small">' + esc(p.s) + '–' + esc(p.e) + '</div></th>';
      for (var d2 = 1; d2 <= sch.days; d2++) {
        var cid = sch.slots[d2 + '-' + (i + 1)];
        var ok = cid && S.classes.some(function (c) { return c.id === cid; });
        var isNow = cur && cur.now && d2 === td && cur.period === i + 1;
        h += '<td' + (d2 === td ? ' class="today"' : '') + '><button class="slot' + (ok ? ' filled' : '') + (isNow ? ' now' : '') + '" data-action="editSlot" data-day="' + d2 + '" data-p="' + (i + 1) + '">' +
          (ok ? esc(className(cid)) : '+') + '</button></td>';
      }
      h += '</tr>';
    });
    h += '</tbody></table></div><p class="muted small">Bir kutuya dokunarak o saate sınıf atayın veya boşaltın.</p>';
  }
  h += '<div class="btnrow" style="justify-content:flex-start"><button class="btn" data-action="editPeriods">Ders saatlerini düzenle</button>' +
    '<button class="btn" data-action="clearSchedule">Programı temizle</button></div></div>';
  return h;
}

function viewRapor() {
  if (!S.classes.length) return emptyState('Henüz sınıf yok', 'Önce Düzenle sekmesinden sınıf ekleyin.', 'Düzenle sekmesine git', 'tab', 'data-tab="duzenle"');
  if (!S.classes.some(function (c) { return c.id === S.repClassId; })) S.repClassId = S.classId;
  var cid = S.repClassId, studs = studentsOf(cid);
  var h = chips(S.classes, cid, 'selRepClass');

  // 1) Yazdırılabilir raporlar
  h += '<div class="card"><h2>🖨 ' + esc(className(cid)) + ' raporları</h2>' +
    '<div class="repgrid">' +
    '<button class="repbtn" data-action="printClass" data-id="' + esc(cid) + '"' + (studs.length ? '' : ' disabled') + '><b>Sınıf değerlendirme çizelgesi</b><span>Tüm öğrenciler tek tabloda, ölçüt başına başarı yüzdesi ve sınıf ortalaması</span></button>' +
    '<button class="repbtn" data-action="printClassStudents" data-id="' + esc(cid) + '"' + (studs.length ? '' : ' disabled') + '><b>Tüm öğrenci raporları</b><span>Her öğrenci için ayrı sayfada gelişim raporu (grafik ve görüşlerle)</span></button>' +
    '</div>' + (S.info && S.info.teacher ? '' : '<p class="muted small">İpucu: Raporlarda okul ve öğretmen adının çıkması için Düzenle → Rapor bilgileri bölümünü doldurun.</p>') + '</div>';

  // 2) Öğrenci listesi
  h += '<div class="card"><h2>Öğrenciler</h2>';
  if (!studs.length) h += '<p class="muted">' + esc(className(cid)) + ' sınıfında öğrenci yok.</p>';
  else {
    var since = schoolYearStart();
    studs.forEach(function (s2) {
      var sum = studentSummary(s2.id, since, null), nc = notesOf(s2.id).length;
      var g = rate(sum.total);
      h += '<div class="row"><div class="grow"><span class="no">' + esc(s2.no || '') + '</span> <b>' + esc(s2.name) + '</b>' +
        '<div class="muted small">Bu yıl başarı: ' + (g == null ? '—' : '<span class="' + (g >= 0.7 ? 'ok-t' : (g < 0.4 ? 'bad-t' : '')) + '">' + pct(g) + '</span>') +
        ' · ' + nc + ' görüş/tutanak</div></div>' +
        '<button class="btn small" data-action="profile" data-sid="' + esc(s2.id) + '">Profil</button>' +
        '<button class="btn small" data-action="printStudent" data-sid="' + esc(s2.id) + '">🖨 Rapor</button></div>';
    });
  }
  h += '</div>';

  // 3) Tüm görüş ve tutanaklar
  var ids = {}; studs.forEach(function (x) { ids[x.id] = true; });
  var types = [{ id: 'all', name: 'Tümü' }].concat(NOTE_ORDER.map(function (k) { return { id: k, name: NOTE_TYPES[k].label }; }));
  var list = S.notes.filter(function (n) { return ids[n.studentId] && (S.repType === 'all' || n.type === S.repType); })
    .sort(function (a, b) { return (b.date || '').localeCompare(a.date || '') || String(b.created).localeCompare(String(a.created)); });
  h += '<div class="card"><h2>' + esc(className(cid)) + ' · görüş, tutanak ve belgeler</h2>' + chips(types, S.repType, 'selRepType');
  if (!list.length) h += '<p class="muted">Kayıt yok. Yeni kayıt eklemek için öğrencinin profilini açın.</p>';
  list.slice(0, S.repCount).forEach(function (n) {
    var st = studentById(n.studentId), txt = String(n.text || ''), pc = photosOf(n.id).length;
    h += '<div class="row"><div class="grow"><span class="ntype t-' + esc(n.type) + '">' + esc(noteType(n.type).label) + '</span> <b>' + esc(fmtDot(n.date)) + '</b> · ' + esc(st ? st.name : '?') +
      (n.title ? ' · ' + esc(n.title) : '') + (pc ? ' · 📷 ' + pc : '') +
      (txt ? '<div class="muted small">' + esc(txt.length > 140 ? txt.slice(0, 140) + '…' : txt) + '</div>' : '') + '</div>' +
      '<button class="btn small" data-action="viewNote" data-id="' + esc(n.id) + '">Aç</button>' +
      '<button class="btn small" data-action="printNote" data-id="' + esc(n.id) + '">🖨</button></div>';
  });
  if (list.length > S.repCount) h += '<div class="btnrow" style="justify-content:center"><button class="btn" data-action="moreRep">Daha fazla göster (' + (list.length - S.repCount) + ')</button></div>';
  h += '</div>';
  return h;
}

/* ---------- Ana çizim ---------- */
function render(keepScroll) {
  var view = $('#view');
  if (!view) return;
  ensureSelection();
  var wrap = view.querySelector('.tablewrap');
  var sx = wrap ? wrap.scrollLeft : 0, sy = wrap ? wrap.scrollTop : 0, py = window.scrollY || 0;
  var html;
  try {
    if (S.profileId) html = viewProfil();
    else html = ({ gun: viewGun, gecmis: viewGecmis, rapor: viewRapor, program: viewProgram, duzenle: viewDuzenle, yedek: viewYedek }[S.tab] || viewGun)();
  } catch (e) {
    html = '<div class="card"><h2>Ekran çizilemedi</h2><p>' + esc(e && e.message ? e.message : e) + '</p></div>';
  }
  view.innerHTML = html;
  var tabs = document.querySelectorAll('#tabs .tab');
  for (var i = 0; i < tabs.length; i++) tabs[i].classList.toggle('active', !S.profileId && tabs[i].dataset.tab === S.tab);
  if (keepScroll) {
    var w2 = view.querySelector('.tablewrap');
    if (w2) { w2.scrollLeft = sx; w2.scrollTop = sy; }
    window.scrollTo(0, py);
  }
  renderBanner();
  if (S.tab === 'yedek' && !S.profileId) refreshStatus();
}
function renderBanner() {
  var b = $('#banner');
  if (!b) return;
  var show = false, msg = '';
  if (S.updateReady) {
    b.innerHTML = 'Uygulamanın yeni sürümü hazır.<button class="btn small" data-action="reloadApp">Şimdi yenile</button>';
    b.hidden = false;
    return;
  }
  if (S.students.length > 0 || S.marks.size > 0) {
    if (!S.lastBackup) { show = true; msg = 'Henüz hiç yedek almadınız. Verilerinizi korumak için yedek alın.'; }
    else {
      var days = Math.floor((Date.now() - new Date(S.lastBackup).getTime()) / 86400000);
      if (days >= 7) { show = true; msg = 'Son yedek ' + days + ' gün önce alındı.'; }
    }
  }
  if (show) b.innerHTML = esc(msg) + '<button class="btn small" data-action="tab" data-tab="yedek">Yedek sekmesine git</button>';
  b.hidden = !show;
}

/* ---------- Yedekleme ---------- */
/* Yedek: fotoğraflar metin (base64) olarak dosyanın içine gömülür; bu yüzden işlem birkaç saniye sürebilir. */
function buildBackup() {
  var marks = [];
  S.marks.forEach(function (m) { marks.push({ studentId: m.studentId, date: m.date, criterionId: m.criterionId, v: m.v, updated: m.updated }); });
  var list = S.photos.slice(), photos = [], i = 0;
  function next() {
    if (i >= list.length) return Promise.resolve();
    var p = list[i++];
    return blobToDataUrl(p.blob).then(function (d) {
      photos.push({ id: p.id, noteId: p.noteId, studentId: p.studentId, w: p.w, h: p.h, created: p.created, data: d });
      return next();
    });
  }
  return next().then(function () {
    return {
      format: FORMAT, version: 3, app: APP_VERSION, exportedAt: new Date().toISOString(),
      classes: S.classes, students: S.students, criteria: S.criteria, marks: marks,
      notes: S.notes, photos: photos, schedule: S.schedule, info: S.info
    };
  });
}
function backupFileName() {
  var d = new Date();
  return 'ogretmen-takip-yedek-' + ymd(d) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.json';
}
function downloadText(filename, text) {
  var blob = new Blob([text], { type: 'application/json' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url; a.download = filename; a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); URL.revokeObjectURL(url); }, 30000);
}
function canShareFiles() {
  try {
    if (!navigator.canShare || !navigator.share || typeof File === 'undefined') return false;
    return navigator.canShare({ files: [new File(['{}'], 'x.json', { type: 'application/json' })] });
  } catch (e) { return false; }
}
function markBackupDone() {
  S.lastBackup = new Date().toISOString();
  return putRecord('meta', { key: 'lastBackup', value: S.lastBackup });
}
function validateBackup(o) {
  var errs = [];
  function fail(m) { if (errs.length < 8) errs.push(m); }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return { ok: false, errors: ['Dosya içeriği bir yedek değil.'] };
  if (o.format !== FORMAT) return { ok: false, errors: ['Bu dosya bu uygulamanın yedeği değil.'] };
  if (o.version !== 1 && o.version !== 2 && o.version !== 3) return { ok: false, errors: ['Yedek sürümü desteklenmiyor (' + o.version + '). Uygulamayı güncellemeniz gerekebilir.'] };
  var keys = ['classes', 'students', 'criteria', 'marks'];
  for (var k = 0; k < keys.length; k++) if (!Array.isArray(o[keys[k]])) return { ok: false, errors: ['"' + keys[k] + '" bölümü eksik veya bozuk.'] };
  var idRe = /^[A-Za-z0-9_.\-]{1,100}$/;
  function isObj(x) { return x && typeof x === 'object' && !Array.isArray(x); }
  function str(x, max) { return typeof x === 'string' && x.trim().length > 0 && x.length <= max; }
  var classIds = {}, studentIds = {}, critIds = {};
  var classes = [], students = [], criteria = [], marks = [], seen = {};

  o.classes.forEach(function (c, i) {
    if (!isObj(c) || !idRe.test(String(c.id)) || !str(c.name, 100)) { fail('Sınıf #' + (i + 1) + ' hatalı.'); return; }
    if (classIds[c.id]) { fail('Sınıf kimliği tekrarlanıyor: ' + c.id); return; }
    classIds[c.id] = true;
    classes.push({ id: c.id, name: c.name.trim(), order: isFinite(c.order) ? Number(c.order) : i + 1 });
  });
  o.criteria.forEach(function (c, i) {
    if (!isObj(c) || !idRe.test(String(c.id)) || !str(c.name, 100) || !PRESETS[c.preset]) { fail('Ölçüt #' + (i + 1) + ' hatalı.'); return; }
    if (critIds[c.id]) { fail('Ölçüt kimliği tekrarlanıyor: ' + c.id); return; }
    critIds[c.id] = true;
    criteria.push({ id: c.id, name: c.name.trim(), preset: c.preset });
  });
  if (!criteria.length && !errs.length) fail('Yedekte hiç ölçüt yok.');
  o.students.forEach(function (s, i) {
    if (!isObj(s) || !idRe.test(String(s.id)) || !str(s.name, 200)) { fail('Öğrenci #' + (i + 1) + ' hatalı.'); return; }
    if (!classIds[s.classId]) { fail('Öğrenci "' + String(s.name).slice(0, 40) + '" olmayan bir sınıfa bağlı.'); return; }
    if (studentIds[s.id]) { fail('Öğrenci kimliği tekrarlanıyor: ' + s.id); return; }
    studentIds[s.id] = true;
    var no = (s.no == null) ? '' : String(s.no);
    var note = (typeof s.note === 'string') ? s.note : '';
    if (no.length > 20 || note.length > 2000) { fail('Öğrenci "' + String(s.name).slice(0, 40) + '" için no/not çok uzun.'); return; }
    students.push({ id: s.id, classId: s.classId, name: s.name.trim(), no: no, note: note });
  });
  o.marks.forEach(function (m, i) {
    if (!isObj(m) || !studentIds[m.studentId] || !critIds[m.criterionId] || !validDate(m.date) ||
        typeof m.v !== 'string' || m.v.length < 1 || m.v.length > 10) { fail('İşaretleme #' + (i + 1) + ' hatalı.'); return; }
    if (m.v === NONE) return;
    var key = markKey(m.studentId, m.date, m.criterionId);
    seen[key] = { key: key, studentId: m.studentId, date: m.date, criterionId: m.criterionId, v: m.v, updated: typeof m.updated === 'string' ? m.updated : '' };
  });
  Object.keys(seen).forEach(function (k) { marks.push(seen[k]); });
  // Sürüm 2: görüş/tutanaklar, ders programı, rapor bilgileri
  var notes = [], schedule = null, info = null, noteIds = {};
  if (o.version >= 2) {
    if (o.notes != null && !Array.isArray(o.notes)) fail('"notes" bölümü bozuk.');
    (Array.isArray(o.notes) ? o.notes : []).forEach(function (n, i) {
      if (!isObj(n) || !idRe.test(String(n.id)) || !studentIds[n.studentId] || !NOTE_TYPES[n.type] || !validDate(n.date) ||
          typeof n.text !== 'string' || n.text.length > 20000) { fail('Görüş/tutanak #' + (i + 1) + ' hatalı.'); return; }
      if (noteIds[n.id]) { fail('Görüş/tutanak kimliği tekrarlanıyor: ' + n.id); return; }
      noteIds[n.id] = true;
      notes.push({ id: n.id, studentId: n.studentId, type: n.type, date: n.date,
        title: typeof n.title === 'string' ? n.title.slice(0, 200) : '', participants: typeof n.participants === 'string' ? n.participants.slice(0, 1000) : '',
        text: n.text, created: typeof n.created === 'string' ? n.created : '', updated: typeof n.updated === 'string' ? n.updated : '' });
    });
    if (o.schedule != null) {
      schedule = cleanSchedule(o.schedule);
      if (schedule) Object.keys(schedule.slots).forEach(function (k) { if (!classIds[schedule.slots[k]]) delete schedule.slots[k]; });
    }
    if (isObj(o.info)) {
      info = {};
      ['school', 'teacher', 'branch'].forEach(function (k) { if (typeof o.info[k] === 'string') info[k] = o.info[k].slice(0, 200); });
    }
  }
  var photos = [], photoIds = {};
  if (o.version >= 3) {
    if (o.photos != null && !Array.isArray(o.photos)) fail('"photos" bölümü bozuk.');
    (Array.isArray(o.photos) ? o.photos : []).forEach(function (p, i) {
      if (!isObj(p) || !idRe.test(String(p.id)) || !noteIds[p.noteId] || typeof p.data !== 'string' ||
          !/^data:image\/[a-z+.\-]+;base64,/i.test(p.data) || p.data.length > 30 * 1024 * 1024) { fail('Fotoğraf #' + (i + 1) + ' hatalı.'); return; }
      if (photoIds[p.id]) { fail('Fotoğraf kimliği tekrarlanıyor: ' + p.id); return; }
      photoIds[p.id] = true;
      var note = notes.find(function (n) { return n.id === p.noteId; });
      photos.push({ id: p.id, noteId: p.noteId, studentId: note.studentId, w: Number(p.w) || 0, h: Number(p.h) || 0,
        created: typeof p.created === 'string' ? p.created : '', data: p.data });
    });
  }
  return { ok: errs.length === 0, errors: errs, data: { classes: classes, students: students, criteria: criteria, marks: marks, notes: notes, photos: photos, schedule: schedule, info: info }, exportedAt: o.exportedAt };
}
function replaceAll(data) {
  return enqueue(function () {
    return run(['classes', 'students', 'marks', 'notes', 'photos', 'meta'], 'readwrite', function (t) {
      ['classes', 'students', 'marks', 'notes', 'photos'].forEach(function (n) { t.objectStore(n).clear(); });
      (data.photos || []).forEach(function (x) { t.objectStore('photos').put(x); });
      data.classes.forEach(function (x) { t.objectStore('classes').put(x); });
      data.students.forEach(function (x) { t.objectStore('students').put(x); });
      data.marks.forEach(function (x) { t.objectStore('marks').put(x); });
      (data.notes || []).forEach(function (x) { t.objectStore('notes').put(x); });
      // Eski (sürüm 1) yedeklerde program yoktur: mevcut programdan, artık var olmayan sınıflar çıkarılır.
      var sch = data.schedule || cleanSchedule(S.schedule) || defaultSchedule();
      var cids = {}; data.classes.forEach(function (c) { cids[c.id] = true; });
      Object.keys(sch.slots).forEach(function (k) { if (!cids[sch.slots[k]]) delete sch.slots[k]; });
      t.objectStore('meta').put({ key: 'schedule', value: sch });
      if (data.info) t.objectStore('meta').put({ key: 'info', value: data.info });
      t.objectStore('meta').put({ key: 'criteria', value: data.criteria });
      t.objectStore('meta').put({ key: 'seeded', value: true });
    });
  }).then(function () { photoUrls.forEach(function (u) { URL.revokeObjectURL(u); }); photoUrls.clear(); return loadAll(); });
}
function readFileText(file) {
  if (file.text) return file.text();
  return new Promise(function (res, rej) {
    var r = new FileReader();
    r.onload = function () { res(String(r.result)); };
    r.onerror = function () { rej(r.error); };
    r.readAsText(file);
  });
}

/* ---------- Uygulama durumu (PWA) ---------- */
function refreshStatus() {
  var box = $('#statusBox');
  if (!box) return;
  var items = [];
  var standalone = false;
  try { standalone = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true; } catch (e) { /* devam */ }
  items.push('Ana ekran uygulaması olarak açık: ' + (standalone ? '<span class="ok-t">Evet</span>' : '<span class="bad-t">Hayır</span> (tarayıcı sekmesinde)'));
  var jobs = [];
  jobs.push(
    (window.caches && caches.keys ? caches.keys() : Promise.resolve([])).then(function (keys) {
      var ready = keys.some(function (k) { return k.indexOf('ogretmen-takip-') === 0; });
      items.push('Çevrimdışı önbellek: ' + (ready ? '<span class="ok-t">Hazır</span>' : '<span class="bad-t">Hazır değil</span> (uygulamayı internetliyken bir kez açın)'));
    }).catch(function () { items.push('Çevrimdışı önbellek: <span class="bad-t">okunamadı</span>'); })
  );
  jobs.push(
    (navigator.storage && navigator.storage.persisted ? navigator.storage.persisted() : Promise.resolve(null)).then(function (p) {
      if (p === null) items.push('Kalıcı depolama: bilinmiyor');
      else items.push('Kalıcı depolama izni: ' + (p ? '<span class="ok-t">Verildi</span>' : '<span class="bad-t">Verilmedi</span> (düzenli yedek alın)'));
    }).catch(function () { /* devam */ })
  );
  Promise.all(jobs).then(function () {
    var b = $('#statusBox');
    if (b) b.innerHTML = items.join('<br>');
  });
}
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  var okCtx = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (!okCtx) return;
  // Daha önce bir sürüm kuruluysa ve yenisi devreye girerse kullanıcıya "yenile" seçeneği göster.
  var hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (!hadController) return;
    S.updateReady = true; renderBanner();
  });
  navigator.serviceWorker.register('sw.js').then(function (reg) {
    // Uygulama uzun süre açık kalırsa güncellemeleri ara ara kontrol et
    setInterval(function () { try { reg.update(); } catch (e) { /* devam */ } }, 60 * 60 * 1000);
  }).catch(function () { /* sessiz: uygulama yine çalışır */ });
}

/* ---------- Eylemler ---------- */
var A = {};
var CH = {};

A.tab = function (el) { S.tab = el.dataset.tab; S.profileId = null; render(false); window.scrollTo(0, 0); };
A.selClass = function (el) { S.classId = el.dataset.id; S.editClassId = el.dataset.id; S.histCount = 20; render(false); };
A.selEditClass = function (el) { S.editClassId = el.dataset.id; render(false); };
A.selRepClass = function (el) { S.repClassId = el.dataset.id; S.repCount = 30; render(false); };
A.selRepType = function (el) { S.repType = el.dataset.id; S.repCount = 30; render(false); };
A.moreRep = function () { S.repCount += 30; render(true); };
A.selCrit = function (el) { S.critId = el.dataset.id; S.histCount = 20; render(false); };
A.moreHist = function () { S.histCount += 20; render(true); };
A.prevDay = function () { S.date = addDays(S.date, -1); render(false); };
A.nextDay = function () { S.date = addDays(S.date, 1); render(false); };
A.todayDay = function () { S.date = today(); render(false); };
CH.setDate = function (el) { if (validDate(el.value)) { S.date = el.value; render(false); } };
A.cycle = function (el) {
  var crit = critById(el.dataset.cid);
  if (!crit) return;
  var sid = el.dataset.sid, date = el.dataset.date;
  setMark(sid, date, crit.id, nextSymbol(crit, getMark(sid, date, crit.id)));
  render(true);
};
A.fillAll = function (el) {
  var crit = critById(el.dataset.cid);
  if (!crit) return;
  var sym = presetOf(crit).states[1].s, n = 0;
  studentsOf(S.classId).forEach(function (s) {
    if (getMark(s.id, S.date, crit.id) === NONE) { setMark(s.id, S.date, crit.id, sym); n++; }
  });
  render(true);
  toast(n ? n + ' boş kutu ' + sym + ' yapıldı' : 'Boş kutu yok');
};
A.profile = function (el) { S.profileId = el.dataset.sid; render(false); window.scrollTo(0, 0); };
A.profileFromModal = function (el) { closeModal(); S.profileId = el.dataset.sid; render(false); window.scrollTo(0, 0); };
A.closeProfile = function () { S.profileId = null; render(false); };
A.openDate = function (el) {
  var sid = el.dataset.sid;
  if (sid) { var st = S.students.find(function (x) { return x.id === sid; }); if (st) S.classId = st.classId; }
  S.date = el.dataset.date; S.tab = 'gun'; S.profileId = null; render(false); window.scrollTo(0, 0);
};
A.gotoEditClass = function (el) { S.editClassId = el.dataset.id; S.tab = 'duzenle'; render(false); };

A.addClass = function () {
  return formBox({
    title: 'Yeni sınıf', ok: 'Ekle',
    fields: [{ name: 'name', label: 'Sınıf adı (örn. 8/A)', value: '' }],
    validate: function (v) {
      var n = v.name.trim();
      if (!n) return 'Sınıf adı boş olamaz.';
      if (n.length > 100) return 'Sınıf adı çok uzun.';
      if (S.classes.some(function (c) { return c.name.toLowerCase() === n.toLowerCase(); })) return 'Bu adda bir sınıf zaten var.';
    }
  }).then(function (v) {
    if (!v) return;
    var rec = { id: uid('c'), name: v.name.trim(), order: nextOrder() };
    return putRecord('classes', rec).then(function () {
      S.classes.push(rec); sortClasses();
      if (!S.classId) S.classId = rec.id;
      S.editClassId = rec.id;
      render(true); toast('Sınıf eklendi');
    });
  });
};
A.renameClass = function (el) {
  var c = S.classes.find(function (x) { return x.id === el.dataset.id; });
  if (!c) return;
  return formBox({
    title: 'Sınıf adını değiştir', fields: [{ name: 'name', label: 'Sınıf adı', value: c.name }],
    validate: function (v) {
      var n = v.name.trim();
      if (!n) return 'Sınıf adı boş olamaz.';
      if (n.length > 100) return 'Sınıf adı çok uzun.';
      if (S.classes.some(function (x) { return x.id !== c.id && x.name.toLowerCase() === n.toLowerCase(); })) return 'Bu adda bir sınıf zaten var.';
    }
  }).then(function (v) {
    if (!v) return;
    var rec = { id: c.id, name: v.name.trim(), order: c.order };
    return putRecord('classes', rec).then(function () { c.name = rec.name; sortClasses(); render(true); toast('Kaydedildi'); });
  });
};
A.deleteClass = function (el) {
  var c = S.classes.find(function (x) { return x.id === el.dataset.id; });
  if (!c) return;
  var studs = studentsOf(c.id);
  var ids = {}; studs.forEach(function (s) { ids[s.id] = true; });
  var keys = [];
  S.marks.forEach(function (m, k) { if (ids[m.studentId]) keys.push(k); });
  var nids = S.notes.filter(function (n) { return ids[n.studentId]; }).map(function (n) { return n.id; });
  var pids = S.photos.filter(function (p) { return ids[p.studentId]; }).map(function (p) { return p.id; });
  return confirmBox({
    title: c.name + ' sınıfı silinsin mi?', ok: 'Evet, sil', danger: true,
    html: '<b>' + esc(c.name) + '</b> sınıfı, içindeki <b>' + studs.length + ' öğrenci</b>, bunlara ait <b>' + keys.length + ' işaretleme kaydı</b>' +
      (nids.length ? ' ve <b>' + nids.length + ' görüş/tutanak</b>' + (pids.length ? ' (' + pids.length + ' fotoğraf)' : '') : '') + ' ile birlikte kalıcı olarak silinecek. Bu işlem geri alınamaz. Emin değilseniz önce Yedek sekmesinden yedek alın.'
  }).then(function (ok) {
    if (!ok) return;
    var newSch = JSON.parse(JSON.stringify(S.schedule));
    Object.keys(newSch.slots).forEach(function (k) { if (newSch.slots[k] === c.id) delete newSch.slots[k]; });
    return enqueue(function () {
      return run(['classes', 'students', 'marks', 'notes', 'photos', 'meta'], 'readwrite', function (t) {
        keys.forEach(function (k) { t.objectStore('marks').delete(k); });
        nids.forEach(function (id) { t.objectStore('notes').delete(id); });
        pids.forEach(function (id) { t.objectStore('photos').delete(id); });
        studs.forEach(function (s) { t.objectStore('students').delete(s.id); });
        t.objectStore('classes').delete(c.id);
        t.objectStore('meta').put({ key: 'schedule', value: newSch });
      });
    }).then(function () {
      keys.forEach(function (k) { S.marks.delete(k); });
      S.notes = S.notes.filter(function (n) { return !ids[n.studentId]; });
      S.photos = S.photos.filter(function (p) { return !ids[p.studentId]; }); pids.forEach(forgetPhotoUrl);
      S.schedule = newSch;
      S.students = S.students.filter(function (s) { return !ids[s.id]; });
      S.classes = S.classes.filter(function (x) { return x.id !== c.id; });
      if (S.profileId && ids[S.profileId]) S.profileId = null;
      render(true); toast('Sınıf silindi');
    });
  });
};

function studentFields(st, withClass) {
  var f = [
    { name: 'no', label: 'Okul numarası (isteğe bağlı)', value: st ? st.no : '', inputmode: 'numeric' },
    { name: 'name', label: 'Adı Soyadı', value: st ? st.name : '' }
  ];
  if (withClass) f.push({ name: 'classId', label: 'Sınıfı', type: 'select', value: st.classId, options: S.classes.map(function (c) { return { value: c.id, label: c.name }; }) });
  f.push({ name: 'note', label: 'Kısa not (isteğe bağlı; uzun görüş ve tutanaklar için profildeki "Görüş, tutanak ve raporlar" bölümünü kullanın)', type: 'textarea', rows: 3, value: st ? st.note : '' });
  return f;
}
function studentValidate(v) {
  if (!v.name.trim()) return 'Öğrenci adı boş olamaz.';
  if (v.name.trim().length > 200) return 'Ad çok uzun.';
  if (v.no.trim().length > 20) return 'Numara çok uzun.';
  if (v.note.length > 2000) return 'Not çok uzun.';
}
A.addStudent = function () {
  if (!S.editClassId) return;
  var cid = S.editClassId;
  return formBox({ title: className(cid) + ' sınıfına öğrenci ekle', ok: 'Ekle', fields: studentFields(null, false), validate: studentValidate }).then(function (v) {
    if (!v) return;
    var rec = { id: uid('s'), classId: cid, name: v.name.trim(), no: v.no.trim(), note: v.note };
    return putRecord('students', rec).then(function () { S.students.push(rec); render(true); toast('Öğrenci eklendi'); });
  });
};
A.bulkAdd = function () {
  if (!S.editClassId) return;
  var cid = S.editClassId;
  return formBox({
    title: className(cid) + ' için toplu ekleme', ok: 'Ekle',
    text: 'Her satıra bir öğrenci yazın. İsterseniz başına numara koyabilirsiniz (örn. "12 Ayşe Yılmaz").',
    fields: [{ name: 'list', label: 'Öğrenci listesi', type: 'textarea', rows: 10, placeholder: '1 Ayşe Yılmaz\n2 Ali Demir\n3 Zeynep Kaya' }],
    validate: function (v) { if (!parseBulk(v.list).length) return 'Eklenecek öğrenci bulunamadı.'; }
  }).then(function (v) {
    if (!v) return;
    var recs = parseBulk(v.list).map(function (x) { return { id: uid('s'), classId: cid, name: x.name, no: x.no, note: '' }; });
    return enqueue(function () {
      return run(['students'], 'readwrite', function (t) { recs.forEach(function (r) { t.objectStore('students').put(r); }); });
    }).then(function () {
      recs.forEach(function (r) { S.students.push(r); });
      render(true); toast(recs.length + ' öğrenci eklendi');
    });
  });
};
function parseBulk(text) {
  var out = [];
  String(text).split(/\r?\n/).forEach(function (line) {
    var t = line.trim();
    if (!t) return;
    var m = t.match(/^(\d{1,4})[\s.\-)]+(.+)$/);
    var no = m ? m[1] : '', name = (m ? m[2] : t).trim();
    if (name && name.length <= 200) out.push({ no: no, name: name });
  });
  return out;
}
A.editStudent = function (el) {
  var st = S.students.find(function (x) { return x.id === el.dataset.sid; });
  if (!st) return;
  return formBox({ title: 'Öğrenciyi düzenle', fields: studentFields(st, true), validate: studentValidate }).then(function (v) {
    if (!v) return;
    var rec = { id: st.id, classId: v.classId, name: v.name.trim(), no: v.no.trim(), note: v.note };
    return putRecord('students', rec).then(function () {
      st.classId = rec.classId; st.name = rec.name; st.no = rec.no; st.note = rec.note;
      render(true); toast('Kaydedildi');
    });
  });
};
A.deleteStudent = function (el) {
  var st = S.students.find(function (x) { return x.id === el.dataset.sid; });
  if (!st) return;
  var keys = [];
  S.marks.forEach(function (m, k) { if (m.studentId === st.id) keys.push(k); });
  var nids = notesOf(st.id).map(function (n) { return n.id; });
  var pids = S.photos.filter(function (p) { return p.studentId === st.id; }).map(function (p) { return p.id; });
  return confirmBox({
    title: 'Öğrenci silinsin mi?', ok: 'Evet, sil', danger: true,
    html: '<b>' + esc(st.name) + '</b> ve ona ait <b>' + keys.length + ' işaretleme kaydı</b>' + (nids.length ? ' ile <b>' + nids.length + ' görüş/tutanak</b>' + (pids.length ? ' (' + pids.length + ' fotoğraf)' : '') : '') + ' kalıcı olarak silinecek. Bu işlem geri alınamaz.'
  }).then(function (ok) {
    if (!ok) return;
    return enqueue(function () {
      return run(['students', 'marks', 'notes', 'photos'], 'readwrite', function (t) {
        keys.forEach(function (k) { t.objectStore('marks').delete(k); });
        nids.forEach(function (id) { t.objectStore('notes').delete(id); });
        pids.forEach(function (id) { t.objectStore('photos').delete(id); });
        t.objectStore('students').delete(st.id);
      });
    }).then(function () {
      keys.forEach(function (k) { S.marks.delete(k); });
      S.notes = S.notes.filter(function (n) { return n.studentId !== st.id; });
      S.photos = S.photos.filter(function (p) { return p.studentId !== st.id; }); pids.forEach(forgetPhotoUrl);
      S.students = S.students.filter(function (x) { return x.id !== st.id; });
      if (S.profileId === st.id) S.profileId = null;
      render(true); toast('Öğrenci silindi');
    });
  });
};

function critFields(c) {
  return [
    { name: 'name', label: 'Ölçüt adı (örn. Ödev)', value: c ? c.name : '' },
    { name: 'preset', label: 'İşaretleme düzeni', type: 'select', value: c ? c.preset : 'yap',
      options: Object.keys(PRESETS).map(function (k) { return { value: k, label: PRESETS[k].label }; }) }
  ];
}
function critValidate(selfId) {
  return function (v) {
    var n = v.name.trim();
    if (!n) return 'Ölçüt adı boş olamaz.';
    if (n.length > 100) return 'Ad çok uzun.';
    if (S.criteria.some(function (c) { return c.id !== selfId && c.name.toLowerCase() === n.toLowerCase(); })) return 'Bu adda bir ölçüt zaten var.';
  };
}
A.addCrit = function () {
  return formBox({ title: 'Yeni ölçüt', ok: 'Ekle', fields: critFields(null), validate: critValidate(null) }).then(function (v) {
    if (!v) return;
    S.criteria.push({ id: uid('k'), name: v.name.trim(), preset: v.preset });
    return saveCriteria().then(function () { render(true); toast('Ölçüt eklendi'); }).catch(function (e) { S.criteria.pop(); render(true); toast('Kaydedilemedi: ' + e.message, true); });
  });
};
A.editCrit = function (el) {
  var c = critById(el.dataset.id);
  if (!c) return;
  return formBox({ title: 'Ölçütü düzenle', fields: critFields(c), validate: critValidate(c.id) }).then(function (v) {
    if (!v) return;
    var old = { name: c.name, preset: c.preset };
    c.name = v.name.trim(); c.preset = v.preset;
    return saveCriteria().then(function () { render(true); toast('Kaydedildi'); }).catch(function (e) { c.name = old.name; c.preset = old.preset; render(true); toast('Kaydedilemedi: ' + e.message, true); });
  });
};
A.deleteCrit = function (el) {
  var c = critById(el.dataset.id);
  if (!c) return;
  if (S.criteria.length <= 1) { toast('En az bir ölçüt kalmalı.', true); return; }
  var keys = [];
  S.marks.forEach(function (m, k) { if (m.criterionId === c.id) keys.push(k); });
  return confirmBox({
    title: 'Ölçüt silinsin mi?', ok: 'Evet, sil', danger: true,
    html: '<b>' + esc(c.name) + '</b> ölçütü ve bu ölçüte ait <b>' + keys.length + ' işaretleme kaydı</b> kalıcı olarak silinecek. Bu işlem geri alınamaz.'
  }).then(function (ok) {
    if (!ok) return;
    var rest = S.criteria.filter(function (x) { return x.id !== c.id; });
    return enqueue(function () {
      return run(['marks', 'meta'], 'readwrite', function (t) {
        keys.forEach(function (k) { t.objectStore('marks').delete(k); });
        t.objectStore('meta').put({ key: 'criteria', value: rest });
      });
    }).then(function () {
      keys.forEach(function (k) { S.marks.delete(k); });
      S.criteria = rest;
      render(true); toast('Ölçüt silindi');
    });
  });
};

/* ---------- Görüş / tutanak eylemleri ---------- */
function teacherLine() {
  var I = S.info || {};
  return (I.teacher ? I.teacher + ', ' : '') + (I.branch ? I.branch + ' Öğretmeni' : 'Ders Öğretmeni');
}
function noteFields(n, type) {
  return [
    { name: 'type', label: 'Türü', type: 'select', value: n ? n.type : type,
      options: NOTE_ORDER.map(function (k) { return { value: k, label: NOTE_TYPES[k].label }; }) },
    { name: 'date', label: 'Tarih', type: 'date', value: n ? n.date : today() },
    { name: 'title', label: 'Konu / başlık (isteğe bağlı)', value: n ? n.title : '' },
    { name: 'text', label: (!n && type === 'mektup') ? 'Açıklama (isteğe bağlı; örn. kimden kime, ne hakkında)' : 'Metin', type: 'textarea', rows: (!n && type === 'mektup') ? 4 : 14, value: n ? n.text : NOTE_TYPES[type].tpl },
    { name: 'participants', label: 'İmza atacaklar (her satıra bir kişi, örn. "Ayşe Kaya, Müdür Yardımcısı")', type: 'textarea', rows: 3,
      value: n ? n.participants : (type === 'veli' ? teacherLine() + '\nVeli' : teacherLine()),
      hint: 'Yazdırırken kâğıdın altında imza yeri olarak çıkar.' }
  ].concat(n ? [] : [{ name: 'photos', type: 'photos', label: '📷 Fotoğraf ekle (mektup, belge, dilekçe… isteğe bağlı)',
    hint: 'Tablette kamerayla çekebilir ya da galeriden birden fazla fotoğraf seçebilirsiniz. Sonradan da ekleyebilirsiniz.' }]);
}
function noteValidate(v) {
  if (!validDate(v.date)) return 'Geçerli bir tarih seçin.';
  var hasPhotos = v.photos && v.photos.length;
  if (!v.text.trim() && !hasPhotos) return v.type === 'mektup' ? 'Bir fotoğraf seçin ya da açıklama yazın.' : 'Metin boş olamaz.';
  if (hasPhotos && v.photos.length > MAX_PHOTOS) return 'Bir kayda en fazla ' + MAX_PHOTOS + ' fotoğraf eklenebilir.';
  if (v.text.length > 20000) return 'Metin çok uzun (en fazla 20.000 karakter).';
  if (v.title.length > 200) return 'Başlık çok uzun.';
  if (v.participants.length > 1000) return 'İmza listesi çok uzun.';
}
function findNote(id) { return S.notes.find(function (n) { return n.id === id; }); }
function studentById(id) { return S.students.find(function (x) { return x.id === id; }); }
A.addNote = function (el) {
  var st = studentById(el.dataset.sid), type = NOTE_TYPES[el.dataset.type] ? el.dataset.type : 'gorus';
  if (!st) return;
  return formBox({ title: st.name + ' · yeni ' + NOTE_TYPES[type].label.toLowerCase(), ok: 'Kaydet', wide: true, guard: true,
    fields: noteFields(null, type), validate: noteValidate }).then(function (v) {
    if (!v) return;
    var now = new Date().toISOString();
    var rec = { id: uid('n'), studentId: st.id, type: v.type, date: v.date, title: v.title.trim(), text: v.text.trim() ? v.text : '', participants: v.participants.trim(), created: now, updated: now };
    if (v.photos && v.photos.length) toast('Fotoğraflar hazırlanıyor…');
    return makePhotoRecords(v.photos, rec).then(function (photos) {
      return enqueue(function () {
        return run(['notes', 'photos'], 'readwrite', function (t) {
          t.objectStore('notes').put(rec);
          photos.forEach(function (p) { t.objectStore('photos').put(p); });
        });
      }).then(function () {
        S.notes.push(rec); photos.forEach(function (p) { S.photos.push(p); });
        render(true); toast(photos.length ? 'Kaydedildi (' + photos.length + ' fotoğraf)' : 'Kaydedildi');
      });
    });
  });
};
A.editNote = function (el) {
  var n = findNote(el.dataset.id);
  if (!n) return;
  var st = studentById(n.studentId);
  return formBox({ title: (st ? st.name + ' · ' : '') + 'düzenle', wide: true, guard: true, fields: noteFields(n),
    validate: function (v) { v.photos = photosOf(n.id); return noteValidate(v); } }).then(function (v) {
    if (!v) return;
    var rec = { id: n.id, studentId: n.studentId, type: v.type, date: v.date, title: v.title.trim(), text: v.text, participants: v.participants.trim(), created: n.created, updated: new Date().toISOString() };
    return putRecord('notes', rec).then(function () {
      S.notes = S.notes.map(function (x) { return x.id === rec.id ? rec : x; });
      render(true); toast('Kaydedildi');
    });
  });
};
A.viewNote = function (el) {
  var n = findNote(el.dataset.id);
  if (!n) return;
  modal('<h2>' + esc(noteType(n.type).label) + ' · ' + esc(fmtDot(n.date)) + '</h2>' + (n.title ? '<p><b>' + esc(n.title) + '</b></p>' : '') +
    (n.text ? '<div class="notefull">' + nl2br(n.text) + '</div>' : '') + thumbsHtml(n.id) +
    (noteParticipants(n).length ? '<p class="muted small">İmza: ' + esc(noteParticipants(n).join(' · ')) + '</p>' : '') +
    '<div class="btnrow"><button class="btn" data-mclose="0">Kapat</button>' +
    (S.profileId !== n.studentId ? '<button class="btn" data-action="profileFromModal" data-sid="' + esc(n.studentId) + '">Öğrenci profili</button>' : '') +
    '<button class="btn" data-action="printNote" data-id="' + esc(n.id) + '">🖨 Yazdır</button>' +
    '<button class="btn primary" data-action="editNote" data-id="' + esc(n.id) + '">Düzenle</button></div>', true);
};
A.deleteNote = function (el) {
  var n = findNote(el.dataset.id);
  if (!n) return;
  return confirmBox({ title: 'Silinsin mi?', ok: 'Evet, sil', danger: true,
    html: '<b>' + esc(noteType(n.type).label) + '</b> (' + esc(fmtDot(n.date)) + (n.title ? ', ' + esc(n.title) : '') + ')' +
      (photosOf(n.id).length ? ' ve ' + photosOf(n.id).length + ' fotoğrafı' : '') + ' kalıcı olarak silinecek. Bu işlem geri alınamaz.' }).then(function (ok) {
    if (!ok) return;
    var pids = photosOf(n.id).map(function (p) { return p.id; });
    return enqueue(function () { return run(['notes', 'photos'], 'readwrite', function (t) {
      t.objectStore('notes').delete(n.id);
      pids.forEach(function (id) { t.objectStore('photos').delete(id); });
    }); }).then(function () {
      S.notes = S.notes.filter(function (x) { return x.id !== n.id; });
      S.photos = S.photos.filter(function (x) { return x.noteId !== n.id; });
      pids.forEach(forgetPhotoUrl);
      render(true); toast('Silindi');
    });
  });
};
function findPhoto(id) { return S.photos.find(function (p) { return p.id === id; }); }
A.viewPhoto = function (el) {
  var ph = findPhoto(el.dataset.id);
  if (!ph) return;
  var all = photosOf(ph.noteId), i = all.indexOf(ph);
  modal('<div class="viewer"><img src="' + photoUrl(ph) + '" alt=""></div>' +
    '<p class="muted small" style="text-align:center">' + (i + 1) + ' / ' + all.length + '</p>' +
    '<div class="btnrow" style="justify-content:space-between">' +
    '<div class="btnrow" style="margin:0">' +
    (all.length > 1 ? '<button class="btn" data-action="viewPhoto" data-id="' + esc(all[(i - 1 + all.length) % all.length].id) + '">◀</button><button class="btn" data-action="viewPhoto" data-id="' + esc(all[(i + 1) % all.length].id) + '">▶</button>' : '') +
    '<button class="btn" data-action="rotatePhoto" data-id="' + esc(ph.id) + '">↻ Döndür</button>' +
    '<button class="btn" data-action="deletePhoto" data-id="' + esc(ph.id) + '">Sil</button></div>' +
    '<button class="btn primary" data-mclose="0">Kapat</button></div>', true);
};
A.rotatePhoto = function (el) {
  var ph = findPhoto(el.dataset.id);
  if (!ph) return;
  return processImage(ph.blob, 90).then(function (r) {
    var rec = { id: ph.id, noteId: ph.noteId, studentId: ph.studentId, blob: r.blob, type: 'image/jpeg', w: r.w, h: r.h, created: ph.created };
    return putRecord('photos', rec).then(function () {
      forgetPhotoUrl(ph.id);
      S.photos = S.photos.map(function (x) { return x.id === rec.id ? rec : x; });
      render(true);
      A.viewPhoto({ dataset: { id: rec.id } });
    });
  });
};
A.deletePhoto = function (el) {
  var ph = findPhoto(el.dataset.id);
  if (!ph) return;
  return confirmBox({ title: 'Fotoğraf silinsin mi?', ok: 'Evet, sil', danger: true, text: 'Bu fotoğraf kalıcı olarak silinecek. Kaydın yazısı kalır.' }).then(function (ok) {
    if (!ok) return;
    return enqueue(function () { return run(['photos'], 'readwrite', function (t) { t.objectStore('photos').delete(ph.id); }); }).then(function () {
      S.photos = S.photos.filter(function (x) { return x.id !== ph.id; });
      forgetPhotoUrl(ph.id);
      render(true); toast('Fotoğraf silindi');
    });
  });
};
CH.addPhotos = function (el) {
  var n = findNote(el.dataset.id), files = Array.prototype.slice.call(el.files || []);
  el.value = '';
  if (!n || !files.length) return;
  if (photosOf(n.id).length + files.length > MAX_PHOTOS) { toast('Bir kayda en fazla ' + MAX_PHOTOS + ' fotoğraf eklenebilir.', true); return; }
  toast('Fotoğraflar hazırlanıyor…');
  return makePhotoRecords(files, n).then(function (photos) {
    if (!photos.length) { toast('Seçilen dosyalarda resim bulunamadı.', true); return; }
    return enqueue(function () { return run(['photos'], 'readwrite', function (t) { photos.forEach(function (p) { t.objectStore('photos').put(p); }); }); }).then(function () {
      photos.forEach(function (p) { S.photos.push(p); });
      render(true); toast(photos.length + ' fotoğraf eklendi');
    });
  });
};
A.printNote = function (el) {
  var n = findNote(el.dataset.id);
  if (!n) return;
  var st = studentById(n.studentId);
  if (!st) return;
  closeModal();
  printDoc(noteType(n.type).label + ' - ' + st.name + ' - ' + n.date, '<div class="p-doc">' + noteHtml(n, st, true) + '</div>');
};

/* ---------- Raporlar ---------- */
function rangeFields(withNotes) {
  var f = [
    { name: 'from', label: 'Başlangıç tarihi', type: 'date', value: schoolYearStart() },
    { name: 'to', label: 'Bitiş tarihi', type: 'date', value: today() }
  ];
  if (withNotes) {
    f.push({ name: 'notes', label: 'Görüş ve tutanaklar', type: 'select', value: 'all', options: [
      { value: 'all', label: 'Hepsini ekle' }, { value: 'some', label: 'Yalnızca öğretmen görüşü ve raporlar' }, { value: 'none', label: 'Ekleme' }] });
    f.push({ name: 'photos', label: 'Fotoğraf ekleri (mektup, belge)', type: 'select', value: 'no', options: [
      { value: 'no', label: 'Ekleme (yalnızca sayısı yazılır)' }, { value: 'yes', label: 'Ekle' }] });
    f.push({ name: 'detail', label: 'Gün gün işaretleme tablosu', type: 'select', value: 'no', options: [
      { value: 'no', label: 'Ekleme' }, { value: 'yes', label: 'Ekle' }] });
  }
  return f;
}
function rangeValidate(v) {
  if (!validDate(v.from) || !validDate(v.to)) return 'Geçerli tarihler seçin.';
  if (v.from > v.to) return 'Başlangıç tarihi bitişten sonra olamaz.';
}
function orderedKeys(c, counts) {
  var order = presetOf(c).states.map(function (x) { return x.s; });
  return Object.keys(counts).sort(function (a, b) {
    var ia = order.indexOf(a), ib = order.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
}
function countsText(b, c) { return orderedKeys(c, b.counts).map(function (k) { return esc(k) + ' ' + b.counts[k]; }).join('  ·  '); }
A.printStudent = function (el) {
  var st = studentById(el.dataset.sid);
  if (!st) return;
  return formBox({ title: st.name + ' · öğrenci raporu', ok: 'Yazdır', fields: rangeFields(true), validate: rangeValidate }).then(function (v) {
    if (!v) return;
    printDoc('Ogrenci raporu - ' + st.name, studentReportHtml(st, v));
  });
};
function studentReportHtml(st, v) {
    var I = S.info || {}, sum = studentSummary(st.id, v.from, v.to);
    var h = '<div class="p-doc">' + printHeader('ÖĞRENCİ GELİŞİM RAPORU', schoolYearLabel() + ' Eğitim-Öğretim Yılı');
    h += '<table class="p-info"><tr><th>Adı soyadı</th><td>' + esc(st.name) + '</td><th>Sınıfı / No</th><td>' + esc(className(st.classId)) + (st.no ? ' / ' + esc(st.no) : '') + '</td></tr>' +
      '<tr><th>Rapor dönemi</th><td>' + esc(fmtDot(v.from)) + ' – ' + esc(fmtDot(v.to)) + '</td><th>Ders / öğretmen</th><td>' + esc([I.branch, I.teacher].filter(Boolean).join(' · ') || '—') + '</td></tr></table>';
    h += '<h3>Özet</h3><table class="p-table"><thead><tr><th>Ölçüt</th><th>İşaret dağılımı</th><th>Kayıt</th><th>Başarı</th></tr></thead><tbody>';
    S.criteria.forEach(function (c) {
      var b = sum.byCrit[c.id];
      h += '<tr><td class="l">' + esc(c.name) + '</td><td>' + (b.n ? countsText(b, c) : '—') + '</td><td>' + b.n + '</td><td><b>' + pct(rate(b)) + '</b></td></tr>';
    });
    h += '<tr class="p-total"><td class="l">Genel</td><td></td><td>' + sum.total.n + '</td><td><b>' + pct(rate(sum.total)) + '</b></td></tr></tbody></table>';
    h += '<p class="p-note-s">Başarı: ✓ / + / Var = %100, ± = %50, ✗ / − / Yok = %0; puanlı ölçütlerde 1 = %0, 5 = %100.</p>';
    h += '<h3>Haftalık gelişim</h3>' + chartBlock(weeklySeries(st.id, v.from, v.to, 30));
    if (v.notes !== 'none') {
      var ns = notesOf(st.id).filter(function (n) { return inRange(n.date, v.from, v.to) && (v.notes === 'all' || n.type === 'gorus' || n.type === 'rapor'); }).reverse();
      h += '<h3>Görüş ve değerlendirmeler</h3>' + (ns.length ? ns.map(function (n) { return noteHtml(n, st, false, v.photos === 'yes'); }).join('') : '<p>Bu dönemde kayıt yok.</p>');
    }
    if (v.detail === 'yes') {
      var ds = {};
      marksOfStudent(st.id).forEach(function (m) { if (inRange(m.date, v.from, v.to)) ds[m.date] = true; });
      var dates = Object.keys(ds).sort();
      h += '<h3>Gün gün işaretlemeler</h3>';
      if (!dates.length) h += '<p>Kayıt yok.</p>';
      else {
        h += '<table class="p-table"><thead><tr><th>Tarih</th>' + S.criteria.map(function (c) { return '<th>' + esc(c.name) + '</th>'; }).join('') + '</tr></thead><tbody>';
        dates.forEach(function (d) { h += '<tr><td class="l">' + esc(fmtDot(d)) + '</td>' + S.criteria.map(function (c) { var x = getMark(st.id, d, c.id); return '<td>' + (x === NONE ? '' : esc(x)) + '</td>'; }).join('') + '</tr>'; });
        h += '</tbody></table>';
      }
    }
    h += '<p class="p-date">Düzenlenme tarihi: ' + esc(fmtDot(today())) + '</p>' + signBlock() + '</div>';
    return h;
}
/* Sınıftaki herkesin öğrenci raporunu tek seferde (her öğrenci yeni sayfada) yazdırır */
A.printClassStudents = function (el) {
  var cid = (el && el.dataset.id) || S.classId, studs = studentsOf(cid);
  if (!studs.length) { toast('Bu sınıfta öğrenci yok.', true); return; }
  return formBox({ title: className(cid) + ' · tüm öğrenci raporları (' + studs.length + ' öğrenci)', ok: 'Yazdır', fields: rangeFields(true), validate: rangeValidate }).then(function (v) {
    if (!v) return;
    var h = studs.map(function (st, i) { return '<div class="' + (i ? 'p-break' : '') + '">' + studentReportHtml(st, v) + '</div>'; }).join('');
    printDoc('Ogrenci raporlari - ' + className(cid), h);
  });
};
A.printClass = function (el) {
  var cid = (el && el.dataset.id) || S.classId, studs = studentsOf(cid);
  if (!studs.length) return;
  return formBox({ title: className(cid) + ' · sınıf raporu', ok: 'Yazdır', fields: rangeFields(false), validate: rangeValidate }).then(function (v) {
    if (!v) return;
    var I = S.info || {};
    var tot = {}; S.criteria.forEach(function (c) { tot[c.id] = { sum: 0, sn: 0 }; });
    var all = { sum: 0, n: 0 };
    var h = '<div class="p-doc">' + printHeader(className(cid) + ' SINIFI DEĞERLENDİRME ÇİZELGESİ', schoolYearLabel() + ' Eğitim-Öğretim Yılı · ' + fmtDot(v.from) + ' – ' + fmtDot(v.to) + (I.branch ? ' · ' + I.branch : ''));
    h += '<table class="p-table p-class"><thead><tr><th>No</th><th>Adı soyadı</th>' + S.criteria.map(function (c) { return '<th>' + esc(c.name) + '</th>'; }).join('') + '<th>Genel</th></tr></thead><tbody>';
    studs.forEach(function (s) {
      var sum = studentSummary(s.id, v.from, v.to);
      h += '<tr><td>' + esc(s.no || '') + '</td><td class="l">' + esc(s.name) + '</td>';
      S.criteria.forEach(function (c) {
        var b = sum.byCrit[c.id];
        if (b.sn) { tot[c.id].sum += b.sum / b.sn; tot[c.id].sn++; }
        h += '<td><b>' + pct(rate(b)) + '</b>' + (b.n ? '<div class="p-cnt">' + countsText(b, c) + '</div>' : '') + '</td>';
      });
      var g = rate(sum.total);
      if (g != null) { all.sum += g; all.n++; }
      h += '<td><b>' + pct(g) + '</b></td></tr>';
    });
    h += '<tr class="p-total"><td></td><td class="l">Sınıf ortalaması</td>' + S.criteria.map(function (c) { return '<td><b>' + pct(rate(tot[c.id])) + '</b></td>'; }).join('') +
      '<td><b>' + pct(all.n ? all.sum / all.n : null) + '</b></td></tr></tbody></table>';
    h += '<p class="p-note-s">Başarı: ✓ / + / Var = %100, ± = %50, ✗ / − / Yok = %0; puanlı ölçütlerde 1 = %0, 5 = %100. Hücrelerdeki küçük yazı işaret sayılarıdır.</p>';
    h += '<p class="p-date">Düzenlenme tarihi: ' + esc(fmtDot(today())) + '</p>' + signBlock() + '</div>';
    printDoc('Sinif raporu - ' + className(cid), h, S.criteria.length > 4);
  });
};
A.editInfo = function () {
  var I = S.info || {};
  return formBox({ title: 'Rapor bilgileri', fields: [
    { name: 'school', label: 'Okul adı', value: I.school || '', placeholder: 'örn. Atatürk Ortaokulu' },
    { name: 'teacher', label: 'Öğretmenin adı soyadı', value: I.teacher || '' },
    { name: 'branch', label: 'Branş / ders', value: I.branch || '', placeholder: 'örn. Türkçe' }
  ], validate: function (v) { if (v.school.length > 200 || v.teacher.length > 200 || v.branch.length > 200) return 'Çok uzun.'; } }).then(function (v) {
    if (!v) return;
    S.info = { school: v.school.trim(), teacher: v.teacher.trim(), branch: v.branch.trim() };
    return saveInfo().then(function () { render(true); toast('Kaydedildi'); });
  });
};

/* ---------- Ders programı eylemleri ---------- */
A.editSlot = function (el) {
  if (!S.classes.length) { toast('Önce Düzenle sekmesinden sınıf ekleyin.', true); return; }
  var day = Number(el.dataset.day), p = Number(el.dataset.p), key = day + '-' + p;
  var per = S.schedule.periods[p - 1];
  return formBox({ title: DAY_NAMES[day - 1] + ' · ' + p + '. ders (' + per.s + '–' + per.e + ')', fields: [
    { name: 'classId', label: 'Sınıf', type: 'select', value: S.schedule.slots[key] || '',
      options: [{ value: '', label: '— Boş —' }].concat(S.classes.map(function (c) { return { value: c.id, label: c.name }; })) }
  ] }).then(function (v) {
    if (!v) return;
    var old = S.schedule.slots[key];
    if (v.classId) S.schedule.slots[key] = v.classId; else delete S.schedule.slots[key];
    return saveSchedule().then(function () { render(true); }).catch(function (e) {
      if (old) S.schedule.slots[key] = old; else delete S.schedule.slots[key];
      render(true); toast('Kaydedilemedi: ' + e.message, true);
    });
  });
};
function parsePeriods(text) {
  var out = [], err = null;
  String(text).split(/\r?\n/).forEach(function (line, i) {
    var t = line.trim();
    if (!t || err) return;
    var m = t.match(/^(\d{1,2})[:.](\d{2})\s*[-–—]\s*(\d{1,2})[:.](\d{2})$/);
    if (!m) { err = (i + 1) + '. satır anlaşılamadı: "' + t + '" (örnek: 08:30-09:10)'; return; }
    var s = pad(Number(m[1])) + ':' + m[2], e = pad(Number(m[3])) + ':' + m[4];
    if (!validTime(s) || !validTime(e) || s >= e) { err = (i + 1) + '. satırdaki saatler hatalı.'; return; }
    if (out.length && s < out[out.length - 1].e) { err = (i + 1) + '. ders bir önceki dersle çakışıyor.'; return; }
    out.push({ s: s, e: e });
  });
  if (!err && !out.length) err = 'En az bir ders saati yazın.';
  if (!err && out.length > 12) err = 'En fazla 12 ders saati olabilir.';
  return { periods: out, error: err };
}
A.editPeriods = function () {
  var sch = S.schedule;
  return formBox({ title: 'Ders saatleri', text: 'Her satıra bir ders saati yazın (başlangıç-bitiş).', fields: [
    { name: 'days', label: 'Okul günleri', type: 'select', value: String(sch.days), options: [{ value: '5', label: 'Pazartesi – Cuma' }, { value: '6', label: 'Pazartesi – Cumartesi' }] },
    { name: 'periods', label: 'Ders saatleri', type: 'textarea', rows: 10, value: sch.periods.map(function (p) { return p.s + '-' + p.e; }).join('\n') }
  ], validate: function (v) { return parsePeriods(v.periods).error; } }).then(function (v) {
    if (!v) return;
    var np = parsePeriods(v.periods).periods, nd = Number(v.days) === 6 ? 6 : 5;
    var next = cleanSchedule({ days: nd, periods: np, slots: sch.slots });
    var old = S.schedule;
    S.schedule = next;
    return saveSchedule().then(function () { render(true); toast('Ders saatleri kaydedildi'); }).catch(function (e) { S.schedule = old; render(true); toast('Kaydedilemedi: ' + e.message, true); });
  });
};
A.clearSchedule = function () {
  return confirmBox({ title: 'Program temizlensin mi?', ok: 'Evet, temizle', danger: true, text: 'Haftalık programdaki tüm sınıf atamaları silinir. Ders saatleri kalır.' }).then(function (ok) {
    if (!ok) return;
    S.schedule.slots = {};
    return saveSchedule().then(function () { render(true); toast('Program temizlendi'); });
  });
};
A.openLesson = function (el) { S.classId = el.dataset.id; S.editClassId = el.dataset.id; S.date = today(); S.tab = 'gun'; S.profileId = null; render(false); window.scrollTo(0, 0); };
A.reloadApp = function () { location.reload(); };

A.exportBackup = function () {
  if (S.photos.length) toast('Yedek hazırlanıyor (' + S.photos.length + ' fotoğraf)…');
  var name = backupFileName();
  return buildBackup().then(function (data) {
    downloadText(name, JSON.stringify(data));
    return markBackupDone();
  }).then(function () {
    render(true);
    toast('İndirme başlatıldı: ' + name);
  });
};
A.shareBackup = function () {
  return buildBackup().then(function (data) {
    var file = new File([JSON.stringify(data)], backupFileName(), { type: 'application/json' });
    return navigator.share({ files: [file], title: 'Öğretmen Takip yedeği' });
  }).then(function () {
    return markBackupDone().then(function () { render(true); toast('Yedek gönderildi'); });
  }).catch(function (e) {
    if (e && e.name === 'AbortError') return;
    toast('Paylaşım yapılamadı: ' + (e && e.message ? e.message : e), true);
  });
};
CH.restoreFile = function (el) {
  var file = el.files && el.files[0];
  el.value = '';
  if (!file) return;
  if (file.size > 800 * 1024 * 1024) { toast('Dosya çok büyük.', true); return; }
  return readFileText(file).then(function (text) {
    var obj;
    try { obj = JSON.parse(text); } catch (e) { return confirmBox({ title: 'Dosya okunamadı', ok: 'Tamam', html: 'Bu dosya geçerli bir JSON dosyası değil. Hiçbir veri değiştirilmedi.' }); }
    var r = validateBackup(obj);
    if (!r.ok) {
      return confirmBox({ title: 'Yedek dosyası hatalı', ok: 'Tamam', html: 'Hiçbir veri değiştirilmedi.<ul class="plain">' + r.errors.map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('') + '</ul>' });
    }
    var d = r.data;
    var hasCurrent = S.students.length > 0 || S.marks.size > 0 || S.classes.length > 0;
    return confirmBox({
      title: 'Yedek geri yüklensin mi?', ok: 'Evet, geri yükle', danger: true,
      html: 'Yedek tarihi: <b>' + esc(r.exportedAt ? fmtDateTime(r.exportedAt) : 'bilinmiyor') + '</b><br>İçerik: <b>' + d.classes.length + '</b> sınıf, <b>' + d.students.length + '</b> öğrenci, <b>' + d.marks.length + '</b> işaretleme, <b>' + d.notes.length + '</b> görüş/tutanak, <b>' + d.photos.length + '</b> fotoğraf.' +
        (obj.version === 1 && S.notes.length ? '<div class="warn">Bu yedek eski sürümden alınmış, içinde görüş/tutanak yok. Şu anki görüş/tutanaklarınız da silinecek (güvenlik yedeğinde kalır).</div>' : '') +
        '<div class="warn">Şu an uygulamadaki <b>tüm veriler silinip</b> bu yedekle <b>değiştirilecek</b>.' + (hasCurrent ? ' Önce mevcut verileriniz için bir güvenlik yedeği indirilecek.' : '') + '</div>'
    }).then(function (ok) {
      if (!ok) return;
      try {
        d.photos = d.photos.map(function (p) { return { id: p.id, noteId: p.noteId, studentId: p.studentId, blob: dataUrlToBlob(p.data), type: 'image/jpeg', w: p.w, h: p.h, created: p.created }; });
      } catch (e) { return confirmBox({ title: 'Yedek dosyası hatalı', ok: 'Tamam', text: 'Fotoğraflar okunamadı. Hiçbir veri değiştirilmedi.' }); }
      var safety = hasCurrent ? buildBackup().then(function (cur) {
        downloadText('ogretmen-takip-geri-yukleme-oncesi-' + backupFileName().replace('ogretmen-takip-yedek-', ''), JSON.stringify(cur));
      }) : Promise.resolve();
      return safety.then(function () { return replaceAll(d); }).then(function () {
        S.profileId = null; S.classId = null; S.editClassId = null; S.critId = null;
        render(false);
        toast('Geri yüklendi: ' + d.classes.length + ' sınıf, ' + d.students.length + ' öğrenci, ' + d.marks.length + ' kayıt');
      });
    });
  });
};

/* ---------- Olay yönetimi ---------- */
function reportError(e) { toast('Hata: ' + (e && e.message ? e.message : e), true); }
document.addEventListener('click', function (e) {
  var mc = e.target.closest ? e.target.closest('[data-mclose]') : null;
  if (mc) {
    var yes = mc.dataset.mclose === '1';
    if (!yes && !okToDiscard()) return;
    var p = pending; closeModal();
    if (p) p.resolve(p.kind === 'form' ? null : yes);
    return;
  }
  var el = e.target.closest ? e.target.closest('[data-action]') : null;
  if (!el) return;
  var fn = A[el.dataset.action];
  if (!fn) return;
  try {
    var r = fn(el, e);
    if (r && r.catch) r.catch(reportError);
  } catch (err) { reportError(err); }
});
document.addEventListener('change', function (e) {
  var el = e.target;
  var name = el && el.dataset ? el.dataset.change : null;
  if (!name || !CH[name]) return;
  try {
    var r = CH[name](el, e);
    if (r && r.catch) r.catch(reportError);
  } catch (err) { reportError(err); }
});
document.addEventListener('submit', function (e) {
  if (!e.target || e.target.id !== 'mform') return;
  e.preventDefault();
  if (!pending || pending.kind !== 'form') return;
  var vals = {};
  pending.fields.forEach(function (f) {
    var inp = e.target.elements[f.name];
    vals[f.name] = inp ? (f.type === 'photos' ? Array.prototype.slice.call(inp.files || []) : inp.value) : (f.type === 'photos' ? [] : '');
  });
  var msg = pending.validate ? pending.validate(vals) : null;
  if (msg) { var er = $('#merr'); if (er) { er.textContent = msg; er.hidden = false; } return; }
  var p = pending; closeModal(); p.resolve(vals);
});
document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && pending) cancelModal(); });
window.addEventListener('error', function (e) { toast('Beklenmeyen hata: ' + e.message, true); });
window.addEventListener('unhandledrejection', function (e) { toast('Hata: ' + (e.reason && e.reason.message ? e.reason.message : e.reason), true); });

/* ---------- Başlatma ---------- */
function fatal(msg) {
  var v = $('#view');
  if (v) v.innerHTML = '<div class="card"><h2>Uygulama başlatılamadı</h2><p>' + esc(msg) + '</p>' +
    '<p class="muted">Gizli sekmede açmış olabilirsiniz ya da tarayıcı yerel depolamayı engelliyor. Uygulamayı normal Chrome penceresinden veya ana ekran simgesinden açın.</p></div>';
}
function init() {
  openDB().then(function (d) {
    db = d;
    db.onversionchange = function () { db.close(); };
    return loadAll();
  }).then(function () {
    if (!S.seeded && !S.classes.length && !S.criteria.length) return seed().then(loadAll);
    if (!S.criteria.length && !S.seeded) return seed().then(loadAll);
  }).then(function () {
    S.classId = S.classes.length ? S.classes[0].id : null;
    S.editClassId = S.classId;
    S.critId = S.criteria.length ? S.criteria[0].id : null;
    autoSelectClass();
    render(false);
    registerSW();
    // Tablet bir süre kapalı kalıp yeniden açılınca bugünün tarihine ve o saatteki derse geç
    var hiddenAt = 0;
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { hiddenAt = Date.now(); return; }
      if (!hiddenAt || Date.now() - hiddenAt < 3 * 60 * 1000) return;
      hiddenAt = 0;
      if (pending || $('#modal-root').innerHTML || S.profileId || S.tab !== 'gun') { if (S.tab === 'program') render(true); return; }
      S.date = today();
      autoSelectClass();
      render(false);
    });
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* devam */ }
  }).catch(function (e) { fatal(e && e.message ? e.message : String(e)); });
}

window.OgretmenTakip = { dataUrlToBlob: dataUrlToBlob, validateBackup: validateBackup, buildBackup: buildBackup, state: S, version: APP_VERSION, currentLesson: currentLesson, weeklySeries: weeklySeries };

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

})();
