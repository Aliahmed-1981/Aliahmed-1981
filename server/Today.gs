/** Today.gs - "What is needed from me today": ONE read-only call for the role dashboards (phase 2 of the IXL study).
 *  Nothing is written and no sheet is added: every number comes from data that already exists
 *  (Lessons, LessonPlans, LessonAtt, HwSub, Absences, Covers). Each part is filtered by the same rules the
 *  owning module uses (lesson record = permission 'lp' and scope; absences = abs_* permissions; covers = canCover_), so the
 *  dashboard never shows more than the module itself would. Parents and students never reach it (hard whitelist in api_call).
 *  Helpers used: absCtx_ / slotOn_ / canJudge_ / canCover_ / coverSeen_ / isHod_ (Absence.gs), lp_* and hw_counts_ (Lesson.gs). */

var TD_MAX = 8;          // rows shown per list; the full count is always returned
var TD_HW_DAYS = 7;      // homework answers waiting for a mark are looked for in the last 7 days

/** Every lesson of one date (all teachers), one row per class + period + subject, with its start / end in minutes. */
function td_lessons_(ctx, date) {
  var dow = dowOf_(date), seen = {}, out = [];
  ctx.L.forEach(function (x) {
    if (x.d !== dow) return;
    var sl = slotOn_(ctx, x.c, x.d, x.p, date); if (!sl) return;
    var k = lp_key_(date, x.c, x.p, x.s), o = seen[k];
    if (!o) { o = seen[k] = { key: k, date: date, c: x.c, p: x.p, s: x.s, start: sl.s, end: sl.e, label: ((ctx.sm[ctx.cm[x.c]] || {})[x.d] || {})[x.p] ? ctx.sm[ctx.cm[x.c]][x.d][x.p].label : 'P' + x.p, t: [] }; out.push(o); }
    (x.t || []).forEach(function (t) { if (o.t.indexOf(t) < 0) o.t.push(t); });
  });
  return out.sort(function (a, b) { return a.start - b.start || (a.c < b.c ? -1 : 1); });
}
function td_filled_(r) { return !!(r && (r.plan || r.homework || (r.links || []).length)); }
function td_state_(x, nowMin) { return nowMin < x.start ? 'up' : (nowMin < x.end ? 'now' : 'done'); }
function td_isOwn_(x) { return x.t.some(function (t) { return Auth.tids && Auth.tids[t]; }); }
/** A lesson the caller supervises (not his own): the administrator sees all; others the classes of their scope and the teachers of their department. */
function td_isTeam_(x) {
  if (Auth.role === 'admin') return true;
  if (Auth.ex && Auth.ex[x.c]) return false;
  return !!(inCls_(x.c) || x.t.some(function (t) { return Auth.hod && Auth.hod[t]; }));
}
function td_cap_(list) { return list.slice(0, TD_MAX); }

/** The caller's own day: lessons with their record / attendance state, what is not prepared for tomorrow, homework waiting for a mark. */
function td_own_(ctx, date, nowMin, all) {
  var tom = addDays_(date, 1), R = lp_rows_([date, tom]), A = lp_attCounts_(date), mine = all.filter(td_isOwn_);
  var lessons = mine.map(function (x) {
    var r = R[x.key], a = A[x.key];
    return { key: x.key, c: x.c, p: x.p, s: x.s, start: x.start, end: x.end, label: x.label, state: td_state_(x, nowMin), rec: td_filled_(r) ? (r.status === 'published' ? 2 : 1) : 0, att: a ? { n: a.n, absent: a.absent, late: a.late } : null };
  });
  var tomL = td_lessons_(ctx, tom).filter(td_isOwn_), tomNo = tomL.filter(function (x) { return !td_filled_(R[x.key]); }).length;
  // homework answers not marked yet, last days only
  var keys = {}, d, i;
  for (i = 0; i <= TD_HW_DAYS; i++) { d = addDays_(date, -i); (i ? td_lessons_(ctx, d) : all).filter(td_isOwn_).forEach(function (x) { keys[x.key] = x; }); }
  var cnt = {};
  Db.read('HwSub').forEach(function (r) { if ((r[5] === '' || r[5] == null) && keys[r[0]]) cnt[r[0]] = (cnt[r[0]] || 0) + 1; });
  var hw = Object.keys(cnt).map(function (k) { var x = keys[k]; return { key: k, date: x.date, c: x.c, s: x.s, n: cnt[k] }; })
    .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (a.c < b.c ? -1 : 1); });
  return {
    lessons: lessons,
    noPlan: lessons.filter(function (x) { return !x.rec; }).length,
    noAtt: lessons.filter(function (x) { return x.state !== 'up' && !x.att; }).length,
    tomorrow: { n: tomL.length, noPlan: tomNo },
    hw: { total: hw.reduce(function (s, z) { return s + z.n; }, 0), list: td_cap_(hw) }
  };
}

/** The lessons of the people the caller supervises: per teacher, how many lessons today have no plan / no attendance yet. */
function td_team_(ctx, date, nowMin, all) {
  var R = lp_rows_([date]), A = lp_attCounts_(date), per = {}, tot = { lessons: 0, noPlan: 0, noAtt: 0 };
  all.filter(function (x) { return !td_isOwn_(x) && td_isTeam_(x); }).forEach(function (x) {
    var noPlan = !td_filled_(R[x.key]), noAtt = td_state_(x, nowMin) !== 'up' && !A[x.key];
    tot.lessons++; if (noPlan) tot.noPlan++; if (noAtt) tot.noAtt++;
    x.t.forEach(function (t) {
      var o = per[t] = per[t] || { t: t, name: ctx.name[t] || t, lessons: 0, noPlan: 0, noAtt: 0 };
      o.lessons++; if (noPlan) o.noPlan++; if (noAtt) o.noAtt++;
    });
  });
  var rows = Object.keys(per).map(function (k) { return per[k]; }).filter(function (o) { return o.noPlan || o.noAtt; })
    .sort(function (a, b) { return (b.noAtt * 2 + b.noPlan) - (a.noAtt * 2 + a.noPlan) || (a.name < b.name ? -1 : 1); });
  return { total: tot, teachers: rows.length, rows: td_cap_(rows) };
}

/** Absence requests waiting for this person, and covers still open that he may fill. */
function td_abs_(ctx, date) {
  var pend = [], open = [], okAbs = {}, byAbs = {};
  ctx.abs.forEach(function (a) { byAbs[a.id] = a; okAbs[a.id] = a.status === 'approved' || a.status === 'prelim'; });
  ctx.abs.forEach(function (a) {
    if (a.date < date || (a.status !== 'pending' && a.status !== 'prelim')) return;
    var final = Auth.role === 'admin' || (Auth.can('abs_decide') && canJudge_(ctx, a));
    var prelim = a.status === 'pending' && Auth.can('abs_prelim') && isHod_(a.t);
    if (!final && !prelim) return;
    pend.push({ id: a.id, t: a.t, name: nameOf_(ctx, a.t), date: a.date, status: a.status, whole: a.items ? 0 : 1, n: absLessons_(ctx, a.t, a.date, a.items).length, step: final ? 'final' : 'prelim' });
  });
  pend.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.name < b.name ? -1 : 1); });
  ctx.covers.forEach(function (cv) {
    if (cv.status !== 'open' || cv.date < date || !okAbs[cv.abs] || !coverSeen_(ctx, cv) || !canCover_(cv)) return;
    var sl = slotOf_(ctx, cv.c, dowOf_(cv.date), cv.p);
    open.push({ id: cv.id, date: cv.date, c: cv.c, p: cv.p, s: cv.s, start: sl ? sl.s : 0, absent: cv.absent, name: nameOf_(ctx, cv.absent) });
  });
  open.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.start - b.start; });
  return { pending: { total: pend.length, list: td_cap_(pend) }, open: { total: open.length, list: td_cap_(open) } };
}
/** Covers given to the caller today (he replaces a colleague). */
function td_myCovers_(ctx, date) {
  var okAbs = {}; ctx.abs.forEach(function (a) { if (a.status === 'approved') okAbs[a.id] = 1; });
  return ctx.covers.filter(function (cv) { return cv.date === date && cv.status === 'assigned' && okAbs[cv.abs] && Auth.tids && Auth.tids[cv.sub]; })
    .map(function (cv) { var sl = slotOf_(ctx, cv.c, dowOf_(cv.date), cv.p); return { c: cv.c, p: cv.p, s: cv.s, start: sl ? sl.s : 0, end: sl ? sl.e : 0, name: nameOf_(ctx, cv.absent) }; })
    .sort(function (a, b) { return a.start - b.start; });
}
/** The one call of the dashboards. Read only. */
function api_myToday() {
  Auth.require();
  if (Auth.pending) throw new Error('Please finish registration first.');
  lpInit_();
  var ctx = absCtx_(), date = today_(), nowMin = toMin_(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'HH:mm'));
  var admin = Auth.role === 'admin', lp = admin || Auth.can('lp'), all = lp ? td_lessons_(ctx, date) : [];
  var out = { date: date, nowMin: nowMin, role: Auth.role, own: null, team: null, covers: td_myCovers_(ctx, date), abs: null };
  if (lp) {
    if (Auth.tids && Object.keys(Auth.tids).length && !admin) out.own = td_own_(ctx, date, nowMin, all);
    if (admin || Auth.role === 'hod' || Auth.role === 'coordinator') out.team = td_team_(ctx, date, nowMin, all);
  }
  if (admin || isApprover_()) out.abs = td_abs_(ctx, date);
  return out;
}

/* ---------------------------------------------------------------------------------------------------------------
 * Report "who is behind": per teacher in the caller's scope, over the last N days, how many lessons have no plan, no attendance,
 * and how many homework answers have waited three days or more for a mark. Read only; the same lesson data and the same scope
 * rule as the Home card (td_isTeam_), so a head of department sees his teachers, a coordinator his classes, the administrator all.
 * Teachers use their own card and are refused here.
 * ------------------------------------------------------------------------------------------------------------- */
var TD_BEHIND_DEF = 7, TD_BEHIND_MAX = 31, TD_HW_LATE_DAYS = 3, TD_BEHIND_ROWS = 200;

function api_lpBehind(days) {
  Auth.require();
  if (Auth.pending) throw new Error('Please finish registration first.');
  var admin = Auth.role === 'admin';
  if (!(admin || ((Auth.role === 'hod' || Auth.role === 'coordinator') && Auth.can('lp')))) throw new Error('Not allowed.');
  lpInit_();
  days = Math.floor(Number(days)); if (!(days >= 1)) days = TD_BEHIND_DEF; if (days > TD_BEHIND_MAX) days = TD_BEHIND_MAX;
  var ctx = absCtx_(), date = today_(), nowMin = toMin_(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'HH:mm'));
  var from = addDays_(date, -days), lateTo = addDays_(date, -TD_HW_LATE_DAYS), dates = [], i;
  for (i = days; i >= 0; i--) dates.push(addDays_(date, -i));
  var R = lp_rows_(dates), per = {}, keys = {}, tot = { lessons: 0, noPlan: 0, noAtt: 0, hwLate: 0 };
  function row(t) { return per[t] = per[t] || { t: t, name: ctx.name[t] || t, lessons: 0, noPlan: 0, noAtt: 0, hwLate: 0 }; }
  dates.forEach(function (dt) {
    var A = lp_attCounts_(dt);
    td_lessons_(ctx, dt).filter(function (x) { return !td_isOwn_(x) && td_isTeam_(x) && (dt < date || td_state_(x, nowMin) === 'done'); }).forEach(function (x) {
      var noPlan = !td_filled_(R[x.key]), noAtt = !A[x.key];
      tot.lessons++; if (noPlan) tot.noPlan++; if (noAtt) tot.noAtt++;
      if (dt <= lateTo) keys[x.key] = x;
      x.t.forEach(function (t) { var o = row(t); o.lessons++; if (noPlan) o.noPlan++; if (noAtt) o.noAtt++; });
    });
  });
  var cnt = {};
  Db.read('HwSub').forEach(function (r) { if ((r[5] === '' || r[5] == null) && keys[r[0]]) cnt[r[0]] = (cnt[r[0]] || 0) + 1; });
  Object.keys(cnt).forEach(function (k) { tot.hwLate += cnt[k]; keys[k].t.forEach(function (t) { row(t).hwLate += cnt[k]; }); });
  var rows = Object.keys(per).map(function (k) { return per[k]; }).filter(function (o) { return o.noPlan || o.noAtt || o.hwLate; })
    .sort(function (a, b) { return (b.noAtt * 2 + b.noPlan + b.hwLate) - (a.noAtt * 2 + a.noPlan + a.hwLate) || (a.name < b.name ? -1 : 1); });
  return { date: date, from: from, days: days, total: tot, teachers: rows.length, rows: rows.slice(0, TD_BEHIND_ROWS) };
}
