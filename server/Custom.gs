/** Custom.gs - academic year, exam / custom periods, school branding (stored as JSON settings) and Custom Timetables (exam schedules).
 *  Admin only. Settings keys: academic, examPeriods, brand (small JSON; the logo is a downsized data: image under ~45 KB so it fits a sheet cell).
 *  Sheets: CtTimetables [id, Name, Type, Year, Period, Start, End, Description, Status, Created]   Status draft|published|archived
 *          CtSessions   [id, Timetable, Date, Session, Start, End, Subject, Room, Students, Grade, Seats]  one row = one exam in one room (Grade may list several grades: 'G9, G10' = mixed committee; Seats = a range or a code, free text)
 *  Custom timetables never touch the weekly Lessons table. */

var CT_TYPES = ['exam', 'term', 'semester', 'quarter', 'special', 'other', 'activity', 'revision', 'event', 'training'];
/** A non-exam timetable (activity, revision, event, training, other): the room is optional, teachers are checked against their school timetable, blocked times and other custom timetables. */
function ctIsAct_(type) { return ['activity', 'revision', 'event', 'training', 'other'].indexOf(type) >= 0; }
function okDate_(s) { return s === '' || validDate_(s); }
function txt_(s, n) { return String(s == null ? '' : s).trim().slice(0, n || 120); }
function chkDate_(s, what) { s = txt_(s, 10); if (!okDate_(s)) throw new Error('Invalid date: ' + what); return s; }
function chkRange_(a, b, what) { if (a && b && a > b) throw new Error('The end date is before the start date: ' + what); }
function pickId_(x) { x = txt_(x, 24); return /^[A-Za-z0-9]{4,24}$/.test(x) ? x : uid_(); }

/** School calendar (stored in academic.holidays): type = holiday | exam | trip | other, scope = '' (the whole school) | a stage | a grade (G9) | a class. */
var CAL_TYPES_ = ['holiday', 'exam', 'trip', 'other'];
function calType_(x) { x = String(x || '').toLowerCase(); return CAL_TYPES_.indexOf(x) >= 0 ? x : 'holiday'; }
function calScope_(x) { x = String(x == null ? '' : x).split(',').map(function (s) { return txt_(s, 40); }).filter(function (s, i, a) { return s && s !== '*' && a.indexOf(s) === i; }).slice(0, 30); return x.join(','); }   // one scope or several, comma separated (note 65)
/** Terms of the academic year (phase 0, the only place where term dates live): [{code:'T1'..'T4', name, s, e, sem:1|2|0}].
 *  Codes are T1-T4, each once, kept in order. A term with both dates must be inside the year (and inside its semester when given) and must not overlap an earlier one. A term without dates is allowed (not set yet). */
function cleanTerms_(v, y) {
  var out = [], seen = {}, last = '';
  (Array.isArray(v) ? v : []).slice(0, 4).forEach(function (t) {
    t = t || {}; var code = txt_(t.code, 4).toUpperCase();
    if (!/^T[1-4]$/.test(code)) throw new Error('The term code must be T1, T2, T3 or T4.');
    if (seen[code]) throw new Error('The term ' + code + ' appears twice.'); seen[code] = 1;
    var s = chkDate_(t.s, code), e = chkDate_(t.e, code); chkRange_(s, e, code);
    if ((s && !e) || (e && !s)) throw new Error('Give both dates of ' + code + ' (start and end).');
    if (s) {
      if ((y.start && s < y.start) || (y.end && e > y.end)) throw new Error(code + ' must be inside the academic year.');
      if (last && s <= last) throw new Error(code + ' overlaps the term before it, or comes before it.');
      last = e;
    }
    var sem = parseInt(t.sem, 10); sem = sem === 1 || sem === 2 ? sem : 0;
    out.push({ code: code, name: txt_(t.name, 40) || code, s: s, e: e, sem: sem });
  });
  out.sort(function (a, b) { return a.code < b.code ? -1 : 1; });
  var pe = '';
  out.forEach(function (t) { if (!t.s) return; if (pe && t.s <= pe) throw new Error(t.code + ' overlaps the term before it, or comes before it.'); pe = t.e; });
  return out;
}
function cleanAcademic_(v) {
  v = v || {};
  var o = { name: txt_(v.name, 40), start: chkDate_(v.start, 'year start'), end: chkDate_(v.end, 'year end'), sem1: { s: chkDate_((v.sem1 || {}).s, 'semester 1'), e: chkDate_((v.sem1 || {}).e, 'semester 1') }, sem2: { s: chkDate_((v.sem2 || {}).s, 'semester 2'), e: chkDate_((v.sem2 || {}).e, 'semester 2') }, periods: [], holidays: [] };
  chkRange_(o.start, o.end, 'academic year'); chkRange_(o.sem1.s, o.sem1.e, 'semester 1'); chkRange_(o.sem2.s, o.sem2.e, 'semester 2');
  o.terms = cleanTerms_(v.terms, o);                                           // T1-T4: the ONE source of the term dates (phase 0)
  (v.periods || []).slice(0, 40).forEach(function (p) { var n = txt_(p.name, 60); if (!n) return; var r = { id: pickId_(p.id), name: n, type: ['term', 'quarter', 'other'].indexOf(p.type) >= 0 ? p.type : 'term', s: chkDate_(p.s, n), e: chkDate_(p.e, n) }; chkRange_(r.s, r.e, n); o.periods.push(r); });
  (v.holidays || []).slice(0, 300).forEach(function (p) {
    var n = txt_(p.name, 80); if (!n) return;
    var r = { id: pickId_(p.id), name: n, s: chkDate_(p.s, n), e: chkDate_(p.e, n), type: calType_(p.type), scope: calScope_(p.scope), note: txt_(p.note, 160) };
    if (r.type === 'other' && p.tn) r.tn = txt_(p.tn, 30);                      // a free type name (note 64)
    if (p.tids && p.tids.length) { var tk = {}; Db.read('Teachers').forEach(function (t) { tk[t[0]] = 1; }); r.tids = (p.tids || []).map(String).filter(function (x, i, a) { return tk[x] && a.indexOf(x) === i; }).slice(0, 30); if (!r.tids.length) delete r.tids; }   // teachers the event is assigned to (note 66)
    if (p.own) r.own = txt_(p.own, 60);                                         // published from a teacher's own calendar
    if (p.gr && typeof p.gr === 'object') r.gr = { n: Number(p.gr.n) || 0, subject: txt_(p.gr.subject, 60), type: txt_(p.gr.type, 30), term: txt_(p.gr.term, 20) };   // already sent to Exams & Grades
    if (p.per) r.per = 1;                                                       // already added to the exam periods
    if (!r.s) throw new Error('Invalid date: ' + n);
    if (!r.e) r.e = r.s;
    chkRange_(r.s, r.e, n); o.holidays.push(r);
  });
  return o;
}
/** Per-teacher timetable preferences: { teacherId: { run: max lessons in a row (0 = school default), gaps: max free periods a day (-1 = school default), off: [weekdays he prefers not to work] } }. Only teachers that differ from the defaults are kept. */
function cleanTprefs_(v) {
  var out = {}, n = 0, known = {};
  Db.read('Teachers').forEach(function (r) { known[String(r[0])] = 1; });
  for (var id in (v || {})) {
    if (n >= 600) break; if (!known[id]) continue; var p = v[id] || {};
    var run = parseInt(p.run, 10), gaps = parseInt(p.gaps, 10); run = isNaN(run) ? 0 : Math.max(0, Math.min(12, run)); gaps = isNaN(gaps) ? -1 : Math.max(-1, Math.min(8, gaps));
    var off = []; (p.off || []).forEach(function (d) { d = parseInt(d, 10); if (d >= 0 && d <= 6 && off.indexOf(d) < 0) off.push(d); }); off.sort();
    if (!run && gaps < 0 && !off.length) continue;
    out[id] = { run: run, gaps: gaps, off: off }; n++;
  }
  return out;
}
/** Teacher gender for mixed invigilation: { teacherId: 'M' | 'F' }. Anything else (or unknown teachers) is dropped. */
function cleanTgender_(v) {
  var out = {}, known = {}; Db.read('Teachers').forEach(function (r) { known[String(r[0])] = 1; });
  for (var id in (v || {})) { var g = String(v[id] == null ? '' : v[id]).toUpperCase().charAt(0); if (known[id] && (g === 'M' || g === 'F')) out[id] = g; }
  return out;
}
function cleanPeriods_(v) {
  var out = [], seen = {};
  (v || []).slice(0, 120).forEach(function (p) {
    var n = txt_(p.name, 80); if (!n) return;
    var r = { id: pickId_(p.id), name: n, kind: p.kind === 'custom' ? 'custom' : 'exam', type: txt_(p.type, 30), s: chkDate_(p.s, n), e: chkDate_(p.e, n), year: txt_(p.year, 20), desc: txt_(p.desc, 300), status: p.status === 'archived' ? 'archived' : 'active' };
    chkRange_(r.s, r.e, n);
    if (seen[r.id]) r.id = uid_(); seen[r.id] = 1; out.push(r);
  });
  return out;
}
function cleanBrand_(v) {
  v = v || {};
  var logo = String(v.logo || '');
  if (logo && !/^data:image\/(png|jpeg|svg\+xml);base64,[A-Za-z0-9+\/=]+$/.test(logo)) throw new Error('The logo must be a PNG, JPG or SVG image.');
  if (logo.length > 45000) throw new Error('The logo is too large. Use a smaller image.');
  var h = Math.max(20, Math.min(120, parseInt(v.logoH, 10) || 56));
  return { logo: logo, logoH: h, align: v.align === 'end' ? 'end' : 'start', nameAr: txt_(v.nameAr, 120), nameEn: txt_(v.nameEn, 120), address: txt_(v.address, 200), contact: txt_(v.contact, 200) };
}
/** Exam & custom periods, saved from Custom Timetables: the admin or anybody with the "ct" permission. */
function api_ctSavePeriods(val) {
  return guard_(function () {
    adminOnly_();
    var clean = cleanPeriods_(val);
    Db.lock(function () { setSetting_('examPeriods', clean); audit_('', '', '', 'Settings', 'examPeriods saved'); });
    return api_boot();
  });
}
/** Teachers' utilization report: per teacher the date of joining, a free "grade / role" text and a group name. */
function cleanTutil_(v) {
  var out = {}, n = 0;
  v = v || {};
  Object.keys(v).forEach(function (id) {
    var o = v[id] || {}, k = txt_(id, 40);
    if (!k || n >= 800) return;
    var r = { date: txt_(o.date, 20), role: txt_(o.role, 120), group: txt_(o.group, 80) };
    if (r.date || r.role || r.group) { out[k] = r; n++; }
  });
  return out;
}
/** Parallel / block groups (Settings > Subjects > Parallel & blocks): [{id, name, kind: 'parallel'|'block', n, members: [{c, s, g, t}]}]. A parallel group is one class split in groups; a block spreads over several classes. */
function cleanSubjPar_(v) {
  var out = [], ids = {};
  (Array.isArray(v) ? v : []).slice(0, 60).forEach(function (o) {
    o = o || {};
    var mem = (Array.isArray(o.members) ? o.members : []).slice(0, 12).map(function (m) {
      m = m || {}; return { c: txt_(m.c, 20), s: txt_(m.s, 80), g: txt_(m.g, 60), t: txt_(m.t, 40) };
    }).filter(function (m) { return m.c && m.s; });
    if (mem.length < 2) return;
    var kind = o.kind === 'block' ? 'block' : 'parallel';
    if (kind === 'parallel') { var c0 = mem[0].c; mem = mem.filter(function (m) { return m.c === c0; }); if (mem.length < 2) return; }
    var id = txt_(o.id, 24) || ('pb_' + uid_().slice(0, 6)); if (ids[id]) id += '_' + uid_().slice(0, 3); ids[id] = 1;
    var n = parseInt(o.n, 10); n = n >= 1 && n <= 10 ? n : 1;
    out.push({ id: id, name: txt_(o.name, 60) || (mem[0].s + ' / ' + mem[1].s), kind: kind, n: n, members: mem });
  });
  return out;
}
/** Special days (a short day, Ramadan...): [{id, name, s, e, days:[weekdays, empty = all], stages:[schedule names, empty = all], ov:{'Schedule|slot': {s:'HH:MM', e:'HH:MM'} | {off:1}}}].
 *  A period listed in ov changes its time or is cancelled on those dates; every other period stays as it is. */
function dayReal_(d) { var p = String(d).split('-'), x = new Date(+p[0], +p[1] - 1, +p[2]); return x.getFullYear() === +p[0] && x.getMonth() === +p[1] - 1 && x.getDate() === +p[2]; }
function cleanDayModes_(v) {
  var out = [], ids = {};
  (Array.isArray(v) ? v : []).slice(0, 40).forEach(function (o) {
    o = o || {}; var s = chkDate_(o.s, 'start'), e = chkDate_(o.e, 'end') || s; if (!s || !dayReal_(s) || !dayReal_(e)) return; chkRange_(s, e, o.name || 'special day');
    var days = []; (o.days || []).forEach(function (d) { d = parseInt(d, 10); if (d >= 0 && d <= 6 && days.indexOf(d) < 0) days.push(d); });
    var stages = []; (o.stages || []).slice(0, 40).forEach(function (n) { n = txt_(n, 60); if (n && stages.indexOf(n) < 0) stages.push(n); });
    var ov = {}, n = 0;
    Object.keys(o.ov || {}).forEach(function (k) {
      if (n >= 400) return; var x = o.ov[k] || {}, key = txt_(k, 80); if (!key || key.indexOf('|') < 1) return;
      if (x.off) { ov[key] = { off: 1 }; n++; return; }
      var st = txt_(x.s, 5), en = txt_(x.e, 5);
      if (/^\d{1,2}:\d{2}$/.test(st) && /^\d{1,2}:\d{2}$/.test(en) && toMin_(st) < toMin_(en)) { ov[key] = { s: ('0' + st).slice(-5), e: ('0' + en).slice(-5) }; n++; }
    });
    var id = txt_(o.id, 24); if (!/^[A-Za-z0-9_]{4,24}$/.test(id) || ids[id]) id = 'dm_' + uid_().slice(0, 6); ids[id] = 1;
    out.push({ id: id, name: txt_(o.name, 60) || 'Special day', s: s, e: e, days: days.sort(), stages: stages, ov: ov });
  });
  return out;
}
/** The changes that apply to a schedule on a date: { 'Schedule|slot': {s,e}|{off:1} } or null. Later special days win over earlier ones. */
function dayModeOv_(modes, date, schedule) {
  var res = null, dow = null;
  (modes || []).forEach(function (m) {
    if (!date || date < m.s || date > (m.e || m.s)) return;
    if (m.days && m.days.length) { if (dow === null) { var p = String(date).split('-'); dow = new Date(+p[0], +p[1] - 1, +p[2]).getDay(); } if (m.days.indexOf(dow) < 0) return; }
    if (m.stages && m.stages.length && m.stages.indexOf(schedule) < 0) return;
    Object.keys(m.ov || {}).forEach(function (k) { if (k.indexOf(schedule + '|') === 0) { res = res || {}; res[k] = m.ov[k]; } });
  });
  return res;
}
function cleanStagesOff_(v) {
  var out = []; (Array.isArray(v) ? v : []).slice(0, 40).forEach(function (n) { n = txt_(n, 60); if (n && out.indexOf(n) < 0) out.push(n); });
  return out;
}
function api_saveSettingsX(key, val, notify) {
  return guard_(function () {
    if (Auth.role !== 'admin') throw new Error('You do not have permission to do this.');
    var clean, before = [];
    if (key === 'academic') { clean = cleanAcademic_(val); try { before = (getSettings_().academic || {}).holidays || []; } catch (e) { before = []; } }
    else if (key === 'examPeriods') clean = cleanPeriods_(val);
    else if (key === 'brand') clean = cleanBrand_(val);
    else if (key === 'tprefs') clean = cleanTprefs_(val);
    else if (key === 'tgender') clean = cleanTgender_(val);
    else if (key === 'tutil') clean = cleanTutil_(val);
    else if (key === 'subjPar') clean = cleanSubjPar_(val);
    else if (key === 'stagesOff') clean = cleanStagesOff_(val);
    else if (key === 'dayModes') clean = cleanDayModes_(val);
    else throw new Error('Unknown setting.');
    Db.lock(function () {
      setSetting_(key, clean); audit_('', '', '', 'Settings', key + ' saved');
      if (key === 'academic' && notify) calNotify_(before, clean.holidays);
    });
    return api_boot();
  });
}
/** What changed in the school calendar (added / edited / deleted), as the items of ONE notification (Kind 'calendar'). */
function calDiff_(before, after) {
  var B = {}, items = [];
  (before || []).forEach(function (x) { if (x && x.id) B[x.id] = x; });
  var seen = {};
  (after || []).forEach(function (x) {
    seen[x.id] = 1; var o = B[x.id];
    var sig = function (z) { return [z.name, z.s, z.e, z.type || 'holiday', z.scope || '', z.tn || '', (z.tids || []).join(',')].join('~'); };
    if (!o) items.push({ a: 'add', name: x.name, s: x.s, e: x.e, type: x.type, scope: x.scope, tids: x.tids || [] });
    else if (sig(o) !== sig(x)) items.push({ a: 'edit', name: x.name, s: x.s, e: x.e, type: x.type, scope: x.scope, tids: x.tids || [] });
  });
  (before || []).forEach(function (o) { if (o && o.id && !seen[o.id]) items.push({ a: 'del', name: o.name, s: o.s, e: o.e, type: o.type || 'holiday', scope: o.scope || '', tids: o.tids || [] }); });
  return items;
}
function calNotify_(before, after) {
  var items = calDiff_(before, after); if (!items.length) return;
  var more = Math.max(0, items.length - 12); items = items.slice(0, 12);
  Db.append('Notifications', [[String(Date.now()), now_(), Auth.who(), 'calendar', '', '', JSON.stringify({ ev: { k: 'cal', date: '', name: '', items: items, more: more } }), '']]);
}

/* ---------- custom timetables ---------- */
function ttOf_(r) { return { id: r[0], name: r[1], type: r[2], year: r[3], period: r[4], start: r[5], end: r[6], desc: r[7], status: r[8], created: r[9], locked: r[10] || '', rules: ivRules_((function () { try { return JSON.parse(r[11] || '{}'); } catch (e) { return {}; } })()) }; }
function sesOf_(r) { return { id: r[0], tt: r[1], date: r[2], session: r[3], start: r[4], end: r[5], subject: r[6], room: r[7], students: r[8], grade: r[9], seats: r[10] || '' }; }
function sesRow_(s) { return [s.id, s.tt, s.date, s.session, s.start, s.end, s.subject, s.room, s.students, s.grade, s.seats || '']; }
function adminOnly_() { Auth.require(); if (Auth.role !== 'admin' && !Auth.can('ct')) throw new Error('You do not have permission to do this.'); }
function ctPublic_() { return { timetables: Db.read('CtTimetables').map(ttOf_), sessions: Db.read('CtSessions').map(sesOf_) }; }
/** Duties the caller may see (any signed-in user): invigilation of PUBLISHED timetables only.
 *  Admin = everybody.  Others = teacher ids in their scope (their own) + the teachers of a head of department. */
function api_myDuties() {
  Auth.require();
  var isAdmin = Auth.role === 'admin', mine = {}, k;
  for (k in (Auth.tids || {})) mine[k] = 1;
  for (k in (Auth.hod || {})) mine[k] = 1;
  var me = {}; for (k in (Auth.tids || {})) me[k] = 1;
  var tts = {}; Db.read('CtTimetables').forEach(function (r) { var t = ttOf_(r); if (t.status === 'published') tts[t.id] = t; });
  var ses = {}; Db.read('CtSessions').forEach(function (r) { if (tts[r[1]]) ses[r[0]] = sesOf_(r); });
  var names = {}; Db.read('Teachers').forEach(function (r) { names[r[0]] = r[1] || r[0]; });
  var out = [];
  Db.read('CtAssign').forEach(function (r) {
    var a = asOf_(r); if (!tts[a.tt]) return; if (!isAdmin && !mine[a.t]) return;
    var d = { tt: a.tt, ttName: tts[a.tt].name, teacher: a.t, name: names[a.t] || a.t, mine: !!me[a.t], type: a.type === 'reserve' ? 'reserve' : 'main', date: a.date, start: '', end: '', session: '', subject: '', room: '', grade: '' };
    if (d.type === 'main') { var s = ses[a.slot]; if (!s) return; d.date = s.date; d.start = s.start; d.end = s.end; d.session = s.session; d.subject = s.subject; d.room = s.room; d.grade = s.grade; }
    else { var p = String(a.key || '').split('|'); d.date = p[0] || a.date; d.start = p[1] || ''; d.end = p[2] || ''; }
    out.push(d);
  });
  out.sort(function (x, y) { return x.date < y.date ? -1 : x.date > y.date ? 1 : (x.start < y.start ? -1 : x.start > y.start ? 1 : 0); });
  var roles = [];
  Db.read('CtTimetables').forEach(function (r) {
    var t = ttOf_(r); if (!tts[t.id]) return; var R = ivRules_(t.rules);
    R.roles.forEach(function (x) { if (isAdmin || mine[x.t]) roles.push({ tt: t.id, ttName: t.name, role: x.name, teacher: x.t, name: names[x.t] || x.t, mine: !!me[x.t], rooms: x.rooms, note: x.note }); });
  });
  return { duties: out, roles: roles, hod: Object.keys(Auth.hod || {}).length > 0, admin: isAdmin };
}
function api_ctBoot() { adminOnly_(); return ctScoped_(ctPublic_()); }
function api_ctSaveTimetable(o) {
  adminOnly_(); o = o || {};
  var name = txt_(o.name, 100); if (!name) throw new Error('Enter a name for the timetable.');
  var r = [pickId_(o.id), name, CT_TYPES.indexOf(o.type) >= 0 ? o.type : 'exam', txt_(o.year, 20), txt_(o.period, 80), chkDate_(o.start, 'start'), chkDate_(o.end, 'end'), txt_(o.desc, 500), ['draft', 'published', 'archived'].indexOf(o.status) >= 0 ? o.status : 'draft', now_()];
  chkRange_(r[5], r[6], name);
  Db.lock(function () {
    var all = Db.read('CtTimetables'), i = -1; all.forEach(function (x, k) { if (x[0] === r[0]) i = k; });
    if (i >= 0) { r[9] = all[i][9]; r[10] = all[i][10] || ''; r[11] = all[i][11] || ''; all = all.slice(); all[i] = r; } else all = all.concat([r.concat(['', ctIsAct_(r[2]) ? JSON.stringify({ mainPerRoom: 1, reservePerSession: 0, avoidOwnSubject: false, avoidOwnClass: false }) : ''])]);
    Db.replace('CtTimetables', all); audit_('', '', '', 'Custom timetable', (i >= 0 ? 'edited ' : 'created ') + name);
  });
  return ctPublic_();
}
function api_ctDelete(id) {
  adminOnly_();
  Db.lock(function () {
    ctSnap_(id, 'before delete');
    Db.replace('CtTimetables', Db.read('CtTimetables').filter(function (r) { return r[0] !== id; }));
    Db.replace('CtSessions', Db.read('CtSessions').filter(function (r) { return r[1] !== id; }));
    Db.replace('CtAssign', Db.read('CtAssign').filter(function (r) { return r[1] !== id; }));
    audit_('', '', '', 'Custom timetable', 'deleted ' + id);
  });
  return ctPublic_();
}
/** Several grades in one cell ("G9 / G10", "G9، G10", "G9 + G10") -> "G9, G10" (no repeats). */
function gradeList_(g) {
  var seen = {}, out = [];
  String(g == null ? '' : g).split(/[,;\/+&\u060C\u061B\n]|\s+and\s+|\s+\u0648\s+/i).forEach(function (x) { x = txt_(x, 30); if (x && !seen[key_(x)]) { seen[key_(x)] = 1; out.push(x); } });
  return out.slice(0, 12);
}
/** How many students a seat list stands for: "1001-1030" = 30, "1001-1010, 1015" = 11, "A101-A130" = 30. null = cannot be counted (a free code). */
function seatCount_(sv) {
  var parts = String(sv == null ? '' : sv).split(/[,;\u060C\n]+/).map(function (x) { return x.trim(); }).filter(Boolean), n = 0, i, m;
  if (!parts.length) return null;
  for (i = 0; i < parts.length; i++) {
    var p = parts[i].replace(/[\u0660-\u0669]/g, function (d) { return '\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669'.indexOf(d); });
    if ((m = /^(\D*?)(\d+)\s*(?:-|\u2013|\u2014|to)\s*(\D*?)(\d+)$/i.exec(p)) && (m[3] === '' || m[3] === m[1])) { var a = parseInt(m[2], 10), b = parseInt(m[4], 10); if (b < a) return null; n += b - a + 1; }
    else if (/^\D*\d+$/.test(p)) n++;
    else return null;
  }
  return n > 0 && n <= 9999 ? n : null;
}
/** One exam row, checked and normalised. Throws with the reason (the browser shows it next to the row).
 *  Students = a head count. If it is not a plain number (a range like 1001-1030, or a code) it is kept as the Seats text and the count is worked out when possible. */
function cleanSession_(s, tt) {
  var date = txt_(s.date, 10), st = txt_(s.start, 5), en = txt_(s.end, 5), subj = txt_(s.subject, 80), room = txt_(s.room, 40);
  if (!validDate_(date)) throw new Error('Invalid date');
  if (!/^\d{1,2}:\d{2}$/.test(st) || !/^\d{1,2}:\d{2}$/.test(en)) throw new Error('Invalid time');
  if (toMin_(st) >= toMin_(en)) throw new Error('The end time must be after the start time');
  var act = !!(s.loose || (tt && ctIsAct_(tt.type)));
  if (!subj) throw new Error(act ? 'The activity name is missing' : 'Subject is missing');
  if (!room && !act) throw new Error('Room is missing');
  var n = String(s.students == null ? '' : s.students).trim(), seats = txt_(s.seats, 120);
  if (n !== '' && !/^\d{1,4}$/.test(n)) { if (!seats) seats = txt_(n, 120); n = ''; }
  if (n === '' && seats) { var cnt = seatCount_(seats); if (cnt != null) n = String(cnt); }
  if (tt && tt.start && date < tt.start) throw new Error('Before the timetable start date');
  if (tt && tt.end && date > tt.end) throw new Error('After the timetable end date');
  return { id: pickId_(s.id), tt: tt ? tt.id : '', date: date, session: txt_(s.session, 40), start: ('0' + st).slice(-5), end: ('0' + en).slice(-5), subject: subj, room: room, students: n, grade: gradeList_(s.grade).join(', '), seats: seats };
}
function sesKey_(s) { return [s.date, s.start, key_(s.subject), key_(s.room)].join('|'); }
function findTt_(id) { var t = null; Db.read('CtTimetables').forEach(function (r) { if (r[0] === id) t = ttOf_(r); }); if (!t) throw new Error('Timetable not found.'); return t; }
/** Check rows without saving: { ok:[clean rows], errors:[{i, msg}], dups:[i] }. dup = already saved, or repeated inside the file. */
function ctCheck_(tt, rows) {
  var have = {}; Db.read('CtSessions').forEach(function (r) { if (r[1] === tt.id) have[sesKey_(sesOf_(r))] = 1; });
  var res = { ok: [], errors: [], dups: [] }, seen = {};
  (rows || []).slice(0, 2000).forEach(function (s, i) {
    var c; try { c = cleanSession_(s, tt); } catch (e) { res.errors.push({ i: i, msg: String(e.message || e) }); return; }
    var k = sesKey_(c); if (have[k] || seen[k]) { res.dups.push(i); return; }
    seen[k] = 1; res.ok.push(c);
  });
  return res;
}
function api_ctImportCheck(ttId, rows) { adminOnly_(); var r = ctCheck_(findTt_(ttId), rows); return { ok: r.ok.length, errors: r.errors, dups: r.dups }; }
function api_ctImport(ttId, rows) {
  adminOnly_(); var tt = findTt_(ttId), r = ctCheck_(tt, rows);
  if (r.errors.length) throw new Error('Fix the ' + r.errors.length + ' rows with errors first (row ' + (r.errors[0].i + 1) + ': ' + r.errors[0].msg + ').');
  if (r.ok.length) ctSnap_(ttId, 'before import');
  Db.lock(function () { if (r.ok.length) Db.append('CtSessions', r.ok.map(sesRow_)); audit_('', '', '', 'Custom timetable', 'imported ' + r.ok.length + ' exam rows into ' + tt.name); });
  var out = ctPublic_(); out.added = r.ok.length; out.skipped = r.dups.length; return out;
}
/** Replace ALL exam rows of one timetable (after editing in the browser). */
function api_ctSaveSessions(ttId, rows) {
  adminOnly_(); var tt = findTt_(ttId), clean = [], seen = {};
  (rows || []).slice(0, 2000).forEach(function (s, i) {
    var c; try { c = cleanSession_(s, tt); } catch (e) { throw new Error('Row ' + (i + 1) + ': ' + (e.message || e)); }
    var k = sesKey_(c); if (seen[k]) throw new Error('Row ' + (i + 1) + ': the same exam appears twice.'); seen[k] = 1; clean.push(c);
  });
  ctSnap_(ttId, 'before saving the exam rows');
  Db.lock(function () {
    var keep = Db.read('CtSessions').filter(function (r) { return r[1] !== ttId; });
    Db.replace('CtSessions', keep.concat(clean.map(sesRow_))); audit_('', '', '', 'Custom timetable', 'saved ' + clean.length + ' exam rows of ' + tt.name);
  });
  return ctPublic_();
}

/* ---------- backup and recovery ----------
 *  A snapshot = { tt: the CtTimetables row, sessions: [rows], assigns: [rows] } as JSON, stored in CtBackup in parts (a sheet cell holds 50000 chars at most).
 *  Snapshots are taken automatically before anything that rewrites a lot (generate, replace, import, save of the exam rows, restore, delete) and on demand.
 *  The newest CT_KEEP snapshots of each timetable are kept. A snapshot can bring back a deleted timetable. The admin can also download / upload a snapshot file. */
var CT_KEEP = 15, CT_PART = 40000;
function ctSnapData_(ttId) {
  var tt = null; Db.read('CtTimetables').forEach(function (r) { if (r[0] === ttId) tt = r; });
  if (!tt) return null;
  return { v: 1, tt: tt, sessions: Db.read('CtSessions').filter(function (r) { return r[1] === ttId; }), assigns: Db.read('CtAssign').filter(function (r) { return r[1] === ttId; }) };
}
/** Never blocks the operation that calls it. Returns the snapshot id or ''. */
function ctSnap_(ttId, why) {
  try {
    var d = ctSnapData_(ttId); if (!d) return '';
    var js = JSON.stringify(d), parts = [], i, id = uid_(), meta = JSON.stringify({ name: d.tt[1], ns: d.sessions.length, na: d.assigns.length, locked: d.tt[10] || '' });
    for (i = 0; i < js.length; i += CT_PART) parts.push(js.slice(i, i + CT_PART));
    if (!parts.length) parts.push('');
    var rows = parts.map(function (p, k) { return [id, ttId, now_(), Auth.who(), txt_(why, 120), k, parts.length, k ? '' : meta, p]; });
    Db.lock(function () {
      var all = Db.read('CtBackup').concat(rows), ids = [], seen = {};
      all.forEach(function (r) { if (r[1] === ttId && !seen[r[0]]) { seen[r[0]] = 1; ids.push(r[0]); } });
      var drop = {}; ids.slice(0, Math.max(0, ids.length - CT_KEEP)).forEach(function (x) { drop[x] = 1; });
      Db.replace('CtBackup', all.filter(function (r) { return !drop[r[0]]; }));
    });
    return id;
  } catch (e) { return ''; }
}
function ctSnapList_() {
  var out = [], by = {}, tts = {}; Db.read('CtTimetables').forEach(function (r) { tts[r[0]] = 1; });
  Db.read('CtBackup').forEach(function (r) {
    if (+r[5] === 0) { var m = {}; try { m = JSON.parse(r[7] || '{}'); } catch (e) { } by[r[0]] = { n: out.length, id: r[0], tt: r[1], time: r[2], by: r[3], why: r[4], name: m.name || '', ns: m.ns || 0, na: m.na || 0, parts: +r[6] || 1, have: 1, gone: tts[r[1]] ? 0 : 1 }; out.push(by[r[0]]); }
    else if (by[r[0]]) by[r[0]].have++;
  });
  return out.filter(function (x) { return x.have === x.parts; }).sort(function (a, b) { return a.time < b.time ? 1 : a.time > b.time ? -1 : b.n - a.n; });
}
function ctSnapLoad_(id) {
  var rows = Db.read('CtBackup').filter(function (r) { return r[0] === id; }).sort(function (a, b) { return a[5] - b[5]; });
  if (!rows.length || rows.length !== (+rows[0][6])) throw new Error('Backup not found or incomplete.');
  try { return JSON.parse(rows.map(function (r) { return r[8]; }).join('')); } catch (e) { throw new Error('This backup is damaged.'); }
}
/** The data of a snapshot or of an uploaded file, checked. Throws with the reason; nothing is trusted. */
function ctCheckSnap_(d) {
  if (!d || d.v !== 1 || !d.tt || !d.tt[0]) throw new Error('This is not a timetable backup file.');
  var tt = d.tt.slice(0, 12); while (tt.length < 12) tt.push('');
  tt = tt.map(function (x) { return String(x == null ? '' : x).slice(0, 2000); });
  if (!/^[A-Za-z0-9]{4,24}$/.test(tt[0])) throw new Error('This is not a timetable backup file.');
  var ses = (d.sessions || []).slice(0, 2000).map(function (r, i) {
    var s; try { s = cleanSession_({ id: r[0], date: r[2], session: r[3], start: r[4], end: r[5], subject: r[6], room: r[7], students: r[8], grade: r[9], seats: r[10], loose: 1 }, null); } catch (e) { throw new Error('Backup row ' + (i + 1) + ': ' + e.message); }
    s.tt = tt[0]; return sesRow_(s);
  });
  var as = (d.assigns || []).slice(0, 20000).map(function (r) {
    var type = r[6] === 'reserve' ? 'reserve' : 'main';
    if (!/^[A-Za-z0-9]{4,24}$/.test(String(r[0])) || !validDate_(String(r[3]))) throw new Error('A backup assignment is not valid.');
    return [String(r[0]), tt[0], type === 'reserve' ? '' : String(r[2]).slice(0, 24), String(r[3]), String(r[4]).slice(0, 40), String(r[5]).slice(0, 40), type, r[7] === 'yes' ? 'yes' : '', String(r[8] || '').slice(0, 80), String(r[9] || '').slice(0, 30)];
  });
  try { JSON.parse(tt[11] || '{}'); } catch (e) { tt[11] = ''; }
  return { tt: tt, sessions: ses, assigns: as };
}
function api_ctBackups() { adminOnly_(); return { backups: ctSnapList_() }; }
function api_ctBackupNow(ttId, why) {
  adminOnly_(); findTt_(ttId);
  var id = ctSnap_(ttId, txt_(why, 100) || 'manual backup'); if (!id) throw new Error('The backup could not be saved.');
  audit_('', '', '', 'Custom timetable', 'backup of ' + ttId); return { backups: ctSnapList_(), id: id };
}
/** The whole snapshot as an object: the browser saves it as a .json file. */
function api_ctExport(ttId) { adminOnly_(); findTt_(ttId); return { file: ctSnapData_(ttId) }; }
/** Restore a snapshot (src.snap = id) or an uploaded file (src.data). The current state is backed up first. A deleted timetable is created again.
 *  A finally-locked timetable is only restored with override (admin confirmation). */
function api_ctRestore(src, override) {
  adminOnly_(); src = src || {};
  var d = ctCheckSnap_(src.snap ? ctSnapLoad_(String(src.snap)) : src.data), id = d.tt[0], exists = null;
  Db.read('CtTimetables').forEach(function (r) { if (r[0] === id) exists = ttOf_(r); });
  if (exists && exists.locked === 'final' && !override) throw new Error('LOCKED: the final allocation is locked. Unlock it, or confirm the change as the administrator.');
  if (exists) ctSnap_(id, 'before restore');
  Db.lock(function () {
    var tts = Db.read('CtTimetables').filter(function (r) { return r[0] !== id; });
    Db.replace('CtTimetables', tts.concat([d.tt]));
    Db.replace('CtSessions', Db.read('CtSessions').filter(function (r) { return r[1] !== id; }).concat(d.sessions));
    Db.replace('CtAssign', Db.read('CtAssign').filter(function (r) { return r[1] !== id; }).concat(d.assigns));
    audit_('', '', '', 'Custom timetable', 'restored ' + d.tt[1] + ' (' + d.sessions.length + ' exam rows, ' + d.assigns.length + ' duties)');
  });
  var out = ctPublic_(); out.backups = ctSnapList_(); out.restored = id; return out;
}
