/** Lesson.gs - the lesson record (phase 5): one record per timetable lesson on one date = plan, type, Drive links, homework, publish rule, status.
 *  A "lesson" = the weekly Lessons row on a date (the timetable template x the date; special days may move or cancel it, see slotOn_).
 *  Key = date|class|period|subject. New sheet LessonPlans only; nothing existing is changed.
 *  Who: a teacher edits only the lessons he teaches (Auth.tids); the administrator any teacher's lessons; viewers and parents/students: no write.
 *  Publishing is computed when read (lp_visibleAt_), no trigger. Attachments = Drive links (real upload comes with the PHP version). */
var LP_COLS = ['Key', 'Date', 'Class', 'Period', 'Subject', 'Teacher', 'Plan', 'Type', 'Links', 'Homework', 'PublishMode', 'PublishAt', 'Status', 'By', 'At'];
var LP_TYPES = ['lesson', 'review', 'exam', 'activity'];           // explanation / revision / exam / activity
var LP_KINDS = ['exam', 'homework', 'worksheet', 'other'];       // what a link is: exam file / homework / worksheet / other
var LP_MODES = ['now', 'day', 'time', 'delay'];                    // as soon as published | lesson day 00:00 | lesson start time | N days after the lesson
var LA_COLS = ['Key', 'Date', 'Class', 'Subject', 'Student', 'Status', 'By', 'At'];   // attendance of one lesson (phase 6)
var LA_ST = ['present', 'absent', 'late'];
var HW_COLS = ['Key', 'Student', 'Link', 'Note', 'At', 'Grade', 'Comment', 'GradedBy', 'GradedAt'];   // one row per lesson + student: the child's answer to the homework, and the teacher's mark (phase 8.5)
var BH_COLS = ['Id', 'Date', 'Class', 'Student', 'Subject', 'Kind', 'Note', 'By', 'At', 'Key'];            // behaviour notes: Kind = positive | negative
var LP_FN = { api_lpDay: 1, api_lpWeek: 1, api_lpSave: 1, api_lpAtt: 1, api_lpAttSave: 1, api_lpAttStu: 1, api_hwList: 1, api_hwGrade: 1, api_bhAdd: 1, api_bhList: 1, api_bhDel: 1, api_bhStu: 1, api_lpDecide: 1, api_lpReqEdit: 1, api_lpPending: 1, api_lpHist: 1, api_lpTplSave: 1, api_lpTplList: 1, api_lpTplDel: 1, api_lpClone: 1, api_lxTrigger: 1, api_lpCloneTargets: 1, api_lpLockSet: 1 };

function lpBase_() { if (typeof SHEETS !== 'undefined') { if (!SHEETS.LessonPlans) SHEETS.LessonPlans = LP_COLS; if (!SHEETS.LessonAtt) SHEETS.LessonAtt = LA_COLS; if (!SHEETS.HwSub) SHEETS.HwSub = HW_COLS; if (!SHEETS.Behav) SHEETS.Behav = BH_COLS; } }
function lpInit_() { lpBase_(); if (typeof lxInit_ === 'function') lxInit_(); }   // the lesson sheets and the LessonX sheets always go together (lp_rows_ reads both); lxInit_ also calls lpBase_, no recursion
function lp_canWrite_() { return !!Auth.user && (Auth.role === 'admin' || Auth.can('lp')); }      // one central permission table (PERM_DEF.lp); defaults = teacher, head of department, coordinator
function lp_dispatch_(fn, args) {
  if (!lp_canWrite_()) throw new Error('You do not have permission to do this.');
  var base = ({ api_lpDay: api_lpDay, api_lpWeek: api_lpWeek, api_lpSave: api_lpSave, api_lpAtt: api_lpAtt, api_lpAttSave: api_lpAttSave, api_lpAttStu: api_lpAttStu, api_hwList: api_hwList, api_hwGrade: api_hwGrade, api_bhAdd: api_bhAdd, api_bhList: api_bhList, api_bhDel: api_bhDel, api_bhStu: api_bhStu });
  var f = base[fn] || (typeof LX_FN_ === 'function' ? LX_FN_()[fn] : null);
  if (!f) throw new Error('The lesson extras server file (LessonX.gs) is not installed yet.');
  return f.apply(null, args || []);
}
function lp_date_(d) { d = String(d || '').trim(); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error('Choose a valid date.'); return d; }
function lp_key_(date, c, p, s) { return date + '|' + c + '|' + p + '|' + s; }
/** the teacher ids whose lessons the caller may see: his own, or (administrator) the one asked for / everyone */
function lp_tids_(ctx, tid, view) {
  if (Auth.role === 'admin') { if (tid) return [String(tid)]; return Object.keys(ctx.name); }
  var mine = Object.keys(Auth.tids || {});
  if (view && Auth.role === 'hod') {      // a head of department may LOOK at the lesson record of his own teachers (read only: every write passes view = false)
    var seen = {}, all = mine.concat(Object.keys(Auth.hod || {})).filter(function (t) { if (seen[t]) return false; seen[t] = 1; return true; });
    if (tid && all.indexOf(String(tid)) < 0) throw new Error('You do not have permission to do this.');
    return tid ? [String(tid)] : all;
  }
  if (tid && mine.indexOf(String(tid)) < 0) throw new Error('You do not have permission to do this.');
  return tid ? [String(tid)] : mine;
}
function lp_rows_(dates) {
  var set = {}, out = {}; dates.forEach(function (d) { set[d] = 1; });
  Db.read('LessonPlans').forEach(function (r) { if (set[r[1]]) out[r[0]] = { key: r[0], plan: r[6], type: r[7], links: lp_links_(r[8]), homework: r[9], mode: r[10] || 'now', at: r[11], status: r[12] || 'draft', by: r[13], when: r[14] }; });
  if (typeof lx_attach_ === 'function') lx_attach_(out);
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
  lpInit_(); date = lp_date_(date); var ctx = absCtx_(), tids = lp_tids_(ctx, tid, true), L = lp_lessons_(ctx, tids, date), R = lp_rows_([date]), EXI = typeof lx_examIdx_ === 'function' ? lx_examIdx_(date) : null;
  var A = lp_attCounts_(date), HC = hw_counts_(date);
  L.forEach(function (x) { x.att = A[x.key] || null; x.hw = HC[x.key] || null; x.rec = R[x.key] || null; x.exams = EXI ? lx_examsOf_(EXI, x) : []; x.ready = typeof lx_ready_ === 'function' ? lx_ready_(x.rec, typeof lx_axOf_ === 'function' ? lx_axOf_(x.rec) : null) : ''; x.names = x.teachers.map(function (t) { return ctx.name[t] || t; }); x.ro = Auth.role === 'hod' && !x.teachers.some(function (t) { return Auth.tids && Auth.tids[t]; }); });
  return { date: date, lockDays: typeof lx_lockDays_ === 'function' ? lx_lockDays_() : 3, lessons: L, teachers: Auth.role === 'admin' || Auth.role === 'hod' ? (Auth.role === 'admin' ? Object.keys(ctx.name) : Object.keys(Auth.hod || {})).map(function (t) { return { id: t, name: ctx.name[t] || t }; }) : [], types: LP_TYPES, modes: LP_MODES };
}
/** a week (from a Sunday-or-any date, 7 days): how many lessons per day and how many have a record */
function api_lpWeek(from, tid) {
  lpInit_(); from = lp_date_(from); var ctx = absCtx_(), tids = lp_tids_(ctx, tid, true), days = [], dates = [], i, p = from.split('-'), b = new Date(+p[0], +p[1] - 1, +p[2]);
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
  var links = lp_cleanLinks_(o.links), who = gr_who_(), now = gr_now_(), LX = typeof lx_validate_ === 'function', xv = LX ? lx_validate_(o, x, date, type, status, hw) : null;
  return Db.lock(function () {
    var all = Db.read('LessonPlans'), oldPlan = all.filter(function (r) { return r[0] === x.key; })[0] || null, rows = all.filter(function (r) { return r[0] !== x.key; }), g = LX ? lx_gate_(x, date, oldPlan, type, status, xv, who, now) : null;
    var nr = [x.key, date, x.c, String(x.p), x.s, x.teachers.join(','), plan, type, JSON.stringify(links), hw, mode === 'delay' ? 'delay:' + delay : mode, '', status, who, now];
    rows.push(nr);
    Db.replace('LessonPlans', rows); if (LX) { lx_put_(g.row); lx_after_(x, g, oldPlan, nr, who, now); } audit_(x.c, x.s, '-', 'lesson record saved', date + ' ' + status);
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

/* ---------- attendance inside the lesson (phase 6) ---------- */
function lp_attCounts_(date) {
  var o = {}; Db.read('LessonAtt').forEach(function (r) { if (r[1] !== date) return; var c = o[r[0]] = o[r[0]] || { n: 0, absent: 0, late: 0 }; c.n++; if (r[5] === 'absent') c.absent++; else if (r[5] === 'late') c.late++; }); return o;
}
/** the students of the lesson's class (active; elective / enrolment rules of Exams & Grades are used when available) */
function lp_roster_(x) {
  var CF = null; try { CF = typeof gr_cfgRT_ === 'function' ? gr_cfgRT_() : null; } catch (e) { CF = null; }
  return Db.read('GrStudents').filter(function (r) {
    if (r[3] !== x.c || !/^a/i.test(r[11] || 'Active')) return false;
    try { if (CF && typeof gr_takes_ === 'function') return !!gr_takes_(r, x.s, CF, x.c); } catch (e) { }
    return true;
  }).map(function (r) { return { id: r[0], name: r[1], ar: r[2] || '' }; }).sort(function (a, b) { return a.name < b.name ? -1 : 1; });
}
function lp_find_(date, key, tid, view) { var ctx = absCtx_(), x = lp_lessons_(ctx, lp_tids_(ctx, tid, view), date).filter(function (z) { return z.key === key; })[0]; if (!x) throw new Error('This lesson is not in your timetable on that date.'); return x; }
/** roster + the saved marks of one lesson */
function api_lpAtt(date, key, tid) {
  lpInit_(); date = lp_date_(date); var x = lp_find_(date, key, tid, true), marks = {}, saved = false;
  Db.read('LessonAtt').forEach(function (r) { if (r[0] === key) { marks[r[4]] = r[5]; saved = true; } });
  return { key: key, roster: lp_roster_(x), marks: marks, saved: saved };
}
/** o = {date, key, tid?, marks: {studentId: present|absent|late}} ; students of the roster left out count as present */
function api_lpAttSave(o) {
  lpInit_(); o = o || {}; var date = lp_date_(o.date), x = lp_find_(date, o.key, o.tid), R = lp_roster_(x), ids = {}, m = o.marks || {}, who = gr_who_(), now = gr_now_();
  R.forEach(function (s) { ids[s.id] = 1; });
  Object.keys(m).forEach(function (id) { if (!ids[id]) throw new Error('A student is not in this class.'); if (LA_ST.indexOf(String(m[id])) < 0) throw new Error('Attendance must be present, absent or late.'); });
  if (!R.length) throw new Error('This class has no students yet.');
  return Db.lock(function () {
    var rows = Db.read('LessonAtt').filter(function (r) { return r[0] !== x.key; });
    R.forEach(function (s) { rows.push([x.key, date, x.c, x.s, s.id, m[s.id] || 'present', who, now]); });
    Db.replace('LessonAtt', rows); audit_(x.c, x.s, '-', 'lesson attendance saved', date + ' ' + R.length);
    var c = lp_attCounts_(date)[x.key]; return { att: c };
  });
}
/** attendance per student for the report card: { id: { taught, absent, late, pct, subjects: { Subject: { taught, absent, late } } } }. Administrator / Exams & Grades managers only. */
function api_lpAttStu(ids) {
  lpInit_(); if (!(Auth.role === 'admin' || (typeof gr_mgr_ === 'function' && gr_mgr_()))) throw new Error('You do not have permission to do this.');
  var want = {}, out = {}; (ids || []).slice(0, 2000).forEach(function (i) { want[String(i)] = 1; });
  Db.read('LessonAtt').forEach(function (r) {
    if (!want[r[4]]) return; var o = out[r[4]] = out[r[4]] || { taught: 0, absent: 0, late: 0, subjects: {} }, sj = o.subjects[r[3]] = o.subjects[r[3]] || { taught: 0, absent: 0, late: 0 };
    o.taught++; sj.taught++; if (r[5] === 'absent') { o.absent++; sj.absent++; } else if (r[5] === 'late') { o.late++; sj.late++; }
  });
  Object.keys(out).forEach(function (k) { var o = out[k]; o.pct = o.taught ? Math.round((o.taught - o.absent) / o.taught * 1000) / 10 : null; });
  return out;
}

/* ---------- what students and parents see (phase 7) ---------- */
/** the school's UTC offset in minutes (from the script time zone) */
function lp_tzMin_() { try { var m = /([+-])(\d{2}):?(\d{2})/.exec(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'Z')); return m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]) : 0; } catch (e) { return 0; } }
function lp_addDays_(d, n) { var p = d.split('-'), x = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n)); return x.getUTCFullYear() + '-' + ('0' + (x.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + x.getUTCDate()).slice(-2); }
/** One child's published lessons (parent / student only). from = first day (default: 14 days ago); 28 days are returned.
 *  Only lessons the teacher published AND whose publish rule has arrived; drafts, attendance and other classes never leave the server. */
function api_parLessons(studentId, from) {
  if (!par_ok_()) throw new Error('You do not have permission to do this.');
  lpInit_(); studentId = String(studentId || ''); if (!Auth.kids[studentId]) throw new Error('You do not have permission to do this.');
  var row = null; Db.read('GrStudents').forEach(function (r) { if (String(r[0]) === studentId && /^a/i.test(r[11] || 'Active')) row = r; });
  if (!row) throw new Error('This student is not on the school list.');
  var cls = row[3], now = Date.now(), tz = lp_tzMin_(), today = lp_localDate_(now, tz);
  from = from ? lp_date_(from) : lp_addDays_(today, -14);
  var dates = []; for (var i = 0; i < 28; i++) dates.push(lp_addDays_(from, i));
  var SB = {}; Db.read('HwSub').forEach(function (r) { if (String(r[1]) === studentId) SB[r[0]] = { link: r[2], note: r[3], at: r[4], grade: r[5], comment: r[6], gradedAt: r[8] }; });
  var ctx = absCtx_(), R = lp_rows_(dates), seen = {}, out = [], CF = null; try { CF = typeof gr_cfgRT_ === 'function' ? gr_cfgRT_() : null; } catch (e) { CF = null; }
  dates.forEach(function (date) {
    var dow = dowOf_(date);
    ctx.L.forEach(function (x) {
      if (x.c !== cls || x.d !== dow) return;
      var sl = slotOn_(ctx, x.c, x.d, x.p, date); if (!sl) return;
      var key = lp_key_(date, x.c, x.p, x.s), rec = R[key]; if (!rec || seen[key]) return; seen[key] = 1;
      if (!lp_visibleAt_(rec, { date: date, startMin: sl.s }, now, tz)) return;
      if (typeof lx_examOk_ === 'function' && !lx_examOk_(rec, lx_axOf_(rec))) return;     // an exam is shown only after its head of department approved it
      try { if (CF && typeof gr_takes_ === 'function' && !gr_takes_(row, x.s, CF, x.c)) return; } catch (e) { }
      out.push({ key: key, pub: rec.when || '', sub: SB[key] || null, date: date, p: x.p, s: x.s, start: sl.s, end: sl.e, teachers: (x.t || []).map(function (t) { return ctx.name[t] || t; }), type: rec.type, exam: rec.type === 'exam' && rec.x ? { start: rec.x.start, dur: rec.x.dur } : null, prepFor: rec.x ? rec.x.hwExam || '' : '', plan: rec.plan || '', homework: rec.homework || '', links: (rec.links || []).filter(function (l) { return /^https:\/\//i.test(l.url || ''); }).map(function (l) { return { url: l.url, name: l.name || '', kind: l.kind || 'other' }; }) });
    });
  });
  out.forEach(function (l) { if (l.type === 'exam') { l.prep = out.filter(function (h) { return h.prepFor === l.key; }).map(function (h) { return { key: h.key, date: h.date, homework: h.homework }; }); if (l.prep.length) l.prepNote = 'راجع واجب الحصة دي قبل ما تبدأ'; } });
  out.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : a.start - b.start; });
  var subj = {}; Db.read('Subjects').forEach(function (r) { subj[r[0]] = { color: String(r[1] || ''), icon: /^data:/.test(String(r[2] || '')) ? '' : String(r[2] || '').slice(0, 8) }; });
  return { cls: cls, from: from, to: dates[27], today: today, lessons: out.slice(0, 300), subj: subj };
}
function lp_localDate_(nowMs, tzMin) { var d = new Date(nowMs + tzMin * 60000); return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) + '-' + ('0' + d.getUTCDate()).slice(-2); }

/* ---------- homework answers, marks and behaviour notes (phase 8.5) ---------- */
function hw_counts_(date) {
  var o = {}; Db.read('HwSub').forEach(function (r) { if (String(r[0]).indexOf(date + '|') !== 0) return; var c = o[r[0]] = o[r[0]] || { n: 0, ng: 0 }; c.n++; if (r[5] === '' || r[5] == null) c.ng++; }); return o;
}
/** parent / student: hand in the homework of one lesson (a Drive link and / or a short note; both empty = just "done"). Until the teacher marks it, it can be sent again. */
function api_parSubmit(studentId, key, link, note) {
  if (!par_ok_()) throw new Error('You do not have permission to do this.');
  lpInit_(); studentId = String(studentId || ''); if (!Auth.kids[studentId]) throw new Error('You do not have permission to do this.');
  key = String(key || ''); var kp = key.split('|'); if (kp.length !== 4) throw new Error('Unknown lesson.');
  link = String(link || '').trim(); note = gr_clip_(note, 300); if (link && (!/^https:\/\/(drive|docs)\.google\.com\/[^\s\\]*$/i.test(link) || link.length > 500)) throw new Error('The link must be a Google Drive or Google Docs link (https://drive.google.com/...).');
  var seen = null, P = api_parLessons(studentId, kp[0]); P.lessons.forEach(function (l) { if (l.key === key) seen = l; });
  if (!seen) throw new Error('This lesson is not available.'); if (!String(seen.homework || '').trim()) throw new Error('This lesson has no homework.');
  if (seen.sub && seen.sub.grade !== '' && seen.sub.grade != null) throw new Error('The teacher already marked this homework.');
  var now = gr_now_();
  return Db.lock(function () {
    var old = Db.read('HwSub').filter(function (r) { return r[0] === key && String(r[1]) === studentId; })[0];   // re-checked inside the lock: a mark saved a moment ago must never be wiped
    if (old && old[5] !== '' && old[5] != null) throw new Error('The teacher already marked this homework.');
    var rows = Db.read('HwSub').filter(function (r) { return !(r[0] === key && String(r[1]) === studentId); }); rows.push([key, studentId, link, note, now, '', '', '', '']);
    Db.replace('HwSub', rows); return { ok: true, at: now };
  });
}
/** parent / student: the behaviour notes of one child, newest first */
function api_parBehavior(studentId) {
  if (!par_ok_()) throw new Error('You do not have permission to do this.'); lpInit_();
  studentId = String(studentId || ''); if (!Auth.kids[studentId]) throw new Error('You do not have permission to do this.');
  var ctx = absCtx_(), out = [], pos = 0, neg = 0;
  Db.read('Behav').forEach(function (r) { if (String(r[3]) !== studentId) return; if (r[5] === 'positive') pos++; else neg++; out.push({ date: r[1], subject: r[4], kind: r[5], note: r[6], by: ctx.name[r[7]] || '', at: r[8] }); });
  out.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  return { pos: pos, neg: neg, notes: out.slice(0, 40) };
}
/** teacher: the roster of the lesson with each child's answer */
function api_hwList(date, key, tid) {
  lpInit_(); date = lp_date_(date); var x = lp_find_(date, key, tid, true), S = {};
  Db.read('HwSub').forEach(function (r) { if (r[0] === x.key) S[String(r[1])] = { link: r[2], note: r[3], at: r[4], grade: r[5], comment: r[6] }; });
  var rec = lp_rows_([date])[x.key] || {};
  return { key: x.key, homework: rec.homework || '', roster: lp_roster_(x).map(function (s) { return { id: s.id, name: s.name, sub: S[String(s.id)] || null }; }) };
}
/** o = {date, key, tid?, id, grade, comment} - marks one answer; the child must have handed it in */
function api_hwGrade(o) {
  lpInit_(); o = o || {}; var date = lp_date_(o.date), x = lp_find_(date, o.key, o.tid), ok = lp_roster_(x).some(function (s) { return String(s.id) === String(o.id); });
  if (!ok) throw new Error('A student is not in this class.'); var grade = gr_clip_(o.grade, 10), comment = gr_clip_(o.comment, 300), who = gr_who_(), now = gr_now_();
  if (grade === '') throw new Error('Write the mark first.');
  return Db.lock(function () {
    var found = false, rows = Db.read('HwSub').map(function (r) { if (r[0] === x.key && String(r[1]) === String(o.id)) { found = true; r[5] = grade; r[6] = comment; r[7] = who; r[8] = now; } return r; });
    if (!found) throw new Error('This student has not handed it in.'); Db.replace('HwSub', rows); return { ok: true };
  });
}
/** o = {date, key, tid?, id, kind: positive|negative, note} */
function api_bhAdd(o) {
  lpInit_(); o = o || {}; var date = lp_date_(o.date), x = lp_find_(date, o.key, o.tid), ok = lp_roster_(x).some(function (s) { return String(s.id) === String(o.id); });
  if (!ok) throw new Error('A student is not in this class.'); if (['positive', 'negative'].indexOf(o.kind) < 0) throw new Error('The note must be positive or negative.');
  var id = Utilities.getUuid().slice(0, 8), who = gr_who_(), now = gr_now_();
  return Db.lock(function () { var rows = Db.read('Behav'); rows.push([id, date, x.c, String(o.id), x.s, o.kind, gr_clip_(o.note, 200), who, now, x.key]); Db.replace('Behav', rows); return { id: id }; });
}
/** the notes of this lesson */
function api_bhList(date, key, tid) {
  lpInit_(); date = lp_date_(date); var x = lp_find_(date, key, tid, true), out = [], me = gr_who_();
  Db.read('Behav').forEach(function (r) { if (!(r[9] ? r[9] === x.key : (r[1] === date && r[2] === x.c && r[4] === x.s))) return; out.push({ id: r[0], student: r[3], kind: r[5], note: r[6], mine: r[7] === me ? 1 : 0 }); });
  return out;
}
function api_bhDel(id) {
  lpInit_(); if (!lp_canWrite_()) throw new Error('You do not have permission to do this.'); var who = gr_who_();
  return Db.lock(function () { var hit = false, rows = Db.read('Behav').filter(function (r) { if (r[0] !== String(id)) return true; if (Auth.role !== 'admin' && r[7] !== who) throw new Error('You do not have permission to do this.'); hit = true; return false; }); if (!hit) throw new Error('Unknown note.'); Db.replace('Behav', rows); return { ok: true }; });
}
/** behaviour counts for the report card: { id: {pos, neg} } - administrator / Exams & Grades managers only */
function api_bhStu(ids) {
  lpInit_(); if (!(Auth.role === 'admin' || (typeof gr_mgr_ === 'function' && gr_mgr_()))) throw new Error('You do not have permission to do this.');
  var want = {}, out = {}; (ids || []).slice(0, 2000).forEach(function (i) { want[String(i)] = 1; });
  Db.read('Behav').forEach(function (r) { if (!want[String(r[3])]) return; var o = out[r[3]] = out[r[3]] || { pos: 0, neg: 0 }; if (r[5] === 'positive') o.pos++; else o.neg++; });
  return out;
}
