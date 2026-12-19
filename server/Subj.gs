/** Subj.gs - صفحة إعداد المواد (شجرة المادة الرئيسية ← الفرعية). Admin only (api_call checks the role).
 *  Single source of truth, no copies:
 *    Subjects      -> the sub-subject itself (name, colour, icon). Unchanged columns are kept.
 *    WeeklyReq     -> lessons per week per grade (Grade, Subject, Weekly).
 *    GrSubjKind    -> compulsory / elective per grade (level = 'grade'). Only the grade rows of the subjects sent are replaced.
 *    SubjMeta      -> NEW sheet: the main subjects and the extra fields of a sub-subject (parent, category, systems, active, order).
 *  Nothing is deleted from the existing tables here. Renaming and deleting stay in the old screens for now. */

var SUBJMETA_COLS = ['Subject', 'Kind', 'Parent', 'Category', 'Systems', 'Active', 'Order', 'Color', 'Icon', 'NameEn', 'NameAr'];   // Kind: main | sub
var SUBJ_CATS = ['', 'activity', 'language'];                       // extra categories (Core/Elective come from GrSubjKind)
var SUBJ_SYSTEMS = ['Egyptian', 'American'];

var SUBJHRS_COLS = ['Subject', 'Grade', 'PlannedMin', 'Mode'];   // planned weekly minutes per subject+grade; Mode row: Subject='*',Grade='*' = default, Grade='*' = one subject
var SUBJ_HMODES = ['hours', 'lessons'];                          // hours (default) = lessons x lesson length; lessons = count only

/** Names that are placeholders or typos are refused for NEW subjects only (names already stored stay as they are).
 *  Returns '' when the name is fine, otherwise the message to show. One validator, used by the Subjects page and by "add subject". */
var SUBJ_JUNK = ['new', 'test', 'tests', 'testing', 'asd', 'asdf', 'sdasd', 'sdsd', 'xxx', 'xx', 'untitled', 'subject', 'subject 1', 'temp', 'tmp', 'demo', 'abc', 'qwe', 'qwerty', 'جديد', 'تجربة', 'تجريبي', 'مادة', 'مادة جديدة', 'بدون اسم'];
function subj_nameOk_(name) {
  var n = String(name == null ? '' : name).replace(/\s+/g, ' ').trim(), k = n.toLowerCase().replace(/[\s_\-\.]*\d+$/, '').trim();
  if (!n) return 'Write the subject name.';
  if (!/[A-Za-z\u0600-\u06FF]/.test(n)) return 'The subject name needs letters, not only numbers or symbols.';
  if (n.replace(/[^A-Za-z\u0600-\u06FF]/g, '').length < 2) return 'The subject name is too short.';
  if (SUBJ_JUNK.indexOf(n.toLowerCase()) >= 0 || SUBJ_JUNK.indexOf(k) >= 0) return 'This looks like a test name. Write the real subject name.';
  if (/^(.)\1+$/.test(n.replace(/\s/g, '').toLowerCase())) return 'This looks like a test name. Write the real subject name.';
  return '';
}
/** Subjects marked "activity" (SubjMeta category) are shown in the results. Whether they count in the term / year average and the GPA is the ADMIN's choice:
 *  setting activityAvg = { count: true|false }. Default = true (counted, the behaviour before this option existed).
 *  Returns the set of subjects to LEAVE OUT of the average and GPA (empty when the admin chose "count them"). Keys by key_(). */
function subj_activityCount_() { var o = {}; try { o = (getSettings_() || {}).activityAvg || {}; } catch (e) { } return o.count !== false; }
function subj_activitySet_() {
  var s = {}; if (subj_activityCount_()) return s;
  try { Db.read('SubjMeta').forEach(function (r) { if (String(r[3] || '') === 'activity') s[key_(r[0])] = 1; }); } catch (e) { }
  return s;
}
/** WRITE (admin only, see the API list): { count: true | false } */
function api_subjActivitySet(o) {
  o = o || {}; if (o.count !== true && o.count !== false) throw new Error('Choose whether activity subjects count in the average and the GPA.');
  setSetting_('activityAvg', { count: o.count });
  audit_('-', '-', '-', 'activity subjects ' + (o.count ? 'count in' : 'are left out of') + ' the average and GPA', '');
  return { activityCount: o.count };
}
/** Read-only report: groups of subjects that are probably the same one (spelling, plural, Arabic / English). Never merges or changes anything. */
var SUBJ_SYN = [['arabic', 'عربي', 'عربى', 'اللغة العربية', 'لغة عربية', 'arabic language'], ['math', 'maths', 'mathematics', 'رياضيات', 'الرياضيات'], ['science', 'sciences', 'علوم', 'العلوم'], ['english', 'انجليزي', 'إنجليزي', 'اللغة الانجليزية', 'اللغة الإنجليزية', 'english language'], ['french', 'فرنساوي', 'فرنسي', 'اللغة الفرنسية'], ['social studies', 'دراسات', 'دراسات اجتماعية', 'الدراسات الاجتماعية'], ['religion', 'دين', 'تربية دينية', 'التربية الدينية', 'islamic', 'اسلامية']];
function subj_norm_(n) { return String(n == null ? '' : n).toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^a-z0-9\u0600-\u06FF ]/g, ' ').replace(/\s+/g, ' ').trim(); }
function api_subjDupes() {
  subjInit_();
  var names = Db.read('Subjects').map(function (r) { return String(r[0]); }), meta = {};
  Db.read('SubjMeta').forEach(function (r) { meta[key_(r[0])] = r; });
  var syn = {}; SUBJ_SYN.forEach(function (g, i) { g.forEach(function (w) { syn[subj_norm_(w)] = 'syn' + i; }); });
  var buckets = {};
  function put(id, n) { (buckets[id] = buckets[id] || {})[n] = 1; }
  names.forEach(function (n) {
    var nn = subj_norm_(n), base = nn.replace(/s$/, '');
    put('n:' + base, n); if (syn[nn]) put(syn[nn], n);
    var m = meta[key_(n)]; if (m) { [m[9], m[10]].forEach(function (x) { var q = subj_norm_(x); if (q) put('n:' + q.replace(/s$/, ''), n); if (q && syn[q]) put(syn[q], n); }); }
  });
  var seen = {}, groups = [];
  Object.keys(buckets).forEach(function (id) { var a = Object.keys(buckets[id]).sort(); if (a.length < 2) return; var sig = a.join('|'); if (seen[sig]) return; seen[sig] = 1; groups.push({ names: a }); });
  return { groups: groups, note: 'Report only. Nothing was merged or changed.' };
}
function subjInit_() { if (typeof SHEETS !== 'undefined') { if (!SHEETS.SubjMeta) SHEETS.SubjMeta = SUBJMETA_COLS; if (!SHEETS.SubjHours) SHEETS.SubjHours = SUBJHRS_COLS; } }

function subjGrades_(classes) {
  var g = GR_ORDER.filter(function (x) {
    var re = new RegExp('^' + x + '(?![0-9])', 'i');
    return classes.some(function (c) { return re.test(String(c)); });
  });
  return g.length ? g : GR_ORDER.slice();
}

/** READ: everything the page needs in one call. */
function api_subjBoot() {
  subjInit_();
  var classes = Db.read('Classes').map(function (r) { return r[0]; });
  var kinds = Db.read('GrSubjKind').filter(function (r) { return r[1] === 'grade'; }).map(function (r) { return { subject: r[0], grade: r[2], kind: r[3] }; });
  return {
    grades: subjGrades_(classes), systems: SUBJ_SYSTEMS, categories: SUBJ_CATS, activityCount: subj_activityCount_(),
    subjects: Db.read('Subjects').map(function (r) { return { name: r[0], color: r[1] || '', icon: r[2] || '', maxDay: r[3] || '' }; }),
    meta: Db.read('SubjMeta').map(function (r) { return { name: r[0], kind: r[1], parent: r[2], category: r[3], systems: r[4], active: r[5], order: r[6], color: r[7], icon: r[8], nameEn: r[9] || '', nameAr: r[10] || '' }; }),
    req: Db.read('WeeklyReq').map(function (r) { return { grade: r[0], subject: r[1], weekly: r[2] }; }),
    kinds: kinds
  };
}

/** WRITE. payload = { main: [{name, color, icon, active, order}],
 *                     subs: [{name, parent, category, systems: [], active, order, color, icon, weekly: {G5: 4}, kinds: {G5: 'compulsory'|'elective'}}] }
 *  Each sent sub-subject replaces its own WeeklyReq rows and its own grade-level kind rows; everything else stays as it is. */
function api_subjSave(payload) {
  subjInit_();
  payload = payload || {};
  var main = Array.isArray(payload.main) ? payload.main : [], subs = Array.isArray(payload.subs) ? payload.subs : [];
  var who = gr_who_(), now = gr_now_(), grades = GR_ORDER, names = {};
  function clip(v, n) { return gr_clip_(v, n); }
  function hex(v) { v = clip(v, 9); return /^#[0-9a-fA-F]{6}$/.test(v) ? v : ''; }
  var known = {}; Db.read('Subjects').forEach(function (r) { known[key_(r[0])] = 1; });
  Db.read('SubjMeta').forEach(function (r) { known[key_(r[0])] = 1; });
  function chk(v) { var m = subj_nameOk_(v); if (m) throw new Error(m + ' (' + gr_clip_(v, 60) + ')'); }
  function chkAlt(v) { v = clip(v, 60); if (v) chk(v); return v; }
  var mainNames = {};
  main.forEach(function (m) {
    var n = clip(m.name, 60); if (!n) throw new Error('A main subject needs a name.'); if (!known[key_(n)]) chk(n); chkAlt(m.nameEn); chkAlt(m.nameAr);
    if (mainNames[key_(n)]) throw new Error('Two main subjects named ' + n + '.'); mainNames[key_(n)] = 1;
  });
  subs.forEach(function (s) {
    var n = clip(s.name, 60); if (!n) throw new Error('A sub-subject needs a name.'); if (!known[key_(n)]) chk(n); chkAlt(s.nameEn); chkAlt(s.nameAr);
    if (names[key_(n)]) throw new Error('Two rows named ' + n + '.'); names[key_(n)] = 1;
    if (s.parent && !mainNames[key_(s.parent)]) throw new Error('Unknown main subject: ' + s.parent);
    (s.systems || []).forEach(function (x) { if (SUBJ_SYSTEMS.indexOf(x) < 0) throw new Error('Unknown system: ' + x); });
    if (SUBJ_CATS.indexOf(String(s.category || '')) < 0) throw new Error('Unknown category.');
    Object.keys(s.weekly || {}).forEach(function (g) {
      if (grades.indexOf(String(g).toUpperCase()) < 0) throw new Error('Unknown grade: ' + g);
      var v = s.weekly[g]; if (v !== '' && v != null && (!(+v >= 0) || +v > 30 || Math.floor(+v) !== +v)) throw new Error('Lessons per week must be a whole number 0-30.');
    });
    Object.keys(s.kinds || {}).forEach(function (g) {
      if (['compulsory', 'elective', ''].indexOf(String(s.kinds[g] || '')) < 0) throw new Error('The kind must be compulsory or elective.');
    });
  });
  return Db.lock(function () {
    // 1) Subjects: keep the existing row and its other columns; add new rows; update colour and icon only.
    var sRows = Db.read('Subjects');
    var byKey = {}; sRows.forEach(function (r, i) { byKey[key_(r[0])] = i; });
    var added = [];
    subs.forEach(function (s) {
      var k = key_(s.name), i = byKey[k];
      if (i == null) { added.push([clip(s.name, 60), hex(s.color) || '#888888', clip(s.icon, 200), '', '', '', '', '', '']); return; }
      if (hex(s.color)) sRows[i][1] = hex(s.color);
      if (s.icon !== undefined) sRows[i][2] = clip(s.icon, 200);
    });
    if (sRows.length || added.length) Db.replace('Subjects', sRows.concat(added));

    // 2) SubjMeta: replace the whole sheet (it is new and only this page writes it).
    var meta = [];
    main.forEach(function (m, i) { meta.push([clip(m.name, 60), 'main', '', '', '', m.active === false ? 'no' : 'yes', m.order != null ? String(m.order) : String(i + 1), hex(m.color), clip(m.icon, 200), clip(m.nameEn, 60), clip(m.nameAr, 60)]); });
    subs.forEach(function (s, i) { meta.push([clip(s.name, 60), 'sub', clip(s.parent, 60), String(s.category || ''), (s.systems || []).join(','), s.active === false ? 'no' : 'yes', s.order != null ? String(s.order) : String(i + 1), '', '', clip(s.nameEn, 60), clip(s.nameAr, 60)]); });
    Db.replace('SubjMeta', meta);

    // 3) WeeklyReq: replace the rows of the sent subjects only.
    var sent = {}; subs.forEach(function (s) { sent[key_(s.name)] = 1; });
    var req = Db.read('WeeklyReq').filter(function (r) { return !sent[key_(r[1])]; });
    subs.forEach(function (s) {
      Object.keys(s.weekly || {}).forEach(function (g) {
        var v = s.weekly[g]; if (v === '' || v == null) return;
        req.push([String(g).toUpperCase(), clip(s.name, 60), String(+v)]);
      });
    });
    Db.replace('WeeklyReq', req);

    // 4) GrSubjKind: grade-level rules of the sent subjects are replaced; stage and class rules are kept.
    var kinds = Db.read('GrSubjKind').filter(function (r) { return !(r[1] === 'grade' && sent[key_(r[0])]); });
    subs.forEach(function (s) {
      Object.keys(s.kinds || {}).forEach(function (g) {
        var kd = String(s.kinds[g] || ''); if (!kd) return;
        kinds.push([clip(s.name, 60), 'grade', String(g).toUpperCase(), kd, who, now]);
      });
    });
    Db.replace('GrSubjKind', kinds);

    audit_('-', '-', '-', 'subjects page saved', main.length + ' main, ' + subs.length + ' sub-subjects');
    return api_subjBoot();
  });
}


/** READ: what the timetable really gives each subject per grade (lessons and minutes a week) next to the planned time.
 *  actual['Subject|G5'] = { n, min, same, classes: { '5A': {n, min} } } - n/min of the class with the most time; same = every class of the grade has the same. */
function api_subjHours() {
  subjInit_();
  var ctx = absCtx_(), classes = Db.read('Classes').map(function (r) { return r[0]; }), grades = subjGrades_(classes).slice().sort(function (a, b) { return b.length - a.length; });
  function gradeOf(c) { for (var i = 0; i < grades.length; i++) if (new RegExp('^' + grades[i] + '(?![0-9])', 'i').test(String(c))) return grades[i]; return ''; }
  var seen = {}, per = {};
  ctx.L.forEach(function (x) {
    var sl = slotOf_(ctx, x.c, x.d, x.p); if (!sl) return;
    var k = x.c + '|' + x.d + '|' + x.p + '|' + x.s; if (seen[k]) return; seen[k] = 1;
    var o = per[x.s + '|' + x.c] = per[x.s + '|' + x.c] || { s: x.s, c: x.c, n: 0, min: 0 }; o.n++; o.min += (sl.e - sl.s);
  });
  var actual = {};
  Object.keys(per).forEach(function (k) {
    var o = per[k], g = gradeOf(o.c); if (!g) return; var key = o.s + '|' + g, a = actual[key] = actual[key] || { n: 0, min: 0, same: true, classes: {} };
    a.classes[o.c] = { n: o.n, min: o.min };
  });
  Object.keys(actual).forEach(function (key) {
    var a = actual[key], cs = Object.keys(a.classes), best = a.classes[cs[0]];
    cs.forEach(function (c) { var z = a.classes[c]; if (z.min > best.min || (z.min === best.min && z.n > best.n)) best = z; if (z.n !== a.classes[cs[0]].n || z.min !== a.classes[cs[0]].min) a.same = false; });
    a.n = best.n; a.min = best.min;
  });
  var planned = {}, modes = {}, defMode = 'hours';
  Db.read('SubjHours').forEach(function (r) {
    if (r[0] === '*' && r[1] === '*') { if (SUBJ_HMODES.indexOf(r[3]) >= 0) defMode = r[3]; return; }
    if (r[1] === '*') { if (SUBJ_HMODES.indexOf(r[3]) >= 0) modes[r[0]] = r[3]; return; }
    if (r[2] !== '' && r[2] != null) planned[r[0] + '|' + r[1]] = +r[2];
  });
  return { actual: actual, planned: planned, modes: modes, defMode: defMode };
}

/** WRITE (full state of the page): { defMode, modes: { Subject: 'hours'|'lessons' }, planned: { 'Subject|G5': hours } } */
function api_subjHoursSave(o) {
  subjInit_(); o = o || {};
  var who = gr_who_(), now = gr_now_(), rows = [], defMode = SUBJ_HMODES.indexOf(o.defMode) >= 0 ? o.defMode : 'hours';
  rows.push(['*', '*', '', defMode]);
  Object.keys(o.modes || {}).forEach(function (sn) {
    var m = o.modes[sn]; if (!m || m === defMode) return; if (SUBJ_HMODES.indexOf(m) < 0) throw new Error('Mode must be hours or lessons.');
    rows.push([gr_clip_(sn, 60), '*', '', m]);
  });
  Object.keys(o.planned || {}).forEach(function (k) {
    var v = o.planned[k]; if (v === '' || v == null) return; var h = +v;
    if (!(h >= 0) || h > 60) throw new Error('Planned hours must be between 0 and 60.');
    var p = String(k).split('|'); if (p.length !== 2) return;
    rows.push([gr_clip_(p[0], 60), String(p[1]).toUpperCase(), String(Math.round(h * 60)), '']);
  });
  return Db.lock(function () { Db.replace('SubjHours', rows); audit_('-', '-', '-', 'subject hours saved', rows.length + ' rows'); return api_subjHours(); });
}
