/** Lesson.gs - the lesson record (phase 5): one record per timetable lesson on one date = plan, type, Drive links, homework, publish rule, status.
 *  A "lesson" = the weekly Lessons row on a date (the timetable template x the date; special days may move or cancel it, see slotOn_).
 *  Key = date|class|period|subject. New sheet LessonPlans only; nothing existing is changed.
 *  Who: a teacher edits only the lessons he teaches (Auth.tids); the administrator any teacher's lessons; viewers and parents/students: no write.
 *  Publishing is computed when read (lp_visibleAt_), no trigger. Attachments = Drive links (real upload comes with the PHP version). */
var LP_COLS = ['Key', 'Date', 'Class', 'Period', 'Subject', 'Teacher', 'Plan', 'Type', 'Links', 'Homework', 'PublishMode', 'PublishAt', 'Status', 'By', 'At'];
var LP_TYPES = ['lesson', 'review', 'exam', 'activity'];           // explanation / revision / exam / activity
var LP_KINDS = ['exam', 'homework', 'worksheet', 'other'];       // what a link is: exam file / homework / worksheet / other
var LP_MODES = ['now', 'day', 'time', 'delay'];                    // as soon as published | lesson day 00:00 | lesson start time | N days after the lesson
var LP_FN = { api_lpDay: 1, api_lpWeek: 1, api_lpSave: 1 };

function lpInit_() { if (typeof SHEETS !== 'undefined' && !SHEETS.LessonPlans) SHEETS.LessonPlans = LP_COLS; }
function lp_canWrite_() { return !!Auth.user && ['admin', 'teacher', 'hod', 'coordinator'].indexOf(Auth.role) >= 0; }
function lp_dispatch_(fn, args) {
  if (!lp_canWrite_()) throw new Error('You do not have permission to do this.');
  return ({ api_lpDay: api_lpDay, api_lpWeek: api_lpWeek, api_lpSave: api_lpSave })[fn].apply(null, args || []);
}
function lp_date_(d) { d = String(d || '').trim(); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('Choose a valid date.'); return d; }
function lp_key_(date, c, p, s) { return date + '|' + c + '|' + p + '|' + s; }
/** the teacher ids whose lessons the caller may see: his own, or (administrator) the one asked for / everyone */
function lp_tids_(ctx, tid) {
  if (Auth.role === 'admin') { if (tid) return [String(tid)]; return Object.keys(ctx.name); }
  var mine = Object.keys(Auth.tids || {}); if (tid && mine.indexOf(String(tid)) < 0) throw new Error('You do not have permission to do this.');
  return tid ? [String(tid)] : mine;
}
function lp_rows_(dates) {
  var set = {}, out = {}; dates.forEach(function (d) { set[d] = 1; });
  Db.read('LessonPlans').forEach(function (r) { if (set[r[1]]) out[r[0]] = { key: r[0], plan: r[6], type: r[7], links: lp_links_(r[8]), homework: r[9], mode: r[10] || 'now', at: r[11], status: r[12] || 'draft', by: r[13], when: r[14] }; });
  return out;
}
function lp_links_(v) { try { var a = JSON.parse(v || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function lp_lessons_(ctx, tids, date) {
  var out = [], seen = {};
  tids.forEach(function (t) {
    absLessons_(ctx, t, date, null).forEach(function (x) {
      var k = lp_key_(date, x.c, x.p, x.s); if (seen[k]) { seen[k].teachers.push(t); return; }
      seen[k] = { key: k, c: x.c, p: x.p, s: x.s, g: x.g || '', start: x.start, end: x.end, label: x.label, teachers: [t] }; out.push(seen[k]);
    });
  });
  return out.sort(function (a, b) { return a.start - b.start || (a.c < b.c ? -1 : 1); });
}
/** one day: the caller's lessons with their records */
function api_lpDay(date, tid) {
  lpInit_(); date = lp_date_(date); var ctx = absCtx_(), tids = lp_tids_(ctx, tid), L = lp_lessons_(ctx, tids, date), R = lp_rows_([date]);
  L.forEach(function (x) { x.rec = R[x.key] || null; x.names = x.teachers.map(function (t) { return ctx.name[t] || t; }); });
  return { date: date, lessons: L, teachers: Auth.role === 'admin' ? Object.keys(ctx.name).map(function (t) { return { id: t, name: ctx.name[t] }; }) : [], types: LP_TYPES, modes: LP_MODES };
}
/** a week (from a Sunday-or-any date, 7 days): how many lessons per day and how many have a record */
function api_lpWeek(from, tid) {
  lpInit_(); from = lp_date_(from); var ctx = absCtx_(), tids = lp_tids_(ctx, tid), days = [], dates = [], i, p = from.split('-'), b = new Date(+p[0], +p[1] - 1, +p[2]);
  for (i = 0; i < 7; i++) { var d = new Date(b.getTime() + i * 86400000); dates.push(d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2)); }
  var R = lp_rows_(dates);
  dates.forEach(function (dt) { var L = lp_lessons_(ctx, tids, dt); days.push({ date: dt, total: L.length, filled: L.filter(function (x) { return R[x.key] && (R[x.key].plan || R[x.key].homework || R[x.key].links.length); }).length, published: L.filter(function (x) { return R[x.key] && R[x.key].status === 'published'; }).length }); });
  return { days: days };
}
function lp_cleanLinks_(a) {
  if (!Array.isArray(a)) return []; if (a.length > 20) throw new Error('At most 20 links per lesson.');
  return a.map(function (x) {
    var u = gr_clip_(x && x.url, 500), n = gr_clip_(x && x.name, 80), k = String((x && x.kind) || 'other'); if (!u) return null;
    if (LP_KINDS.indexOf(k) < 0) throw new Error('Unknown link kind.');
    if (!/^https:\/\/[^\s]+$/i.test(u)) throw new Error('A link must start with https://');
    return { url: u, name: n || u.replace(/^https:\/\//, '').slice(0, 60), kind: k };
  }).filter(Boolean);
}
/** o = {date, key, tid?, plan, type, links:[{url,name}], homework, mode, delay, status} ; the key must be a real lesson of the caller on that date */
function api_lpSave(o) {
  lpInit_(); o = o || {}; var date = lp_date_(o.date), ctx = absCtx_(), tids = lp_tids_(ctx, o.tid), L = lp_lessons_(ctx, tids, date), x = L.filter(function (z) { return z.key === o.key; })[0];
  if (!x) throw new Error('This lesson is not in your timetable on that date.');
  var type = String(o.type || 'lesson'); if (LP_TYPES.indexOf(type) < 0) throw new Error('Unknown lesson type.');
  var mode = String(o.mode || 'now'); if (LP_MODES.indexOf(mode) < 0) throw new Error('Unknown publish option.');
  var delay = 0; if (mode === 'delay') { delay = Math.floor(+o.delay); if (!(delay >= 0 && delay <= 60)) throw new Error('The delay must be 0-60 days.'); }
  var status = o.status === 'published' ? 'published' : 'draft', plan = String(o.plan == null ? '' : o.plan).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, 4000), hw = String(o.homework == null ? '' : o.homework).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, 2000);
  var links = lp_cleanLinks_(o.links), who = gr_who_(), now = gr_now_();
  return Db.lock(function () {
    var rows = Db.read('LessonPlans').filter(function (r) { return r[0] !== x.key; });
    rows.push([x.key, date, x.c, String(x.p), x.s, x.teachers.join(','), plan, type, JSON.stringify(links), hw, mode === 'delay' ? 'delay:' + delay : mode, '', status, who, now]);
    Db.replace('LessonPlans', rows); audit_(x.c, x.s, '-', 'lesson record saved', date + ' ' + status);
    var r2 = lp_rows_([date]); return { rec: r2[x.key] };
  });
}
/** Is the record visible to students / parents at nowMs? lesson = {date:'YYYY-MM-DD', startMin}. Pure function (phase 7 uses it). Draft = never. */
function lp_visibleAt_(rec, lesson, nowMs, tzOffsetMin) {
  if (!rec || rec.status !== 'published') return false;
  var p = String(lesson.date).split('-'), day0 = Date.UTC(+p[0], +p[1] - 1, +p[2]) - (tzOffsetMin || 0) * 60000, m = String(rec.mode || 'now'), at;
  if (m === 'now') return true;
  if (m === 'day') at = day0; else if (m === 'time') at = day0 + (+lesson.startMin || 0) * 60000;
  else if (/^delay:\d+$/.test(m)) at = day0 + (+m.split(':')[1]) * 86400000; else return false;
  return nowMs >= at;
}
