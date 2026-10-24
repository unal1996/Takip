/* Öğretmen Takip - uygulama kodu
   Veriler yalnızca bu cihazın tarayıcı veri tabanında (IndexedDB) saklanır.
   Hiçbir veri internete gönderilmez. */
'use strict';
(function () {

var APP_VERSION = '1.0.0';
var DB_NAME = 'ogretmenTakipDB';
var DB_VERSION = 1;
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
  editClassId: null, profileId: null,
  classes: [], students: [], criteria: [], marks: new Map(),
  lastBackup: null, seeded: false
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
      d.createObjectStore('classes', { keyPath: 'id' });
      d.createObjectStore('students', { keyPath: 'id' });
      var m = d.createObjectStore('marks', { keyPath: 'key' });
      m.createIndex('date', 'date');
      d.createObjectStore('meta', { keyPath: 'key' });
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
  return Promise.all([getAll('classes'), getAll('students'), getAll('marks'), getAll('meta')]).then(function (r) {
    S.classes = r[0]; sortClasses();
    S.students = r[1];
    S.marks = new Map(r[2].map(function (m) { return [m.key, m]; }));
    var meta = {};
    r[3].forEach(function (x) { meta[x.key] = x.value; });
    S.criteria = meta.criteria || [];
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
function modal(html) {
  var root = $('#modal-root');
  root.innerHTML = '<div class="backdrop"><div class="dialog" role="dialog" aria-modal="true">' + html + '</div></div>';
  var f = root.querySelector('input:not([type=hidden]),textarea,select');
  if (f) setTimeout(function () { try { f.focus(); } catch (e) { /* devam */ } }, 60);
}
function closeModal() { $('#modal-root').innerHTML = ''; pending = null; }
function cancelModal() {
  if (!pending) { closeModal(); return; }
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
  } else {
    ctl = '<input id="' + id + '" name="' + f.name + '" type="text" value="' + esc(f.value || '') + '" placeholder="' + esc(f.placeholder || '') + '" inputmode="' + (f.inputmode || 'text') + '" autocomplete="off">';
  }
  return '<label class="field" for="' + id + '"><span>' + esc(f.label) + '</span>' + ctl + '</label>';
}
function formBox(o) {
  return new Promise(function (resolve) {
    pending = { kind: 'form', resolve: resolve, validate: o.validate, fields: o.fields };
    modal('<h2>' + esc(o.title) + '</h2>' + (o.text ? '<p class="muted">' + esc(o.text) + '</p>' : '') +
      '<form id="mform" novalidate>' + o.fields.map(fieldHtml).join('') +
      '<div class="err" id="merr" hidden></div>' +
      '<div class="btnrow"><button type="button" class="btn" data-mclose="0">Vazgeç</button>' +
      '<button type="submit" class="btn primary">' + esc(o.ok || 'Kaydet') + '</button></div></form>');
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
    '<div class="btnrow" style="justify-content:flex-start"><button class="btn" data-action="editStudent" data-sid="' + esc(st.id) + '">Bilgileri düzenle</button></div></div>';
  h += '<div class="card"><h2>Özet (tüm kayıtlar)</h2>';
  if (!S.criteria.length) h += '<p class="muted">Ölçüt yok.</p>';
  S.criteria.forEach(function (c) {
    var counts = {}, days = 0;
    ms.forEach(function (m) { if (m.criterionId === c.id) { counts[m.v] = (counts[m.v] || 0) + 1; days++; } });
    var txt = Object.keys(counts).map(function (k) { return esc(k) + ' ' + counts[k]; }).join(' · ');
    h += '<p><b>' + esc(c.name) + ':</b> ' + (days ? txt + ' <span class="muted">(' + days + ' kayıt)</span>' : '<span class="muted">kayıt yok</span>') + '</p>';
  });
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
  var h = '<div class="card"><h2>Sınıflar</h2>';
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
    '<div class="stat"><b>' + nm + '</b>işaretleme</div></div>' +
    '<p>Son yedek: <b>' + (S.lastBackup ? esc(fmtDateTime(S.lastBackup)) : 'hiç alınmadı') + '</b></p></div>';

  h += '<div class="card"><h2>Yedek al</h2><p>Tüm sınıf, öğrenci ve işaretleme verilerini tek bir JSON dosyası olarak telefona/tablete indirir (genellikle <b>İndirilenler</b> klasörü).</p>' +
    '<div class="btnrow" style="justify-content:flex-start"><button class="btn primary" data-action="exportBackup">Yedek dosyası oluştur ve indir</button>' +
    (canShareFiles() ? '<button class="btn" data-action="shareBackup">Yedeği başka uygulamaya gönder…</button>' : '') + '</div>' +
    '<p class="muted small">İndirme bitince Dosyalar uygulaması &gt; İndirilenler içinde "ogretmen-takip-yedek-…json" dosyasını görmelisiniz. Görmüyorsanız yedek alınmış sayılmaz.</p></div>';

  h += '<div class="card"><h2>Yedekten geri yükle</h2><div class="warn">Dikkat: Geri yükleme, şu an uygulamadaki <b>tüm verilerin yerine</b> yedekteki verileri koyar. İşlemden önce mevcut verileriniz için otomatik bir güvenlik yedeği indirilir.</div>' +
    '<label class="btn filebtn">Yedek dosyası seç<input type="file" accept=".json,application/json" data-change="restoreFile"></label></div>';

  h += '<div class="card"><h2>Güvenlik ve kişisel veri</h2><ul class="plain">' +
    '<li>Yedek dosyası <b>şifresiz</b>dır ve öğrenci adları gibi kişisel veriler içerir (KVKK kapsamında).</li>' +
    '<li>Bu dosyayı herkese açık yerlere (GitHub, herkese açık bağlantılı Drive/Dropbox, WhatsApp grupları, sosyal medya) <b>yüklemeyin</b>.</li>' +
    '<li>Yedeği yalnızca size ait güvenli bir yerde saklayın (kendi bilgisayarınız, parola korumalı bir USB bellek gibi). İşiniz bitince tablet İndirilenler klasöründeki kopyayı silin.</li>' +
    '<li>Tabletinize ekran kilidi (PIN/parmak izi) koyun; uygulamanın verilerine tabletin kilidini açan herkes ulaşabilir.</li>' +
    '<li>Tarayıcı verilerini temizlemek, uygulamayı kaldırmak veya "Depolama temizleme" uygulamaları <b>tüm kayıtları siler</b>. Düzenli yedek alın.</li>' +
    '<li>Kurumunuzun kişisel veri kurallarını ayrıca kontrol edin.</li></ul></div>';

  h += '<div class="card"><h2>Uygulama durumu</h2><div id="statusBox" class="small muted">Kontrol ediliyor…</div><p class="muted small">Sürüm ' + APP_VERSION + '</p></div>';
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
    else html = ({ gun: viewGun, gecmis: viewGecmis, duzenle: viewDuzenle, yedek: viewYedek })[S.tab]();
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
function buildBackup() {
  var marks = [];
  S.marks.forEach(function (m) { marks.push({ studentId: m.studentId, date: m.date, criterionId: m.criterionId, v: m.v, updated: m.updated }); });
  return {
    format: FORMAT, version: 1, app: APP_VERSION, exportedAt: new Date().toISOString(),
    classes: S.classes, students: S.students, criteria: S.criteria, marks: marks
  };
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
  if (o.version !== 1) return { ok: false, errors: ['Yedek sürümü desteklenmiyor (' + o.version + '). Uygulamayı güncellemeniz gerekebilir.'] };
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
  return { ok: errs.length === 0, errors: errs, data: { classes: classes, students: students, criteria: criteria, marks: marks }, exportedAt: o.exportedAt };
}
function replaceAll(data) {
  return enqueue(function () {
    return run(['classes', 'students', 'marks', 'meta'], 'readwrite', function (t) {
      ['classes', 'students', 'marks'].forEach(function (n) { t.objectStore(n).clear(); });
      data.classes.forEach(function (x) { t.objectStore('classes').put(x); });
      data.students.forEach(function (x) { t.objectStore('students').put(x); });
      data.marks.forEach(function (x) { t.objectStore('marks').put(x); });
      t.objectStore('meta').put({ key: 'criteria', value: data.criteria });
      t.objectStore('meta').put({ key: 'seeded', value: true });
    });
  }).then(loadAll);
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
  navigator.serviceWorker.register('sw.js').catch(function () { /* sessiz: uygulama yine çalışır */ });
}

/* ---------- Eylemler ---------- */
var A = {};
var CH = {};

A.tab = function (el) { S.tab = el.dataset.tab; S.profileId = null; render(false); window.scrollTo(0, 0); };
A.selClass = function (el) { S.classId = el.dataset.id; S.editClassId = el.dataset.id; S.histCount = 20; render(false); };
A.selEditClass = function (el) { S.editClassId = el.dataset.id; render(false); };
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
  return confirmBox({
    title: c.name + ' sınıfı silinsin mi?', ok: 'Evet, sil', danger: true,
    html: '<b>' + esc(c.name) + '</b> sınıfı, içindeki <b>' + studs.length + ' öğrenci</b> ve bunlara ait <b>' + keys.length + ' işaretleme kaydı</b> ile birlikte kalıcı olarak silinecek. Bu işlem geri alınamaz. Emin değilseniz önce Yedek sekmesinden yedek alın.'
  }).then(function (ok) {
    if (!ok) return;
    return enqueue(function () {
      return run(['classes', 'students', 'marks'], 'readwrite', function (t) {
        keys.forEach(function (k) { t.objectStore('marks').delete(k); });
        studs.forEach(function (s) { t.objectStore('students').delete(s.id); });
        t.objectStore('classes').delete(c.id);
      });
    }).then(function () {
      keys.forEach(function (k) { S.marks.delete(k); });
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
  f.push({ name: 'note', label: 'Not (isteğe bağlı)', type: 'textarea', rows: 3, value: st ? st.note : '' });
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
  return confirmBox({
    title: 'Öğrenci silinsin mi?', ok: 'Evet, sil', danger: true,
    html: '<b>' + esc(st.name) + '</b> ve ona ait <b>' + keys.length + ' işaretleme kaydı</b> kalıcı olarak silinecek. Bu işlem geri alınamaz.'
  }).then(function (ok) {
    if (!ok) return;
    return enqueue(function () {
      return run(['students', 'marks'], 'readwrite', function (t) {
        keys.forEach(function (k) { t.objectStore('marks').delete(k); });
        t.objectStore('students').delete(st.id);
      });
    }).then(function () {
      keys.forEach(function (k) { S.marks.delete(k); });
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

A.exportBackup = function () {
  var data = buildBackup();
  var name = backupFileName();
  downloadText(name, JSON.stringify(data, null, 1));
  return markBackupDone().then(function () {
    render(true);
    toast('İndirme başlatıldı: ' + name);
  });
};
A.shareBackup = function () {
  var data = buildBackup();
  var file = new File([JSON.stringify(data, null, 1)], backupFileName(), { type: 'application/json' });
  return navigator.share({ files: [file], title: 'Öğretmen Takip yedeği' }).then(function () {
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
  if (file.size > 60 * 1024 * 1024) { toast('Dosya çok büyük.', true); return; }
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
      html: 'Yedek tarihi: <b>' + esc(r.exportedAt ? fmtDateTime(r.exportedAt) : 'bilinmiyor') + '</b><br>İçerik: <b>' + d.classes.length + '</b> sınıf, <b>' + d.students.length + '</b> öğrenci, <b>' + d.marks.length + '</b> işaretleme.' +
        '<div class="warn">Şu an uygulamadaki <b>tüm veriler silinip</b> bu yedekle <b>değiştirilecek</b>.' + (hasCurrent ? ' Önce mevcut verileriniz için bir güvenlik yedeği indirilecek.' : '') + '</div>'
    }).then(function (ok) {
      if (!ok) return;
      if (hasCurrent) downloadText('ogretmen-takip-geri-yukleme-oncesi-' + backupFileName().replace('ogretmen-takip-yedek-', ''), JSON.stringify(buildBackup(), null, 1));
      return replaceAll(d).then(function () {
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
    vals[f.name] = inp ? inp.value : '';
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
    render(false);
    registerSW();
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* devam */ }
  }).catch(function (e) { fatal(e && e.message ? e.message : String(e)); });
}

window.OgretmenTakip = { validateBackup: validateBackup, buildBackup: buildBackup, state: S, version: APP_VERSION };

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

})();
