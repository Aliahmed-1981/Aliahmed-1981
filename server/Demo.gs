/** Demo.gs - a ready-made demo pack (DEV only) built on the Smart demo class: teachers, timetable, accounts, attendance, lesson plans, homework,
 *  behaviour notes, teacher absences, term exams that parents can see.  Everything is marked so that ONE call removes it without touching real data.
 *
 *  GUARD: administrator AND the Settings row  demoEnabled = true  (add it by hand in the Settings sheet of the DEV spreadsheet; never on PROD).
 *  Marks:  teachers DT-01..03 | accounts "demo.*" | students DEMO-01..20 | exams XDEMO-* | class SM_DEMO_CLASS (Smart.gs) | Settings row demoPack.
 *  Passwords are random and shown ONCE (never stored in clear). The pack never writes WeeklyReq, so the real timetable generation is not affected. */
var DEMO_PREFIX = 'demo.';
var DEMO_TEACHERS = [['DT-01', 'أ. هاني (عربي) - تجريبي'], ['DT-02', 'أ. منى (رياضيات) - تجريبي'], ['DT-03', 'Ms. Sara (English) - Demo']];
var DEMO_SUBJ = ['عربي', 'رياضيات', 'إنجليزي'];
var DEMO_PLAN = ['شرح الدرس الجديد وتدريبات على السبورة', 'مراجعة الدرس السابق وحل أسئلة الكتاب', 'نشاط جماعي وتقييم قصير'];
var DEMO_HW = ['حل تمارين الصفحة 12', 'كتابة فقرة من 5 أسطر', 'حفظ كلمات الوحدة'];

function demo_isAdmin_() { Auth.require(); if (Auth.role !== 'admin') throw new Error('Only an administrator can use the demo pack.'); }
function demo_on_() { var v = getSettings_().demoEnabled; return v === true || /^(true|yes|1)$/i.test(String(v)); }
function demo_guard_() { demo_isAdmin_(); if (!demo_on_()) throw new Error('The demo pack is switched off on this copy. Add a row to the Settings sheet: Key = demoEnabled, Value = true (DEV copy only).'); }
function demo_isDT_(t) { return /^DT-0[1-3]$/.test(String(t)); }
function demo_cls_() { return SM_DEMO_CLASS; }
function demo_pack_() { var v = getSettings_().demoPack; return v && typeof v === 'object' ? v : null; }

/** counts of what exists now (administrator only; works even when the pack is switched off, so the page can say how to switch it on) */
function api_demoStatus() {
  demo_isAdmin_(); lpInit_(); var cls = demo_cls_(), P = demo_pack_();
  var n = function (rows, f) { return rows.filter(f).length; };
  return {
    enabled: demo_on_(), made: P ? P.made : '', cls: cls, warnings: P && P.warnings || [],
    students: n(Db.read('GrStudents'), function (r) { return /^DEMO-/.test(r[0]); }),
    teachers: n(Db.read('Teachers'), function (r) { return demo_isDT_(r[0]); }),
    lessons: n(Db.read('Lessons'), function (r) { return r[1] === cls; }),
    accounts: n(Db.read('Users'), function (r) { return key_(r[11]).indexOf(DEMO_PREFIX) === 0; }),
    absences: n(Db.read('Absences'), function (r) { return demo_isDT_(r[1]); }),
    exams: n(Db.read('GrExams'), function (r) { return /^XDEMO-/.test(r[0]); }),
    attendance: n(Db.read('LessonAtt'), function (r) { return r[2] === cls; }),
    plans: n(Db.read('LessonPlans'), function (r) { return r[2] === cls; }),
    behaviour: n(Db.read('Behav'), function (r) { return r[2] === cls; })
  };
}

/** school days: [{date, dow}] going back from today (count) or forward from tomorrow (count) */
function demo_days_(back, count) {
  var days = (getSettings_().days || DEFAULTS.days).map(Number), out = [], d = back ? today_() : addDays_(today_(), 1), i;
  for (i = 0; i < 60 && out.length < count; i++, d = addDays_(d, back ? -1 : 1)) if (days.indexOf(dowOf_(d)) >= 0) out.push({ date: d, dow: dowOf_(d) });
  return out;
}

/** removes ONLY demo rows. Safe to call when nothing exists. Returns counts. */
function api_demoClear() { demo_guard_(); return demo_clear_(); }
function demo_clear_() {
  var cls = demo_cls_(), n = {}, P = demo_pack_() || {};
  var isDT = demo_isDT_;
  Db.lock(function () {
    var u = Db.read('Users'), gone = {}, keepU = u.filter(function (r) { var d = key_(r[11]).indexOf(DEMO_PREFIX) === 0; if (d) gone[r[0]] = 1; return !d; });
    n.accounts = u.length - keepU.length;
    if (n.accounts) {
      if (!keepU.some(function (r) { return key_(r[3]) === 'admin' && !/^n/i.test(r[6]); })) throw new Error('At least one active admin link is required.');
      Db.replace('Users', keepU); Db.replace('Sessions', Db.read('Sessions').filter(function (s) { return !gone[s[1]]; }));
    }
    var cut = function (sheet, keep) { var a = Db.read(sheet), b = a.filter(keep); if (b.length !== a.length) Db.replace(sheet, b); return a.length - b.length; };
    var absIds = {}; Db.read('Absences').forEach(function (r) { if (isDT(r[1])) absIds[r[0]] = 1; });
    n.absences = cut('Absences', function (r) { return !isDT(r[1]); });
    n.covers = cut('Covers', function (r) { return !absIds[r[1]] && !isDT(r[6]) && !isDT(r[7]); });
    n.lessons = cut('Lessons', function (r) { return r[1] !== cls; });
    n.assignments = cut('Assignments', function (r) { return r[0] !== cls && !isDT(r[2]); });
    n.teachers = cut('Teachers', function (r) { return !isDT(r[0]); });
    if (P.classAdded) n.classRow = cut('Classes', function (r) { return r[0] !== cls; });
    if (P.subjectsAdded && P.subjectsAdded.length) n.subjects = cut('Subjects', function (r) { return P.subjectsAdded.indexOf(r[0]) < 0; });
    lpInit_();
    n.plans = cut('LessonPlans', function (r) { return r[2] !== cls; });
    n.attendance = cut('LessonAtt', function (r) { return r[2] !== cls; });
    n.behaviour = cut('Behav', function (r) { return r[2] !== cls; });
    n.homework = cut('HwSub', function (r) { return String(r[0]).split('|')[1] !== cls; });
    n.pubreq = cut('GrPubReq', function (r) { return !/^XDEMO-/.test(r[1]); });
    var rest = Db.read('Settings').filter(function (r) { return r[0] !== 'demoPack'; }); Db.replace('Settings', rest);
  });
  var s = typeof sm_demoClear_ === 'function' ? Db.lock(function () { return sm_demoClear_(); }) : {}; n.students = s.students || 0; n.exams = s.exams || 0;
  audit_('', '', '', 'Demo pack', 'removed');
  return n;
}

/** Builds the pack (it first removes an older one, so it can be repeated). Returns the accounts with their one-time passwords. */
function api_demoCreate() {
  demo_guard_();
  var warn = [], yr = gr_year_(), cfg = gr_cfg_(), cls = demo_cls_(), made = now_(), who = 'demo';
  demo_clear_();
  api_smDemoCreate();                                                          // class, 20 students, 3 subjects, 4 monthly exams with question-level data
  var out = { accounts: [], warnings: warn };
  var pack = { made: made, classAdded: false, subjectsAdded: [], warnings: warn };
  Db.lock(function () {
    // ---- teachers + assignments
    Db.append('Teachers', DEMO_TEACHERS.map(function (t) { return [t[0], t[1], '', '', '', '']; }));
    Db.append('Assignments', DEMO_TEACHERS.map(function (t, i) { return [cls, DEMO_SUBJ[i], t[0], t[1], 'Yes', 'Yes', 'demo']; }));
    // ---- subjects used by the demo class (added only if missing, and remembered so they can be removed)
    var have = {}; Db.read('Subjects').forEach(function (r) { have[r[0]] = 1; });
    var colours = ['#2e7d32', '#1565c0', '#c62828'], add = [];
    DEMO_SUBJ.forEach(function (s, i) { if (!have[s]) { add.push([s, colours[i], '', '', '', '', '', '']); pack.subjectsAdded.push(s); } });
    if (add.length) Db.append('Subjects', add);
    // ---- the class (needs an existing schedule)
    var C = Db.read('Classes'), sch = '';
    if (!C.some(function (r) { return r[0] === cls; })) {
      sch = C.length ? C[0][1] : '';
      if (sch) { Db.append('Classes', [[cls, sch]]); pack.classAdded = true; } else warn.push('No class with a schedule exists yet: the demo timetable, attendance, lesson plans and absences were skipped.');
    } else C.forEach(function (r) { if (r[0] === cls) sch = r[1]; });
    // ---- timetable: 3 lessons a day, cloned from a real lesson row through the app's own converters
    var made_ = [], rowsL = Db.read('Lessons'), tpl = null;
    rowsL.forEach(function (r) { if (!tpl && !/^(y|1|t)/i.test(String(r[8] || '')) && r[0]) tpl = r; });
    if (sch && (typeof toLesson_ !== 'function' || typeof fromLesson_ !== 'function')) warn.push('The lesson converters were not found: the demo timetable was skipped.');
    else if (sch && !tpl) warn.push('There is no lesson in the timetable to copy the format from: the demo timetable was skipped. Build a few lessons first, then press Create again.');
    else if (sch) {
      var sm = scheduleMap_(), days = (getSettings_().days || DEFAULTS.days).map(Number), lessons = [];
      days.forEach(function (d, di) {
        var ps = Object.keys((sm[sch] || {})[d] || {}).filter(function (p) { return !sm[sch][d][p].brk; }).map(Number).sort(function (a, b) { return a - b; }).slice(0, 3);
        ps.forEach(function (p, pi) {
          var si = (di + pi) % 3, x = toLesson_(tpl); x.id = uid_(); x.c = cls; x.d = d; x.p = p; x.s = DEMO_SUBJ[si]; x.t = [DEMO_TEACHERS[si][0]]; x.g = ''; x.l = false; if ('r' in x) x.r = '';
          var row = fromLesson_(x); row[9] = ''; if (/^(y|1|t)/i.test(String(row[8] || ''))) row[8] = tpl[8]; lessons.push(row);
        });
      });
      if (lessons.length) { Db.append('Lessons', lessons); made_ = lessons; } else warn.push('The schedule of the demo class has no periods: the timetable was skipped.');
    }
    pack.lessons = made_.length;
    // ---- students: fake phone numbers, exams shown to parents, a second and third term exam for the yearly certificate
    var S = Db.read('GrStudents'), ids = [];
    S = S.map(function (r) { if (/^DEMO-/.test(r[0])) { ids.push(r[0]); r = r.slice(); r[8] = '010000000' + ('0' + r[0].slice(-2)).slice(-2); } return r; }); Db.replace('GrStudents', S);
    ids.sort();
    var E = Db.read('GrExams').map(function (r) { if (/^XDEMO-/.test(r[0])) { r = r.slice(); r[12] = 'Yes'; } return r; });
    var more = [], mk = [], terms = (cfg.terms || []).slice(1, 3), maxes = { 0: 50, 1: 40, 2: 50 };
    if (!terms.length) warn.push('The grading settings have only one term: no second/third term exams were made.');
    terms.forEach(function (tm, ti) {
      DEMO_SUBJ.forEach(function (sj, si) {
        var key = 'XDEMO-' + (si + 1) + '-' + tm, max = maxes[si];
        more.push([key, yr, tm, 'G3', sj, String(max), ti ? '2027-05-20' : '2027-03-10', '', '', ti ? 'امتحان نهاية الفصل' : 'امتحان نصف العام', 'Quiz', cls, 'Yes']);
        ids.forEach(function (sid, i) {
          var g = Math.floor(i / 5), base = [88, 62, 74, 48][g] + ((i * 7 + si * 5 + ti * 3) % 9) - 4, pct = Math.max(20, Math.min(100, base + (g === 0 ? ti * 4 : g === 1 ? -ti * 5 : 0)));
          var absent = i === 17 && si === 1 && ti === 0;                         // one absent student in one exam, to show the AB status
          mk.push([key, sid, absent ? '' : String(Math.round(pct * max / 100)), absent ? 'AB' : '', who, made]);
        });
      });
    });
    Db.replace('GrExams', E.concat(more)); if (mk.length) Db.append('GrMarks', mk);
    pack.examsMore = more.length;
    // ---- attendance, lesson plans, homework, behaviour (only when the timetable exists)
    if (made_.length) {
      lpInit_();
      var L = made_.map(function (r) { var x = toLesson_(r); return { c: x.c, d: x.d, p: x.p, s: x.s, t: x.t[0] }; });
      var recent = demo_days_(true, 5), att = [], lp = [], hw = [], bh = [], sjIdx = function (s) { return DEMO_SUBJ.indexOf(s); };
      recent.forEach(function (dy, di) {
        var todays = L.filter(function (x) { return x.d === dy.dow; }).sort(function (a, b) { return a.p - b.p; });
        todays.forEach(function (x, li) {
          var key = lp_key_(dy.date, x.c, x.p, x.s), si = sjIdx(x.s);
          ids.forEach(function (sid, i) {
            var st = (i + di * 3 + li) % 11 === 0 ? 'absent' : ((i * 2 + di + li) % 13 === 0 ? 'late' : 'present');
            if (i === 4 && di < 3) st = 'absent';                               // one student with repeated absence, to see the warnings
            att.push([key, dy.date, x.c, x.s, sid, st, x.t, made]);
          });
          if (di < 3) {
            lp.push([key, dy.date, x.c, String(x.p), x.s, x.t, DEMO_PLAN[(di + li) % 3] + ' - ' + x.s, 'lesson', '[]', li === 0 ? DEMO_HW[si] : '', 'now', '', 'published', x.t, made]);
            if (li === 0) ids.slice(0, 10).forEach(function (sid, i) { hw.push([key, sid, 'https://example.com/demo-homework', 'تم الحل (إجابة تجريبية)', made, i < 6 ? String(10 - (i % 4)) : '', i < 6 ? 'أحسنت - تجريبي' : '', i < 6 ? x.t : '', i < 6 ? made : '']); });
          }
        });
        if (todays[0] && di < 4) {
          bh.push([uid_(), dy.date, cls, ids[di], todays[0].s, 'positive', 'شارك بتميز في الحصة (تجريبي)', todays[0].t, made, lp_key_(dy.date, todays[0].c, todays[0].p, todays[0].s)]);
          bh.push([uid_(), dy.date, cls, ids[(di * 3 + 5) % 20], todays[0].s, di % 2 ? 'negative' : 'positive', di % 2 ? 'تأخر عن الحصة (تجريبي)' : 'ساعد زميله (تجريبي)', todays[0].t, made, lp_key_(dy.date, todays[0].c, todays[0].p, todays[0].s)]);
        }
      });
      Db.append('LessonAtt', att); Db.append('LessonPlans', lp); if (hw.length) Db.append('HwSub', hw); Db.append('Behav', bh);
      pack.attendance = att.length; pack.plans = lp.length; pack.behaviour = bh.length;
      // ---- teacher absences: one approved (open covers), one waiting for the decision. Written directly so nobody gets a notification.
      var ctx = absCtx_(), fut = demo_days_(false, 3), absRows = [], covRows = [];
      [[DEMO_TEACHERS[0][0], fut[0], 'approved', 'ظرف عائلي (تجريبي)'], [DEMO_TEACHERS[1][0], fut[1], 'pending', 'موعد طبي (تجريبي)']].forEach(function (a) {
        if (!a[1]) return;
        var id = uid_(), ls = absLessons_(ctx, a[0], a[1].date, null);
        absRows.push([id, a[0], a[1].date, '', a[3], a[2], made, who, a[2] === 'approved' ? made : '', a[2] === 'approved' ? who : '', '']);
        if (a[2] === 'approved') ls.forEach(function (l) { covRows.push([uid_(), id, a[1].date, l.c, l.p, l.s, a[0], '', 'open', '', '']); });
      });
      if (absRows.length) Db.append('Absences', absRows); if (covRows.length) Db.append('Covers', covRows);
      pack.absences = absRows.length; pack.covers = covRows.length;
    }
    // ---- accounts (random passwords, shown once)
    var U = Db.read('Users'), name = {}; Db.read('GrStudents').forEach(function (r) { name[r[0]] = r[1]; });
    var defs = [];
    DEMO_TEACHERS.forEach(function (t, i) { defs.push(['teacher', 't' + (i + 1), t[0], 'DEMO ' + t[1], '']); });
    defs.push(['parent', 'p01', ids[0] + ', ' + ids[1], 'ولي أمر ' + name[ids[0]] + ' (له ابنان)', '01000000001']);
    for (var k = 2; k <= 8; k++) defs.push(['parent', 'p0' + k, ids[k], 'ولي أمر ' + name[ids[k]], '0100000000' + k]);
    for (var j = 0; j < 6; j++) defs.push(['student', 's0' + (j + 1), ids[j], 'الطالب ' + name[ids[j]], '']);
    var rows = U.slice();
    defs.forEach(function (d) {
      var un = DEMO_PREFIX + d[1], pw = randPw_(), salt = newSalt_();
      var r = [newToken_(), d[3], '', d[0], d[2], 'No', 'Yes', '', made, '', '', un, hashPw_(pw, salt), salt, 'No', '', '', '', '', d[4]];
      rows.push(r); out.accounts.push({ role: d[0], username: un, pw: pw, scope: d[2], name: d[3] });
    });
    Db.replace('Users', rows);
    setSetting_('demoPack', pack);
  });
  Db.read('Users').forEach(function (r) { if (key_(r[11]).indexOf(DEMO_PREFIX) === 0) dropSessions_(r[0]); });
  try { if (typeof sm_train_ === 'function') sm_train_(cls); } catch (e) { warn.push('Smart indicators were not refreshed: ' + (e && e.message ? e.message : e)); }
  audit_('', '', '', 'Demo pack', 'created: ' + out.accounts.length + ' accounts' + (warn.length ? ', ' + warn.length + ' warnings' : ''));
  out.status = api_demoStatus();
  out.note = 'Passwords are shown once. Sign in at the normal page with the username and the password; press Create again to get new passwords (it rebuilds the pack).';
  return out;
}
