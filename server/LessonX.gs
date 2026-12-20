/** LessonX.gs - phase 0.5: Lesson Plan + Exam improvements. Sits beside Lesson.gs; LessonPlans keeps its 15 columns (no migration).
 *  New sheets: LessonX (one row per lesson: group, exam time, homework->exam link, HOD approval, edit request),
 *              LessonHist (append-only edit history, never deleted), LessonTpl (templates), LessonNotif (who was told what, one per lesson per day).
 *  Rules: an exam is shown to students only after its head of department approved it; an approved exam cannot be edited by the teacher
 *  without a new request; any lesson older than 3 days needs one allowance from the head of department; admin is never blocked. */
var LX_COLS = ['Key', 'Group', 'ExamStart', 'ExamDur', 'HwExam', 'Appr', 'ApprComment', 'ApprBy', 'ApprAt', 'Owner', 'EditReq', 'EditWhy', 'ReqBy', 'ReqAt'];
var LH_COLS = ['Key', 'At', 'By', 'Kind', 'Field', 'Before', 'After'];
var LT_COLS = ['Id', 'Scope', 'Owner', 'Dept', 'Subject', 'Kind', 'Name', 'Plan', 'Homework', 'Links', 'By', 'At', 'Deleted'];
var LN_COLS = ['Key', 'Kind', 'Day', 'At'];
var LX_GROUPS = ['all', 'support', 'challenge'];
var LX_OLD_DAYS = 3;   // the default; the administrator changes it in settings.lessonLock.days (0 = a lesson is never locked by its age)
var LX_MSG_EXAM = 'اكتب مدة الامتحان ووقت بدايته';
var LX_PREP_NOTE = 'راجع واجب الحصة دي قبل ما تبدأ';

function lxInit_() { if (typeof SHEETS !== 'undefined') { if (!SHEETS.LessonX) SHEETS.LessonX = LX_COLS; if (!SHEETS.LessonHist) SHEETS.LessonHist = LH_COLS; if (!SHEETS.LessonTpl) SHEETS.LessonTpl = LT_COLS; if (!SHEETS.LessonNotif) SHEETS.LessonNotif = LN_COLS; } if (typeof lpBase_ === 'function') lpBase_(); }
function LX_FN_() { return { api_lpDecide: api_lpDecide, api_lpReqEdit: api_lpReqEdit, api_lpPending: api_lpPending, api_lpHist: api_lpHist, api_lpTplSave: api_lpTplSave, api_lpTplList: api_lpTplList, api_lpTplDel: api_lpTplDel, api_lpClone: api_lpClone, api_lpCloneTargets: api_lpCloneTargets, api_lpLockSet: api_lpLockSet, api_lxTrigger: api_lxTrigger }; }
function lx_today_() { return typeof today_ === 'function' ? today_() : lp_localDate_(Date.now(), lp_tzMin_()); }
/** how many days a lesson stays open for its teacher (setting; default 3; 0 = never locked by age) */
function lx_lockDays_() { try { var v = (getSettings_().lessonLock || {}).days; if (v === 0 || v === '0') return 0; v = Math.floor(+v); return v >= 1 && v <= 365 ? v : LX_OLD_DAYS; } catch (e) { return LX_OLD_DAYS; } }
function api_lpLockSet(o) {
  if (!lx_isAdmin_()) throw new Error('You do not have permission to do this.');
  var n = (o || {}).days; if (typeof n === 'string' && /^\d+$/.test(n)) n = +n; if (typeof n !== 'number' || n !== Math.floor(n) || n < 0 || n > 365) throw new Error('Days must be a whole number from 0 to 365 (0 = never locked).');
  return Db.lock(function () { setSetting_('lessonLock', { days: n }); audit_('', '', '', 'Settings', 'lessonLock saved ' + n); return { days: n }; });
}
function lx_isAdmin_() { return Auth.role === 'admin'; }
function lx_isOld_(date) { var n = lx_lockDays_(); return n > 0 && date < lp_addDays_(lx_today_(), -n); }
function lx_blank_(key) { var r = [key, 'all', '', '', '', '', '', '', '', '', '', '', '', '']; return r; }
function lx_pad_(r) { r = r.slice(); while (r.length < LX_COLS.length) r.push(''); return r; }
function lx_find_(key) { var f = null; Db.read('LessonX').forEach(function (r) { if (r[0] === key) f = lx_pad_(r); }); return f; }
function lx_put_(row) { var rows = Db.read('LessonX').filter(function (r) { return r[0] !== row[0]; }); rows.push(row); Db.replace('LessonX', rows); }
function lx_lesson_(date, key) { var ctx = absCtx_(), x = lp_lessons_(ctx, Object.keys(ctx.name), date).filter(function (z) { return z.key === key; })[0]; if (!x) throw new Error('This lesson is not in the timetable on that date.'); return x; }
/** the head of department (or the administrator) of at least one teacher of the lesson */
function lx_hodOf_(teachers) { if (lx_isAdmin_()) return true; var h = Auth.hod || {}; return (teachers || []).some(function (t) { return !!h[t]; }); }
function lx_hasContent_(plan, hw, links) { return !!(String(plan || '').trim() || String(hw || '').trim() || (links && links.length)); }

/* ---------- pure rules (tested alone) ---------- */
/** may students see this record? Only an exam waiting for / refused by its head of department is hidden. No LessonX row = an old exam, shown as before. */
function lx_examOk_(rec, ax) {
  if (!rec || rec.type !== 'exam' || !ax) return true;
  return !(ax.appr === 'pending' || ax.appr === 'changes' || ax.appr === 'rejected');
}
/** red = empty, yellow = started / draft / exam not approved, green = published (and an exam approved with its time) */
function lx_ready_(rec, ax) {
  if (!rec || !lx_hasContent_(rec.plan, rec.homework, rec.links)) return 'red';
  if (rec.status !== 'published') return 'yellow';
  if (rec.type === 'exam') { ax = ax || {}; if (ax.appr !== 'approved' || !ax.start || !ax.dur) return 'yellow'; }
  return 'green';
}
function lx_time_(v) { var m = /^(\d{1,2}):(\d{2})$/.exec(String(v == null ? '' : v).trim()); if (!m || +m[1] > 23 || +m[2] > 59) return ''; return ('0' + m[1]).slice(-2) + ':' + m[2]; }
function lx_dur_(v) { if (v === '' || v == null) return ''; var n = Math.floor(+v); return n >= 5 && n <= 600 ? n : NaN; }

/** checks of one save (before the lock). Returns the cleaned extra fields. */
function lx_validate_(o, x, date, type, status, hw) {
  var g = String(o.group == null || o.group === '' ? 'all' : o.group); if (LX_GROUPS.indexOf(g) < 0) throw new Error('Choose All, Support group or Challenge group.');
  var st = '', du = '';
  if (type === 'exam') {
    st = lx_time_(o.examStart); du = lx_dur_(o.examDur);
    if (status === 'published' && (!st || du === '' || du !== du)) throw new Error(LX_MSG_EXAM);
    if (String(o.examStart || '').trim() && !st) throw new Error(LX_MSG_EXAM);
    if (du !== du) throw new Error(LX_MSG_EXAM);
  }
  var he = String(o.hwExam == null ? '' : o.hwExam).trim();
  if (he) {
    if (!String(hw || '').trim()) throw new Error('Write the homework first, then link it to the exam.');
    var t = Db.read('LessonPlans').filter(function (r) { return r[0] === he; })[0];
    if (!t || t[7] !== 'exam' || t[2] !== x.c || t[4] !== x.s || String(t[1]) < date) throw new Error('Pick an upcoming exam of the same class and subject.');
  }
  return { group: g, start: st, dur: du, hwExam: he };
}
/** inside the lock: the old-lesson / locked-exam rules and the new LessonX row. Throws; returns { row, old }. */
function lx_gate_(x, date, oldPlan, type, status, xv, who, now) {
  var admin = lx_isAdmin_(), X = lx_find_(x.key), req = X ? String(X[10] || '') : '', allow = req === 'ok';
  if (!admin) {
    if (lx_isOld_(date) && !allow) throw new Error('OLD_LESSON: This lesson is older than ' + lx_lockDays_() + ' days. Ask your head of department to allow one edit.');
    if (oldPlan && oldPlan[7] === 'exam' && X && X[5] === 'approved' && !allow) throw new Error('EXAM_LOCKED: This exam was approved. Send a new edit request to your head of department.');
  }
  var n = X ? X.slice() : lx_blank_(x.key);
  n[1] = xv.group; n[2] = type === 'exam' ? xv.start : ''; n[3] = type === 'exam' ? xv.dur : ''; n[4] = xv.hwExam; n[9] = x.teachers.join(',');
  if (allow) { n[10] = ''; n[11] = ''; }
  if (type !== 'exam') { n[5] = ''; n[6] = ''; n[7] = ''; n[8] = ''; }
  else if (admin) { if (status === 'published') { n[5] = 'approved'; n[6] = ''; n[7] = who; n[8] = now; } }
  else if (status === 'published') { n[5] = 'pending'; n[6] = ''; n[7] = ''; n[8] = ''; }
  else if (n[5] === 'approved') { n[5] = ''; n[6] = ''; n[7] = ''; n[8] = ''; }
  return { row: n, old: X };
}
/** after the write (inside the lock): history rows for a record that was already published, then the homework notice */
function lx_after_(x, g, oldPlan, newPlan, who, now) {
  if (oldPlan && oldPlan[12] === 'published') {
    var o = g.old || lx_blank_(x.key), n = g.row, f = [['plan', oldPlan[6], newPlan[6]], ['type', oldPlan[7], newPlan[7]], ['homework', oldPlan[9], newPlan[9]], ['links', oldPlan[8], newPlan[8]], ['mode', oldPlan[10], newPlan[10]], ['status', oldPlan[12], newPlan[12]],
      ['group', o[1] || 'all', n[1] || 'all'], ['examStart', o[2], n[2]], ['examDur', o[3], n[3]], ['hwExam', o[4], n[4]]], rows = [];
    f.forEach(function (z) { if (String(z[1] == null ? '' : z[1]) !== String(z[2] == null ? '' : z[2])) rows.push([x.key, now, who, 'edit', z[0], String(z[1] == null ? '' : z[1]).slice(0, 4000), String(z[2] == null ? '' : z[2]).slice(0, 4000)]); });
    if (rows.length) Db.append('LessonHist', rows);
  }
  if (newPlan[12] === 'published' && newPlan[7] !== 'exam' && String(newPlan[9] || '').trim() && newPlan[10] === 'now')
    lx_notify_(x.key, 'lp_hw', { k: 'lp_hw', key: x.key, cls: x.c, subject: x.s, date: newPlan[1], text: 'Homework: ' + x.s }, lx_today_(), now, false);
}
/** one notice per lesson per day (any student-facing kind); an exam notice and an approval reminder are also sent once only */
function lx_notify_(key, kind, ev, day, now, once) {
  var N = Db.read('LessonNotif');
  if (N.some(function (r) { return r[0] === key && ((once && r[1] === kind) || (kind !== 'lp_appr' && r[1] !== 'lp_appr' && r[2] === day)); })) return false;
  Db.append('Notifications', [[Utilities.getUuid(), now, 'system', 'lesson', '', '', JSON.stringify({ ev: ev }), '']]);
  Db.append('LessonNotif', [[key, kind, day, now]]);
  return true;
}

/** puts the LessonX data on every record read by lp_rows_: rec.x (group, exam time, homework->exam link), rec.appr (approval), rec.req (edit request) */
function lx_attach_(recs) {
  lxInit_();
  var M = {}; Db.read('LessonX').forEach(function (r) { M[r[0]] = lx_pad_(r); });
  Object.keys(recs).forEach(function (k) {
    var X = M[k], rec = recs[k];
    rec.x = { group: X ? X[1] || 'all' : 'all', start: X ? X[2] || '' : '', dur: X && X[3] !== '' ? +X[3] : '', hwExam: X ? X[4] || '' : '' };
    rec.appr = X && X[5] ? { status: X[5], comment: X[6] || '', by: X[7] || '', at: X[8] || '' } : null;
    rec.req = X ? String(X[10] || '') : '';
  });
}
function lx_axOf_(rec) { return rec ? { appr: rec.appr ? rec.appr.status : '', start: rec.x ? rec.x.start : '', dur: rec.x ? rec.x.dur : '' } : null; }

/* ---------- approval ---------- */
function api_lpDecide(o) {
  lxInit_(); o = o || {}; var date = lp_date_(o.date), op = String(o.op || ''), key = String(o.key || ''), x = lx_lesson_(date, key), comment = String(o.comment == null ? '' : o.comment).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, 600);
  if (['approve', 'reject', 'changes', 'allow', 'revoke'].indexOf(op) < 0) throw new Error('Unknown decision.');
  if (!lx_hodOf_(x.teachers)) throw new Error('You do not have permission to do this.');
  if ((op === 'reject' || op === 'changes') && !comment) throw new Error('Write a comment for the teacher.');
  var who = gr_who_(), now = gr_now_();
  return Db.lock(function () {
    var X = lx_find_(key); if (!X && op !== 'allow') throw new Error('Nothing to decide on this lesson.');
    if (!X) { X = lx_blank_(key); X[9] = x.teachers.join(','); }
    if (op === 'allow') { X[10] = 'ok'; X[7] = X[7] || ''; }                  // one edit, with or without a request first
    else if (op === 'revoke') { X[10] = ''; X[11] = ''; }                     // closes an allowance, or declines a request
    else {
      if (X[5] !== 'pending') throw new Error('This exam is not waiting for a decision.');
      X[5] = op === 'approve' ? 'approved' : op === 'reject' ? 'rejected' : 'changes'; X[6] = op === 'approve' ? '' : comment; X[7] = who; X[8] = now;
    }
    lx_put_(X); audit_(x.c, x.s, '-', 'lesson ' + op, date); return { ok: true, status: op === 'allow' ? 'ok' : op === 'revoke' ? '' : X[5] };
  });
}
function api_lpReqEdit(o) {
  lxInit_(); o = o || {}; var date = lp_date_(o.date), why = String(o.why == null ? '' : o.why).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, 600), ctx = absCtx_(), x = lp_lessons_(ctx, lp_tids_(ctx, o.tid), date).filter(function (z) { return z.key === o.key; })[0];
  if (!x) throw new Error('This lesson is not in your timetable on that date.');
  if (!why) throw new Error('Write why you need to edit it.');
  var who = gr_who_(), now = gr_now_();
  return Db.lock(function () {
    var X = lx_find_(x.key) || lx_blank_(x.key), P = Db.read('LessonPlans').filter(function (r) { return r[0] === x.key; })[0];
    var need = lx_isOld_(date) || (P && P[7] === 'exam' && X[5] === 'approved');
    if (!need) throw new Error('This lesson does not need a request.');
    X[10] = 'req'; X[11] = why; X[12] = who; X[13] = now; X[9] = x.teachers.join(','); lx_put_(X); audit_(x.c, x.s, '-', 'lesson edit request', date); return { ok: true };
  });
}
function api_lpPending() {
  lxInit_(); if (!(lx_isAdmin_() || Auth.role === 'hod')) throw new Error('You do not have permission to do this.');
  var ctx = absCtx_(), P = {}; Db.read('LessonPlans').forEach(function (r) { P[r[0]] = r; });
  var out = { exams: [], edits: [] };
  Db.read('LessonX').forEach(function (r) {
    r = lx_pad_(r); var ts = String(r[9] || '').split(',').filter(String); if (!lx_hodOf_(ts)) return; var p = P[r[0]] || [];
    var it = { key: r[0], date: p[1] || r[0].split('|')[0], cls: p[2] || '', subject: p[4] || '', teachers: ts.map(function (t) { return ctx.name[t] || t; }), plan: p[6] || '', start: r[2], dur: r[3] === '' ? '' : +r[3], why: r[11] || '' };
    if (r[5] === 'pending' && p[12] === 'published') out.exams.push(it);
    if (/^req/.test(String(r[10] || ''))) out.edits.push(it);
  });
  return out;
}
/** the edit history: administrator, or the head of department of the teacher. Read only: there is no function that changes or deletes it. */
function api_lpHist(o) {
  lxInit_(); o = o || {}; var key = String(o.key || ''), P = Db.read('LessonPlans').filter(function (r) { return r[0] === key; })[0], ts = P ? String(P[5] || '').split(',').filter(String) : [];
  if (!(lx_isAdmin_() || (Auth.role === 'hod' && lx_hodOf_(ts)))) throw new Error('You do not have permission to do this.');
  var rows = Db.read('LessonHist').filter(function (r) { return r[0] === key; }).map(function (r) { return { at: r[1], by: r[2], field: r[4], before: r[5], after: r[6] }; });
  return { key: key, rows: rows };
}

/* ---------- templates ---------- */
function lx_dept_(tid) { var d = ''; Db.read('Teachers').forEach(function (r) { if (String(r[0]) === String(tid)) d = String(r[5] || '').trim(); }); return d; }
function lx_myDepts_() { var s = {}, ids = Object.keys(Auth.tids || {}).concat(Object.keys(Auth.hod || {})); ids.forEach(function (t) { var d = lx_dept_(t); if (d) s[d] = 1; }); return s; }
function lx_owner_() { return Object.keys(Auth.tids || {})[0] || gr_who_(); }
function api_lpTplSave(o) {
  lxInit_(); o = o || {}; var scope = o.scope === 'dept' ? 'dept' : 'my', kind = String(o.kind || ''), name = String(o.name == null ? '' : o.name).trim().slice(0, 80), subject = String(o.subject == null ? '' : o.subject).trim().slice(0, 80);
  if (LP_TYPES.indexOf(kind) < 0) throw new Error('Choose Explanation, Revision, Exam or Activity.');
  if (!name) throw new Error('Give the template a name.');
  var dept = '';
  if (scope === 'dept') {
    if (!(lx_isAdmin_() || Auth.role === 'hod')) throw new Error('Only a head of department can save a department template.');
    dept = lx_isAdmin_() ? String(o.dept || '').trim() : (lx_dept_(Object.keys(Auth.tids || {})[0]) || Object.keys(lx_myDepts_())[0] || '');
    if (!dept) throw new Error('The department is not known.');
  }
  var plan = String(o.plan == null ? '' : o.plan).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, 4000), hw = String(o.homework == null ? '' : o.homework).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, 2000), links = lp_cleanLinks_(o.links), who = gr_who_(), now = gr_now_(), id = Utilities.getUuid().slice(0, 12);
  return Db.lock(function () { Db.append('LessonTpl', [[id, scope, lx_owner_(), dept, subject, kind, name, plan, hw, JSON.stringify(links), who, now, '']]); return { id: id }; });
}
function api_lpTplList(o) {
  lxInit_(); o = o || {}; var sub = o.subject ? String(o.subject) : '', me = lx_owner_(), D = lx_myDepts_(), admin = lx_isAdmin_();
  var list = Db.read('LessonTpl').filter(function (r) {
    if (r[12]) return false; if (sub && r[4] !== sub) return false;
    if (admin) return true; if (r[1] === 'my') return String(r[2]) === String(me); return !!D[r[3]];
  }).map(function (r) { return { id: r[0], scope: r[1], dept: r[3], subject: r[4], kind: r[5], name: r[6], plan: r[7], homework: r[8], links: lp_links_(r[9]), mine: String(r[2]) === String(me) }; });
  return { list: list };
}
function api_lpTplDel(id) {
  lxInit_(); id = String(id || ''); var me = lx_owner_(), D = lx_myDepts_();
  return Db.lock(function () {
    var rows = Db.read('LessonTpl'), t = rows.filter(function (r) { return r[0] === id && !r[12]; })[0]; if (!t) throw new Error('Template not found.');
    var okk = lx_isAdmin_() || (t[1] === 'my' && String(t[2]) === String(me)) || (t[1] === 'dept' && Auth.role === 'hod' && !!D[t[3]]); if (!okk) throw new Error('You do not have permission to do this.');
    Db.replace('LessonTpl', rows.map(function (r) { if (r[0] === id) { r = r.slice(); while (r.length < LT_COLS.length) r.push(''); r[12] = gr_now_(); } return r; })); return { ok: true };   // soft delete: the row stays, marked
  });
}

/* ---------- clone to other classes ---------- */
function api_lpClone(o) {
  lxInit_(); o = o || {}; var date = lp_date_(o.date), src = Db.read('LessonPlans').filter(function (r) { return r[0] === o.key; })[0], ctx = absCtx_(), tids = lp_tids_(ctx, o.tid);
  if (!src || !lp_lessons_(ctx, tids, date).some(function (z) { return z.key === o.key; })) throw new Error('This lesson is not in your timetable on that date.');
  var T = (o.to || []).slice(0, 60), done = [], skipped = [], who = gr_who_(), now = gr_now_(), today = lx_today_(), sx = lx_find_(src[0]);
  return Db.lock(function () {
    var rows = Db.read('LessonPlans');
    T.forEach(function (t) {
      var d, key = String(t && t.key || ''); try { d = lp_date_(t && t.date); } catch (e) { skipped.push({ key: key, why: 'bad date' }); return; }
      if (d <= today) { skipped.push({ key: key, why: 'past' }); return; }
      var L = lp_lessons_(ctx, tids, d).filter(function (z) { return z.key === key; })[0]; if (!L) { skipped.push({ key: key, why: 'not yours' }); return; }
      var cur = rows.filter(function (r) { return r[0] === key; })[0];
      if (cur && lx_hasContent_(cur[6], cur[9], lp_links_(cur[8]))) { skipped.push({ key: key, why: 'has content' }); return; }
      rows = rows.filter(function (r) { return r[0] !== key; });
      rows.push([key, d, L.c, String(L.p), L.s, L.teachers.join(','), src[6], src[7], src[8], src[9], 'now', '', 'draft', who, now]);   // content copied; date, class, period, subject are the target's own; a draft until its teacher publishes it
      var nx = lx_blank_(key); nx[1] = sx ? sx[1] || 'all' : 'all'; if (src[7] === 'exam') nx[3] = sx ? sx[3] : ''; nx[9] = L.teachers.join(',');   // the exam needs its own start time and its own approval
      lx_put_(nx); done.push({ key: key }); audit_(L.c, L.s, '-', 'lesson cloned', d);
    });
    Db.replace('LessonPlans', rows); return { done: done, skipped: skipped };
  });
}

/** exams (any state) after `date`: the list a homework can be linked to */
function lx_examIdx_(date) { return Db.read('LessonPlans').filter(function (r) { return r[7] === 'exam' && String(r[1]) > date; }).map(function (r) { return { key: r[0], date: r[1], c: r[2], s: r[4] }; }); }
function lx_examsOf_(idx, x) { return (idx || []).filter(function (e) { return e.c === x.c && e.s === x.s; }).map(function (e) { return { key: e.key, date: e.date }; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; }); }
/** my later lessons of the same subject (the places a lesson can be cloned to): next 21 days, at most 100 */
function api_lpCloneTargets(o) {
  lxInit_(); o = o || {}; var date = lp_date_(o.date), ctx = absCtx_(), tids = lp_tids_(ctx, o.tid), src = lp_lessons_(ctx, tids, date).filter(function (z) { return z.key === o.key; })[0];
  if (!src) throw new Error('This lesson is not in your timetable on that date.');
  var today = lx_today_(), from = date > today ? date : today, out = [];
  for (var i = 1; i <= 21 && out.length < 100; i++) {
    var d = lp_addDays_(from, i); lp_lessons_(ctx, tids, d).forEach(function (z) { if (z.s === src.s && z.key !== src.key && out.length < 100) out.push({ key: z.key, date: d, c: z.c, s: z.s, p: z.p }); });
  }
  return { list: out };
}

/* ---------- time trigger: 24h exam notice, 48h reminder to the head of department ---------- */
function lx_tick_(nowMs) {
  lxInit_(); var tz = lp_tzMin_(), day = lp_localDate_(nowMs, tz), now = gr_now_(), P = {}, sent = 0; Db.read('LessonPlans').forEach(function (r) { P[r[0]] = r; });
  Db.read('LessonX').forEach(function (X) {
    X = lx_pad_(X); var p = P[X[0]]; if (!p || p[7] !== 'exam' || p[12] !== 'published' || !X[2] || X[3] === '') return;
    var d = String(p[1]).split('-'), hm = String(X[2]).split(':'), at = Date.UTC(+d[0], +d[1] - 1, +d[2]) + (+hm[0] * 60 + +hm[1]) * 60000 - tz * 60000, diff = at - nowMs;
    if (!(diff > 0)) return;
    if (X[5] === 'approved' && diff <= 86400000) {
      var h = +hm[0], mm = hm[1] === '00' ? '' : ':' + hm[1];
      if (lx_notify_(X[0], 'lp_exam', { k: 'lp_exam', key: X[0], cls: p[2], subject: p[4], date: p[1], text: 'عندك امتحان ' + p[4] + ' بكره الساعة ' + h + mm + '، المدة ' + (+X[3]) + ' دقيقة' }, day, now, true)) sent++;
    }
    if (X[5] === 'pending' && diff <= 172800000) {
      if (lx_notify_(X[0], 'lp_appr', { k: 'lp_appr', key: X[0], cls: p[2], subject: p[4], date: p[1], teachers: String(X[9] || ''), text: 'Exam waiting for approval: ' + p[4] + ' ' + p[2] + ' ' + p[1] }, day, now, true)) sent++;
    }
  });
  return sent;
}
function lx_tick() { lx_tick_(Date.now()); }   // the function the hourly trigger runs (no signed-in user: it only reads sheets and queues notices)
function api_lxTrigger() {
  if (!lx_isAdmin_()) throw new Error('You do not have permission to do this.');
  var has = ScriptApp.getProjectTriggers().some(function (t) { return (typeof t.getHandlerFunction === 'function' ? t.getHandlerFunction() : t.fn) === 'lx_tick'; });
  if (!has) ScriptApp.newTrigger('lx_tick').timeBased().everyHours(1).create();
  return { ok: true, installed: !has };
}
