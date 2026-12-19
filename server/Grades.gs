/** Grades.gs - the Grades module ("الدرجات"): students, assessments (any quiz / test / exam a teacher adds for a class + subject, with type, term and date), marks, analysis, parent report, year move.
 * Own tables (GrStudents, GrExams, GrMarks, GrHistory). Subjects, teachers and classes come from the timetable tables (Subjects, Teachers, Classes, Assignments).
 * Permissions (Roles.gs): gr = open the tab and enter marks of the caller's own class+subject (from Assignments);
 * gr_view = see every class (analysis, parent reports); gr_manage = students, setup, exams, year move. Admin: everything. */

var GR_FN = {
  api_grBoot: 'gr', api_grMarks: 'gr', api_grSaveMarks: 'gr', api_grAnalysis: 'gr', api_grAssessments: 'gr', api_grNewAssessment: 'gr', api_grEditAssessment: 'gr', api_grDelAssessment: 'gr',
  api_grReport: 'view',
  api_grSaveStudent: 'mgr', api_grStudentOp: 'mgr', api_grImport: 'mgr', api_grSaveCfg: 'mgr',
  api_grSaveBlueprint: 'gr', api_grSaveScores: 'gr', api_grItems: 'gr', api_grItemTh: 'gr', api_grMeasures: 'gr', api_grMeasuresSave: 'gr', api_grCatSave: 'mgr',
  api_grAssign: 'mgr', api_grAddSubject: 'mgr', api_grAddTeacher: 'mgr', api_grYear: 'mgr', api_grFixClasses: 'mgr',
  api_grStuReport: 'gr', api_grDiag: 'mgr',
  api_grPolBoot: 'mgr', api_grPolSave: 'mgr', api_grPolDecide: 'mgr',
  api_grBulkNew: 'mgr', api_grGroupsSetup: 'mgr', api_grBulkUndo: 'mgr', api_grBulkGroups: 'mgr', api_grBulkDel: 'mgr', api_grBackup: 'mgr', api_grTeachBoot: 'mgr', api_grTeachSave: 'mgr', api_grMonitor: 'mon', api_grPubBoot: 'appr', api_grPubDecide: 'appr', api_grPubPolSave: 'mgr',
  api_grResults: 'gr', api_grGradingGet: 'gr', api_grGradingSave: 'mgr', api_smClasses: 'gr', api_smRaw: 'gr', api_smCompare: 'view', api_smDemoCreate: 'mgr', api_smDemoClear: 'mgr',
  api_grKindsBoot: 'ke', api_grKindsSave: 'kinds', api_grEnrolSave: 'enrol', api_grExempt: 'enrol'
};
var GR_STAGES = [['KG', ['PKG', 'KG1', 'KG2']], ['G1-G3', ['G1', 'G2', 'G3']], ['G4-G6', ['G4', 'G5', 'G6']], ['G7-G9', ['G7', 'G8', 'G9']], ['G10-G12', ['G10', 'G11', 'G12']]];
var GR_ORDER = ['PKG', 'KG1', 'KG2', 'G1', 'G2', 'G3', 'G4', 'G5', 'G6', 'G7', 'G8', 'G9', 'G10', 'G11', 'G12'];
var GR_DEF = { pass: 50, bands: [50, 70, 85], defMax: 100, terms: ['T1', 'T2', 'T3'], term: 'T1',
  elect: [], valPolicy: { def: 'free', t: {} }, pubPolicy: { def: 'approval', t: {} }, lateDays: 3, reasons: ['Non-Arabic speaker', 'Medical reason', 'Transferred from another curriculum', 'Administration decision'],
  types: ['Trimester exam', 'Quiz', 'Mock exam', 'Midterm', 'Project / Homework', 'Practice'], skip: ['Mock exam', 'Practice'],
  lv: [['Needs extra support', 'يحتاج دعماً إضافياً'], ['Getting there', 'في تقدّم'], ['Good - on track', 'جيد - على المسار الصحيح'], ['Excellent', 'ممتاز']] };

function gr_dispatch_(fn, args) {
  var need = GR_FN[fn]; if (!need) throw new Error('Unknown function'); GR_TF_ = undefined; if (typeof GR_GX_ !== 'undefined') GR_GX_ = undefined;
  var ok = need === 'gr' ? gr_can_() : need === 'view' ? (gr_all_() || gr_scopedRole_()) : need === 'kinds' ? gr_canKinds_() : need === 'enrol' ? gr_canEnrol_() : need === 'ke' ? (gr_canKinds_() || gr_canEnrol_()) : need === 'mon' ? gr_canMon_() : need === 'appr' ? gr_canAppr_() : gr_mgr_();
  if (!ok) throw new Error('You do not have permission to do this.');
  var F = { api_grBoot: api_grBoot, api_grMarks: api_grMarks, api_grSaveMarks: api_grSaveMarks, api_grAnalysis: api_grAnalysis, api_grReport: api_grReport,
    api_grSaveStudent: api_grSaveStudent, api_grStudentOp: api_grStudentOp, api_grImport: api_grImport, api_grAssessments: api_grAssessments, api_grNewAssessment: api_grNewAssessment, api_grEditAssessment: api_grEditAssessment, api_grDelAssessment: api_grDelAssessment, api_grSaveCfg: api_grSaveCfg,
    api_grSaveBlueprint: api_grSaveBlueprint, api_grSaveScores: api_grSaveScores, api_grItems: api_grItems, api_grItemTh: api_grItemTh, api_grMeasures: api_grMeasures, api_grMeasuresSave: api_grMeasuresSave, api_grCatSave: api_grCatSave,
    api_grAssign: api_grAssign, api_grAddSubject: api_grAddSubject, api_grAddTeacher: api_grAddTeacher, api_grYear: api_grYear, api_grFixClasses: api_grFixClasses, api_grStuReport: api_grStuReport, api_grDiag: api_grDiag, api_grResults: typeof api_grResults === 'function' ? api_grResults : undefined, api_grGradingGet: typeof api_grGradingGet === 'function' ? api_grGradingGet : undefined, api_grGradingSave: typeof api_grGradingSave === 'function' ? api_grGradingSave : undefined, api_smClasses: typeof api_smClasses === 'function' ? api_smClasses : undefined, api_smRaw: typeof api_smRaw === 'function' ? api_smRaw : undefined, api_smCompare: typeof api_smCompare === 'function' ? api_smCompare : undefined, api_smDemoCreate: typeof api_smDemoCreate === 'function' ? api_smDemoCreate : undefined, api_smDemoClear: typeof api_smDemoClear === 'function' ? api_smDemoClear : undefined, api_grKindsBoot: api_grKindsBoot, api_grKindsSave: api_grKindsSave, api_grEnrolSave: api_grEnrolSave, api_grExempt: api_grExempt, api_grPolBoot: api_grPolBoot, api_grPolSave: api_grPolSave, api_grPolDecide: api_grPolDecide, api_grBulkNew: api_grBulkNew, api_grGroupsSetup: api_grGroupsSetup, api_grBulkUndo: api_grBulkUndo, api_grBulkGroups: api_grBulkGroups, api_grBulkDel: api_grBulkDel, api_grBackup: api_grBackup, api_grTeachBoot: api_grTeachBoot, api_grTeachSave: api_grTeachSave, api_grMonitor: api_grMonitor, api_grPubBoot: api_grPubBoot, api_grPubDecide: api_grPubDecide, api_grPubPolSave: api_grPubPolSave };
  if (!F[fn]) throw new Error('This feature needs a server file that is not installed yet (Results.gs / Smart.gs).');
  return F[fn].apply(null, args || []);
}
function gr_canKinds_() { return Auth.role === 'admin' || Auth.can('gr_manage') || Auth.can('gr_kinds'); }
function gr_canEnrol_() { return Auth.role === 'admin' || Auth.can('gr_manage') || Auth.can('gr_enrol'); }
function gr_canMon_() { return Auth.role === 'admin' || Auth.can('gr_manage') || Auth.can('gr_monitor'); }
function gr_canAppr_() { return Auth.role === 'admin' || Auth.can('gr_approve_pub'); }
function gr_mgr_() { return Auth.role === 'admin' || Auth.can('gr_manage'); }
var GR_ASPAR_ = false;   // set only by Parent.gs while it builds a child's report: every class is read for the averages, but only assessments marked "shown to parents" are used
var GR_INT_ = false;   // set only by api_grStuReport while it reads a class's averages for a teacher's report of one of his own students
function gr_all_() { return GR_ASPAR_ || GR_INT_ || gr_mgr_() || Auth.can('gr_view'); }
/** A head of department / coordinator without the full "see every class" permission sees (read only) only what is inside his scope:
 *  head of department = the lessons of his department's teachers, coordinator = every subject of his classes; both plus their own lessons. null = everything. */
function gr_scopedRole_() { return !gr_all_() && (Auth.role === 'hod' || Auth.role === 'coordinator'); }
function gr_viewPairs_() {
  if (gr_all_()) return null;
  var out = {}, k, P = gr_pairs_(); for (k in P) out[k] = 1;
  var D = gr_demoPairs_(); for (k in D) out[k] = 1;      // the demo class is open to look at for every staff member (read only: entering marks still needs a real assignment)
  if (!gr_scopedRole_()) return out;
  var tk = {}, ck = {}, sc = gr_monScope_(); if (!sc) return out;
  if (Auth.role === 'hod') Object.keys(sc.t).forEach(function (x) { tk[gr_k_(x)] = 1; });
  if (Auth.role === 'coordinator') Object.keys(sc.c).forEach(function (x) { ck[x] = 1; });
  Db.read('Assignments').forEach(function (r) { if (/^n/i.test(r[5])) return; if (ck[r[0]] || (String(r[2] == null ? '' : r[2]).trim() !== '' && tk[gr_k_(r[2])])) out[r[0] + '|' + r[1]] = 1; });
  return out;
}
function gr_demoPairs_() {
  var o = {}; try { Db.read('GrExams').forEach(function (r) { if (/^XDEMO-/.test(String(r[0])) && r[4] && r[11]) o[r[11] + '|' + r[4]] = 1; }); } catch (e) { }
  return o;
}
function gr_canSee_(cls, subj) { var V = gr_viewPairs_(); return !V || !!V[cls + '|' + subj]; }
function gr_can_() { return gr_all_() || Auth.can('gr') || gr_canMon_() || gr_canAppr_(); }
function gr_cfg_() {
  var c = getSettings_().grades, o = {}, k; c = (c && typeof c === 'object') ? c : {};
  for (k in GR_DEF) o[k] = c[k] != null ? c[k] : GR_DEF[k];
  var at = gr_termCodes_(); if (at.length) { o.terms = at; if (at.indexOf(o.term) < 0) o.term = at[0]; }   // phase 0: the terms come from Settings > Academic year
  return o;
}
/** The academic year is the one source (settings.academic). The old General "year" is only a fallback until it is copied (api_acadMigrate); it is never deleted. */
function gr_year_() { var a = getSettings_().academic; return String((a && a.name) || getSettings_().year || ''); }
/** ---- phase 0: term dates, one source = settings.academic.terms ---- */
function gr_termList_() { var a = getSettings_().academic; return a && Array.isArray(a.terms) ? a.terms : []; }
function gr_termCodes_() { return gr_termList_().map(function (t) { return t.code; }); }
/** {s, e} of a term, or null when the term has no dates in the academic year */
function gr_termRange_(code) { var r = null; gr_termList_().forEach(function (t) { if (t.code === code && t.s && t.e) r = { s: t.s, e: t.e }; }); return r; }
function gr_dm_(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso)); return m ? (+m[3]) + '/' + (+m[2]) : String(iso); }
/** Who may approve an assessment date outside its term: the general administrator (any exam), a head of department (only the exams of his own department's teachers). Nobody else. */
function gr_mayOverride_(cls, subj) { return Auth.role === 'admin' || (Auth.role === 'hod' && !!gr_hodPairs_()[cls + '|' + subj]); }
/** Checks the date of an assessment against its term. Returns '' (fine) or the override record as JSON text {by, at, why}. Throws when the date is outside the term and cannot be approved. */
function gr_dateGate_(term, date, cls, subj, ovr) {
  var r = date ? gr_termRange_(term) : null; if (!r || (date >= r.s && date <= r.e)) return '';
  var msg = '\u062a\u0627\u0631\u064a\u062e \u0627\u0644\u0627\u0645\u062a\u062d\u0627\u0646 (' + gr_dm_(date) + ') \u062e\u0627\u0631\u062c \u062a\u0648\u0627\u0631\u064a\u062e \u0627\u0644\u062a\u0631\u0645 ' + term + ' (\u0645\u0646 ' + gr_dm_(r.s) + ' \u0644\u0640 ' + gr_dm_(r.e) + '). \u063a\u064a\u0631 \u0627\u0644\u062a\u0627\u0631\u064a\u062e \u0623\u0648 \u0627\u0637\u0644\u0628 \u0645\u0646 \u0627\u0644\u0625\u062f\u0627\u0631\u0629 \u062a\u0639\u062f\u064a\u0644 \u062a\u0648\u0627\u0631\u064a\u062e \u0627\u0644\u062a\u0631\u0645.';
  if (!gr_mayOverride_(cls, subj)) throw new Error(msg);
  var why = gr_clip_(ovr && ovr.why, 200);
  if (why.length < 5) throw new Error('OUTSIDE_TERM: ' + msg + ' \u0644\u0644\u0645\u062a\u0627\u0628\u0639\u0629 \u0627\u0643\u062a\u0628 \u0633\u0628\u0628 \u0627\u0644\u062a\u062c\u0627\u0648\u0632 (5 \u062d\u0631\u0648\u0641 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644).');
  audit_('-', '-', '-', 'assessment outside term', subj + ' / ' + cls + ' / ' + term + ' / ' + date + ' / ' + why);
  return JSON.stringify({ by: gr_who_(), at: gr_now_(), why: why });
}
function gr_pad_(r) { r = r.slice(); while (r.length < 14) r.push(''); return r; }
function gr_ovrOf_(ex) { try { var o = ex[13] ? JSON.parse(ex[13]) : null; return o && !o.off ? o : null; } catch (e) { return null; } }
function gr_num_(v) { var s = String(v == null ? '' : v).trim().replace(',', '.'); if (s === '' || isNaN(Number(s))) return null; return Number(s); }
function gr_grade_(cls) { var m = String(cls || '').replace(/[\s_-]+/g, '').toUpperCase().match(/^(PKG|KG1|KG2|G\d{1,2})/); return m ? m[1] : ''; }
function gr_suffix_(cls) { var s = String(cls || '').trim(), g = gr_grade_(s); if (!g) return ''; var m = s.match(/^[A-Za-z]+\s*\d*[\s_-]*(.*)$/); return m ? m[1] : ''; }
function gr_level_(pct, cfg) { var b = cfg.bands; return pct < b[0] ? 0 : pct < b[1] ? 1 : pct < b[2] ? 2 : 3; }
function gr_round_(x) { return Math.round(x * 10) / 10; }

/** the class+subject pairs the caller teaches (from Assignments) */
function gr_pairs_() {
  var out = {}, T = Auth.tids || {};
  if (Auth.role === 'coordinator') return out;      // a coordinator's scope is a list of classes, not his own lessons: view only (unless gr_manage)
  var K = {}, NM = {}; Object.keys(T).forEach(function (id) { K[gr_k_(id)] = 1; });
  Db.read('Teachers').forEach(function (r) { if (T[r[0]]) NM[gr_k_(r[1])] = 1; });
  Db.read('Assignments').forEach(function (r) {
    if (/^n/i.test(r[5])) return;
    // the teacher's code may differ only in case / spaces between the account (Users.Scope) and the assignment; an assignment with no code is matched by the teacher's name
    if (T[r[2]] || (r[2] !== '' && K[gr_k_(r[2])]) || (String(r[2] == null ? '' : r[2]).trim() === '' && NM[gr_k_(r[3])])) out[r[0] + '|' + r[1]] = 1;
  });
  return out;
}
function gr_k_(v) { return String(v == null ? '' : v).toLowerCase().replace(/\s+/g, ''); }
/** a head of department may also enter the marks of the teachers of his own department (his choice: nobody is forced to) */
function gr_hodPairs_() {
  var out = {}, H = Auth.hod || {}; if (Auth.role !== 'hod' || !Object.keys(H).length) return out;
  var K = {}; Object.keys(H).forEach(function (x) { K[gr_k_(x)] = 1; });
  Db.read('Assignments').forEach(function (r) { if (/^n/i.test(r[5])) return; if (String(r[2] == null ? '' : r[2]).trim() !== '' && K[gr_k_(r[2])]) out[r[0] + '|' + r[1]] = 1; });
  return out;
}
function gr_mayEnter_(cls, subj) { return gr_mgr_() || !!gr_pairs_()[cls + '|' + subj] || !!gr_hodPairs_()[cls + '|' + subj]; }
function gr_seeClasses_() {    // null = every class
  var p = gr_viewPairs_(); if (!p) return null;
  var o = {}, k; for (k in p) o[k.split('|')[0]] = 1;
  if (Auth.role === 'coordinator') { var sc = gr_monScope_(); if (sc) Object.keys(sc.c).forEach(function (c) { o[c] = 1; }); }   // his classes are visible even before a subject is assigned there
  return o;
}

/* ---------- boot ---------- */
function api_grBoot() {
  var cfg = gr_cfg_(), all = gr_all_(), mgr = gr_mgr_(), see = gr_seeClasses_(), pairs = gr_viewPairs_();
  var stu = Db.read('GrStudents').filter(function (r) { return all || (see && see[r[3]]); }).map(function (r) { if (mgr) return r; r = r.slice(); r[8] = ''; r[9] = ''; r[10] = ''; return r; });   // phone, Skolera user name and family code only for the managers
  var asg = Db.read('Assignments').filter(function (r) { return !/^n/i.test(r[5]) && (!pairs || pairs[r[0] + '|' + r[1]]); });
  var classes = {}; Db.read('Classes').forEach(function (r) { classes[r[0]] = 1; }); Db.read('GrStudents').forEach(function (r) { if (r[3] && /^a|^$/i.test(r[11] || 'Active')) classes[r[3]] = 1; });
  var dem = {}; if (true) { Db.read('GrExams').forEach(function (r) { if (/^XDEMO-/.test(String(r[0])) && r[4] && r[11]) dem[r[11] + '|' + r[4]] = [r[11], r[4]]; }); }
  var subjAll = Db.read('Subjects').map(function (r) { return r[0]; });
  Object.keys(dem).forEach(function (k) { asg.push([dem[k][0], dem[k][1], '', '', 'Y', 'Y', 'demo']); if (subjAll.indexOf(dem[k][1]) < 0) subjAll.push(dem[k][1]); });
  return { cfg: cfg, year: gr_year_(), mgr: mgr, all: all, view: gr_scopedRole_(), mon: gr_canMon_(), appr: gr_canAppr_(), pubPol: gr_pubPolOf_(), students: stu, assign: asg,
    classes: Object.keys(classes), ttClasses: Db.read('Classes').map(function (r) { return r[0]; }), subjects: subjAll, teachers: Db.read('Teachers').map(function (r) { return [r[0], r[1], r[5]]; }),
    promoted: String(getSettings_().grPromoted || ''), cat: gr_catSeed_(), bloom: GR_BLOOM, todo: mgr ? [] : gr_todo_(), batch: mgr ? gr_lastBatch_() : null };
}

/* ---------- assessments: any quiz / test / exam a teacher adds, for one class + subject (or a whole grade, for old records) ---------- */
/* GrExams columns: 0 Key, 1 Year, 2 Term, 3 Grade, 4 Subject, 5 Max, 6 Date, 7 Locked, 8 Mode ('' total | Q questions), 9 Name, 10 Type, 11 Class ('' = whole grade, old records), 12 Pub (shown to parents) */
function gr_today_() {
  try { var d = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'); if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d; } catch (e) { }
  return new Date().toISOString().slice(0, 10);
}
/** marks cannot be entered before the assessment date (the administrator may, and it is logged) and nobody changes a locked assessment until it is unlocked */
function gr_gate_(ex) {
  if (/^y/i.test(ex[7])) throw new Error('This assessment is locked. Unlock it first.');
  if (ex[6] && ex[6] > gr_today_()) {
    if (!gr_mgr_()) throw new Error('Marks can be entered from the assessment date (' + ex[6] + ').');
    try { audit_('grades', 'Marks entered before the date ' + ex[6] + ' for ' + ex[9]); } catch (e) { }
  }
}
/** Which subjects a student takes. Three things, all kept in sheets so any number of rows is fine:
 *  GrSubjKind  - per subject, a rule for a STAGE, a GRADE or a CLASS: elective | compulsory (the narrowest rule wins; no rule = compulsory = the whole class takes it)
 *  GrEnrol     - for an ELECTIVE subject: who is in ('in') or out ('out') by hand; everybody else follows cfg.elect (subject -> the student's 2nd language / religion)
 *  GrExempt    - a student excused from a subject (any subject, compulsory too) for the whole year or from one term to another, with a reason. An exemption wins over everything. */
function gr_stage_(grade) { var g = String(grade || '').toUpperCase(), r = ''; GR_STAGES.forEach(function (x) { if (x[1].indexOf(g) >= 0) r = x[0]; }); return r; }
function gr_rt_(cfg) {
  var kinds = {}, enrol = {}, ex = {}, yr = gr_year_();
  Db.read('GrSubjKind').forEach(function (r) { (kinds[r[0]] = kinds[r[0]] || []).push({ level: r[1], scope: r[2], kind: r[3] }); });
  Db.read('GrEnrol').forEach(function (r) { enrol[r[1] + '|' + r[0]] = r[2]; });
  Db.read('GrExempt').forEach(function (r) { if (r[5] && r[5] !== yr) return; (ex[r[1] + '|' + r[0]] = ex[r[1] + '|' + r[0]] || []).push({ reason: r[2], from: r[3], to: r[4] }); });
  return { kinds: kinds, enrol: enrol, ex: ex };
}
/** the config with the (non-enumerable, so never sent to the browser or saved) lookup tables */
function gr_cfgRT_() { var c = gr_cfg_(); Object.defineProperty(c, '_rt', { value: gr_rt_(c), enumerable: false }); return c; }
function gr_kindOf_(s, subj, cfg) {
  var rs = ((cfg._rt || {}).kinds || {})[subj] || [], best = null, rank = { stage: 1, grade: 2, 'class': 3 }, st = gr_stage_(s[4]);
  rs.forEach(function (r) { var hit = (r.level === 'class' && r.scope === s[3]) || (r.level === 'grade' && r.scope === String(s[4]).toUpperCase()) || (r.level === 'stage' && r.scope === st); if (hit && (!best || rank[r.level] > rank[best.level])) best = r; });
  return best ? best.kind : 'compulsory';
}
function gr_termIdx_(cfg, t) { return (cfg.terms || []).indexOf(t); }
function gr_exemptOf_(s, subj, cfg, term) {
  var list = ((cfg._rt || {}).ex || {})[subj + '|' + s[0]] || [], hit = null;
  list.forEach(function (e) { if (hit) return; if (!e.from && !e.to) { hit = e; return; } if (!term) return; var i = gr_termIdx_(cfg, term), a = e.from ? gr_termIdx_(cfg, e.from) : 0, b = e.to ? gr_termIdx_(cfg, e.to) : 99; if (i >= 0 && i >= a && i <= b) hit = e; });
  return hit;
}
/** teaching groups: the caller's own groups per class|subject (null = no restriction: administrators, viewers of everything, internal reads) */
var GR_TF_;
var GR_YR_ = '';   // set only by Results.gs (cumulative GPA) while it reads an earlier school year
function gr_tf_() {
  if (GR_TF_ !== undefined) return GR_TF_;
  var out = null;
  if (!gr_all_()) {
    var T = {}; Object.keys(Auth.tids || {}).forEach(function (id) { T[gr_k_(id)] = 1; });
    Db.read('GrTeach').forEach(function (r) {
      if (!T[gr_k_(r[2])]) return; out = out || {};
      var k = r[0] + '|' + r[1]; (out[k] = out[k] || []).push({ field: r[3] === 'lang' ? 'lang' : 'rel', vals: String(r[4] || '').split(',').map(gr_k_).filter(Boolean) });
    });
  }
  GR_TF_ = out; return out;
}
function gr_inGroup_(s, subj, F) { var g = F && F[s[3] + '|' + subj]; if (!g) return true; return g.some(function (x) { var v = gr_k_(x.field === 'lang' ? s[5] : s[6]); return v !== '' && x.vals.indexOf(v) >= 0; }); }
function gr_takes_(s, subj, cfg, term) {
  if (!gr_inGroup_(s, subj, gr_tf_())) return false;
  if (gr_exemptOf_(s, subj, cfg, term)) return false;
  if (gr_kindOf_(s, subj, cfg) !== 'elective') return true;
  var m = ((cfg._rt || {}).enrol || {})[subj + '|' + s[0]]; if (m === 'out') return false; if (m === 'in') return true;
  return (cfg.elect || []).some(function (r) { if (r.subject !== subj) return false; var f = gr_k_(r.field === 'rel' ? s[6] : s[5]); return f !== '' && (r.values || []).some(function (x) { return gr_k_(x) === f; }); });
}
function gr_exApplies_(ex, cls) { return ex[11] ? ex[11] === cls : ex[3] === (gr_grade_(cls) || cls); }
function gr_isoDate_(v) {
  v = String(v == null ? '' : v).trim(); if (!v) return ''; var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v); if (!m) throw new Error('The date must look like 2026-11-25.');
  var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) throw new Error('This date does not exist.');
  return v;
}
function gr_clip_(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n); }
/** the assessment `key` as it applies to class `cls`; checks who may see / change it */
function gr_exFor_(key, cls, enter, anyYear) {
  var ex = null; Db.read('GrExams').forEach(function (r) { if (r[0] === String(key)) ex = r; });
  if (!ex || !gr_exApplies_(ex, String(cls))) throw new Error('Unknown assessment.');
  var ok = enter ? gr_mayEnter_(String(cls), ex[4]) : gr_canSee_(String(cls), ex[4]);
  if (!ok) throw new Error('You do not have permission to do this.');
  if (enter && !anyYear && ex[1] !== gr_year_()) throw new Error('This assessment belongs to a past year and is read-only.');
  return ex;
}
function gr_newKey_(i) { return 'X' + Date.now().toString(36) + ('0' + (i || 0)).slice(-2) + Math.floor(Math.random() * 1296).toString(36); }
function gr_exOut_(ex, cls, M, stu) {
  var n = 0, ab = 0, na = 0, tot = 0, sum = 0;
  Object.keys(stu).forEach(function (id) { var m = M[ex[0] + '|' + id]; if (m && m[3] === 'NA') { na++; return; } tot++; if (m && m[3] === 'AB') ab++; else if (m && m[2] !== '') { n++; sum += Number(m[2]) / Number(ex[5]) * 100; } });
  return { key: ex[0], name: ex[9] || (ex[2] + ' exam'), type: ex[10] || 'Trimester exam', term: ex[2], date: ex[6], max: Number(ex[5]), mode: ex[8] === 'Q' ? 'Q' : '', locked: /^y/i.test(ex[7]), pub: /^y/i.test(ex[12]), legacy: !ex[11], year: ex[1], ovr: gr_ovrOf_(ex), n: n, ab: ab, total: tot, avg: n ? gr_round_(sum / n) : null };
}
function api_grAssessments(cls, subj, year) {
  cls = String(cls); subj = String(subj);
  if (!gr_canSee_(cls, subj)) throw new Error('You do not have permission to do this.');
  year = String(year || gr_year_());
  var CF = gr_cfgRT_(), stu = {}; Db.read('GrStudents').forEach(function (r) { if (r[3] === cls && /^a/i.test(r[11] || 'Active')) stu[r[0]] = r; });
  var exs = Db.read('GrExams').filter(function (r) { return r[1] === year && r[4] === subj && gr_exApplies_(r, cls); }), ks = {}; exs.forEach(function (r) { ks[r[0]] = 1; });
  var M = {}; Db.read('GrMarks').forEach(function (r) { if (ks[r[0]]) M[r[0] + '|' + r[1]] = r; });
  var list = exs.map(function (r) { var f = {}; Object.keys(stu).forEach(function (id) { if (gr_takes_(stu[id], subj, CF, r[2])) f[id] = 1; }); return gr_exOut_(r, cls, M, f); });
  list.sort(function (a, b) { return a.date === b.date ? (a.name < b.name ? -1 : 1) : (a.date || '9') < (b.date || '9') ? -1 : 1; });
  var pq = {}; Db.read('GrPubReq').forEach(function (r) { if (r[2] === cls && r[8] === 'pending') pq[r[1]] = 1; }); list.forEach(function (x) { x.pubReq = !!pq[x.key]; });
  return { list: list, canEnter: gr_mayEnter_(cls, subj), year: year };
}
function gr_makeEx_(o, cls, subj, i, cfg) {
  var name = gr_clip_(o.name, 60); if (!name) throw new Error('Give the assessment a name.');
  var type = String(o.type || '').trim(); if (cfg.types.indexOf(type) < 0) throw new Error('Choose the type of assessment.');
  var term = String(o.term || '').trim(); if (cfg.terms.indexOf(term) < 0) throw new Error('Choose the term.');
  var mx = o.max == null || String(o.max) === '' ? cfg.defMax : gr_num_(o.max); if (mx == null || mx <= 0 || mx > 1000) throw new Error('Maximum mark must be a number above 0.');
  var date = gr_isoDate_(o.date), ovr = gr_dateGate_(term, date, cls, subj, o.override);
  return [gr_newKey_(i), gr_year_(), term, gr_grade_(cls) || cls, subj, String(mx), date, '', '', name, type, cls, o.pub ? 'Yes' : '', ovr];
}
/** o: {name, type, term, date, max, pub, copyFrom (an assessment key whose questions are copied), also: [other classes of the same grade]} */
function api_grNewAssessment(cls, subj, o) {
  cls = String(cls); subj = String(subj); o = o || {};
  if (!gr_mayEnter_(cls, subj)) throw new Error('You do not have permission to do this.');
  var cfg = gr_cfg_(), targets = [cls];
  (o.also || []).forEach(function (c) { c = String(c); if (c !== cls && targets.indexOf(c) < 0 && (gr_grade_(c) || c) === (gr_grade_(cls) || cls) && gr_mayEnter_(c, subj)) targets.push(c); });
  var pubPol = o.pub ? gr_pubPolOf_() : 'allowed'; if (pubPol === 'forbidden') throw new Error('Showing assessments to parents is not allowed for you. Ask the administrator.');
  return Db.lock(function () {
    var src = null, srcQs = [];
    if (o.copyFrom) { src = gr_exFor_(o.copyFrom, cls, false, true); if (src[8] === 'Q') srcQs = gr_qs_(src[0]); }
    var exams = Db.read('GrExams'), made = [], qrows = [], newKey = '';
    targets.forEach(function (c, i) {
      var ex = gr_makeEx_(o, c, subj, i, cfg);
      if (src && src[8] === 'Q' && srcQs.length) { ex[8] = 'Q'; ex[5] = String(srcQs.reduce(function (a, q) { return a + Number(q[2]); }, 0)); srcQs.forEach(function (q) { qrows.push([ex[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7], q[8], q[9], q[10] || '', q[11] || '']); }); }
      else if (src && o.copyMax) ex[5] = src[5];
      made.push(ex); if (c === cls) newKey = ex[0];
    });
    var asked = 0; if (pubPol === 'approval') made.forEach(function (ex) { if (/^y/i.test(ex[12])) { ex[12] = ''; if (gr_pubAsk_(ex, ex[11])) asked++; } });
    Db.replace('GrExams', exams.map(gr_pad_).concat(made.map(gr_pad_))); if (qrows.length) Db.append('GrQuestions', qrows);
    audit_('-', '-', '-', 'assessment added', gr_clip_(o.name, 60) + ' / ' + subj + ' / ' + targets.join(','));
    return { key: newKey, count: made.length, pubAsked: asked, list: api_grAssessments(cls, subj).list };
  });
}
function api_grEditAssessment(key, cls, o) { var out = gr_EditAssessment0_(key, cls, o); if (o && o.locked != null && typeof sm_after_ === 'function') sm_after_(String(cls)); return out; }
function gr_EditAssessment0_(key, cls, o) {
  o = o || {}; var ex0 = gr_exFor_(key, cls, true), cfg = gr_cfg_();
  if (!ex0[11] && !gr_mgr_()) throw new Error('An old grade-wide record can be changed by the administrator only.');
  if (/^y/i.test(ex0[7]) && ['name', 'type', 'term', 'date', 'max'].some(function (k) { return o[k] != null; })) throw new Error('This assessment is locked. Unlock it first.');
  var asked = false;
  if (o.pub) { var pp = gr_pubPolOf_(); if (pp === 'forbidden') throw new Error('Showing assessments to parents is not allowed for you. Ask the administrator.'); if (pp === 'approval' && !/^y/i.test(ex0[12])) { o = Object.assign({}, o); o.pub = false; asked = true; } }
  return Db.lock(function () {
    var done = null;
    var rows = Db.read('GrExams').map(function (r) {
      if (r[0] !== ex0[0]) return gr_pad_(r); r = r.slice();
      if (o.name != null) { var n = gr_clip_(o.name, 60); if (!n) throw new Error('Give the assessment a name.'); r[9] = n; }
      if (o.type != null) { if (cfg.types.indexOf(String(o.type)) < 0) throw new Error('Choose the type of assessment.'); r[10] = String(o.type); }
      r = gr_pad_(r);
      if (o.term != null) { if (cfg.terms.indexOf(String(o.term)) < 0) throw new Error('Choose the term.'); r[2] = String(o.term); }
      if (o.date != null) r[6] = gr_isoDate_(o.date);
      if (o.term != null || o.date != null) {   // phase 0: the date must be inside the term. An old approval is never deleted, only marked off.
        var ov = gr_dateGate_(r[2], r[6], r[11], r[4], o.override), old = null; try { old = r[13] ? JSON.parse(r[13]) : null; } catch (e) { old = null; }
        if (ov) r[13] = ov; else if (old && !old.off) { old.off = 1; r[13] = JSON.stringify(old); }
      }
      if (o.pub != null) r[12] = o.pub ? 'Yes' : '';
      if (o.locked != null) { if (!gr_mgr_()) throw new Error('Only the administrator can lock or unlock an assessment.'); r[7] = o.locked ? 'Yes' : ''; }
      if (o.max != null) {
        if (r[8] === 'Q') throw new Error('The maximum of a question-by-question assessment is the sum of its questions.');
        var mx = gr_num_(o.max); if (mx == null || mx <= 0 || mx > 1000) throw new Error('Maximum mark must be a number above 0.');
        Db.read('GrMarks').forEach(function (m) { if (m[0] === r[0] && m[2] !== '' && Number(m[2]) > mx) throw new Error('A saved mark is above the new maximum.'); });
        r[5] = String(mx);
      }
      done = r; return r;
    });
    Db.replace('GrExams', rows);
    if (asked) gr_pubAsk_(done, cls); else if (o.pub === false || o.pub === true) gr_pubClose_(done[0], cls, o.pub ? 'approved' : 'cancelled');
    return { pubAsked: asked, list: api_grAssessments(cls, done[4], done[1]).list };
  });
}
function api_grDelAssessment(key, cls, force) {
  var ex = gr_exFor_(key, cls, true);
  if (!ex[11] && !gr_mgr_()) throw new Error('An old grade-wide record can be deleted by the administrator only.');
  if (/^y/i.test(ex[7])) throw new Error('This assessment is locked. Unlock it first.');
  return Db.lock(function () {
    var has = Db.read('GrMarks').some(function (r) { return r[0] === ex[0]; }) || Db.read('GrDetail').some(function (r) { return r[0] === ex[0]; });
    if (has && !(force && gr_mgr_())) throw new Error('This assessment already has marks. Only the administrator can delete it.');
    Db.replace('GrExams', Db.read('GrExams').filter(function (r) { return r[0] !== ex[0]; }));
    Db.replace('GrQuestions', Db.read('GrQuestions').filter(function (r) { return r[0] !== ex[0]; }));
    Db.replace('GrDetail', Db.read('GrDetail').filter(function (r) { return r[0] !== ex[0]; }));
    Db.replace('GrMarks', Db.read('GrMarks').filter(function (r) { return r[0] !== ex[0]; }));
    audit_('-', '-', '-', 'assessment deleted', (ex[9] || '') + ' / ' + ex[4]);
    return { list: api_grAssessments(cls, ex[4], ex[1]).list };
  });
}

/* ---------- question-by-question assessments (blueprint + scores) ---------- */
var GR_BLOOM = ['Remember', 'Understand', 'Apply', 'Analyze', 'Evaluate', 'Create'];
var GR_DIMS = ['section', 'skill', 'standard', 'bloom', 'strand', 'substrand', 'type'];
function gr_parseSc_(str) { var o = {}; String(str || '').split(';').forEach(function (p) { var m = p.split(':'); if (m.length === 2 && m[1] !== '' && !isNaN(Number(m[1]))) o[m[0]] = Number(m[1]); }); return o; }
function gr_fmtSc_(o) { return Object.keys(o).filter(function (k) { return o[k] != null && o[k] !== ''; }).map(function (k) { return k + ':' + o[k]; }).join(';'); }
function gr_qs_(key) { return Db.read('GrQuestions').filter(function (r) { return r[0] === key; }).sort(function (a, b) { return Number(a[1]) - Number(b[1]); }); }
function gr_xOf_(r) { var o = {}; try { o = JSON.parse(r[11] || '{}') || {}; } catch (e) { o = {}; } return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {}; }
function gr_qOut_(r) { return { no: Number(r[1]), max: Number(r[2]), type: r[3], strand: r[4], sub: r[5], skill: r[6], std: r[7], bloom: r[8], dok: r[9], section: r[10] || '', x: gr_xOf_(r) }; }
/** ---------- Measures registry (ANALYSIS_MEASURES_REF.md section 3): what a question can be tagged with. A measure never exists without a recorded source. ----------
 *  built in: Bloom + DOK (their own columns), Knowledge dimension (Anderson & Krathwohl 2001), CEFR level (Council of Europe). The administrator adds more (name, values, source) and chooses, per subject, which are shown.
 *  Settings.measures = { custom: [{key, name, nameAr, values: [], source}], use: { '*': [keys], 'Subject': [keys] } }. Tags of the extra measures live in GrQuestions.Extra (JSON). */
var GR_MEASURES = [
  { key: 'bloom', name: 'Bloom', nameAr: 'Bloom', col: 'bloom', values: GR_BLOOM, source: 'Anderson & Krathwohl (2001), A Taxonomy for Learning, Teaching, and Assessing', builtin: true },
  { key: 'dok', name: 'Webb DOK', nameAr: 'عمق المعرفة (DOK)', col: 'dok', values: ['1', '2', '3', '4'], source: 'Webb (1997); Hess (2004-2013)', builtin: true },
  { key: 'knowledge', name: 'Knowledge dimension', nameAr: 'بُعد المعرفة', values: ['Factual', 'Conceptual', 'Procedural', 'Metacognitive'], source: 'Anderson & Krathwohl (2001), Knowledge Dimension', builtin: true },
  { key: 'cefr', name: 'CEFR level', nameAr: 'مستوى CEFR', values: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'], source: 'Council of Europe, CEFR (2001) and Companion Volume (2020)', builtin: true }
];
var GR_MDEF = ['bloom', 'dok'];
function gr_mcfg_() {
  var m = {}; try { m = getSettings_().measures || {}; } catch (e) { m = {}; }
  var custom = (Array.isArray(m.custom) ? m.custom : []).filter(function (x) { return x && /^c_[a-z0-9]{1,20}$/.test(String(x.key || '')) && Array.isArray(x.values) && x.values.length; });
  return { custom: custom, use: (m.use && typeof m.use === 'object') ? m.use : {} };
}
function gr_mall_() { var C = gr_mcfg_(); return GR_MEASURES.concat(C.custom.map(function (x) { return { key: x.key, name: x.name, nameAr: x.nameAr || '', values: x.values, source: x.source || '', builtin: false }; })); }
function gr_muse_(subj) { var C = gr_mcfg_(), all = {}; gr_mall_().forEach(function (x) { all[x.key] = 1; }); var u = C.use[subj] || C.use['*'] || GR_MDEF; return u.filter(function (k) { return all[k]; }); }
function api_grMeasures(subj) { var C = gr_mcfg_(); return { all: gr_mall_(), use: C.use, def: GR_MDEF, now: subj ? gr_muse_(String(subj)) : null, canEdit: Auth.role === 'admin' }; }
function api_grMeasuresSave(o) {
  if (Auth.role !== 'admin') throw new Error('You do not have permission to do this.');
  o = o || {}; var keys = {}, custom = [], n = 0;
  GR_MEASURES.forEach(function (x) { keys[x.key] = 1; });
  (o.custom || []).slice(0, 12).forEach(function (x) {
    x = x || {}; var name = gr_clip_(x.name, 40); if (!name) return;
    var vals = (x.values || []).map(function (v) { return gr_clip_(v, 40); }).filter(function (v, i, a) { return v && a.indexOf(v) === i; }).slice(0, 30);
    if (vals.length < 2) throw new Error('A measure needs at least two values: ' + name);
    var src = gr_clip_(x.source, 200); if (!src) throw new Error('A measure needs its source (book, article or official document): ' + name);
    var key = /^c_[a-z0-9]{1,20}$/.test(String(x.key || '')) ? String(x.key) : 'c_' + Date.now().toString(36).slice(-6) + (n++);
    custom.push({ key: key, name: name, nameAr: gr_clip_(x.nameAr, 40), values: vals, source: src }); keys[key] = 1;
  });
  var use = {}; Object.keys(o.use || {}).slice(0, 80).forEach(function (s) { var l = (o.use[s] || []).filter(function (k, i, a) { return keys[k] && a.indexOf(k) === i; }); use[gr_clip_(s, 60)] = l; });
  return Db.lock(function () { setSetting_('measures', { custom: custom, use: use }); audit_('', '', '', 'grades', 'measures: ' + custom.length + ' custom, use ' + JSON.stringify(use)); return api_grMeasures(); });
}
/** the extra tags of a question, cleaned against the registry (unknown measure or value = dropped) */
function gr_xClean_(x) {
  var out = {}, all = {}; gr_mall_().forEach(function (m) { if (!m.col) all[m.key] = m; });
  Object.keys(x && typeof x === 'object' ? x : {}).forEach(function (k) { var m = all[k], v = String(x[k] == null ? '' : x[k]).trim(); if (!m || !v) return; if (m.values.indexOf(v) < 0) throw new Error('Unknown value "' + gr_clip_(v, 30) + '" for ' + m.name + '.'); out[k] = v; });
  return Object.keys(out).length ? JSON.stringify(out) : '';
}
/** how the class did per value of each extra measure (earned / possible) */
function gr_dimX_(qs, D) {
  var all = gr_mall_().filter(function (m) { return !m.col; }), out = {}, sc = D.map(function (r) { return gr_parseSc_(r[2]); });
  all.forEach(function (m) {
    var agg = {};
    qs.forEach(function (q) { var v = gr_xOf_(q)[m.key]; if (!v) return; sc.forEach(function (o) { if (o[q[1]] == null) return; var a = agg[v] = agg[v] || [0, 0]; a[0] += o[q[1]]; a[1] += Number(q[2]); }); });
    if (Object.keys(agg).length) out[m.key] = { name: m.name, nameAr: m.nameAr, list: m.values.filter(function (v) { return agg[v]; }).map(function (v) { return { k: v, pct: agg[v][1] ? gr_round_(agg[v][0] / agg[v][1] * 100) : null }; }) };
  });
  return out;
}
/** earned / possible per value of each dimension, counting only the questions that have a score */
function gr_dim_(qs, sc) {
  var out = {}; GR_DIMS.forEach(function (d) { out[d] = {}; });
  qs.forEach(function (q) {
    var v = sc ? sc[q[1]] : null; if (v == null) return;
    var val = { section: q[10], skill: q[6], standard: q[7], bloom: q[8], strand: q[4], substrand: q[5], type: q[3] };
    GR_DIMS.forEach(function (d) { var k = val[d]; if (!k) return; var a = out[d][k] = out[d][k] || [0, 0]; a[0] += v; a[1] += Number(q[2]); });
  });
  return out;
}
function gr_addDim_(into, g) { GR_DIMS.forEach(function (d) { into[d] = into[d] || {}; Object.keys(g[d]).forEach(function (k) { var a = into[d][k] = into[d][k] || [0, 0]; a[0] += g[d][k][0]; a[1] += g[d][k][1]; }); }); }
function gr_dimList_(map, cls) {
  return Object.keys(map || {}).map(function (k) { var a = map[k], c = cls && cls[k]; return { k: k, e: gr_round_(a[0]), m: a[1], pct: a[1] ? gr_round_(a[0] / a[1] * 100) : null, avg: c && c[1] ? gr_round_(c[0] / c[1] * 100) : null }; })
    .sort(function (x, y) { return x.k < y.k ? -1 : 1; });
}
/** Values a teacher types that are not yet in the pick-lists (strand, substrand, skill, standard). What happens depends on the policy (Setup > Value policy):
 *  free = added at once, the administrator is told  |  approval = kept on the question, waits in the pending list  |  blocked = refused. The administrator adds freely. */
var GR_VKINDS = ['strand', 'substrand', 'skill', 'standard'];
function gr_valPol_() { var p = gr_cfg_().valPolicy || {}, d = ['free', 'approval', 'blocked'].indexOf(p.def) >= 0 ? p.def : 'free'; return { def: d, t: (p.t && typeof p.t === 'object') ? p.t : {} }; }
function gr_polOf_() {
  if (gr_mgr_()) return 'admin';
  var P = gr_valPol_(), rank = { free: 0, approval: 1, blocked: 2 }, best = null;
  Object.keys(Auth.tids || {}).forEach(function (id) { var v = P.t[id]; if (rank[v] != null && (best == null || rank[v] > rank[best])) best = v; });
  return best || P.def;
}
function gr_catNew_(subj, qs) {
  var have = {}, out = [], seen = {};
  Db.read('GrCat').forEach(function (r) { have[r[0] + '|' + key_(r[1]) + '|' + key_(r[3])] = 1; have[r[0] + '||' + key_(r[3])] = 1; });
  qs.forEach(function (q) { [['strand', q.strand], ['substrand', q.sub], ['skill', q.skill], ['standard', q.std]].forEach(function (p) {
    var v = String(p[1] || '').trim(); if (!v) return; var k = p[0] + '|' + key_(subj) + '|' + key_(v);
    if (have[k] || have[p[0] + '||' + key_(v)] || seen[k]) return; seen[k] = 1; out.push({ kind: p[0], value: v });
  }); });
  return out;
}
function gr_catCheck_(subj, qs) {
  if (gr_polOf_() !== 'blocked') return;
  var n = gr_catNew_(subj, qs); if (n.length) throw new Error('These values are not in the lists, and adding new values is not allowed for you: ' + n.slice(0, 6).map(function (x) { return x.value; }).join(', ') + '. Choose from the lists or ask the administrator.');
}
function gr_catAdd_(subj, qs) {
  var pol = gr_polOf_(), add = [], pend = [], now = gr_now_(), who = gr_who_(), pend0 = Db.read('GrPending'), pk = {};
  pend0.forEach(function (r) { if (r[7] === 'pending') pk[r[1] + '|' + key_(r[2]) + '|' + key_(r[3])] = 1; });
  gr_catNew_(subj, qs).forEach(function (x) {
    if (pol === 'approval') { var k = x.kind + '|' + key_(subj) + '|' + key_(x.value); if (!pk[k]) { pk[k] = 1; pend.push([gr_newKey_(pend.length), x.kind, subj, x.value, who, who, now, 'pending', '', '', '']); } return; }
    add.push([x.kind, subj, '', x.value, '']);
    if (pol === 'free') pend.push([gr_newKey_(pend.length), x.kind, subj, x.value, who, who, now, 'auto', '', '', '']);
  });
  if (add.length) Db.append('GrCat', add);
  if (pend.length) { Db.append('GrPending', pend); audit_('-', '-', '-', 'new list values by a teacher (' + pol + ')', pend.map(function (r) { return r[1] + ': ' + r[3]; }).slice(0, 8).join(' | ')); }
  return { added: add.length, pending: pend.filter(function (r) { return r[7] === 'pending'; }).length };
}
var GR_CAT0 = [
  ['strand', 'Math', '', 'Operations and Algebraic Thinking', ''], ['strand', 'Math', '', 'Number and Operations in Base Ten', ''], ['strand', 'Math', '', 'Number and Operations - Fractions', ''], ['strand', 'Math', '', 'Measurement and Data', ''], ['strand', 'Math', '', 'Geometry', ''],
  ['strand', 'English', '', 'Reading: Literature', ''], ['strand', 'English', '', 'Reading: Informational Text', ''], ['strand', 'English', '', 'Reading: Foundational Skills', ''], ['strand', 'English', '', 'Writing', ''], ['strand', 'English', '', 'Speaking and Listening', ''], ['strand', 'English', '', 'Language', ''],
  ['substrand', 'English', '', 'Reading comprehension', ''], ['substrand', 'English', '', 'Vocabulary', ''], ['substrand', 'English', '', 'Grammar', ''], ['substrand', 'English', '', 'Spelling and punctuation', ''], ['substrand', 'English', '', 'Writing', ''],
  ['strand', 'Science', '', 'Physical Science', ''], ['strand', 'Science', '', 'Life Science', ''], ['strand', 'Science', '', 'Earth and Space Science', ''], ['strand', 'Science', '', 'Engineering Design', '']
];
function gr_catSeed_() { var c = Db.read('GrCat'); if (!c.length) { Db.append('GrCat', GR_CAT0); c = Db.read('GrCat'); } return c; }
function api_grCatSave(items) {
  var rows = (items || []).map(function (a) { return [String(a[0] || '').trim().toLowerCase(), String(a[1] || '').trim(), String(a[2] || '').trim(), String(a[3] || '').trim(), String(a[4] || '').trim()]; })
    .filter(function (r) { return /^(strand|substrand|skill|standard)$/.test(r[0]) && r[3]; });
  return Db.lock(function () { Db.replace('GrCat', rows); return { cat: rows }; });
}
function api_grSaveBlueprint(key, cls, qs) {
  var ex0 = gr_exFor_(key, cls, true);
  qs = qs || []; if (!qs.length) throw new Error('Add at least one question.'); if (qs.length > 100) throw new Error('At most 100 questions.');
  var seen = {}, mx = 0;
  var clean = qs.map(function (q, i) {
    var no = Number(q.no), m = gr_num_(q.max);
    if (!(no >= 1) || seen[no]) throw new Error('Question numbering is not valid.'); seen[no] = 1;
    if (m == null || m <= 0 || m > 1000) throw new Error('Question ' + (i + 1) + ': the maximum must be a number above 0.');
    var bl = String(q.bloom || '').trim(); if (bl && GR_BLOOM.indexOf(bl) < 0) throw new Error('Question ' + (i + 1) + ': unknown Bloom level.');
    var dok = String(q.dok || '').trim(); if (dok && !/^[1-4]$/.test(dok)) throw new Error('Question ' + (i + 1) + ': DOK must be 1 to 4.');
    mx += m;
    return { no: no, max: m, type: gr_clip_(q.type, 40), strand: gr_clip_(q.strand, 100), sub: gr_clip_(q.sub, 100), skill: gr_clip_(q.skill, 120), std: gr_clip_(q.std, 60), bloom: bl, dok: dok, section: gr_clip_(q.section, 40), x: gr_xClean_(q.x) };
  });
  return Db.lock(function () {
    var ex = gr_exFor_(key, cls, true); if (/^y/i.test(ex[7])) throw new Error('This assessment is locked. Unlock it first.');
    gr_catCheck_(ex[4], clean);
    var det = Db.read('GrDetail'), maxOf = {}; clean.forEach(function (q) { maxOf[q.no] = q.max; });
    det.forEach(function (r) { if (r[0] !== ex[0]) return; var sc = gr_parseSc_(r[2]); Object.keys(sc).forEach(function (k) { if (maxOf[k] != null && sc[k] > maxOf[k]) throw new Error('Question ' + k + ': a saved score is above the new maximum.'); }); });
    if (ex[8] !== 'Q') Db.replace('GrMarks', Db.read('GrMarks').filter(function (r) { return r[0] !== ex[0]; }));      // totals typed before are replaced by the question scores
    var others = Db.read('GrQuestions').filter(function (r) { return r[0] !== ex[0]; });
    clean.forEach(function (q) { others.push([ex[0], q.no, q.max, q.type, q.strand, q.sub, q.skill, q.std, q.bloom, q.dok, q.section, q.x || '']); });
    Db.replace('GrQuestions', others);
    Db.replace('GrExams', Db.read('GrExams').map(function (r) { if (r[0] === ex[0]) { r[5] = String(mx); r[8] = 'Q'; } return r; }));
    det = det.map(function (r) { if (r[0] !== ex[0]) return r; var sc = gr_parseSc_(r[2]), n = {}; Object.keys(sc).forEach(function (k) { if (maxOf[k] != null) n[k] = sc[k]; }); r[2] = gr_fmtSc_(n); return r; });
    Db.replace('GrDetail', det); gr_totals_(ex[0], clean);
    var cr = gr_catAdd_(ex[4], clean);
    return { saved: clean.length, max: mx, pending: cr.pending };
  });
}
/** the total of a question-by-question assessment goes to GrMarks (only when every question has a score), so analysis and reports keep working */
function gr_totals_(key, qs) {
  var ids = qs.map(function (q) { return String(q.no); }), D = Db.read('GrDetail').filter(function (r) { return r[0] === key; }), now = new Date().toISOString().slice(0, 16).replace('T', ' ');
  var put = {};
  D.forEach(function (r) {
    var sc = gr_parseSc_(r[2]), full = ids.every(function (k) { return sc[k] != null; }), tot = 0; ids.forEach(function (k) { if (sc[k] != null) tot += sc[k]; });
    put[r[1]] = [key, r[1], r[3] || !full ? '' : String(Math.round(tot * 100) / 100), r[3] || '', Auth.who(), now];
  });
  var rows = Db.read('GrMarks').filter(function (r) { return !(r[0] === key && put[r[1]]); });
  Object.keys(put).forEach(function (id) { var u = put[id]; if (u[2] !== '' || u[3]) rows.push(u); });
  Db.replace('GrMarks', rows);
}
function api_grSaveScores(key, cls, entries) { var o = gr_SaveScores0_(key, cls, entries); if (typeof sm_after_ === 'function') sm_after_(String(cls)); return o; }
function gr_SaveScores0_(key, cls, entries) {
  cls = String(cls); var ex0 = gr_exFor_(key, cls, true);
  return Db.lock(function () {
    var ex = gr_exFor_(key, cls, true); if (ex[8] !== 'Q') throw new Error('Set up the questions of this assessment first.');
    gr_gate_(ex);
    var qs = gr_qs_(ex[0]), maxOf = {}; qs.forEach(function (q) { maxOf[q[1]] = Number(q[2]); });
    var CF = gr_cfgRT_(), ok = {}; Db.read('GrStudents').forEach(function (r) { if (r[3] === cls && gr_takes_(r, ex[4], CF, ex[2])) ok[r[0]] = 1; });
    var upd = {}, n = 0;
    (entries || []).forEach(function (e) {
      var id = String(e.id); if (!ok[id]) return; var st = /^(AB|NA)$/i.test(String(e.st || '')) ? String(e.st).toUpperCase() : '', sc = {};
      Object.keys(e.sc || {}).forEach(function (k) {
        if (maxOf[k] == null) return; var raw = e.sc[k]; if (raw == null || String(raw).trim() === '') return; var v = gr_num_(raw);
        if (v == null || v < 0 || v > maxOf[k]) throw new Error('Score out of range (0 - ' + maxOf[k] + ') for ' + id + ', question ' + k);
        sc[k] = v;
      });
      upd[id] = [ex[0], id, st ? '' : gr_fmtSc_(sc), st]; n++;
    });
    var det = Db.read('GrDetail').filter(function (r) { return !(r[0] === ex[0] && upd[r[1]]); });
    Object.keys(upd).forEach(function (id) { var u = upd[id]; if (u[2] !== '' || u[3]) det.push(u); });
    Db.replace('GrDetail', det); gr_totals_(ex[0], qs.map(gr_qOut_));
    return { saved: n };
  });
}
/** teacher view of one assessment: per question and per section / skill / standard / Bloom, how the class did */
function api_grItems(key, cls) {
  cls = String(cls); var ex = gr_exFor_(key, cls, false, true); if (ex[8] !== 'Q') return { items: [], dims: {} };
  var CF = gr_cfgRT_(), qs = gr_qs_(ex[0]), stu = {}; Db.read('GrStudents').forEach(function (r) { if (r[3] === cls && /^a/i.test(r[11] || 'Active') && gr_takes_(r, ex[4], CF, ex[2])) stu[r[0]] = 1; });
  var D = Db.read('GrDetail').filter(function (r) { return r[0] === ex[0] && stu[r[1]] && !r[3]; });
  var items = qs.map(function (q) { var e = 0, m = 0, n = 0; D.forEach(function (r) { var v = gr_parseSc_(r[2])[q[1]]; if (v != null) { e += v; m += Number(q[2]); n++; } }); return { no: Number(q[1]), max: Number(q[2]), section: q[10] || '', skill: q[6], std: q[7], bloom: q[8], type: q[3], n: n, pct: m ? gr_round_(e / m * 100) : null }; });
  var agg = {}; D.forEach(function (r) { gr_addDim_(agg, gr_dim_(qs, gr_parseSc_(r[2]))); });
  var dims = {}; GR_DIMS.forEach(function (d) { dims[d] = gr_dimList_(agg[d]); });
  var IS = gr_itemStats_(qs, D); items.forEach(function (it, i) { var x = IS.items[i]; if (x) { it.p = x.p; it.d = x.d; it.rpb = x.rpb; it.flags = x.flags; } });
  var HX = gr_hess_(qs, D);
  return { items: items, dims: dims, dimsX: gr_dimX_(qs, D), students: D.length, name: ex[9], type: ex[10], stats: { n: IS.n, kr20: IS.kr20, krFlag: IS.krFlag, small: IS.small, th: IS.th, sd: IS.sd, mean: IS.mean }, hess: HX };
}
/** Hess Cognitive Rigor Matrix (Bloom x Webb DOK; Hess et al. 2009, see ANALYSIS_MEASURES_REF.md 1.3): for each cell, how many questions and what share of the points sit there (design),
 *  and the class result on them (earned / possible). Questions without a Bloom level or a DOK are counted apart (unplaced). */
function gr_hess_(qs, D) {
  var B = GR_BLOOM, cell = {}, tot = 0, un = 0, unPts = 0;
  B.forEach(function (b) { for (var k = 1; k <= 4; k++) cell[b + '|' + k] = { q: 0, m: 0, e: 0 }; });
  var sc = D.map(function (r) { return gr_parseSc_(r[2]); });
  qs.forEach(function (q) {
    var m = Number(q[2]) || 0; tot += m; var c = cell[String(q[8]) + '|' + String(q[9])];
    if (!c) { un++; unPts += m; return; }
    c.q++; c.m += m; sc.forEach(function (o) { if (o[q[1]] != null) c.e += o[q[1]]; });
    c.n = (c.n || 0) + sc.filter(function (o) { return o[q[1]] != null; }).length; c.mx = (c.mx || 0) + m * sc.filter(function (o) { return o[q[1]] != null; }).length;
  });
  var rows = B.map(function (b) { var r = []; for (var k = 1; k <= 4; k++) { var c = cell[b + '|' + k]; r.push({ q: c.q, share: tot ? gr_round_(c.m / tot * 100) : 0, pct: c.mx ? gr_round_(c.e / c.mx * 100) : null }); } return r; });
  return { blooms: B, dok: [1, 2, 3, 4], cells: rows, unplaced: un, unplacedShare: tot ? gr_round_(unPts / tot * 100) : 0 };
}
/** Classical item analysis, computed from the scores (nothing is typed in). Sources: see ANALYSIS_MEASURES_REF.md 1.6 (University of Arizona College of Medicine - Phoenix; BYU Assessment Basics).
 *  p = mean score / max (difficulty) | D = (upper 27% - lower 27%) mean score / max | rpb = Pearson r between the item and the total score | KR-20 = reliability (Cronbach alpha, which equals KR-20 for 0/1 items).
 *  Only students who have a score for EVERY question are used. The thresholds live in Settings (itemTh) and the administrator may change them. */
var GR_ITEM_TH = { pEasy: 0.80, pHard: 0.30, dMin: 0.30, rMin: 0.20, kr: 0.50, minN: 30 };
function gr_itemTh_() {
  var o = {}; try { o = getSettings_().itemTh || {}; } catch (e) { o = {}; }
  var r = {}; Object.keys(GR_ITEM_TH).forEach(function (k) { var v = Number(o[k]); r[k] = isNaN(v) || o[k] === '' || o[k] == null ? GR_ITEM_TH[k] : v; });
  r.minN = Math.max(5, Math.round(r.minN)); return r;
}
function gr_r3_(x) { return Math.round(x * 1000) / 1000; }
function gr_itemStats_(qs, D) {
  var th = gr_itemTh_(), ids = qs.map(function (q) { return String(q[1]); }), mx = qs.map(function (q) { return Number(q[2]) || 0; }), k = qs.length, rows = [];
  D.forEach(function (r) { var sc = gr_parseSc_(r[2]), v = [], ok = true; ids.forEach(function (id) { if (sc[id] == null) ok = false; v.push(sc[id]); }); if (ok) rows.push({ v: v, t: v.reduce(function (a, b) { return a + b; }, 0) }); });
  var n = rows.length, out = { n: n, th: th, items: [], kr20: null, krFlag: '', small: n < th.minN, sd: null, mean: null };
  var tot = rows.map(function (r) { return r.t; }), mean = n ? tot.reduce(function (a, b) { return a + b; }, 0) / n : 0;
  var varT = n > 1 ? tot.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / (n - 1) : 0;
  out.mean = n ? gr_round_(mean) : null; out.sd = n > 1 ? gr_round_(Math.sqrt(varT)) : null;
  var sorted = rows.slice().sort(function (a, b) { return b.t - a.t; }), g = Math.max(1, Math.round(n * 0.27)), up = sorted.slice(0, g), lo = sorted.slice(n - g);
  var sumVarI = 0;
  qs.forEach(function (q, i) {
    var m = mx[i], col = rows.map(function (r) { return r.v[i]; }), it = { p: null, d: null, rpb: null, flags: [] };
    if (n && m) {
      var mi = col.reduce(function (a, b) { return a + b; }, 0) / n; it.p = gr_r3_(mi / m);
      var vi = n > 1 ? col.reduce(function (a, b) { return a + (b - mi) * (b - mi); }, 0) / (n - 1) : 0; sumVarI += vi;
      if (n >= 4) {
        var mu = up.reduce(function (a, r) { return a + r.v[i]; }, 0) / up.length, ml = lo.reduce(function (a, r) { return a + r.v[i]; }, 0) / lo.length; it.d = gr_r3_((mu - ml) / m);
        if (vi > 0 && varT > 0) { var cov = 0; for (var j = 0; j < n; j++) cov += (col[j] - mi) * (tot[j] - mean); cov /= (n - 1); it.rpb = gr_r3_(cov / Math.sqrt(vi * varT)); }
      }
      if (it.p >= th.pEasy) it.flags.push('easy'); else if (it.p < th.pHard) it.flags.push('hard');
      if (it.d != null && it.d <= 0) it.flags.push('check'); else if (it.d != null && it.d < th.dMin) it.flags.push('lowD');
      if (it.rpb != null && it.rpb < th.rMin) it.flags.push('lowR');
    }
    out.items.push(it);
  });
  if (k >= 2 && n >= 2 && varT > 0) { var kr = (k / (k - 1)) * (1 - sumVarI / varT); out.kr20 = gr_r3_(kr); out.krFlag = kr >= th.kr ? 'ok' : 'low'; }
  return out;
}
function api_grItemTh(set) {
  if (set != null) {
    if (Auth.role !== 'admin') throw new Error('You do not have permission to do this.');
    var o = {}; Object.keys(GR_ITEM_TH).forEach(function (k) { var v = Number(set[k]); if (!isNaN(v) && set[k] !== '' && set[k] != null) o[k] = v; });
    ['pEasy', 'pHard', 'dMin', 'rMin', 'kr'].forEach(function (k) { if (o[k] != null) o[k] = Math.max(-1, Math.min(1, o[k])); });
    setSetting_('itemTh', o); audit_('', '', '', 'grades', 'item-analysis thresholds ' + JSON.stringify(o));
  }
  Auth.require(); return gr_itemTh_();
}

function api_grMarks(key, cls) {
  cls = String(cls); var ex = gr_exFor_(key, cls, false, true);
  var M = {}; Db.read('GrMarks').forEach(function (r) { if (r[0] === ex[0]) M[r[1]] = r; });
  var CF = gr_cfgRT_(), rows = Db.read('GrStudents').filter(function (r) { return r[3] === cls && /^a/i.test(r[11] || 'Active') && gr_takes_(r, ex[4], CF, ex[2]); }).map(function (r) { var m = M[r[0]]; return { id: r[0], name: r[1], ar: r[2], mark: m ? m[2] : '', st: m ? m[3] : '' }; });
  rows.sort(function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; });
  var can = gr_mayEnter_(cls, ex[4]) && ex[1] === gr_year_();
  var out = { exam: { key: ex[0], name: ex[9], type: ex[10], term: ex[2], max: Number(ex[5]), locked: /^y/i.test(ex[7]), date: ex[6], mode: ex[8] === 'Q' ? 'Q' : '', pub: /^y/i.test(ex[12]), subject: ex[4] }, rows: rows, canEnter: can };
  if (ex[8] === 'Q') {
    out.exam.qs = gr_qs_(ex[0]).map(gr_qOut_); var D = {}; Db.read('GrDetail').forEach(function (r) { if (r[0] === ex[0]) D[r[1]] = r; });
    rows.forEach(function (r) { var d = D[r.id]; r.sc = d ? gr_parseSc_(d[2]) : {}; r.st = d ? d[3] : r.st; });
  }
  return out;
}
function api_grSaveMarks(key, cls, entries) { var o = gr_SaveMarks0_(key, cls, entries); if (typeof sm_after_ === 'function') sm_after_(String(cls)); return o; }
function gr_SaveMarks0_(key, cls, entries) {
  cls = String(cls); gr_exFor_(key, cls, true);
  return Db.lock(function () {
    var ex = gr_exFor_(key, cls, true); gr_gate_(ex);
    if (ex[8] === 'Q') throw new Error('This assessment is entered question by question.');
    var max = Number(ex[5]), CF = gr_cfgRT_(), ok = {}; Db.read('GrStudents').forEach(function (r) { if (r[3] === cls && gr_takes_(r, ex[4], CF, ex[2])) ok[r[0]] = 1; });
    var upd = {}, n = 0, now = new Date().toISOString().slice(0, 16).replace('T', ' ');
    (entries || []).forEach(function (e) {
      var id = String(e.id); if (!ok[id]) return;
      var st = /^(AB|NA)$/i.test(String(e.st || '')) ? String(e.st).toUpperCase() : '', v = gr_num_(e.mark);
      if (!st && String(e.mark == null ? '' : e.mark).trim() !== '') { if (v == null || v < 0 || v > max) throw new Error('Mark out of range (0 - ' + max + ') for ' + id); }
      upd[id] = [ex[0], id, st || v == null ? '' : String(v), st, Auth.who(), now]; n++;
    });
    var rows = Db.read('GrMarks').filter(function (r) { return !(r[0] === ex[0] && upd[r[1]]); });
    Object.keys(upd).forEach(function (id) { var u = upd[id]; if (u[2] !== '' || u[3]) rows.push(u); });
    Db.replace('GrMarks', rows); return { saved: n };
  });
}

/* ---------- class names: the timetable (Classes sheet) is the source of truth. "G1-A", "g1 a" and "G1A" are the same class; a student is always saved under the timetable's spelling ---------- */
function gr_normCls_(c) { return String(c == null ? '' : c).toUpperCase().replace(/[\s_\-.\/]+/g, ''); }
function gr_clsInfo_() {
  var m = {}, amb = {}, plain = true, n = 0;
  Db.read('Classes').forEach(function (r) { var nm = String(r[0] || '').trim(); if (!nm) return; n++; if (/[\s_\-.\/]/.test(nm)) plain = false; var k = gr_normCls_(nm); if (m[k] && m[k] !== nm) amb[k] = 1; m[k] = nm; });
  Object.keys(amb).forEach(function (k) { delete m[k]; });      // two timetable classes that look the same: never guess
  return { map: m, plain: plain && n > 0 };
}
/** the timetable's spelling of a class; a class that is not in the timetable (e.g. KG1) follows the same style (no separators) when the timetable uses it */
function gr_fixCls_(c, info) {
  c = String(c == null ? '' : c).trim(); if (!c) return c; info = info || gr_clsInfo_();
  var k = gr_normCls_(c); if (info.map[k]) return info.map[k]; return info.plain ? k : c;
}
/** preview (apply=false) or apply: rename the classes of the students and of the assessments to the timetable's spelling */
function api_grFixClasses(apply) {
  var info = gr_clsInfo_(), tt = {}; Db.read('Classes').forEach(function (r) { tt[String(r[0] || '').trim()] = 1; });
  var plan = {}, put = function (from, to, k) { var p = plan[from] = plan[from] || { from: from, to: to, stu: 0, ex: 0 }; p[k]++; };
  var stu = Db.read('GrStudents'), exs = Db.read('GrExams');
  stu.forEach(function (r) { var to = gr_fixCls_(r[3], info); if (to !== r[3]) put(r[3], to, 'stu'); });
  exs.forEach(function (r) { if (!r[11]) return; var to = gr_fixCls_(r[11], info); if (to !== r[11]) put(r[11], to, 'ex'); });
  var out = Object.keys(plan).sort().map(function (k) { return plan[k]; });
  var notTT = {}; stu.forEach(function (r) { var c = gr_fixCls_(r[3], info); if (c && !tt[c]) notTT[c] = (notTT[c] || 0) + 1; });
  var res = { plan: out, notInTimetable: Object.keys(notTT).sort().map(function (k) { return [k, notTT[k]]; }), students: out.reduce(function (a, p) { return a + p.stu; }, 0), exams: out.reduce(function (a, p) { return a + p.ex; }, 0) };
  if (!apply) return res;
  return Db.lock(function () {
    var S2 = Db.read('GrStudents').map(function (r) { var to = gr_fixCls_(r[3], info); if (to !== r[3]) { r = r.slice(); r[3] = to; r[4] = gr_grade_(to) || to; } return r; });
    var E2 = Db.read('GrExams').map(function (r) { if (!r[11]) return r; var to = gr_fixCls_(r[11], info); if (to !== r[11]) { r = r.slice(); r[11] = to; } return r; });
    Db.replace('GrStudents', S2); Db.replace('GrExams', E2);
    audit_('-', '-', '-', 'grades class names matched', res.students + ' students, ' + res.exams + ' assessments');
    res.done = true; res.plan = []; return res;
  });
}

/* ---------- students ---------- */
function gr_nextId_(list) { var mx = 999; (list || Db.read('GrStudents')).forEach(function (r) { var m = /^S(\d+)$/.exec(r[0]); if (m && Number(m[1]) > mx) mx = Number(m[1]); }); return 'S' + (mx + 1); }
function gr_stuRow_(o, old, info) {
  var cls = gr_fixCls_(String(o.cls != null ? o.cls : (old ? old[3] : '')).trim(), info);
  var name = String(o.name != null ? o.name : (old ? old[1] : '')).trim(); if (!name) throw new Error('Student name is required.');
  if (!cls) throw new Error('Class is required for ' + name);
  var f = function (k, i) { return String(o[k] != null ? o[k] : (old ? old[i] : '')).trim(); };
  return [old ? old[0] : String(o.id || '').trim(), name, f('ar', 2), cls, (gr_grade_(cls) || cls), f('lang', 5), f('rel', 6), f('gender', 7), f('phone', 8), f('user', 9), f('fam', 10), old ? old[11] : 'Active', old ? old[12] : gr_year_(), f('note', 13)];
}
function api_grSaveStudent(o) {
  o = o || {};
  return Db.lock(function () {
    var rows = Db.read('GrStudents'), id = String(o.id || '').trim(), i = -1, info = gr_clsInfo_();
    rows.forEach(function (r, k) { if (r[0] === id) i = k; });
    if (i < 0) { var r = gr_stuRow_(o, null, info); r[0] = id || gr_nextId_(); r[11] = 'Active'; rows.push(r); }
    else rows[i] = gr_stuRow_(o, rows[i], info);
    Db.replace('GrStudents', rows); return { students: rows };
  });
}
function api_grStudentOp(op, ids, arg) {
  ids = (ids || []).map(String); var set = {}; ids.forEach(function (x) { set[x] = 1; });
  return Db.lock(function () {
    var rows = Db.read('GrStudents'), hist = [], yr = gr_year_(), marks = null;
    if (op === 'delete') { marks = {}; Db.read('GrMarks').forEach(function (r) { marks[r[1]] = 1; }); }
    var keep = [];
    rows.forEach(function (r) {
      if (!set[r[0]]) { keep.push(r); return; }
      if (op === 'remove') { r[11] = 'Left'; hist.push([r[0], yr, r[3], r[4], 'left']); keep.push(r); }
      else if (op === 'restore') { r[11] = 'Active'; keep.push(r); }
      else if (op === 'move') { var to = gr_fixCls_(String(arg || '').trim()); if (!to) throw new Error('Choose the new class.'); hist.push([r[0], yr, r[3] + ' > ' + to, r[4], 'move']); r[3] = to; r[4] = gr_grade_(to) || to; keep.push(r); }
      else if (op === 'delete') { if (marks[r[0]]) throw new Error('Cannot delete ' + r[1] + ': marks exist. Use Remove instead (the record is kept).'); }
      else throw new Error('Unknown action.');
    });
    Db.replace('GrStudents', keep); if (hist.length) Db.append('GrHistory', hist);
    return { students: keep };
  });
}
/** rows: [ID, Name, Name AR, Class, Phone, 2nd language, Religion, Gender, Username, Family code]; apply=false only checks */
function api_grImport(rows, apply) {
  var have = {}, byName = {}, cur = Db.read('GrStudents'), cn = {}; cur.forEach(function (r) { have[r[0]] = r; byName[key_(r[1]) + '|' + key_(r[3])] = 1; });
  Db.read('Classes').forEach(function (r) { cn[r[0]] = 1; });
  var add = [], upd = [], bad = [], seen = {}, info = gr_clsInfo_(), fixes = {};
  (rows || []).forEach(function (a, i) {
    a = (a || []).map(function (x) { return String(x == null ? '' : x).trim(); }); if (!a.join('')) return;
    var fc = gr_fixCls_(a[3], info); if (fc !== a[3] && a[3]) { var fk = a[3] + ' > ' + fc; fixes[fk] = (fixes[fk] || 0) + 1; a[3] = fc; }
    var o = { id: a[0], name: a[1], ar: a[2], cls: a[3], phone: a[4], lang: a[5], rel: a[6], gender: a[7], user: a[8], fam: a[9] };
    if (!o.name) { bad.push([i + 1, 'no name']); return; } if (!o.cls) { bad.push([i + 1, 'no class: ' + o.name]); return; }
    if (o.id && seen[o.id]) { bad.push([i + 1, 'duplicate ID ' + o.id]); return; } if (o.id) seen[o.id] = 1;
    if (o.id && have[o.id]) { upd.push(o); return; }
    if (byName[key_(o.name) + '|' + key_(o.cls)]) { bad.push([i + 1, 'already exists: ' + o.name]); return; }
    byName[key_(o.name) + '|' + key_(o.cls)] = 1; add.push(o);
  });
  var fixList = Object.keys(fixes).sort().map(function (k) { return [k, fixes[k]]; });
  if (!apply) return { add: add.length, update: upd.length, bad: bad, fixes: fixList };
  return Db.lock(function () {
    var all = Db.read('GrStudents'), idx = {}; all.forEach(function (r, k) { idx[r[0]] = k; });
    upd.forEach(function (o) { var k = idx[o.id]; all[k] = gr_stuRow_(o, all[k], info); });
    add.forEach(function (o) { var r = gr_stuRow_(o, null, info); r[0] = o.id || gr_nextId_(all); r[11] = 'Active'; all.push(r); });
    Db.replace('GrStudents', all); return { add: add.length, update: upd.length, bad: bad, students: all };
  });
}

/* ---------- subjects & teachers (the timetable tables, edited from here) ---------- */
function api_grAssign(cls, subj, tid, mode) {
  cls = String(cls); subj = String(subj); tid = String(tid || '');
  return Db.lock(function () {
    var T = {}; Db.read('Teachers').forEach(function (r) { T[r[0]] = r[1]; });
    var rows = Db.read('Assignments').filter(function (r) { return !(r[0] === cls && r[1] === subj && (mode === 'remove' ? (!tid || r[2] === tid) : r[2] === tid)); });
    if (mode === 'replace') rows = Db.read('Assignments').filter(function (r) { return !(r[0] === cls && r[1] === subj); });
    if (mode !== 'remove') { if (!T[tid]) throw new Error('Unknown teacher.'); rows.push([cls, subj, tid, T[tid], 'Yes', 'Yes', '']); }
    Db.replace('Assignments', rows); return { assign: rows };
  });
}
function api_grAddSubject(name) {
  name = String(name || '').trim(); if (!name) throw new Error('Subject name is required.');
  return Db.lock(function () {
    var rows = Db.read('Subjects'); if (rows.some(function (r) { return key_(r[0]) === key_(name); })) throw new Error('This subject already exists.');
    if (typeof subj_nameOk_ === 'function') { var bad = subj_nameOk_(name); if (bad) throw new Error(bad); }
    Db.append('Subjects', [[name, '', '', '', '', '', '', '']]); return { subjects: Db.read('Subjects').map(function (r) { return r[0]; }) };
  });
}
function api_grAddTeacher(name, dept) {
  name = String(name || '').trim(); if (!name) throw new Error('Teacher name is required.');
  return Db.lock(function () {
    var rows = Db.read('Teachers'), mx = 0; rows.forEach(function (r) { var m = /(\d+)$/.exec(r[0]); if (m && Number(m[1]) > mx) mx = Number(m[1]); });
    var id = 'TU' + (mx + 1), s = getSettings_(); Db.append('Teachers', [[id, name, String(s.maxDay || 8), String(s.maxWeek || 35), '', String(dept || '')]]);
    return { teachers: Db.read('Teachers').map(function (r) { return [r[0], r[1], r[5]]; }), id: id };
  });
}

/* ---------- settings ---------- */
function api_grSaveCfg(c) {
  c = c || {}; var o = gr_cfg_(), pass = gr_num_(c.pass), mx = gr_num_(c.defMax), b = (c.bands || []).map(gr_num_);
  if (pass == null || pass < 0 || pass > 100) throw new Error('Pass mark must be between 0 and 100.');
  if (mx == null || mx <= 0) throw new Error('Default maximum mark must be above 0.');
  if (b.length !== 3 || b.some(function (x) { return x == null; }) || !(b[0] < b[1] && b[1] < b[2]) || b[2] > 100) throw new Error('Level limits must increase and stay within 100.');
  var terms = (gr_termCodes_().length ? gr_termCodes_() : (c.terms || o.terms)).map(function (x) { return gr_clip_(x, 20); }).filter(Boolean); if (!terms.length) throw new Error('At least one term is required.');
  var types = (c.types || o.types).map(function (x) { return gr_clip_(x, 30); }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }); if (!types.length || types.length > 12) throw new Error('Between 1 and 12 assessment types are required.');
  var skip = (c.skip || o.skip).map(String).filter(function (x) { return types.indexOf(x) >= 0; });
  if (c.reasons) o.reasons = c.reasons.map(function (x) { return gr_clip_(x, 60); }).filter(function (x, i, a) { return x && a.indexOf(x) === i; }).slice(0, 30);
  o.pass = pass; o.defMax = mx; o.bands = b; o.terms = terms; o.term = terms.indexOf(c.term) >= 0 ? c.term : terms[0]; o.types = types; o.skip = skip;
  if (c.lv && c.lv.length === 4) o.lv = c.lv.map(function (p) { return [String(p[0] || '').trim(), String(p[1] || '').trim()]; });
  if (c.elect) o.elect = c.elect.map(function (r) { return { subject: gr_clip_(r && r.subject, 60), field: r && r.field === 'rel' ? 'rel' : 'lang', values: ((r && r.values) || []).map(function (x) { return gr_clip_(x, 40); }).filter(Boolean).slice(0, 10) }; }).filter(function (r) { return r.subject && r.values.length; }).slice(0, 30);
  setSetting_('grades', o); return { cfg: o };
}

/* ---------- analysis + parent report: a term result of a subject = total marks / total maximum of the term's assessments (types in cfg.skip, e.g. mock exams, are listed but not counted) ---------- */
function gr_collect_(term, cls, grade, subj, key) {
  var year = GR_YR_ || gr_year_(), cfg = gr_cfgRT_(), see = gr_seeClasses_(), pairs = gr_viewPairs_();
  var stu = Db.read('GrStudents').filter(function (r) { return /^a/i.test(r[11] || 'Active') && (!see || see[r[3]]) && (!cls || r[3] === cls) && (!grade || r[4] === grade); });
  var ex = Db.read('GrExams').filter(function (r) { return r[1] === year && (key ? r[0] === key : r[2] === term) && (!grade || r[3] === grade) && (!subj || r[4] === subj) && (!GR_ASPAR_ || /^y/i.test(r[12])); });
  var exKeys = {}; ex.forEach(function (e) { exKeys[e[0]] = e; });
  var M = {}; Db.read('GrMarks').forEach(function (r) { if (exKeys[r[0]]) M[r[0] + '|' + r[1]] = r; });
  return { cfg: cfg, stu: stu, ex: ex, M: M, pairs: pairs, key: key || '', term: term };
}
/** one student, one subject: the assessments that apply, and the combined result */
function gr_stuSubj_(s, subj, D) {
  var items = [], e = 0, m = 0, ab = 0, na = 0, skipT = D.cfg.skip || [];
  D.ex.forEach(function (x) {
    if (x[4] !== subj || !gr_exApplies_(x, s[3]) || !gr_takes_(s, subj, D.cfg, x[2])) return;
    var r = D.M[x[0] + '|' + s[0]]; if (r && r[3] === 'NA') { na++; return; }
    var mx = Number(x[5]), has = r && r[2] !== '' && !r[3], it = { key: x[0], name: x[9] || (x[2] + ' exam'), type: x[10] || 'Trimester exam', date: x[6], max: mx, mark: has ? Number(r[2]) : null, pct: has ? gr_round_(Number(r[2]) / mx * 100) : null, st: r ? r[3] : '', pub: /^y/i.test(x[12]), q: x[8] === 'Q', count: D.key ? true : skipT.indexOf(x[10] || 'Trimester exam') < 0 };
    if (r && r[3] === 'AB') ab++;
    if (has && it.count) { e += it.mark; m += mx; }
    items.push(it);
  });
  items.sort(function (a, b) { return (a.date || '9') < (b.date || '9') ? -1 : (a.date || '9') > (b.date || '9') ? 1 : 0; });
  var pc = m ? gr_round_(e / m * 100) : null; if (!D.key && typeof gr_termPct_ === 'function') { var q = gr_termPct_(s, subj, items); if (q !== undefined) pc = q; }
  var at = null; if (pc != null && !D.key && !GR_YR_ && typeof gr_attAdj_ === 'function') { at = gr_attAdj_(s, subj, pc, D.term); if (at) pc = at.pct; }
  return { items: items, e: e, m: m, pct: pc, ab: ab, na: na, att: at };
}
function api_grAnalysis(term, f) {
  f = f || {}; term = String(term || gr_cfg_().term); if (f.key) { var kx = null; Db.read('GrExams').forEach(function (r) { if (r[0] === String(f.key)) kx = r; }); if (!kx) throw new Error('Unknown assessment.'); f.subject = kx[4]; f.grade = kx[3]; }
  var D = gr_collect_(term, f.cls || '', f.grade || '', f.subject || '', f.key ? String(f.key) : ''), cfg = D.cfg, byCS = {}, perStu = {};
  var subjects = {}; D.ex.forEach(function (x) { subjects[x[4]] = 1; });
  D.stu.forEach(function (s) {
    Object.keys(subjects).forEach(function (subj) {
      if (D.pairs && !D.pairs[s[3] + '|' + subj]) return;
      var r = gr_stuSubj_(s, subj, D); if (!r.items.length) return;
      var key = s[3] + '|' + subj, g = byCS[key] = byCS[key] || { cls: s[3], grade: s[4], subject: subj, total: 0, n: 0, miss: 0, ab: 0, sum: 0, pass: 0, lv: [0, 0, 0, 0], min: null, top: null, count: 0 };
      g.total++; g.count = Math.max(g.count, r.items.length);
      if (r.pct == null) { g.miss++; if (r.ab) g.ab++; return; }
      g.n++; g.sum += r.pct; if (r.pct >= (typeof gr_passOf_ === 'function' ? gr_passOf_(subj, s[4], cfg) : cfg.pass)) g.pass++; g.lv[gr_level_(r.pct, cfg)]++;
      if (g.min == null || r.pct < g.min) g.min = r.pct; if (g.top == null || r.pct > g.top) g.top = r.pct;
      var p = perStu[s[0]] = perStu[s[0]] || { id: s[0], name: s[1], cls: s[3], subs: {}, sum: 0, n: 0 }; p.subs[subj] = r.pct; p.sum += r.pct; p.n++;
    });
  });
  var rows = Object.keys(byCS).map(function (k) { var g = byCS[k]; g.avg = g.n ? gr_round_(g.sum / g.n) : null; g.passPct = g.n ? gr_round_(g.pass / g.n * 100) : null; g.min = g.min == null ? null : gr_round_(g.min); g.top = g.top == null ? null : gr_round_(g.top); delete g.sum; return g; });
  rows.sort(function (a, b) { return a.cls < b.cls ? -1 : a.cls > b.cls ? 1 : a.subject < b.subject ? -1 : a.subject > b.subject ? 1 : 0; });
  var st = Object.keys(perStu).map(function (k) { var p = perStu[k]; p.avg = gr_round_(p.sum / p.n); p.lvl = gr_level_(p.avg, cfg); delete p.sum; return p; });
  st.sort(function (a, b) { return a.cls < b.cls ? -1 : a.cls > b.cls ? 1 : a.name < b.name ? -1 : 1; });
  return { term: term, rows: rows, students: f.cls || f.grade || f.subject ? st : [], key: f.key || '' };
}

/** parent report (one student or a whole class, one term). opt.onlyPub = only assessments marked "shown to parents" (used by the parent portal later) */
function api_grReport(term, ids, cls) {
  term = String(term || gr_cfg_().term);
  var D = gr_collect_(term, '', '', '', ''), cfg = D.cfg, want = {}; (ids || []).forEach(function (x) { want[String(x)] = 1; });
  var subjects = {}; D.ex.forEach(function (x) { subjects[x[4]] = 1; });
  // class averages per class|subject, and class totals per skill / standard / Bloom / section
  var cavg = {}, Q = {}, SC = {}, CL = {}, skipT = cfg.skip || [], ST = {};
  D.stu.forEach(function (s) { ST[s[0]] = s; Object.keys(subjects).forEach(function (subj) { var r = gr_stuSubj_(s, subj, D); if (r.pct == null) return; var c = cavg[s[3] + '|' + subj] = cavg[s[3] + '|' + subj] || [0, 0]; c[0] += r.pct; c[1]++; }); });
  var qEx = D.ex.filter(function (e) { return e[8] === 'Q' && skipT.indexOf(e[10] || 'Trimester exam') < 0; }), qKey = {}; qEx.forEach(function (e) { qKey[e[0]] = e; Q[e[0]] = gr_qs_(e[0]); });
  var OWN = {};   // student|subject -> aggregated dims
  if (qEx.length) Db.read('GrDetail').forEach(function (r) {
    var e = qKey[r[0]], s = ST[r[1]]; if (!e || !s || r[3] || !gr_exApplies_(e, s[3])) return;
    var g = gr_dim_(Q[r[0]], gr_parseSc_(r[2])), ck = s[3] + '|' + e[4], ok = s[0] + '|' + e[4];
    gr_addDim_(CL[ck] = CL[ck] || {}, g); gr_addDim_(OWN[ok] = OWN[ok] || {}, g);
  });
  var out = [], V = gr_viewPairs_();   // a head of department / coordinator sees only the subjects inside his scope
  D.stu.forEach(function (s) {
    if (cls ? s[3] !== String(cls) : !want[s[0]]) return;
    var subs = [], sum = 0, n = 0;
    Object.keys(subjects).forEach(function (subj) {
      if (V && !V[s[3] + '|' + subj]) return;
      var r = gr_stuSubj_(s, subj, D);
      if (!r.items.length) { var xm = gr_exemptOf_(s, subj, cfg, term); if (xm) subs.push({ subject: subj, exempt: true, reason: xm.reason || '', max: 0, mark: null, pct: null, lvl: null, st: '', avg: null, items: [] }); return; }
      var row = { subject: subj, max: r.m, mark: r.pct == null ? null : gr_round_(r.e), pct: r.pct, lvl: r.pct == null ? null : gr_level_(r.pct, cfg), st: r.pct == null && r.ab ? 'AB' : '', avg: null, items: r.items };
      var c = cavg[s[3] + '|' + subj]; if (c && c[1]) row.avg = gr_round_(c[0] / c[1]);
      if (r.pct != null) { sum += r.pct; n++; }
      var own = OWN[s[0] + '|' + subj];
      if (own) {
        var cl = CL[s[3] + '|' + subj] || {}; row.det = {};
        GR_DIMS.forEach(function (d) { row.det[d] = gr_dimList_(own[d], cl[d]); });
        var std = {}; D.ex.forEach(function (e) { if (e[4] === subj && qKey[e[0]]) Q[e[0]].forEach(function (x) { if (x[6] && x[7]) std[x[6]] = std[x[6]] || x[7]; }); }); row.det.skillStd = std;
      }
      subs.push(row);
    });
    subs.sort(function (a, b) { return a.subject < b.subject ? -1 : 1; });
    var gp = typeof gr_gpaDecorate_ === 'function' ? gr_gpaDecorate_(s, subs) : null;
    out.push({ id: s[0], name: s[1], ar: s[2], cls: s[3], grade: s[4], subjects: subs, avg: n ? gr_round_(sum / n) : null, lvl: n ? gr_level_(sum / n, cfg) : null, gpa: gp ? gp.gpa : null, gpaW: gp ? gp.gpaW : null });
  });
  out.sort(function (a, b) { return a.name < b.name ? -1 : 1; });
  return { term: term, year: gr_year_(), cfg: cfg, reports: out };
}

/* ---------- year move: promote every active student one grade, keep the records ---------- */
function gr_next_(cls) {
  var g = gr_grade_(cls), i = GR_ORDER.indexOf(g); if (i < 0) return null; if (i === GR_ORDER.length - 1) return '';
  var sep = (String(cls).match(/^[A-Za-z]+\d*([\s_-]*)/) || [0, ''])[1];
  return GR_ORDER[i + 1] + (gr_suffix_(cls) ? sep + gr_suffix_(cls) : '');
}
/** The plan of the year move. stay = { studentId: 1 } for the students who repeat the grade (they keep their class, in any grade, the last one too). */
function gr_yearPlan_(stay) {
  stay = stay || {};
  var stu = Db.read('GrStudents').filter(function (r) { return /^a/i.test(r[11] || 'Active'); }), plan = {}, unk = [], rep = 0;
  stu.forEach(function (r) {
    if (stay[r[0]]) { rep++; var k0 = r[3] + ' = ' + r[3] + ' (repeat)'; plan[k0] = (plan[k0] || 0) + 1; return; }
    var nx = gr_next_(r[3]); if (nx == null) { unk.push(r[1] + ' (' + r[3] + ')'); return; }
    var k = r[3] + ' > ' + (nx || 'Graduated'); plan[k] = (plan[k] || 0) + 1;
  });
  return { plan: Object.keys(plan).sort().map(function (k) { return [k, plan[k]]; }), unknown: unk, total: stu.length, repeat: rep,
    students: stu.map(function (r) { return [r[0], r[1], r[3]]; }).slice(0, 4000) };
}
/** Writes the move (the caller holds the lock). Returns the number of students handled. */
function gr_yearDo_(yr, stay) {
  stay = stay || {};
  var all = Db.read('GrStudents'), hist = [];
  all.forEach(function (r) {
    if (!/^a/i.test(r[11] || 'Active')) return;
    if (stay[r[0]]) { hist.push([r[0], yr, r[3], r[4], 'repeated']); return; }
    var nx = gr_next_(r[3]); if (nx == null) return;
    hist.push([r[0], yr, r[3], r[4], nx ? 'promoted' : 'graduated']);
    if (nx) { r[3] = nx; r[4] = gr_grade_(nx); } else r[11] = 'Graduated';
  });
  Db.replace('GrStudents', all); if (hist.length) Db.append('GrHistory', hist); setSetting_('grPromoted', yr);
  audit_('-', '-', '-', 'grades year move', yr + ': ' + hist.length);
  return hist.length;
}
function gr_stayMap_(list) { var m = {}; (Array.isArray(list) ? list : []).slice(0, 4000).forEach(function (x) { m[String(x)] = 1; }); return m; }
function api_grYear(o) {
  o = o || {}; var yr = gr_year_(), done = String(getSettings_().grPromoted || ''), stay = gr_stayMap_(o.stay);
  var P = gr_yearPlan_(stay), res = { year: yr, done: done === yr, plan: P.plan, unknown: P.unknown, total: P.total, repeat: P.repeat };
  if (!o.apply) return res;
  if (done === yr && !o.force) throw new Error('The grades year move was already done for ' + yr + '.');
  return Db.lock(function () { res.moved = gr_yearDo_(yr, stay); res.done = true; return res; });
}

/* ---------- a teacher's detailed report of ONE of his own students: his subjects only; the class averages need the other students, so they are read internally (GR_INT_) and never returned ---------- */
function api_grStuReport(id, term) {
  id = String(id); var s = null; Db.read('GrStudents').forEach(function (r) { if (r[0] === id) s = r; }); if (!s) throw new Error('Unknown student.');
  var mine = {}, any = false, P = gr_viewPairs_() || {}, k; for (k in P) if (k.split('|')[0] === s[3]) { mine[k.split('|')[1]] = 1; any = true; }
  var all = gr_all_(); if (!all && !any) throw new Error('You do not have permission to do this.');
  var R; GR_INT_ = true; try { R = api_grReport(term, [id], ''); } finally { GR_INT_ = false; }
  if (!all) R.reports.forEach(function (r) {
    r.gpa = null; r.gpaW = null;   // computed over every subject of the student: not for a teacher who sees only his own subjects
    r.subjects = r.subjects.filter(function (x) { return mine[x.subject]; });
    var sum = 0, n = 0; r.subjects.forEach(function (x) { if (x.pct != null) { sum += x.pct; n++; } });
    r.avg = n ? gr_round_(sum / n) : null; r.lvl = n ? gr_level_(sum / n, R.cfg) : null;
  });
  return R;
}

/* ---------- diagnosis of the staff accounts: why does a teacher see "No classes or subjects are assigned to you yet"? (administrator only, read-only) ---------- */
function api_grDiag() {
  var T = {}, Tn = {}; Db.read('Teachers').forEach(function (r) { T[gr_k_(r[0])] = r; Tn[gr_k_(r[1])] = r; });
  var A = Db.read('Assignments'), out = [];
  Db.read('Users').forEach(function (u) {
    var role = String(u[3] || '').toLowerCase(); if (['teacher', 'hod', 'coordinator'].indexOf(role) < 0) return;
    var parts = String(u[4] || '').split(/[,;\n]+/).map(function (x) { return x.trim(); }).filter(Boolean), ids = [], other = [];
    var star = parts.some(function (p) { return /^(\*|all)$/i.test(p); });
    if (star) Object.keys(T).forEach(function (k) { ids.push(T[k][0]); });
    parts.forEach(function (p) { if (/^(\*|all)$/i.test(p)) return; if (T[gr_k_(p)]) ids.push(T[gr_k_(p)][0]); else other.push(p); });
    var asg = A.filter(function (r) { return ids.some(function (i) { return gr_k_(i) === gr_k_(r[2]); }); }), act = asg.filter(function (r) { return !/^n/i.test(r[5]); });
    var issues = [], hint = '';
    if (role === 'teacher' && !ids.length) {
      issues.push(parts.length ? 'The Scope of this account does not match any Teacher ID.' : 'The Scope of this account is empty.');
      var nm = Tn[gr_k_(u[1])]; if (nm) hint = nm[0];
    }
    if (ids.length && !asg.length) {
      issues.push('No assignment carries this teacher\'s ID.');
      var byName = A.filter(function (r) { return gr_k_(r[3]) === gr_k_(ids[0] && T[gr_k_(ids[0])][1]); }).length; if (byName) hint = hint || 'Assignments exist under his name but with another ID.';
    }
    if (asg.length && !act.length) issues.push('All of his assignments are marked inactive.');
    var warn = star && role === 'teacher' ? 'Scope * gives this teacher account every teacher\'s classes. Use his own Teacher ID.' : '';
    out.push({ name: u[1], username: u[11], role: role, active: !/^n/i.test(u[6]), scope: u[4], teacherIds: ids, assignments: act.length, classes: act.map(function (r) { return r[0] + ' · ' + r[1]; }).slice(0, 12), issues: issues, warn: warn, hint: hint });
  });
  out.sort(function (a, b) { return ((b.issues.length || b.warn) ? 1 : 0) - ((a.issues.length || a.warn) ? 1 : 0) || (a.name < b.name ? -1 : 1); });
  return { users: out, bad: out.filter(function (x) { return x.issues.length || x.warn; }).length };
}

/* ---------- compulsory / elective / exempt: ONE page (Settings > Subjects). Permissions: gr_kinds = the rules by stage / grade / class; gr_enrol = who takes an elective subject and who is exempt. Admin and gr_manage always. ---------- */
function gr_who_() { try { return Auth.who(); } catch (e) { return ''; } }
function gr_now_() { return new Date().toISOString().slice(0, 16).replace('T', ' '); }
function api_grKindsBoot() {
  var cfg = gr_cfg_(), yr = gr_year_(), classes = Db.read('Classes').map(function (r) { return r[0]; });
  var stu = Db.read('GrStudents').filter(function (r) { return /^a/i.test(r[11] || 'Active'); }).map(function (r) { return [r[0], r[1], r[2], r[3], r[4], r[5], r[6]]; });
  return { year: yr, subjects: Db.read('Subjects').map(function (r) { return r[0]; }), stages: GR_STAGES, grades: GR_ORDER, classes: classes, terms: cfg.terms, reasons: cfg.reasons, elect: cfg.elect,
    rules: Db.read('GrSubjKind').map(function (r) { return { subject: r[0], level: r[1], scope: r[2], kind: r[3] }; }),
    enrol: Db.read('GrEnrol').map(function (r) { return { id: r[0], subject: r[1], mode: r[2] }; }),
    exempt: Db.read('GrExempt').filter(function (r) { return !r[5] || r[5] === yr; }).map(function (r) { return { id: r[0], subject: r[1], reason: r[2], from: r[3], to: r[4], by: r[6], at: r[7] }; }),
    students: stu, canKinds: gr_canKinds_(), canEnrol: gr_canEnrol_() };
}
/** rules: [{subject, level: stage|grade|class, scope, kind: elective|compulsory}]; elect: [{subject, field: lang|rel, values: []}] = how an elective subject picks its students from the student file (hand enrolment overrides it) */
function api_grKindsSave(rules, elect) {
  var subs = {}; Db.read('Subjects').forEach(function (r) { subs[r[0]] = 1; });
  var stages = {}; GR_STAGES.forEach(function (x) { stages[x[0]] = 1; });
  var cls = {}; Db.read('Classes').forEach(function (r) { cls[r[0]] = 1; });
  var seen = {}, rows = [], who = gr_who_(), now = gr_now_();
  (rules || []).forEach(function (r) {
    var sub = String(r.subject || ''), lv = String(r.level || ''), sc = String(r.scope || ''), kd = String(r.kind || '');
    if (!subs[sub]) throw new Error('Unknown subject: ' + sub);
    if (['stage', 'grade', 'class'].indexOf(lv) < 0) throw new Error('Unknown level.');
    if (lv === 'stage' && !stages[sc]) throw new Error('Unknown stage: ' + sc);
    if (lv === 'grade') { sc = sc.toUpperCase(); if (GR_ORDER.indexOf(sc) < 0) throw new Error('Unknown grade: ' + sc); }
    if (lv === 'class' && !cls[sc]) throw new Error('Unknown class: ' + sc);
    if (kd !== 'elective' && kd !== 'compulsory') throw new Error('The kind must be elective or compulsory.');
    var k = sub + '|' + lv + '|' + sc; if (seen[k]) throw new Error('Two rules for ' + sub + ' / ' + sc + '.'); seen[k] = 1;
    rows.push([sub, lv, sc, kd, who, now]);
  });
  if (rows.length > 600) throw new Error('Too many rules.');
  var el = (elect || []).map(function (r) { return { subject: gr_clip_(r && r.subject, 60), field: r && r.field === 'rel' ? 'rel' : 'lang', values: ((r && r.values) || []).map(function (x) { return gr_clip_(x, 40); }).filter(Boolean).slice(0, 10) }; }).filter(function (r) { return r.subject && subs[r.subject] && r.values.length; }).slice(0, 40);
  return Db.lock(function () {
    var old = Db.read('GrSubjKind').length;
    Db.replace('GrSubjKind', rows); var o = gr_cfg_(); o.elect = el; setSetting_('grades', o);
    audit_('-', '-', '-', 'subject kinds changed', old + ' -> ' + rows.length + ' rules, ' + el.length + ' auto-selection rules');
    return api_grKindsBoot();
  });
}
/** entries: [{id, mode: 'in' | 'out' | ''}] for ONE subject; '' removes the hand setting (the student file decides again) */
function api_grEnrolSave(subject, entries) {
  subject = String(subject || ''); var ok = false, ids = {}; Db.read('Subjects').forEach(function (r) { if (r[0] === subject) ok = true; }); if (!ok) throw new Error('Unknown subject.');
  Db.read('GrStudents').forEach(function (r) { ids[r[0]] = 1; });
  var upd = {}; (entries || []).forEach(function (e) { var id = String(e.id); if (!ids[id]) return; var m = e.mode === 'in' || e.mode === 'out' ? e.mode : ''; upd[id] = m; });
  return Db.lock(function () {
    var rows = Db.read('GrEnrol').filter(function (r) { return !(r[1] === subject && upd[r[0]] != null); }), who = gr_who_(), now = gr_now_(), n = 0;
    Object.keys(upd).forEach(function (id) { if (upd[id]) { rows.push([id, subject, upd[id], who, now]); n++; } });
    Db.replace('GrEnrol', rows); audit_('-', '-', '-', 'subject enrolment', subject + ': ' + Object.keys(upd).length + ' students');
    return { enrol: rows.map(function (r) { return { id: r[0], subject: r[1], mode: r[2] }; }) };
  });
}
/** op 'add': {ids: [...], subject, reason, from, to} (from/to = a term, both empty = the whole year) · op 'remove': {id, subject, from} */
function api_grExempt(op, o) {
  o = o || {}; var cfg = gr_cfg_(), yr = gr_year_(), who = gr_who_(), now = gr_now_();
  return Db.lock(function () {
    var rows = Db.read('GrExempt');
    if (op === 'remove') {
      rows = rows.filter(function (r) { return !(r[0] === String(o.id) && r[1] === String(o.subject) && String(r[3] || '') === String(o.from || '') && (!r[5] || r[5] === yr)); });
      Db.replace('GrExempt', rows); audit_('-', '-', '-', 'exemption removed', o.id + ' / ' + o.subject);
    } else if (op === 'add') {
      var subj = String(o.subject || ''), okS = false, ids = {}; Db.read('Subjects').forEach(function (r) { if (r[0] === subj) okS = true; }); if (!okS) throw new Error('Unknown subject.');
      Db.read('GrStudents').forEach(function (r) { ids[r[0]] = 1; });
      var from = String(o.from || ''), to = String(o.to || ''); if ((from && cfg.terms.indexOf(from) < 0) || (to && cfg.terms.indexOf(to) < 0)) throw new Error('Choose the terms from the list.');
      if (from && to && cfg.terms.indexOf(from) > cfg.terms.indexOf(to)) throw new Error('The first term must not come after the last.');
      if (!from && to) from = cfg.terms[0]; if (from && !to) to = cfg.terms[cfg.terms.length - 1];
      var reason = gr_clip_(o.reason, 60), list = (o.ids || []).map(String).filter(function (i) { return ids[i]; }); if (!list.length) throw new Error('Choose at least one student.');
      rows = rows.filter(function (r) { return !(list.indexOf(r[0]) >= 0 && r[1] === subj && String(r[3] || '') === from && (!r[5] || r[5] === yr)); });
      list.forEach(function (i) { rows.push([i, subj, reason, from, to, yr, who, now]); });
      Db.replace('GrExempt', rows);
      if (reason && cfg.reasons.indexOf(reason) < 0) { cfg.reasons = cfg.reasons.concat([reason]).slice(0, 30); setSetting_('grades', cfg); }
      audit_('-', '-', '-', 'exemption added', subj + ': ' + list.length + ' students' + (reason ? ' (' + reason + ')' : ''));
    } else throw new Error('Unknown action.');
    return { exempt: Db.read('GrExempt').filter(function (r) { return !r[5] || r[5] === yr; }).map(function (r) { return { id: r[0], subject: r[1], reason: r[2], from: r[3], to: r[4], by: r[6], at: r[7] }; }), reasons: gr_cfg_().reasons };
  });
}

/* ---------- value policy: what happens when a teacher adds a value that is not in the pick-lists (administrator only) ---------- */
function gr_pendOut_(r) { return { id: r[0], kind: r[1], subject: r[2], value: r[3], by: r[5], at: r[6], status: r[7], note: r[8], decidedBy: r[9], decidedAt: r[10] }; }
function api_grPolBoot() {
  var P = gr_valPol_(), rows = Db.read('GrPending').map(gr_pendOut_).sort(function (a, b) { return a.at < b.at ? 1 : -1; }).slice(0, 300);
  return { policy: P, teachers: Db.read('Teachers').map(function (r) { return [r[0], r[1], r[5]]; }), pending: rows, waiting: rows.filter(function (x) { return x.status === 'pending'; }).length };
}
/** policy: {def: free | approval | blocked, t: {teacherId: free | approval | blocked}} */
function api_grPolSave(policy) {
  policy = policy || {}; var ok = { free: 1, approval: 1, blocked: 1 }, T = {}; Db.read('Teachers').forEach(function (r) { T[r[0]] = 1; });
  var def = ok[policy.def] ? policy.def : 'free', t = {};
  Object.keys(policy.t || {}).forEach(function (id) { if (T[id] && ok[policy.t[id]]) t[id] = policy.t[id]; });
  return Db.lock(function () { var o = gr_cfg_(); o.valPolicy = { def: def, t: t }; setSetting_('grades', o); audit_('-', '-', '-', 'value policy changed', def + ', ' + Object.keys(t).length + ' teachers'); return api_grPolBoot(); });
}
/** op: approve (optionally with a corrected value) | reject | dismiss (an automatic one, just mark it as seen) */
function api_grPolDecide(id, op, value) {
  id = String(id); var who = gr_who_(), now = gr_now_();
  return Db.lock(function () {
    var rows = Db.read('GrPending'), hit = null; rows.forEach(function (r) { if (r[0] === id) hit = r; });
    if (!hit) throw new Error('Request not found.');
    if (op === 'dismiss') { if (hit[7] !== 'auto') throw new Error('Only an automatic addition can be dismissed.'); hit[7] = 'seen'; }
    else if (hit[7] !== 'pending') throw new Error('This request was already decided.');
    else if (op === 'approve') {
      var v = gr_clip_(value, 120) || hit[3]; if (!v) throw new Error('Type the value.');
      var have = Db.read('GrCat').some(function (c) { return c[0] === hit[1] && key_(c[1]) === key_(hit[2]) && key_(c[3]) === key_(v); });
      if (!have) Db.append('GrCat', [[hit[1], hit[2], '', v, '']]);
      hit[8] = v === hit[3] ? '' : 'edited: ' + v; hit[7] = 'approved';
    } else if (op === 'reject') hit[7] = 'rejected'; else throw new Error('Unknown action.');
    if (op !== 'dismiss') { hit[9] = who; hit[10] = now; }
    Db.replace('GrPending', rows); audit_('-', '-', '-', 'list value ' + op, hit[1] + ': ' + hit[3]);
    return api_grPolBoot();
  });
}


/* ---------- M1: showing results to parents (policy + approval) and the administration's follow-up report ----------
 * Policy  cfg.pubPolicy = {def: allowed | approval | forbidden, t: {teacherId: ...}}  - who may mark an assessment "shown to parents". Administrators, gr_manage and gr_approve_pub always may.
 * GrPubReq [Id, Exam, Class, Subject, Name, By, ByName, At, Status pending|approved|rejected|cancelled, Note, DecidedBy, DecidedAt]
 * A request is decided by an administrator or a user with gr_approve_pub, and only for the teachers / classes inside his own scope (gr_monScope_). */
function gr_pubPol_() { var p = gr_cfg_().pubPolicy || {}, d = ['allowed', 'approval', 'forbidden'].indexOf(p.def) >= 0 ? p.def : 'allowed'; return { def: d, t: (p.t && typeof p.t === 'object') ? p.t : {} }; }
function gr_pubPolOf_() {
  if (gr_mgr_() || Auth.can('gr_approve_pub')) return 'allowed';
  var P = gr_pubPol_(), rank = { allowed: 0, approval: 1, forbidden: 2 }, best = null;
  Object.keys(Auth.tids || {}).forEach(function (id) { var v = P.t[id]; if (rank[v] != null && (best == null || rank[v] > rank[best])) best = v; });
  return best || P.def;
}
/** the teachers (ids) and classes the caller may follow up; null = everybody (administrator, gr_manage) */
function gr_monScope_() {
  if (Auth.role === 'admin' || Auth.can('gr_manage')) return null;
  var t = {}, c = {}; Object.keys(Auth.hod || {}).forEach(function (x) { t[x] = 1; }); Object.keys(Auth.tids || {}).forEach(function (x) { t[x] = 1; });
  Object.keys(Auth.cls || {}).forEach(function (x) { if (!(Auth.ex && Auth.ex[x])) c[x] = 1; });
  return { t: t, c: c };
}
function gr_inScope_(sc, cls, tids) {
  if (!sc) return true; if (sc.c[cls]) return true;
  return (tids || []).some(function (x) { return !!sc.t[x]; });
}
/** teacher ids of a class + subject, from the active assignments */
function gr_teachersOf_() {
  var m = {}; Db.read('Assignments').forEach(function (r) { if (/^n/i.test(r[5])) return; var k = r[0] + '|' + r[1]; (m[k] = m[k] || []).push(r[2]); }); return m;
}
function gr_pubAsk_(ex, cls) {
  var rows = Db.read('GrPubReq'); if (rows.some(function (r) { return r[1] === ex[0] && r[2] === cls && r[8] === 'pending'; })) return false;
  var who = gr_who_(); Db.append('GrPubReq', [[gr_newKey_(rows.length), ex[0], cls, ex[4], ex[9] || '', who, who, gr_now_(), 'pending', '', '', '']]);
  audit_('-', '-', '-', 'request to show to parents', (ex[9] || '') + ' / ' + ex[4] + ' / ' + cls); return true;
}
function gr_pubClose_(key, cls, status) {
  var rows = Db.read('GrPubReq'), ch = false; rows.forEach(function (r) { if (r[1] === key && r[2] === cls && r[8] === 'pending') { r[8] = status; r[10] = gr_who_(); r[11] = gr_now_(); ch = true; } });
  if (ch) Db.replace('GrPubReq', rows);
}
function gr_pubOut_(r) { return { id: r[0], key: r[1], cls: r[2], subject: r[3], name: r[4], by: r[6], at: r[7], status: r[8], note: r[9], decidedBy: r[10], decidedAt: r[11] }; }
function gr_pubVisible_() {      // the requests the caller may see / decide
  var sc = Auth.role === 'admin' ? null : gr_monScope_(), TO = gr_teachersOf_();
  return Db.read('GrPubReq').filter(function (r) { return gr_inScope_(sc, r[2], TO[r[2] + '|' + r[3]]); });
}
function api_grPubBoot() {
  var rows = gr_pubVisible_().map(gr_pubOut_).sort(function (a, b) { return a.at < b.at ? 1 : -1; }).slice(0, 300), P = gr_pubPol_();
  return { policy: P, lateDays: Number(gr_cfg_().lateDays) || 3, teachers: Db.read('Teachers').map(function (r) { return [r[0], r[1], r[5]]; }), requests: rows, waiting: rows.filter(function (x) { return x.status === 'pending'; }).length, canPolicy: gr_mgr_() };
}
/** policy: {def, t, lateDays} */
function api_grPubPolSave(policy) {
  policy = policy || {}; var ok = { allowed: 1, approval: 1, forbidden: 1 }, T = {}; Db.read('Teachers').forEach(function (r) { T[r[0]] = 1; });
  var def = ok[policy.def] ? policy.def : 'allowed', t = {}, ld = Math.round(Number(policy.lateDays));
  if (!(ld >= 1 && ld <= 60)) ld = Number(gr_cfg_().lateDays) || 3;
  Object.keys(policy.t || {}).forEach(function (id) { if (T[id] && ok[policy.t[id]]) t[id] = policy.t[id]; });
  return Db.lock(function () { var o = gr_cfg_(); o.pubPolicy = { def: def, t: t }; o.lateDays = ld; setSetting_('grades', o); audit_('-', '-', '-', 'parent-visibility policy changed', def + ', ' + Object.keys(t).length + ' teachers, late after ' + ld + ' days'); return api_grPubBoot(); });
}
/** op: approve | reject */
function api_grPubDecide(id, op, note) {
  id = String(id); var who = gr_who_(), now = gr_now_();
  return Db.lock(function () {
    var rows = Db.read('GrPubReq'), hit = null; rows.forEach(function (r) { if (r[0] === id) hit = r; });
    if (!hit) throw new Error('Request not found.');
    var sc = Auth.role === 'admin' ? null : gr_monScope_(); if (!gr_inScope_(sc, hit[2], gr_teachersOf_()[hit[2] + '|' + hit[3]])) throw new Error('This request is outside your access.');
    if (hit[8] !== 'pending') throw new Error('This request was already decided.');
    if (op === 'approve') {
      var found = false, ex = Db.read('GrExams').map(function (r) { if (r[0] === hit[1]) { found = true; r = r.slice(); r[12] = 'Yes'; } return r; });
      if (!found) throw new Error('The assessment no longer exists.');
      Db.replace('GrExams', ex); hit[8] = 'approved';
    } else if (op === 'reject') hit[8] = 'rejected'; else throw new Error('Unknown action.');
    hit[9] = gr_clip_(note, 200); hit[10] = who; hit[11] = now; Db.replace('GrPubReq', rows);
    audit_('-', '-', '-', 'show to parents ' + op, (hit[4] || '') + ' / ' + hit[3] + ' / ' + hit[2]);
    return api_grPubBoot();
  });
}
function gr_dayNo_(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '')); return m ? Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) : null; }
/** the follow-up report: one row per class + subject + teacher with what has been created, entered and shown; the late list; the waiting requests (inside the caller's scope) */
function api_grMonitor(term) {
  var cfg = gr_cfgRT_(), yr = gr_year_(), sc = gr_monScope_(), late = Number(cfg.lateDays) || 3, today = gr_dayNo_(gr_today_()), TO = gr_teachersOf_();
  var TN = {}; Db.read('Teachers').forEach(function (r) { TN[r[0]] = r[1]; });
  var stuBy = {}; Db.read('GrStudents').forEach(function (r) { if (/^a/i.test(r[11] || 'Active')) (stuBy[r[3]] = stuBy[r[3]] || []).push(r); });
  var exs = Db.read('GrExams').filter(function (r) { return r[1] === yr && r[11] && (!term || r[2] === String(term)); }), ks = {}; exs.forEach(function (r) { ks[r[0]] = 1; });
  var M = {}, lastAt = {}; Db.read('GrMarks').forEach(function (r) { if (!ks[r[0]]) return; M[r[0] + '|' + r[1]] = r; if (r[5] && (!lastAt[r[0]] || r[5] > lastAt[r[0]])) lastAt[r[0]] = r[5]; });
  var pend = {}; Db.read('GrPubReq').forEach(function (r) { if (r[8] === 'pending') pend[r[1] + '|' + r[2]] = 1; });
  var rows = {}, lateList = [];
  Db.read('Assignments').forEach(function (a) {
    if (/^n/i.test(a[5])) return; var tids = TO[a[0] + '|' + a[1]] || [a[2]]; if (!gr_inScope_(sc, a[0], tids)) return;
    var k = a[0] + '|' + a[1] + '|' + a[2]; rows[k] = { cls: a[0], subject: a[1], tid: a[2], teacher: a[3] || TN[a[2]] || a[2], exams: 0, noDate: 0, due: 0, complete: 0, late: 0, missing: 0, pub: 0, pubAsked: 0, last: '' };
  });
  exs.forEach(function (ex) {
    var tids = TO[ex[11] + '|' + ex[4]] || []; if (!gr_inScope_(sc, ex[11], tids)) return;
    var mine = Object.keys(rows).filter(function (k) { var r = rows[k]; return r.cls === ex[11] && r.subject === ex[4]; });
    if (!mine.length) { var k0 = ex[11] + '|' + ex[4] + '|'; rows[k0] = { cls: ex[11], subject: ex[4], tid: '', teacher: '–', exams: 0, noDate: 0, due: 0, complete: 0, late: 0, missing: 0, pub: 0, pubAsked: 0, last: '' }; mine = [k0]; }
    var tot = 0, got = 0; (stuBy[ex[11]] || []).forEach(function (s) { if (!gr_takes_(s, ex[4], cfg, ex[2])) return; var m = M[ex[0] + '|' + s[0]]; if (m && m[3] === 'NA') return; tot++; if (m && (m[3] === 'AB' || m[2] !== '')) got++; });
    var miss = tot - got, dn = gr_dayNo_(ex[6]), over = dn == null ? null : today - dn, pub = /^y/i.test(ex[12]);
    mine.forEach(function (k) {
      var r = rows[k]; r.exams++; if (!ex[6]) r.noDate++; if (pub) r.pub++; if (pend[ex[0] + '|' + ex[11]]) r.pubAsked++;
      if (lastAt[ex[0]] && lastAt[ex[0]] > r.last) r.last = lastAt[ex[0]];
      if (over != null && over >= 0) { r.due++; if (miss <= 0) r.complete++; else { r.missing += miss; if (over >= late) r.late++; } }
    });
    if (over != null && over >= late && miss > 0 && tot > 0) lateList.push({ key: ex[0], cls: ex[11], subject: ex[4], teacher: mine.map(function (k) { return rows[k].teacher; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).join(', '), name: ex[9] || (ex[2] + ' exam'), type: ex[10] || '', term: ex[2], date: ex[6], daysLate: over, missing: miss, total: tot });
  });
  var list = Object.keys(rows).map(function (k) { return rows[k]; }).sort(function (a, b) { return a.teacher < b.teacher ? -1 : a.teacher > b.teacher ? 1 : a.cls < b.cls ? -1 : a.cls > b.cls ? 1 : a.subject < b.subject ? -1 : 1; });
  lateList.sort(function (a, b) { return b.daysLate - a.daysLate; });
  var teachers = {}; list.forEach(function (r) { var t = teachers[r.teacher] = teachers[r.teacher] || { teacher: r.teacher, tid: r.tid, classes: 0, exams: 0, noDate: 0, due: 0, complete: 0, late: 0, missing: 0, pub: 0, pubAsked: 0, last: '' }; t.classes++; ['exams', 'noDate', 'due', 'complete', 'late', 'missing', 'pub', 'pubAsked'].forEach(function (f) { t[f] += r[f]; }); if (r.last > t.last) t.last = r.last; });
  return { year: yr, term: term || '', lateDays: late, today: gr_today_(), rows: list, teachers: Object.keys(teachers).map(function (k) { return teachers[k]; }), late: lateList.slice(0, 500), waiting: gr_canAppr_() ? gr_pubVisible_().filter(function (r) { return r[8] === 'pending'; }).length : 0, scoped: !!sc };
}


/* ---------- the term's exams for every class at once (administrator) ----------
 * rows: [{scope, subject, date, max, name?}]   scope = a class ("G4-A"), a grade ("G4") or a range of grades ("G4-G9")
 * p: {name, type, term}   apply=false only checks.   A class gets the assessment only when the subject is assigned to it in Assignments (so it has a teacher to enter the marks);
 * one that already exists (same name, subject, term, class) is skipped, so running it twice is harmless. */
function gr_subjKey_(s) { return key_(String(s || '').replace(/\s*\([^)]*\)\s*/g, ' ')).replace(/\s+/g, ' ').trim(); }
function gr_subjFind_(name, subs) {
  var k0 = key_(name), k = gr_subjKey_(name), hit = null, cand = [];
  subs.forEach(function (s) { if (key_(s) === k0) hit = s; });
  if (hit) return hit;
  subs.forEach(function (s) { if (gr_subjKey_(s) === k) cand.push(s); });
  if (cand.length === 1) return cand[0];
  return null;
}
function gr_scopeClasses_(scope, classes) {
  var sc = String(scope || '').trim(), out = [], n = gr_normCls_(sc); if (!sc) return out;
  classes.forEach(function (c) { if (gr_normCls_(c) === n) out.push(c); });
  if (out.length) return out;
  var m = /^([A-Za-z]+\d*)\s*[-–to]+\s*([A-Za-z]+\d*)$/i.exec(sc), a, b, i, j, set = {};
  if (m) { a = GR_ORDER.indexOf(m[1].toUpperCase()); b = GR_ORDER.indexOf(m[2].toUpperCase()); if (a >= 0 && b >= a) for (i = a; i <= b; i++) set[GR_ORDER[i]] = 1; }
  else { j = GR_ORDER.indexOf(sc.replace(/[\s_-]+/g, '').toUpperCase()); if (j >= 0) set[GR_ORDER[j]] = 1; }
  classes.forEach(function (c) { if (set[gr_grade_(c)]) out.push(c); });
  return out;
}
/** a schedule name stands for one subject, or for every subject of a group: "MFL" = MFL/Fre + MFL/Ger, "Religion" = Religion/Islamic + Religion/Christian; "History" = World History. map: {key_(name): [subject, ...]} typed by the administrator wins */
function gr_subjAll_(name, subs, map) {
  var nm = gr_clip_(name, 60), k = key_(nm), out = [];
  if (map && map[k]) { map[k].forEach(function (x) { var h = gr_subjFind_(x, subs); if (h && out.indexOf(h) < 0) out.push(h); }); if (out.length) return out; }
  var kk = gr_subjKey_(nm);
  subs.forEach(function (s) { s = String(s); if (s.indexOf('/') > 0 && key_(s.split('/')[0].replace(/\s*\([^)]*\)\s*/g, ' ')).replace(/\s+/g, ' ').trim() === kk) out.push(s); });
  if (out.length) return out;
  var h = gr_subjFind_(nm, subs); if (h) return [h];
  var c = []; subs.forEach(function (s) { if ((' ' + key_(s) + ' ').indexOf(' ' + k + ' ') >= 0) c.push(s); });
  return c.length === 1 ? c : [];
}
/** p: {name, type, term, map: {scheduleName: "Subject1, Subject2"}, noTeacher: 'create' = also make it where no teacher is assigned (the administrator enters the marks)} */
function api_grBulkNew(rows, p, apply) {
  p = p || {}; var cfg = gr_cfg_(), name = gr_clip_(p.name, 60), type = String(p.type || ''), term = String(p.term || '');
  if (!name) throw new Error('Give the assessment a name.'); if (cfg.types.indexOf(type) < 0) throw new Error('Choose the type of assessment.'); if (cfg.terms.indexOf(term) < 0) throw new Error('Choose the term.');
  rows = rows || []; if (rows.length > 600) throw new Error('At most 600 rows at a time.');
  var subs = Db.read('Subjects').map(function (r) { return r[0]; }), cset = {}, map = {};
  Object.keys(p.map || {}).forEach(function (k) { map[key_(k)] = String(p.map[k] || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean); });
  Db.read('Classes').forEach(function (r) { cset[r[0]] = 1; }); Db.read('GrStudents').forEach(function (r) { if (r[3] && /^a/i.test(r[11] || 'Active')) cset[r[3]] = 1; });
  var classes = Object.keys(cset), asg = {}, yr = gr_year_(), have = {}, anyway = p.noTeacher === 'create';
  Db.read('Assignments').forEach(function (r) { if (!/^n/i.test(r[5])) asg[r[0] + '|' + r[1]] = 1; });
  Db.read('GrExams').forEach(function (r) { if (r[1] === yr && r[11]) have[r[11] + '|' + r[4] + '|' + r[2] + '|' + key_(r[9])] = 1; });
  var plan = [], skipped = [], bad = [], made = [], seen = {};
  rows.forEach(function (o, i) {
    o = o || {}; var sl = gr_subjAll_(o.subject, subs, map), cl = gr_scopeClasses_(o.scope, classes), date = '', mx, rn = gr_clip_(o.name, 60) || name;
    if (!sl.length) { bad.push({ row: i + 1, why: 'Unknown subject: ' + gr_clip_(o.subject, 40) }); return; }
    if (!cl.length) { bad.push({ row: i + 1, why: 'Unknown class or grade: ' + gr_clip_(o.scope, 20) }); return; }
    try { date = gr_isoDate_(o.date); } catch (e) { bad.push({ row: i + 1, why: e.message }); return; }
    mx = o.max == null || String(o.max).trim() === '' ? cfg.defMax : gr_num_(o.max); if (mx == null || mx <= 0 || mx > 1000) { bad.push({ row: i + 1, why: 'Maximum mark must be a number above 0.' }); return; }
    sl.forEach(function (subj) { cl.forEach(function (c) {
      var k = c + '|' + subj + '|' + term + '|' + key_(rn), nt = !asg[c + '|' + subj];
      if (nt && !anyway) { skipped.push({ cls: c, subject: subj, why: 'no teacher assigned', noTeacher: true }); return; }
      if (have[k] || seen[k]) { skipped.push({ cls: c, subject: subj, why: 'already exists' }); return; } seen[k] = 1;
      plan.push({ cls: c, subject: subj, date: date, max: mx, name: rn, noTeacher: nt });
    }); });
  });
  var res = { add: plan.length, noTeacherN: plan.filter(function (x) { return x.noTeacher; }).length, plan: plan.slice(0, 500), skipped: skipped.slice(0, 500), skippedN: skipped.length, bad: bad.slice(0, 100), badN: bad.length };
  if (!apply) return res;
  if (bad.length) throw new Error('Fix the rows with a problem first (' + bad.length + ').');
  return Db.lock(function () {
    var exams = Db.read('GrExams'), out = [];
    plan.forEach(function (x, i) { out.push(gr_makeEx_({ name: x.name, type: type, term: term, max: x.max, date: x.date }, x.cls, x.subject, i, cfg)); });
    Db.replace('GrExams', exams.map(gr_pad_).concat(out.map(gr_pad_))); audit_('-', '-', '-', 'term exams created in bulk', out.length + ' assessments: ' + name + ' / ' + term);
    var TN = {}, TO = gr_teachersOf_(), by = {}; Db.read('Teachers').forEach(function (r) { TN[r[0]] = r[1]; });
    out.forEach(function (ex) { var ts = TO[ex[11] + '|' + ex[4]] || ['']; ts.forEach(function (t) { var k = t || '-'; var b = by[k] = by[k] || { tid: t, teacher: t ? (TN[t] || t) : '(no teacher)', n: 0, classes: {} }; b.n++; b.classes[ex[11]] = 1; }); });
    var summary = Object.keys(by).map(function (k) { var b = by[k]; return { tid: b.tid, teacher: b.teacher, n: b.n, classes: Object.keys(b.classes).sort() }; }).sort(function (a, b) { return a.teacher < b.teacher ? -1 : 1; });
    setSetting_('grLastBatch', { at: gr_now_(), by: gr_who_(), name: name, term: term, keys: out.map(function (r) { return r[0]; }) });
    res.done = true; res.created = out.length; res.plan = []; res.summary = summary; return res;
  });
}
/** the last bulk creation can be taken back: its assessments are deleted unless marks were already entered on them */
function gr_lastBatch_() { var b = getSettings_().grLastBatch; return b && b.keys && b.keys.length ? { at: b.at, by: b.by, name: b.name, term: b.term, n: b.keys.length } : null; }
function api_grBulkUndo() {
  return Db.lock(function () {
    var b = getSettings_().grLastBatch; if (!b || !b.keys || !b.keys.length) throw new Error('There is nothing to undo.');
    var ks = {}; b.keys.forEach(function (k) { ks[k] = 1; });
    var used = {}; Db.read('GrMarks').forEach(function (r) { if (ks[r[0]]) used[r[0]] = 1; }); Db.read('GrDetail').forEach(function (r) { if (ks[r[0]]) used[r[0]] = 1; });
    var keep = Db.read('GrExams').filter(function (r) { return !ks[r[0]] || used[r[0]]; }), removed = Db.read('GrExams').length - keep.length;
    Db.replace('GrExams', keep); Db.replace('GrQuestions', Db.read('GrQuestions').filter(function (r) { return !ks[r[0]] || used[r[0]]; }));
    Db.replace('GrPubReq', Db.read('GrPubReq').filter(function (r) { return !ks[r[1]] || used[r[1]]; }));
    setSetting_('grLastBatch', null); audit_('-', '-', '-', 'bulk creation undone', removed + ' assessments removed, ' + Object.keys(used).length + ' kept (marks entered)');
    return { removed: removed, kept: Object.keys(used).length, batch: null };
  });
}

/* ---------- remove assessments created in bulk (administrator): grouped by name + term + type; the ones that already have marks are shown first and need force ---------- */
function gr_bgKey_(r) { return [r[9] || '', r[2] || '', r[10] || ''].join('|'); }
function api_grBulkGroups() {
  var yr = gr_year_(), used = {}, g = {}, order = [];
  Db.read('GrMarks').forEach(function (r) { if (r[0]) used[r[0]] = 1; }); Db.read('GrDetail').forEach(function (r) { if (r[0]) used[r[0]] = 1; });
  Db.read('GrExams').forEach(function (r) {
    if (r[1] !== yr || !r[11]) return; var k = gr_bgKey_(r), x = g[k];
    if (!x) { x = g[k] = { key: k, name: r[9] || '', term: r[2], type: r[10] || '', n: 0, withMarks: 0, classes: {} }; order.push(k); }
    x.n++; if (used[r[0]]) x.withMarks++; x.classes[r[11]] = 1;
  });
  return { year: yr, groups: order.map(function (k) { var x = g[k]; x.classes = Object.keys(x.classes).length; return x; }).sort(function (a, b) { return a.name < b.name ? -1 : 1; }) };
}
/** keys: [group keys]; force=false deletes only assessments without marks; force=true deletes everything of those groups, marks included (administrator, logged) */
function api_grBulkDel(keys, force) {
  var want = {}; (keys || []).forEach(function (k) { want[String(k)] = 1; }); if (!Object.keys(want).length) throw new Error('Choose what to remove.');
  return Db.lock(function () {
    var yr = gr_year_(), used = {}; Db.read('GrMarks').forEach(function (r) { if (r[0]) used[r[0]] = 1; }); Db.read('GrDetail').forEach(function (r) { if (r[0]) used[r[0]] = 1; });
    var gone = {}, kept = 0, withMarks = 0;
    Db.read('GrExams').forEach(function (r) {
      if (r[1] !== yr || !r[11] || !want[gr_bgKey_(r)]) return;
      if (used[r[0]]) { withMarks++; if (!force) { kept++; return; } }
      gone[r[0]] = 1;
    });
    var n = Object.keys(gone).length;
    if (n) {
      Db.replace('GrExams', Db.read('GrExams').filter(function (r) { return !gone[r[0]]; }));
      Db.replace('GrQuestions', Db.read('GrQuestions').filter(function (r) { return !gone[r[0]]; }));
      Db.replace('GrDetail', Db.read('GrDetail').filter(function (r) { return !gone[r[0]]; }));
      Db.replace('GrMarks', Db.read('GrMarks').filter(function (r) { return !gone[r[0]]; }));
      Db.replace('GrPubReq', Db.read('GrPubReq').filter(function (r) { return !gone[r[1]]; }));
    }
    audit_('-', '-', '-', 'bulk assessments removed', n + ' removed' + (force ? ' (marks included: ' + withMarks + ')' : ', ' + kept + ' kept (marks entered)'));
    return { removed: n, kept: kept, withMarks: withMarks, groups: api_grBulkGroups().groups };
  });
}

/* ---------- what a teacher still has to enter (shown on his Assessments page): his assessments with missing marks, due first ---------- */
function gr_todo_() {
  var P = gr_pairs_(); if (!Object.keys(P).length) return [];
  var yr = gr_year_(), cfg = gr_cfgRT_(), today = gr_dayNo_(gr_today_()), stuBy = {}, M = {};
  Db.read('GrStudents').forEach(function (r) { if (/^a/i.test(r[11] || 'Active')) (stuBy[r[3]] = stuBy[r[3]] || []).push(r); });
  var exs = Db.read('GrExams').filter(function (r) { return r[1] === yr && r[11] && P[r[11] + '|' + r[4]] && !/^y/i.test(r[7]); }), ks = {}; exs.forEach(function (r) { ks[r[0]] = 1; });
  Db.read('GrMarks').forEach(function (r) { if (ks[r[0]]) M[r[0] + '|' + r[1]] = r; });
  var out = [];
  exs.forEach(function (ex) {
    var tot = 0, got = 0; (stuBy[ex[11]] || []).forEach(function (s) { if (!gr_takes_(s, ex[4], cfg, ex[2])) return; var m = M[ex[0] + '|' + s[0]]; if (m && m[3] === 'NA') return; tot++; if (m && (m[3] === 'AB' || m[2] !== '')) got++; });
    if (!tot || got >= tot) return;
    var dn = gr_dayNo_(ex[6]), st = dn == null ? 'nodate' : dn <= today ? 'due' : 'soon';
    out.push({ key: ex[0], cls: ex[11], subject: ex[4], name: ex[9] || (ex[2] + ' exam'), term: ex[2], date: ex[6], state: st, missing: tot - got, total: tot });
  });
  var rank = { due: 0, soon: 1, nodate: 2 };
  out.sort(function (a, b) { return rank[a.state] - rank[b.state] || ((a.date || '9') < (b.date || '9') ? -1 : (a.date || '9') > (b.date || '9') ? 1 : 0); });
  return out.slice(0, 80);
}

/* ---------- groups inside one class (administrator): French / German and Islamic / Christian religion are subjects of their own, taken by the students whose 2nd language / religion matches, each with its own teacher ---------- */
var GR_GROUPS = [['MFL/Fre', 'lang', ['French']], ['MFL/Ger', 'lang', ['German']], ['Religion/Islamic', 'rel', ['Muslim']], ['Religion/Christian', 'rel', ['Christian']]];
function api_grGroupsSetup(apply) {
  var subs = {}, rules = Db.read('GrSubjKind'), cfg = gr_cfg_(), stages = GR_STAGES.filter(function (x) { return x[0] !== 'KG'; }), plan = [];
  Db.read('Subjects').forEach(function (r) { subs[key_(r[0])] = r[0]; });
  var stu = Db.read('GrStudents').filter(function (r) { return /^a/i.test(r[11] || 'Active'); });
  GR_GROUPS.forEach(function (g) {
    var nm = subs[key_(g[0])] || g[0], idx = g[1] === 'rel' ? 6 : 5, vals = g[2].map(gr_k_);
    var st = stages.filter(function (x) { return !rules.some(function (r) { return r[0] === nm && r[1] === 'stage' && r[2] === x[0]; }); }).map(function (x) { return x[0]; });
    plan.push({ subject: nm, newSubject: !subs[key_(g[0])], stageRules: st, elect: !(cfg.elect || []).some(function (r) { return r.subject === nm; }), field: g[1], values: g[2], students: stu.filter(function (s) { return vals.indexOf(gr_k_(s[idx])) >= 0; }).length });
  });
  var res = { plan: plan, withoutValue: { lang: stu.filter(function (s) { return !GR_GROUPS.some(function (g) { return g[1] === 'lang' && g[2].map(gr_k_).indexOf(gr_k_(s[5])) >= 0; }); }).length, rel: stu.filter(function (s) { return !GR_GROUPS.some(function (g) { return g[1] === 'rel' && g[2].map(gr_k_).indexOf(gr_k_(s[6])) >= 0; }); }).length } };
  if (!apply) return res;
  return Db.lock(function () {
    var who = gr_who_(), now = gr_now_(), newS = [], newK = [], el = (cfg.elect || []).slice();
    plan.forEach(function (x) {
      if (x.newSubject) newS.push([x.subject, '', '', '', '', '', '', '']);
      x.stageRules.forEach(function (st) { newK.push([x.subject, 'stage', st, 'elective', who, now]); });
      if (x.elect) el.push({ subject: x.subject, field: x.field, values: x.values });
    });
    if (newS.length) Db.append('Subjects', newS); if (newK.length) Db.append('GrSubjKind', newK);
    var o = gr_cfg_(); o.elect = el; setSetting_('grades', o);
    audit_('-', '-', '-', 'subject groups prepared', newS.length + ' subjects, ' + newK.length + ' rules');
    res.done = true; res.added = { subjects: newS.length, rules: newK.length }; return res;
  });
}

/* ---------- a copy of everything the grades module holds (and the timetable tables it reads), for the administrator to save as Excel ---------- */
var GR_BK = ['GrStudents', 'GrExams', 'GrMarks', 'GrQuestions', 'GrDetail', 'GrCat', 'GrHistory', 'GrSubjKind', 'GrEnrol', 'GrExempt', 'GrPending', 'GrPubReq', 'Assignments', 'Teachers', 'Subjects', 'Classes'];
function api_grBackup() {
  var out = [], n = 0;
  GR_BK.forEach(function (nm) { var rows = Db.read(nm), head = (typeof SHEETS !== 'undefined' && SHEETS[nm]) ? SHEETS[nm].slice() : []; if (rows.length > 60000) throw new Error('Too many rows in ' + nm + '.'); n += rows.length; out.push({ name: nm, head: head, rows: rows }); });
  out.push({ name: 'Settings', head: ['Key', 'Value'], rows: [['year', gr_year_()], ['grades', JSON.stringify(gr_cfg_())]] });
  audit_('-', '-', '-', 'grades backup downloaded', n + ' rows');
  return { at: gr_now_(), tables: out };
}

/* ---------- teaching groups (administrator): ONE subject (Religion, MFL...) stays one exam; each teacher of a class sees and marks only the students of his group ---------- */
function gr_teachOut_() { return Db.read('GrTeach').map(function (r) { return { cls: r[0], subject: r[1], tid: r[2], field: r[3], values: String(r[4] || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean) }; }); }
function api_grTeachBoot() {
  var rows = gr_teachOut_(), stu = Db.read('GrStudents').filter(function (r) { return /^a/i.test(r[11] || 'Active'); }), vals = { rel: {}, lang: {} }, orphans = {}, seen = {};
  stu.forEach(function (s) { if (s[6]) vals.rel[s[6]] = (vals.rel[s[6]] || 0) + 1; if (s[5]) vals.lang[s[5]] = (vals.lang[s[5]] || 0) + 1; });
  var F = {}; rows.forEach(function (r) { var k = r.cls + '|' + r.subject; (F[k] = F[k] || []).push({ field: r.field, vals: r.values.map(gr_k_) }); });
  stu.forEach(function (s) { Object.keys(F).forEach(function (k) { var p = k.split('|'); if (p[0] !== s[3]) return; if (!gr_inGroup_(s, p[1], F)) (orphans[k] = orphans[k] || []).push(s[1] + (s[6] || s[5] ? ' (' + [s[6], s[5]].filter(Boolean).join(' / ') + ')' : '')); }); });
  return { rows: rows, values: { rel: Object.keys(vals.rel).map(function (k) { return [k, vals.rel[k]]; }), lang: Object.keys(vals.lang).map(function (k) { return [k, vals.lang[k]]; }) },
    classes: Db.read('Classes').map(function (r) { return r[0]; }), subjects: Db.read('Subjects').map(function (r) { return r[0]; }), teachers: Db.read('Teachers').map(function (r) { return [r[0], r[1], r[5]]; }),
    orphans: Object.keys(orphans).sort().map(function (k) { return { key: k, n: orphans[k].length, names: orphans[k].slice(0, 12) }; }) };
}
/** rows: [{scope: class | grade | range, subject, tid, field: rel|lang, values: [..]}] - replaces the whole table; every (class, subject, teacher) also gets an assignment so the teacher can open it */
function api_grTeachSave(rows) {
  rows = rows || []; if (rows.length > 400) throw new Error('At most 400 rows.');
  var subs = {}, T = {}, cl = []; Db.read('Subjects').forEach(function (r) { subs[r[0]] = 1; }); Db.read('Teachers').forEach(function (r) { T[r[0]] = r[1]; }); Db.read('Classes').forEach(function (r) { cl.push(r[0]); });
  var out = [], seen = {};
  rows.forEach(function (o, i) {
    o = o || {}; var sub = String(o.subject || ''), tid = String(o.tid || ''), f = o.field === 'lang' ? 'lang' : 'rel', vs = (o.values || []).map(function (x) { return gr_clip_(x, 40); }).filter(Boolean).slice(0, 10);
    if (!subs[sub]) throw new Error('Row ' + (i + 1) + ': unknown subject.'); if (!T[tid]) throw new Error('Row ' + (i + 1) + ': choose a teacher.'); if (!vs.length) throw new Error('Row ' + (i + 1) + ': choose the group.');
    var cs = o.cls ? [String(o.cls)] : gr_scopeClasses_(o.scope, cl); if (!cs.length) throw new Error('Row ' + (i + 1) + ': unknown class or grade.');
    cs.forEach(function (c) { if (cl.indexOf(c) < 0) throw new Error('Row ' + (i + 1) + ': unknown class.'); var k = c + '|' + sub + '|' + tid; if (seen[k]) throw new Error('Row ' + (i + 1) + ': the same teacher twice for ' + c + ' / ' + sub + '.'); seen[k] = 1; out.push([c, sub, tid, f, vs.join(',')]); });
  });
  return Db.lock(function () {
    Db.replace('GrTeach', out);
    var A = Db.read('Assignments'), have = {}, add = []; A.forEach(function (r) { have[r[0] + '|' + r[1] + '|' + r[2]] = 1; });
    out.forEach(function (r) { var k = r[0] + '|' + r[1] + '|' + r[2]; if (!have[k]) { have[k] = 1; add.push([r[0], r[1], r[2], T[r[2]], 'Yes', 'Yes', '']); } });
    if (add.length) Db.append('Assignments', add);
    audit_('-', '-', '-', 'teaching groups saved', out.length + ' rows, ' + add.length + ' assignments added');
    var b = api_grTeachBoot(); b.assignAdded = add.length; return b;
  });
}

/** Phase 0 migration (administrator only, safe to run twice): COPIES the old year name and the old attendance term dates into settings.academic. Nothing old is changed or deleted. */
function api_acadMigrate() {
  return guard_(function () {
    if (Auth.role !== 'admin') throw new Error('You do not have permission to do this.');
    var st = getSettings_(), a = JSON.parse(JSON.stringify(st.academic || {})), rep = { name: false, terms: 0, noDates: [] };
    if (!a.name && st.year) { a.name = String(st.year); rep.name = true; }
    if (!Array.isArray(a.terms) || !a.terms.length) {
      var codes = ((st.grades || {}).terms || GR_DEF.terms).filter(function (t) { return /^T[1-4]$/.test(t); }), at = (((st.gradingX || {}).att || {}).terms) || {};
      a.terms = codes.map(function (c) { var d = at[c] || {}; return { code: c, name: c, s: d.from || '', e: d.to || '', sem: 0 }; });
      a.terms.forEach(function (t) { rep.terms++; if (!t.s) rep.noDates.push(t.code); });
    }
    var clean = cleanAcademic_(a);
    Db.lock(function () { setSetting_('academic', clean); audit_('', '', '', 'Settings', 'academic terms copied (phase 0)'); });
    return { report: rep, academic: clean };
  });
}
