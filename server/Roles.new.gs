/** Roles.gs - personal links, roles, scope filtering. All permission decisions are made here, on the server. */

// functions a coordinator with "Edit = Yes" may call (each one is also checked against the coordinator's classes)
var EDIT_FN = { api_saveCell: 1, api_moveEntry: 1, api_swap: 1, api_assign: 1, api_unassign: 1, api_restoreCells: 1, api_moveCheck: 1, api_applyMoves: 1 };

/* ---------- per-user permissions ----------
 * Every feature has a default per role; the administrator can allow or block any feature for one person (Users & links > Permissions).
 * Users.Perms holds only the changes: {"print":false,"ct":true}. Admin links always have everything. Checked on the server (Auth.can) and used to hide screens in the browser. */
var PERM_DEF = {
  edit:       {},                                                   // default: the "Can edit" column of the person (see permsOf_)
  master:     { coordinator: 1, viewer: 1 },
  conflicts:  {},
  print:      { coordinator: 1, hod: 1, teacher: 1, viewer: 1 },
  export:     { coordinator: 1, hod: 1, teacher: 1, viewer: 1 },
  notif:      { coordinator: 1, hod: 1, teacher: 1, viewer: 1 },
  abs_report: { coordinator: 1, hod: 1, teacher: 1 },
  abs_dept:   { hod: 1 },                                                 // head of department: report an absence for his teachers   (on by itself for a head, see permsOf_)
  abs_prelim: { hod: 1 },                                                 // head of department: preliminary approval of the absences of his teachers
  abs_propose:{ hod: 1 },                                                 // head of department: choose substitutes for his teachers before the final approval
  abs_behalf: {},                                                   // report an absence for other teachers (those inside the person's scope)                       // a viewer linked to a teacher may report too (see permsOf_)
  abs_decide: { coordinator: 1 },
  abs_assign: { coordinator: 1 },
  abs_print:  { coordinator: 1 },
  ct:         {},                                                         // Exams & invigilation: open the area and see it
  ct_edit:    {},                                                         // exam timetables, sittings, periods, Excel import  (default: follows ct)
  ct_inv:     {},                                                         // invigilation rules, generate, replace, lock          (default: follows ct)
  lp:         { teacher: 1, coordinator: 1, hod: 1 },                    // Lesson record ("My lessons"): plan, attendance, homework, behaviour. Same default as the old fixed role list; the administrator can change it per role or person
  gr:         { teacher: 1, coordinator: 1, hod: 1 },                    // Grades: open the tab, enter marks of own class+subject (Assignments)
  gr_view:    {},                                                         // Grades: see EVERY class (analysis, parent reports). A head of department / coordinator sees his own scope without it (read only); grant it to a deputy etc. in Permissions
  gr_manage:  {},                                                         // Grades: students, setup, exams, year move
  gr_kinds:   {},                                                         // Subjects: compulsory / elective rules per stage, grade or class
  gr_enrol:   {},                                                         // Subjects: who takes an elective subject, and exemptions
  gr_monitor: { coordinator: 1, hod: 1 },                                // Grades: the follow-up report (HOD: his department's teachers; coordinator: his classes; administrator: all)
  gr_approve_pub: { hod: 1 },                                                     // Grades: decide requests to show results to parents (inside his own scope)
  cal_approve: {},                                                        // Calendar: decide teachers' requests to publish their own events to a class / grade (inside his own scope; the whole school is the administrator's)
  msg_use:    {},                                                         // Messages: use them (staff; the administrator can instead open them to every staff member in the messages policy)
  msg_any:    {},                                                         // Messages: write to the parents / students of ANY class (without it: only the classes he teaches / covers)
  msg_parents:{},                                                         // Messages: write to the parents / students of his own classes
  msg_audit_all:   {},                                                    // Messages: read any conversation (read only, a written reason is logged). Never a default, not even for the administrator
  msg_audit_dept:  {},                                                    // Messages: read conversations of the teachers of his department
  msg_audit_scope: {},                                                    // Messages: read conversations of the parents / students / teachers of his own classes
  ct_export:  {}                                                          // print / Excel of the exam sheets                    (default: follows ct)
};
var CT_SUB = ['ct_edit', 'ct_inv', 'ct_export'];
var PERM_ROLES = ['coordinator', 'hod', 'teacher', 'viewer'];
/** Role defaults: the built-in table above, changed by the administrator in Users & links > Roles (setting "rolePerms": {role:{key:true|false}}). */
function roleDef_(role) {
  var o = {}, k, rp = {}; try { rp = (getSettings_().rolePerms || {})[role] || {}; } catch (e) { rp = {}; }
  for (k in PERM_DEF) o[k] = role === 'admin' ? true : (rp[k] === true || rp[k] === false ? rp[k] : !!PERM_DEF[k][role]);
  if (role !== 'admin') CT_SUB.forEach(function (x) { if (!(rp[x] === true || rp[x] === false)) o[x] = !!o.ct; });     // nobody loses what the old single option gave
  return o;
}
function permsOf_(role, u, tids) {
  var o = roleDef_(role), k, ov = {};
  if (u && u[9]) { try { ov = JSON.parse(u[9]) || {}; } catch (e) { ov = {}; } }
  if (role === 'admin') return o;
  if (ov.abs_cover === true || ov.abs_cover === false) { if (ov.abs_assign == null) ov.abs_assign = ov.abs_cover; if (ov.abs_print == null) ov.abs_print = ov.abs_cover; }    // the old single option
  var rp = {}; try { rp = (getSettings_().rolePerms || {})[role] || {}; } catch (e) { rp = {}; }
  if (rp.edit !== true && rp.edit !== false) o.edit = !!u && /^y/i.test(u[5]);                    // edit: the "Can edit" column unless the role says otherwise
  if (role !== 'hod' && Object.keys(hodSet_(u)).length) ['abs_dept', 'abs_prelim', 'abs_propose'].forEach(function (x) { o[x] = true; });   // a head of department has these by himself
  var ctWas = o.ct;
  for (k in PERM_DEF) if (ov[k] === true || ov[k] === false) o[k] = ov[k];
  if (o.ct !== ctWas) CT_SUB.forEach(function (x) { if (!(ov[x] === true || ov[x] === false)) o[x] = o.ct; });    // a person allowed / blocked on 'ct' takes the sub-options with it, unless he has his own
  CT_SUB.forEach(function (x) { if (!o.ct) o[x] = false; });                                                    // no access to the area = none of its parts
  if (role === 'viewer' && tids && Object.keys(tids).length && ov.abs_report !== false && !(rp.abs_report === false)) o.abs_report = true;
  return o;
}
/* ---------- head of department ----------
 * Users.Heads = {"d":["Math"],"t":["TU9"]}: the departments he heads (every teacher whose Department column matches belongs to him, automatically)
 * plus teachers added one by one (e.g. seconded from another department). Auth.hod = {teacherId:1}. */
function headsOf_(u) { var o = { d: [], t: [] }; try { var v = JSON.parse((u && u[10]) || '{}') || {}; o.d = (v.d || []).map(String); o.t = (v.t || []).map(String); } catch (e) { } return o; }
function hodSet_(u) {
  var h = headsOf_(u), out = {}, dk = {}; if (!h.d.length && !h.t.length) return out;
  h.d.forEach(function (x) { if (key_(x)) dk[key_(x)] = 1; });
  Db.read('Teachers').forEach(function (r) { var d = key_(String(r[5] || '')); if (d && dk[d]) out[r[0]] = 1; if (h.t.indexOf(String(r[0])) >= 0) out[r[0]] = 1; });
  return out;
}
function headsClean_(raw) {
  var v = {}; try { v = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {}); } catch (e) { v = {}; }
  var T = {}, D = {}; Db.read('Teachers').forEach(function (r) { T[r[0]] = 1; if (String(r[5] || '').trim()) D[key_(r[5])] = String(r[5]).trim(); });
  var d = [], t = []; (v.d || []).forEach(function (x) { var k = key_(x); if (D[k] && d.indexOf(D[k]) < 0) d.push(D[k]); }); (v.t || []).forEach(function (x) { x = String(x); if (T[x] && t.indexOf(x) < 0) t.push(x); });
  return d.length || t.length ? JSON.stringify({ d: d, t: t }) : '';
}
function permsClean_(raw) {
  var v = {}; try { v = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {}); } catch (e) { v = {}; }
  if ((v.abs_cover === true || v.abs_cover === false)) { if (v.abs_assign == null) v.abs_assign = v.abs_cover; if (v.abs_print == null) v.abs_print = v.abs_cover; }
  var o = {}, any = false; for (var k in PERM_DEF) if (k !== 'edit' && (v[k] === true || v[k] === false)) { o[k] = v[k]; any = true; }
  return any ? JSON.stringify(o) : '';
}
/** Functions of Custom Timetables (exams): allowed for a non-admin who has the "ct" permission. Settings (api_saveSettingsX) stay admin only. */
var CT_FN = { api_ctBoot: 'ct', api_ivBoot: 'ct', api_ctSavePeriods: 'ct_edit', api_ctSaveTimetable: 'ct_edit', api_ctDelete: 'ct_edit', api_ctImportCheck: 'ct_edit', api_ctImport: 'ct_edit', api_ctSaveSessions: 'ct_edit',
  api_ivSaveRules: 'ct_inv', api_ivGenerate: 'ct_inv', api_ivSet: 'ct_inv', api_ivReplace: 'ct_inv', api_ivLock: 'ct_inv',
  api_ctBackups: 'admin', api_ctBackupNow: 'admin', api_ctExport: 'admin', api_ctRestore: 'admin' };      // 'admin' = administrators only (backup and restore)

/** The functions the browser may call. Looked up by name when needed, so a server file that was not added yet (e.g. Rollover.gs or Grades.gs)
 *  only makes ITS OWN functions unavailable instead of breaking every call. */
var API_NAMES_ = 'api_boot,api_saveCell,api_moveEntry,api_swap,api_assign,api_saveTable,api_saveGeneral,api_renameSubject,api_approveShared,api_ignore,api_splitMfl,api_import,api_log,api_backup,api_users,api_saveUsers,api_usrAccount,api_usrSignOut,api_usrUnlock,api_usrDismissReset,api_usrRemoveAcct,api_usrLinks,api_saveRolePerms,api_restoreCells,api_unassign,api_saveTeacherHub,api_syncLessons,api_saveSchoolLook,api_autoPlan,api_autoApply,api_moveCheck,api_applyMoves,api_saveSubPrio,api_joinLink,api_joinList,api_joinDecide,api_rollover,api_saveSettingsX,api_ctSavePeriods,api_ctBoot,api_ctSaveTimetable,api_ctDelete,api_ctImportCheck,api_ctImport,api_ctSaveSessions,api_ivBoot,api_ivSaveRules,api_ivGenerate,api_ivSet,api_ivReplace,api_ivLock,api_ctBackups,api_ctBackupNow,api_ctExport,api_ctRestore,api_parSuggest,api_testAccts,api_testRemove,api_demoStatus,api_demoCreate,api_demoClear,api_bkStatus,api_bkSave,api_bkNow,api_dashAdmin,api_subjBoot,api_subjSave,api_subjHours,api_subjHoursSave,api_subjDupes,api_subjActivitySet'.split(',');
function apiFn_(n) {
  if (API_NAMES_.indexOf(n) < 0) return null;
  var G = (typeof globalThis !== 'undefined') ? globalThis : this, f = G[n];
  return typeof f === 'function' ? f : null;
}

/** Functions every signed-in user may call (they only touch the caller's own notifications / device subscriptions). */
var SELF_FN = { api_notifs: 1, api_pushSub: 1, api_pushUnsub: 1, api_flushPush: 1, api_publish: 1, api_myDuties: 1, api_saveMyPhoto: 1, api_saveMyLook: 1, api_myProfile: 1, api_saveMyProfile: 1, api_requestReset: 1, api_cancelReset: 1 };
/** Absence / substitute functions: any active user may call them, each one checks the role and scope itself (Absence.gs). */
var ABS_FN = { api_absPrelim: 1, api_absBoot: 1, api_absReport: 1, api_absDecide: 1, api_absCancel: 1, api_absReturn: 1, api_absAssign: 1, api_absAuto: 1 };
/** Functions after which the timetable-change notification is NOT computed (they never change the weekly Lessons table; some of them write other sheets).
 *  This is not a permission table: permission is decided by the gates in api_call and each module's own checks. */
var NO_TT_DIFF_FN = { api_lpDay: 1, api_lpWeek: 1, api_lpSave: 1, api_lpAtt: 1, api_lpAttSave: 1, api_lpAttStu: 1, api_hwList: 1, api_hwGrade: 1, api_bhAdd: 1, api_bhList: 1, api_bhDel: 1, api_bhStu: 1, api_subjBoot: 1, api_subjDupes: 1, api_subjHours: 1, api_dashAdmin: 1, api_bkStatus: 1, api_bkSave: 1, api_bkNow: 1, api_parSuggest: 1, api_testAccts: 1, api_testRemove: 1, api_demoStatus: 1, api_demoCreate: 1, api_demoClear: 1, api_rollover: 1, api_joinLink: 1, api_joinList: 1, api_joinDecide: 1, api_saveMyLook: 1, api_saveSchoolLook: 1, api_saveRolePerms: 1, api_ctBackups: 1, api_ctBackupNow: 1, api_ctExport: 1, api_ctRestore: 1, api_ivBoot: 1, api_ivSaveRules: 1, api_ivGenerate: 1, api_ivSet: 1, api_ivReplace: 1, api_ivLock: 1, api_saveSettingsX: 1, api_ctSavePeriods: 1, api_ctBoot: 1, api_ctSaveTimetable: 1, api_ctDelete: 1, api_ctImportCheck: 1, api_ctImport: 1, api_ctSaveSessions: 1, api_saveSubPrio: 1, api_absBoot: 1, api_absReport: 1, api_absDecide: 1, api_absCancel: 1, api_absReturn: 1, api_absAssign: 1, api_absAuto: 1, api_autoPlan: 1, api_moveCheck: 1, api_boot: 1, api_log: 1, api_backup: 1, api_users: 1 };

/** The only function the browser calls. fn = an api_* name, args = its arguments, tok = personal link token. */
function api_call(fn, args, tok) {
  args = args || [];
  if (fn === 'api_login') return api_login(args[0], args[1], args[2]);     // public: no token yet
  if (fn === 'api_forgot') return api_forgot(args[0]);
  if (fn === 'api_forgotCancel') return api_forgotCancel(args[0]);
  if (fn === 'api_joinSubmit') return api_joinSubmit(args[0], args[1]);
  if (fn === 'api_joinOptions') return api_joinOptions(args[0]);      // public: subjects and classes for the join form      // public: the registration link (Join.gs)
  Auth.init(tok);
  if (!Auth.role) throw new Error('Access denied. Please sign in.');
  if (!/^api_[A-Za-z0-9_]+$/.test(String(fn))) throw new Error('Unknown function.');      // one gate for every dispatch table below: inherited names (toString, constructor, __proto__) never reach them
  if (fn === 'api_changePw') return api_changePw(args[0], args[1]);
  if (fn === 'api_logout') return api_logout();
  if (Auth.must) throw new Error('MUST_CHANGE: please choose a new password first.');
  if (typeof MSG_FN !== 'undefined' && MSG_FN[fn]) { if (Auth.pending) throw new Error('Please finish registration first.'); return msg_dispatch_(fn, args); }      // messages (Msg.gs): every signed-in role; each function checks the policy and who may talk to whom itself
  if (Auth.role === 'parent' || Auth.role === 'student') {   // HARD WHITELIST: a parent / a student can call these and nothing else (no api_boot, no timetable, no grades module functions)
    if (fn === 'api_signoutAll') return api_signoutAll();
    if (fn === 'api_parBoot') return api_parBoot();
    if (fn === 'api_parReport') return api_parReport(args[0], args[1]);
    if (fn === 'api_parTimetable') return api_parTimetable(args[0]);
    if (fn === 'api_parLessons') return api_parLessons(args[0], args[1]);
    if (fn === 'api_parSubmit') return api_parSubmit(args[0], args[1], args[2], args[3]);
    if (fn === 'api_parBehavior') return api_parBehavior(args[0]);
    if (fn === 'api_myProfile') return api_myProfile();
    if (fn === 'api_saveMyProfile') return api_saveMyProfile(args[0]);
    if (fn === 'api_saveMyPhoto') return api_saveMyPhoto(args[0]);
    if (fn === 'api_requestReset') return api_requestReset();
    if (fn === 'api_cancelReset') return api_cancelReset();
    throw new Error('You do not have permission to do this.');
  }
  if (fn === 'api_signoutAll') return api_signoutAll();
  if (fn === 'api_register') return registerUser_(args[0], args[1]);
  if (fn === 'api_myToday') return api_myToday();      // role dashboards (Today.gs): read only, every part is filtered by the rules of its own module
  if (fn === 'api_lpBehind') return api_lpBehind(args[0]);      // report "who is behind" (Today.gs): read only; it refuses anyone but the administrator and heads / coordinators with the lesson-record permission
  if (SELF_FN[fn]) {
    if (Auth.pending) throw new Error('Please finish registration first.');
    return ({ api_notifs: api_notifs, api_pushSub: api_pushSub, api_pushUnsub: api_pushUnsub, api_flushPush: api_flushPush, api_publish: api_publish, api_myDuties: api_myDuties, api_saveMyPhoto: api_saveMyPhoto, api_saveMyLook: api_saveMyLook, api_myProfile: api_myProfile, api_saveMyProfile: api_saveMyProfile, api_requestReset: api_requestReset, api_cancelReset: api_cancelReset })[fn].apply(null, args);
  }
  if (ABS_FN[fn]) {
    if (Auth.pending) throw new Error('Please finish registration first.');
    return ({ api_absPrelim: api_absPrelim, api_absBoot: api_absBoot, api_absReport: api_absReport, api_absDecide: api_absDecide, api_absCancel: api_absCancel, api_absReturn: api_absReturn, api_absAssign: api_absAssign, api_absAuto: api_absAuto })[fn].apply(null, args);
  }
  if (typeof CAL_FN !== 'undefined' && CAL_FN[fn]) {                       // teacher calendars + sending events to Exams & Grades (Cal.gs); each function checks its own rules
    if (Auth.pending) throw new Error('Please finish registration first.');
    return cal_dispatch_(fn, args);
  }
  if (typeof LP_FN !== 'undefined' && LP_FN[fn]) {                          // lesson record (Lesson.gs); the role is checked inside
    if (Auth.pending) throw new Error('Please finish registration first.');
    return lp_dispatch_(fn, args);
  }
  if (typeof GR_FN !== 'undefined' && GR_FN[fn]) {
    if (Auth.pending) throw new Error('Please finish registration first.');
    return gr_dispatch_(fn, args);
  }
  if (/^api_gr[A-Z]/.test(fn)) throw new Error('The Grades server file (Grades.gs) is not installed yet.');
  var f = apiFn_(fn);
  if (!f) throw new Error('Unknown function');
  if (Auth.role !== 'admin' && fn !== 'api_boot') {
    if (Auth.pending) throw new Error('You do not have permission to do this.');
    if (CT_FN[fn]) { if (CT_FN[fn] === 'admin' || !Auth.can(CT_FN[fn])) throw new Error('You do not have permission to do this.'); ctCheckWrite_(fn, args); }
    else { if (!(Auth.canEdit && EDIT_FN[fn])) throw new Error('You do not have permission to do this.'); checkScope_(fn, args); }
  }
  var before = NO_TT_DIFF_FN[fn] ? null : Db.read('Lessons');      // the old rows stay valid: writes replace the array, they never edit it
  var out = f.apply(null, args);
  if (before) { try { notifyChange_(fn, before, Db.read('Lessons')); } catch (e) { Logger.log('notify: ' + e); } }
  // always tell the browser who it is, even if an older Api.gs is still deployed
  if (out && typeof out === 'object' && out.lessons && out.set) {
    if (Auth.role === 'admin') { try { out.resetReq = Db.read('Users').filter(function (r) { return r[18]; }).length; } catch (e) { } }
    out.role = Auth.role; out.canEdit = Auth.canEdit; out.me = Auth.who(); out.myTids = Object.keys(Auth.tids || {}); out.perms = Auth.perms;
    try { out.profile = profile_(); } catch (e) { out.profile = { name: '', photo: '', role: Auth.role }; }
  }
  return out;
}

/* ---------- scope ---------- */
/** Scope text (Users.Scope): comma list of  *  (everything), stages ("G4-G10"), grades ("G4"), classes ("G11A") and/or teacher ids ("TU108").
 *  Put a minus in front to exclude stages/grades/classes:  "*, -G12"  = everything except G12. */
function applyScope_(A) {
  var parts = String((A.user && A.user[4]) || '').split(/[,;\n]+/).map(function (s) { return s.trim(); }).filter(Boolean);
  var T = {}; Db.read('Teachers').forEach(function (r) { T[key_(r[0])] = r[0]; });
  var C = Db.read('Classes'); A.cls = {}; A.tids = {}; A.ex = {}; A.hod = hodSet_(A.user);
  function hit(k, r) { var n = key_(r[0]), m = k.match(/^g(\d+)$/); return n === k || key_(r[1]) === k || (m && new RegExp('^g' + m[1] + '[a-z]*$').test(n)); }
  var excl = [];
  parts.forEach(function (s) {
    if (s.charAt(0) === '-') { excl.push(key_(s.slice(1))); return; }
    var k = key_(s);
    if (k === '*' || k === 'all') {
      C.forEach(function (r) { A.cls[r[0]] = 1; });
      Object.keys(T).forEach(function (x) { A.tids[T[x]] = 1; });
      return;
    }
    if (T[k]) { A.tids[T[k]] = 1; return; }
    C.forEach(function (r) { if (hit(k, r)) A.cls[r[0]] = 1; });
  });
  excl.forEach(function (k) { C.forEach(function (r) { if (hit(k, r)) { delete A.cls[r[0]]; A.ex[r[0]] = 1; } }); });
}
function visible_(x) {              // a lesson the caller may see (an excluded class is hidden even for its teachers)
  if (Auth.ex && Auth.ex[x.c]) return false;
  return !!((Auth.cls && Auth.cls[x.c]) || (Auth.tids && x.t.some(function (t) { return Auth.tids[t]; })) || (Auth.hod && x.t.some(function (t) { return Auth.hod[t]; })));
}
function inCls_(c) { return !!(Auth.cls && Auth.cls[c]); }
function lessonCls_(id) { var r = Db.read('Lessons').filter(function (z) { return z[0] === id; })[0]; return r ? r[1] : ''; }
function checkScope_(fn, a) {
  var ok = true;
  if (fn === 'api_saveCell' || fn === 'api_assign' || fn === 'api_unassign') ok = inCls_(a[0]);
  else if (fn === 'api_restoreCells') ok = (a[0] || []).every(function (c) { return inCls_(c[0]); }) && (a[1] || []).every(function (r) { return inCls_(r[1]); });
  else if (fn === 'api_moveEntry') ok = inCls_(lessonCls_(a[0])) && inCls_(a[1]);
  else if (fn === 'api_swap') ok = inCls_(lessonCls_(a[0])) && inCls_(a[1] ? lessonCls_(a[1]) : a[2]);
  else if (fn === 'api_moveCheck') { var b = a[1] || []; ok = a[0] === 'api_moveEntry' ? inCls_(lessonCls_(b[0])) && inCls_(b[1]) : a[0] === 'api_swap' ? inCls_(lessonCls_(b[0])) && inCls_(b[1] ? lessonCls_(b[1]) : b[2]) : false; }
  else if (fn === 'api_applyMoves') ok = (a[0] || []).every(function (m) { return inCls_(m.c) && inCls_(lessonCls_(m.id)); });
  if (!ok) throw new Error('This class is outside your access.');
}
function emptyConf_() { return { list: [], counts: { error: 0, warning: 0, ignored: 0, byType: {} } }; }
/** Lessons and conflicts limited to what the caller may see. Only editors get conflicts (those touching their classes). */
function scopedSnap_(L, C) {
  if (Auth.role === 'admin') return { lessons: L, conflicts: C || emptyConf_() };
  // a teacher sees the WHOLE timetable of every class he teaches (who is before / after him), read only: editing still follows inCls_
  var vc = {};
  if ((Auth.role === 'teacher' || Auth.role === 'viewer') && Auth.tids) L.forEach(function (x) { if (!(Auth.ex && Auth.ex[x.c]) && x.t.some(function (t) { return Auth.tids[t]; })) vc[x.c] = 1; });
  var vis = L.filter(function (x) { return visible_(x) || (vc[x.c] && !(Auth.ex && Auth.ex[x.c])); }), ids = {}, out = emptyConf_();
  vis.forEach(function (x) { ids[x.id] = 1; });
  if (C && (Auth.canEdit || Auth.can('conflicts'))) {
    C.list.forEach(function (c) {
      if (!(c.classes.some(inCls_) || c.ids.some(function (i) { return ids[i]; }))) return;
      out.list.push(c);
      if (c.ign) { out.counts.ignored++; return; }
      out.counts[c.sev]++; out.counts.byType[c.type] = (out.counts.byType[c.type] || 0) + 1;
    });
  }
  return { lessons: vis, conflicts: out };
}
function scopedBoot_(snap) {
  var classes = {}, tids = {};
  snap.lessons.forEach(function (l) { classes[l.c] = 1; l.t.forEach(function (t) { tids[t] = 1; }); });
  Object.keys(Auth.cls || {}).forEach(function (c) { classes[c] = 1; });
  var cls = Db.read('Classes').filter(function (r) { return classes[r[0]]; }), sch = {};
  cls.forEach(function (r) { sch[r[1]] = 1; });
  return {
    set: getSettings_(), week: weekInfo_(),
    sch: Db.read('Schedules').filter(function (r) { return sch[r[0]]; }), cls: cls, subj: Db.read('Subjects'),
    tch: Db.read('Teachers').filter(function (r) { return tids[r[0]]; }).map(function (r) { return [r[0], r[1], '', '', r[4]]; }),
    asg: Auth.canEdit ? Db.read('Assignments').filter(function (r) { return inCls_(r[0]); }) : [],
    req: [], blocked: [], shared: [], rooms: Db.read('Rooms'), access: [], ignored: [],
    lessons: snap.lessons, conflicts: snap.conflicts,
    workload: workload_().filter(function (w) { return tids[w[0]]; })
  };
}
function bootStub_() {               // a personal link that still has to be registered (name + e-mail)
  return {
    set: getSettings_(), week: weekInfo_(), sch: [], cls: [], subj: [], tch: [], asg: [], req: [], blocked: [], shared: [], rooms: [], access: [], ignored: [],
    lessons: [], conflicts: emptyConf_(), workload: [], register: true, me: '', role: Auth.role, canEdit: false, myTids: [], perms: {}
  };
}
function registerUser_(name, email) {
  if (!Auth.pending) throw new Error('Already registered.');
  name = String(name || '').trim(); email = String(email || '').trim();
  if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Please enter your name and a valid e-mail.');
  Db.lock(function () {
    var tok = Auth.user[0];
    Db.replace('Users', Db.read('Users').map(function (r) { if (r[0] === tok) { r = r.slice(); r[1] = name; r[2] = email; r[7] = ''; } return r; }));
    audit_('', '', '', 'Registered', name + ' <' + email + '>');
  });
  return true;
}

/* ---------- user management (admin only: not in the coordinator whitelist) ---------- */
/** Address of the Netlify site (Script property FRONT_URL, see setup() in Notify.gs); personal links are built from it. */
function baseUrl_() { try { return PropertiesService.getScriptProperties().getProperty('FRONT_URL') || ''; } catch (e) { return ''; } }
function newToken_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 40); }

function api_users() {
  return guard_(function () {
    var cl = Db.read('Classes');
    return {
      rows: Db.read('Users').map(function (r) {            // an old per-person "edit" override is folded into the Can edit column (the only switch for editing now)
        r = r.slice(0, 11);
        try { var o = JSON.parse(r[9] || '{}') || {}; if (o.edit === true || o.edit === false) { r[5] = o.edit ? 'Yes' : 'No'; delete o.edit; r[9] = Object.keys(o).length ? JSON.stringify(o) : ''; } } catch (e) { }
        return r;
      }), acct: acctInfo_(), linksOn: linksOn_(), base: baseUrl_(),
      stages: cl.map(function (r) { return r[1]; }).filter(function (v, i, a) { return a.indexOf(v) === i; }),
      classes: cl.map(function (r) { return r[0]; }),
      teachers: Db.read('Teachers').map(function (r) { return [r[0], r[1], String(r[5] || '').trim()]; }),
      permDefs: Object.keys(PERM_DEF).map(function (k) { return { k: k, d: { admin: 1, coordinator: !!roleDef_('coordinator')[k], hod: !!roleDef_('hod')[k], teacher: !!roleDef_('teacher')[k], viewer: !!roleDef_('viewer')[k] } }; })
    };
  });
}
/** The administrator's role defaults (matrix in Users & links). val = {coordinator:{key:bool}, teacher:{...}, viewer:{...}}; "edit" stays with the Can edit column. */
function api_saveRolePerms(val) {
  return guard_(function () {
    var out = {}; val = val || {};
    PERM_ROLES.forEach(function (r) { var v = val[r] || {}, o = {}; for (var k in PERM_DEF) if (k !== 'edit' && (v[k] === true || v[k] === false)) o[k] = v[k]; out[r] = o; });
    Db.lock(function () { setSetting_('rolePerms', out); audit_('', '', '', 'Users', 'role permissions saved'); });
    return api_users();
  });
}
/** rows: [token, name, email, role, scope, edit, active, register, created, perms(JSON)]. Empty token = new link. Needs at least one active admin. */
function api_saveUsers(rows) {
  return guard_(function () {
    var old = {}; Db.read('Users').forEach(function (r) { old[r[0]] = r; });
    var out = rows.filter(function (r) { return [r[1], r[2], r[4], r[0]].some(function (v) { return String(v || '').trim(); }); }).map(function (r) {
      var role = key_(r[3]);
      if (['admin', 'coordinator', 'hod', 'teacher', 'viewer', 'parent', 'student'].indexOf(role) < 0) role = 'viewer';
      return [String(r[0] || '').trim() || newToken_(), String(r[1] || '').trim(), String(r[2] || '').trim(), role, String(r[4] || '').trim(),
        /^y/i.test(r[5]) ? 'Yes' : 'No', /^n/i.test(r[6]) ? 'No' : 'Yes', /^y/i.test(r[7]) ? 'Yes' : '', r[8] || now_(), role === 'admin' ? '' : permsClean_(r[9]), role === 'admin' ? '' : headsClean_(r[10])];
    }).map(function (r) { var o = old[r[0]]; return o ? r.concat(o.slice(11, 20)) : r; });
    if (!out.some(function (r) { return r[3] === 'admin' && r[6] === 'Yes'; })) throw new Error('At least one active admin link is required.');
    Db.lock(function () { Db.replace('Users', out); audit_('', '', '', 'Users', out.length + ' links'); });
    return api_users();
  });
}

/** Sheet menu: shows the admin link (creates the first admin link if none exists). */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('VIA Timetable').addItem('Show my admin link', 'showAdminLink_').addItem('Refresh cache (after editing sheets by hand)', 'refreshCache').addToUi();
}
function showAdminLink_() {
  var u = Db.read('Users').filter(function (r) { return key_(r[3]) === 'admin' && !/^n/i.test(r[6]); })[0];
  if (!u) { u = [newToken_(), 'Admin', '', 'admin', '', 'Yes', 'Yes', '', now_()]; Db.append('Users', [u]); }
  var base = baseUrl_();
  SpreadsheetApp.getUi().alert('Admin link',
    (base ? base.replace(/\/?$/, '/') + '?k=' + u[0] : 'Set FRONT_URL first (run setup() in Notify.gs), then open your Netlify site with  ?k=' + u[0]) +
    '\n\nKeep it private: anyone with this link can edit everything. You can disable it in the Users sheet (Active = No).',
    SpreadsheetApp.getUi().ButtonSet.OK);
}

/** Server check: in the Apps Script editor pick  diagRoles  next to "Run", press Run, then open "Execution log". Expected: role=admin */
function diagRoles() {
  var b = api_call('api_boot', [], '');
  Logger.log('role=' + b.role + '  canEdit=' + b.canEdit + '  lessons=' + b.lessons.length + '  users=' + Db.read('Users').length);
}

/** Run once from the Apps Script editor: creates (or finds) the admin link and writes it to the Execution log. */
function adminLinkLog() {
  var u = Db.read('Users').filter(function (r) { return key_(r[3]) === 'admin' && !/^n/i.test(r[6]); })[0];
  if (!u) { u = [newToken_(), 'Admin', '', 'admin', '', 'Yes', 'Yes', '', now_()]; Db.append('Users', [u]); }
  Logger.log('ADMIN LINK: ' + (baseUrl_() ? baseUrl_().replace(/\/?$/, '/') : 'https://YOUR-SITE.netlify.app/') + '?k=' + u[0]);
}


/** Group 20: after the teachers / assignments are saved, the lessons of the timetables follow them.
 *  changes = [{id: lessonId, t: [teacherIds]}]. Locked lessons are skipped. Admin only (it is in the admin function map). */
function api_syncLessons(changes) {
  return guard_(function () {
    var map = {};
    (changes || []).forEach(function (c) { if (c && c.id) map[c.id] = (c.t || []).map(String).filter(Boolean); });
    var n = 0;
    Db.lock(function () {
      var rows = Db.read('Lessons').map(function (r) {
        var t = map[r[0]];
        if (!t) return r;
        var x = toLesson_(r);
        if (x.l) return r;
        x.t = t; n++;
        return fromLesson_(x);
      });
      if (n) { Db.replace('Lessons', rows); audit_('ALL', '', '', 'Teacher sync', n + ' lessons updated after the teachers were saved'); }
    });
    return api_boot();
  });
}
