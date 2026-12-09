/** Subj.gs - صفحة إعداد المواد (شجرة المادة الرئيسية ← الفرعية). Admin only (api_call checks the role).
 *  Single source of truth, no copies:
 *    Subjects      -> the sub-subject itself (name, colour, icon). Unchanged columns are kept.
 *    WeeklyReq     -> lessons per week per grade (Grade, Subject, Weekly).
 *    GrSubjKind    -> compulsory / elective per grade (level = 'grade'). Only the grade rows of the subjects sent are replaced.
 *    SubjMeta      -> NEW sheet: the main subjects and the extra fields of a sub-subject (parent, category, systems, active, order).
 *  Nothing is deleted from the existing tables here. Renaming and deleting stay in the old screens for now. */

var SUBJMETA_COLS = ['Subject', 'Kind', 'Parent', 'Category', 'Systems', 'Active', 'Order', 'Color', 'Icon'];   // Kind: main | sub
var SUBJ_CATS = ['', 'activity', 'language'];                       // extra categories (Core/Elective come from GrSubjKind)
var SUBJ_SYSTEMS = ['Egyptian', 'American'];

function subjInit_() { if (typeof SHEETS !== 'undefined' && !SHEETS.SubjMeta) SHEETS.SubjMeta = SUBJMETA_COLS; }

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
    grades: subjGrades_(classes), systems: SUBJ_SYSTEMS, categories: SUBJ_CATS,
    subjects: Db.read('Subjects').map(function (r) { return { name: r[0], color: r[1] || '', icon: r[2] || '', maxDay: r[3] || '' }; }),
    meta: Db.read('SubjMeta').map(function (r) { return { name: r[0], kind: r[1], parent: r[2], category: r[3], systems: r[4], active: r[5], order: r[6], color: r[7], icon: r[8] }; }),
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
  var mainNames = {};
  main.forEach(function (m) {
    var n = clip(m.name, 60); if (!n) throw new Error('A main subject needs a name.');
    if (mainNames[key_(n)]) throw new Error('Two main subjects named ' + n + '.'); mainNames[key_(n)] = 1;
  });
  subs.forEach(function (s) {
    var n = clip(s.name, 60); if (!n) throw new Error('A sub-subject needs a name.');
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
    main.forEach(function (m, i) { meta.push([clip(m.name, 60), 'main', '', '', '', m.active === false ? 'no' : 'yes', m.order != null ? String(m.order) : String(i + 1), hex(m.color), clip(m.icon, 200)]); });
    subs.forEach(function (s, i) { meta.push([clip(s.name, 60), 'sub', clip(s.parent, 60), String(s.category || ''), (s.systems || []).join(','), s.active === false ? 'no' : 'yes', s.order != null ? String(s.order) : String(i + 1), '', '']); });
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
