/** Results.gs - the Result sheet (notes 54-56): several terms, several classes / a stage / the whole school at once, averages, top and lowest student, and the year result.
 *  Read only. Built on the same term result as the class analysis (gr_collect_ + gr_stuSubj_), so the numbers agree with it and the permission rules are the same:
 *  a teacher sees only his own class + subject, a head of department / coordinator his scope, and an administrator / gr_view everything.
 *  Year result = the average of the term results that exist, weighted by Settings.grades.termW (one number per term) when set, else equal weights. */
function gr_stageOf_(s) { return gr_stage_(s[4]) || ''; }
function gr_agg_(list, key) {            // list: [{name, cls, v}]  ->  {avg, n, top, low}
  var xs = list.filter(function (x) { return x.v != null; }); if (!xs.length) return { avg: null, n: 0, top: null, low: null };
  var s = 0, top = xs[0], low = xs[0]; xs.forEach(function (x) { s += x.v; if (x.v > top.v) top = x; if (x.v < low.v) low = x; });
  return { avg: gr_round_(s / xs.length), n: xs.length, top: { name: top.name, cls: top.cls, pct: gr_round_(top.v) }, low: { name: low.name, cls: low.cls, pct: gr_round_(low.v) } };
}

/* ---------- grading system (Settings.gradingX, own key: api_grSaveCfg rebuilds Settings.grades from a fixed list of fields and would drop new ones) ----------
 * termCalc 'sum' = total marks earned / total maximum of the term's counted assessments (the old way, default)
 *          'avg' = average of the assessment TYPES (Quiz, Project / Homework, Exam...) weighted by the type weights of the scheme; a type with no marks yet drops out and the others are re-scaled
 * yearCalc 'avg' = the terms' results weighted by termW (equal when empty) | 'sum' = the terms' results added up (out of 100 x number of terms)
 * scheme: { '*': {Type: w}, 'stage:G10-G12': {...}, 'subject:Math': {...}, 'sg:Math|G5': {...} } - sg (subject + grade) wins, then the subject, then the stage, then '*'
 * gpa: { stages: {stage: true}, mode: 'equal' | 'credit', credits: {Subject: hours}, scale: [{min, letter, pts}] } */
var GR_SCALE0 = [[97, 'A+', 4], [93, 'A', 4], [90, 'A-', 3.7], [87, 'B+', 3.3], [83, 'B', 3], [80, 'B-', 2.7], [77, 'C+', 2.3], [73, 'C', 2], [70, 'C-', 1.7], [67, 'D+', 1.3], [63, 'D', 1], [60, 'D-', 0.7], [0, 'F', 0]];
var GR_GX_;
var GR_EGY0 = [[85, 'Excellent', 'ممتاز'], [75, 'Very Good', 'جيد جدا'], [65, 'Good', 'جيد'], [50, 'Pass', 'مقبول'], [0, 'Fail', 'راسب']];
/** the Egyptian (Ministry) bands: [{min, en, ar}] highest first; the default when nothing valid is saved */
function gr_egyClean_(a) {
  var out = (Array.isArray(a) ? a : []).slice(0, 10).map(function (x) { return { min: Number(x && x.min), en: String((x && x.en) || '').slice(0, 24), ar: String((x && x.ar) || '').slice(0, 24) }; }).filter(function (x) { return isFinite(x.min) && x.min >= 0 && x.min <= 100 && (x.en || x.ar); });
  if (!out.length || !out.some(function (x) { return x.min === 0; })) return GR_EGY0.map(function (x) { return { min: x[0], en: x[1], ar: x[2] }; });
  return out.sort(function (p, q) { return q.min - p.min; });
}
function gr_gx0_() {
  if (GR_GX_) return GR_GX_;
  var o = {}; try { o = getSettings_().gradingX || {}; } catch (e) { o = {}; } if (!o || typeof o !== 'object') o = {};
  var g = o.gpa && typeof o.gpa === 'object' ? o.gpa : {};
  var sc = (Array.isArray(g.scale) && g.scale.length ? g.scale : GR_SCALE0.map(function (x) { return { min: x[0], letter: x[1], pts: x[2] }; })).map(function (x) { return { min: Number(x.min), letter: String(x.letter || ''), pts: Number(x.pts) }; }).sort(function (a, b) { return b.min - a.min; });
  return (GR_GX_ = { termCalc: o.termCalc === 'avg' ? 'avg' : 'sum', yearCalc: o.yearCalc === 'sum' ? 'sum' : 'avg', termW: (o.termW && typeof o.termW === 'object') ? o.termW : {}, scheme: (o.scheme && typeof o.scheme === 'object') ? o.scheme : {}, pass: (o.pass && typeof o.pass === 'object') ? o.pass : {}, egy: gr_egyClean_(o.egy),
    gpa: { stages: g.stages && typeof g.stages === 'object' ? g.stages : { 'G10-G12': true }, mode: g.mode === 'credit' ? 'credit' : 'equal', credits: (g.credits && typeof g.credits === 'object') ? g.credits : {}, bonus: (g.bonus && typeof g.bonus === 'object') ? g.bonus : {}, scale: sc } });
}
/* ---------- attendance effect (Lesson.gs LessonAtt) ----------
 * gradingX.att = { rules: { '*' | 'stage:G10-G12' | 'subject:Math' | 'sg:Math|G5': {mode, weight, allow, per, cap, lateAs} }, terms: { T1: {from, to} } }
 *   mode   'off' | 'weight' (attendance is a component worth `weight` % of the term result) | 'penalty' | 'both'
 *   weight 0-50  : the % of the term result that comes from the attendance %  (result = academic x (100-w)/100 + attendance% x w/100)
 *   allow  0-100 : absence % that costs nothing;  per: points taken off the result for every 1 % of absence above `allow`;  cap: the most points taken off
 *   lateAs n     : n late arrivals count as one absence (0 = lateness is ignored)
 * It is applied to the term result of one student in one subject (gr_stuSubj_), so the year result, the letter / points, the GPA and the cumulative GPA all follow.
 * A student with no attendance record in that subject and term is left as he is (nothing is taken off for missing data). Past school years are left as they were. */
var GR_ATT_;
var GR_ATT_MODES = ['off', 'weight', 'penalty', 'both'];
function gr_attClean_(a, subs, stg) {
  var out = { rules: {}, terms: {} }; a = a && typeof a === 'object' ? a : {};
  var num = function (v, lo, hi, what) { v = gr_num_(v); if (v == null || v < lo || v > hi) throw new Error(what + ' must be a number between ' + lo + ' and ' + hi + '.'); return v; };
  Object.keys(a.rules || {}).slice(0, 300).forEach(function (k) {
    var sgi = /^sg:/.test(k) ? k.lastIndexOf('|') : -1;
    if (subs && !(k === '*' || (/^stage:/.test(k) && stg[k.slice(6)]) || (/^subject:/.test(k) && subs[k.slice(8)]) || (sgi > 3 && subs[k.slice(3, sgi)] && GR_ORDER.indexOf(k.slice(sgi + 1)) >= 0))) throw new Error('Unknown scope: ' + k);
    var r = a.rules[k] || {}, m = String(r.mode || 'off'); if (GR_ATT_MODES.indexOf(m) < 0) throw new Error('Attendance mode must be off, weight, penalty or both.');
    if (m === 'off') { out.rules[k] = { mode: 'off', weight: 0, allow: 0, per: 0, cap: 20, lateAs: 0 }; return; }
    out.rules[k] = { mode: m, weight: num(r.weight == null || r.weight === '' ? 0 : r.weight, 0, 50, 'The attendance weight'), allow: num(r.allow == null || r.allow === '' ? 0 : r.allow, 0, 100, 'The free absence %'), per: num(r.per == null || r.per === '' ? 0 : r.per, 0, 10, 'The deduction per 1 %'), cap: num(r.cap == null || r.cap === '' ? 20 : r.cap, 0, 50, 'The maximum deduction'), lateAs: Math.floor(num(r.lateAs == null || r.lateAs === '' ? 0 : r.lateAs, 0, 20, 'Lates per absence')) };
    if ((m === 'weight' || m === 'both') && !(out.rules[k].weight > 0)) throw new Error('Give the attendance a weight above 0 (or choose penalty only).');
  });
  Object.keys(a.terms || {}).slice(0, 12).forEach(function (t) {
    var r = a.terms[t] || {}, f = String(r.from || ''), e = String(r.to || ''), ok = function (d) { return d === '' || /^\d{4}-\d{2}-\d{2}$/.test(d); };
    if (!ok(f) || !ok(e)) throw new Error('Term dates must look like 2026-09-20.'); if (f && e && f > e) throw new Error('The term start is after its end (' + t + ').');
    if (f || e) out.terms[String(t).slice(0, 12)] = { from: f, to: e };
  });
  return out;
}
function gr_attOf_(subj, stage, grade) { var R = (gr_gx_().att || {}).rules || {}; return (grade && R['sg:' + subj + '|' + grade]) || R['subject:' + subj] || R['stage:' + stage] || R['*'] || null; }
function gr_attIdx_() {
  if (GR_ATT_) return GR_ATT_; var ix = {};
  Db.read('LessonAtt').forEach(function (r) { var k = r[4] + '|' + r[3]; (ix[k] = ix[k] || []).push([r[1], r[5]]); });
  return (GR_ATT_ = ix);
}
/** one student, one subject, one term: attendance counts in the term's dates */
function gr_attStat_(id, subj, term, lateAs) {
  var at = gr_gx_().att || {}, tr = gr_termRange_(term) ? { from: gr_termRange_(term).s, to: gr_termRange_(term).e } : ((at.terms || {})[term] || {}), rows = gr_attIdx_()[id + '|' + subj] || [], taught = 0, ab = 0, lt = 0;
  rows.forEach(function (x) { if ((tr.from && x[0] < tr.from) || (tr.to && x[0] > tr.to)) return; taught++; if (x[1] === 'absent') ab++; else if (x[1] === 'late') lt++; });
  if (!taught) return null; var eff = ab + (lateAs > 0 ? lt / lateAs : 0), pct = gr_round_((taught - eff) / taught * 100);
  return { taught: taught, absent: ab, late: lt, pct: pct, absPct: gr_round_(100 - pct) };
}
/** called from gr_stuSubj_: returns {pct, att, base, part, deduct} or null when attendance does not apply */
function gr_attAdj_(s, subj, pc, term) {
  var R = gr_attOf_(subj, gr_stage_(s[4]), s[4]); if (!R || R.mode === 'off') return null;
  var st = gr_attStat_(s[0], subj, term, R.lateAs); if (!st) return null;
  var v = pc, w = (R.mode === 'weight' || R.mode === 'both') ? R.weight : 0, d = 0;
  if (w > 0) v = (pc * (100 - w) + st.pct * w) / 100;
  if (R.mode === 'penalty' || R.mode === 'both') d = Math.min(R.cap, Math.max(0, st.absPct - R.allow) * R.per);
  v = Math.max(0, v - d); if (v === pc) return { pct: pc, base: pc, att: st, deduct: 0, weight: w };
  return { pct: gr_round_(v), base: pc, att: st, deduct: gr_round_(d), weight: w };
}
function gr_gx_() { var g = gr_gx0_(); if (!g.att) g.att = gr_attClean_((function () { try { return getSettings_().gradingX.att; } catch (e) { return null; } })()); return g; }
function gr_schemeOf_(subj, stage, grade) { var S = gr_gx_().scheme; return (grade && S['sg:' + subj + '|' + grade]) || S['subject:' + subj] || S['stage:' + stage] || S['*'] || null; }   // sg:Subject|Grade (the Subjects page) wins, then the subject, the stage, then everyone
/** called from gr_stuSubj_: the term result of one student in one subject when termCalc is 'avg'; undefined = keep the total-marks result */
function gr_termPct_(s, subj, items) {
  var gx = gr_gx_(); if (gx.termCalc !== 'avg') return undefined;
  var sch = gr_schemeOf_(subj, gr_stage_(s[4]), s[4]), cat = {}, flat = [];
  items.forEach(function (it) { if (!it.count || it.mark == null || !(it.max > 0)) return; flat.push(it.mark / it.max * 100); var c = cat[it.type] = cat[it.type] || [0, 0]; c[0] += it.mark; c[1] += it.max; });
  if (!flat.length) return null;
  if (!sch) { var s0 = 0; flat.forEach(function (v) { s0 += v; }); return gr_round_(s0 / flat.length); }
  var sw = 0, sp = 0; Object.keys(cat).forEach(function (k) { var w = Number(sch[k]); if (!(w > 0)) return; sw += w; sp += w * cat[k][0] / cat[k][1] * 100; });
  return sw ? gr_round_(sp / sw) : null;
}
/** pass mark (%) of a subject in a grade: the one saved in the Subjects page, else the school default */
function gr_passOf_(subj, grade, cfg) { var v = Number((gr_gx_().pass || {})[subj + '|' + grade]); return v > 0 ? v : cfg.pass; }
function gr_gradeOf_(pct) { var sc = gr_gx_().gpa.scale, i; if (pct == null) return null; for (i = 0; i < sc.length; i++) if (pct >= sc[i].min) return { letter: sc[i].letter, pts: sc[i].pts }; return { letter: sc[sc.length - 1].letter, pts: sc[sc.length - 1].pts }; }
function gr_gxOut_() { var g = gr_gx_(); return { termCalc: g.termCalc, yearCalc: g.yearCalc, termW: g.termW, scheme: g.scheme, pass: g.pass, egy: g.egy, gpa: g.gpa, att: g.att }; }
function api_grGradingGet() {
  var cfg = gr_cfg_(); return { gx: gr_gxOut_(), passDef: cfg.pass, terms: cfg.terms, types: cfg.types, skip: cfg.skip, stages: GR_STAGES.map(function (x) { return x[0]; }), subjects: Db.read('Subjects').map(function (r) { return r[0]; }), can: gr_mgr_() };
}
function api_grGradingSave(o) {
  o = o || {}; var cfg = gr_cfg_(), subs = {}, stg = {}; Db.read('Subjects').forEach(function (r) { subs[r[0]] = 1; }); GR_STAGES.forEach(function (x) { stg[x[0]] = 1; });
  var add = (o.addTypes || []).map(function (x) { return gr_clip_(x, 30); }).filter(function (x, i, a) { return x && a.indexOf(x) === i && cfg.types.indexOf(x) < 0; });
  if (cfg.types.length + add.length > 12) throw new Error('At most 12 assessment types (parts).');
  var allT = cfg.types.concat(add);
  var num = function (v, lo, hi, what) { v = gr_num_(v); if (v == null || v < lo || v > hi) throw new Error(what + ' must be a number between ' + lo + ' and ' + hi + '.'); return v; };
  var out = { termCalc: o.termCalc === 'avg' ? 'avg' : 'sum', yearCalc: o.yearCalc === 'sum' ? 'sum' : 'avg', termW: {}, scheme: {}, gpa: {} };
  cfg.terms.forEach(function (t) { var v = (o.termW || {})[t]; if (v != null && String(v).trim() !== '') out.termW[t] = num(v, 0, 1000, 'The weight of ' + t); });
  Object.keys(o.scheme || {}).slice(0, 300).forEach(function (k) {
    var sgi = /^sg:/.test(k) ? k.lastIndexOf('|') : -1;
    if (!(k === '*' || (/^stage:/.test(k) && stg[k.slice(6)]) || (/^subject:/.test(k) && subs[k.slice(8)]) || (sgi > 3 && subs[k.slice(3, sgi)] && GR_ORDER.indexOf(k.slice(sgi + 1)) >= 0))) throw new Error('Unknown scope: ' + k);
    var row = {}, any = false; Object.keys(o.scheme[k] || {}).forEach(function (t) { if (allT.indexOf(t) < 0) throw new Error('Unknown assessment type: ' + t); var v = o.scheme[k][t]; if (v == null || String(v).trim() === '') return; row[t] = num(v, 0, 1000, 'The weight of ' + t); any = true; });
    if (any) out.scheme[k] = row;
  });
  var pm = {}; Object.keys(o.pass || {}).slice(0, 600).forEach(function (k) { var i = k.lastIndexOf('|'); if (!(i > 0 && subs[k.slice(0, i)] && GR_ORDER.indexOf(k.slice(i + 1)) >= 0)) throw new Error('Unknown scope: ' + k); var v = o.pass[k]; if (v == null || String(v).trim() === '') return; pm[k] = num(v, 1, 100, 'The pass mark of ' + k.replace('|', ' ')); });
  out.pass = pm;
  if (o.egy != null) { var eg = (Array.isArray(o.egy) ? o.egy : []).map(function (x, i) { var mn = gr_num_(x && x.min); if (mn == null || mn < 0 || mn > 100) throw new Error('Egyptian band ' + (i + 1) + ': the minimum must be 0-100.'); var en = gr_clip_(x.en, 24), ar = gr_clip_(x.ar, 24); if (!en && !ar) throw new Error('Egyptian band ' + (i + 1) + ' needs a name.'); return { min: mn, en: en, ar: ar }; });
    if (eg.length > 10) throw new Error('At most 10 Egyptian bands.'); if (eg.length && !eg.some(function (x) { return x.min === 0; })) throw new Error('The Egyptian bands must include one that starts at 0.'); out.egy = gr_egyClean_(eg); } else out.egy = gr_gx_().egy;
  var g = o.gpa || {}, sc = (g.scale || []).map(function (x, i) { return { min: num(x.min, 0, 100, 'Row ' + (i + 1) + ' minimum'), letter: gr_clip_(x.letter, 4), pts: num(x.pts, 0, 10, 'Row ' + (i + 1) + ' points') }; });
  if (sc.length) { if (sc.length > 30) throw new Error('At most 30 rows in the scale.'); sc.forEach(function (x) { if (!x.letter) throw new Error('Every row needs a letter.'); }); if (!sc.some(function (x) { return x.min === 0; })) throw new Error('The scale must reach 0 (the lowest grade starts at 0).'); }
  var st = {}; Object.keys(g.stages || {}).forEach(function (k) { if (stg[k] && g.stages[k]) st[k] = true; });
  var cr = {}; Object.keys(g.credits || {}).forEach(function (k) { if (subs[k] && String(g.credits[k]).trim() !== '') cr[k] = num(g.credits[k], 0, 20, 'Credit hours of ' + k); });
  var bn = {}; Object.keys(g.bonus || {}).forEach(function (k) { if (subs[k] && String(g.bonus[k]).trim() !== '' && Number(g.bonus[k]) !== 0) bn[k] = num(g.bonus[k], 0, 2, 'The bonus of ' + k); });
  out.att = o.att === undefined ? gr_gx_().att : gr_attClean_(o.att, subs, stg);
  out.gpa = { stages: st, mode: g.mode === 'credit' ? 'credit' : 'equal', credits: cr, bonus: bn, scale: sc };
  return Db.lock(function () { if (add.length) { var c = gr_cfg_(); c.types = c.types.concat(add); setSetting_('grades', c); }
    setSetting_('gradingX', out); GR_GX_ = undefined; audit_('-', '-', '-', 'grading system changed' + (add.length ? ' (+parts ' + add.join(', ') + ')' : ''), out.termCalc + '/' + out.yearCalc + ', ' + Object.keys(out.scheme).length + ' schemes'); return api_grGradingGet(); });
}
/** mean of a list of {name, cls, v} with the top and the lowest */
function api_grResults(f) {
  f = f || {}; var cfg = gr_cfg_(), gx = gr_gx_(), all = cfg.terms || [], terms = (f.terms || []).map(String).filter(function (t) { return all.indexOf(t) >= 0; });
  if (!terms.length) terms = f.detail ? all.slice() : [cfg.term];   // detail (annual certificate): every term of the year
  var cset = {}, nc = 0; (f.classes || []).forEach(function (c) { cset[String(c)] = 1; nc++; });
  var stage = String(f.stage || ''), subj = String(f.subject || ''), per = {}, subjects = {};
  terms.forEach(function (t) {
    var D = gr_collect_(t, '', '', '', ''), sj = {}; D.ex.forEach(function (x) { sj[x[4]] = 1; });
    D.stu.forEach(function (s) {
      if (!f.school) { if (stage && gr_stageOf_(s) !== stage) return; if (nc && !cset[s[3]]) return; }
      Object.keys(sj).forEach(function (b) {
        if (subj && b !== subj) return; if (D.pairs && !D.pairs[s[3] + '|' + b]) return;
        var r = gr_stuSubj_(s, b, D); if (r.pct == null) return;
        subjects[b] = 1; var p = per[s[0]] = per[s[0]] || { id: s[0], name: s[1], cls: s[3], grade: s[4], stage: gr_stageOf_(s), subs: {} };
        (p.subs[b] = p.subs[b] || { t: {} }).t[t] = r.pct;
      });
    });
  });
  var tw = function (t) { var v = Number(gx.termW[t]); return gx.termW[t] != null && gx.termW[t] !== '' && v >= 0 ? v : 1; };
  var year = function (tm) { var s = 0, w = 0, n = 0; Object.keys(tm).forEach(function (t) { var x = tw(t); s += tm[t] * x; w += x; n++; }); return n ? { avg: w ? s / w : null, sum: Object.keys(tm).reduce(function (a, t) { return a + tm[t]; }, 0) } : { avg: null, sum: null }; };
  var hours = function (b) { var h = Number(gx.gpa.credits[b]); return gx.gpa.mode === 'credit' && h > 0 ? h : (gx.gpa.mode === 'credit' ? 1 : 1); };
  var gpaOn = function (p) { return !!gx.gpa.stages[p.stage]; };
  var bonusOf = function (b, pts) { return pts > 0 ? pts + (Number(gx.gpa.bonus[b]) || 0) : pts; }, hasBonus = Object.keys(gx.gpa.bonus).length > 0;
  var actSet = typeof subj_activitySet_ === 'function' ? subj_activitySet_() : {};
  var stu = Object.keys(per).map(function (id) {
    var p = per[id], tm = {}, tn = {}, gs = {}, gw = {}, gsW = {}; p.gpaOn = gpaOn(p);
    Object.keys(p.subs).forEach(function (b) {
      var o = p.subs[b], y = year(o.t), act = !!actSet[key_(b)]; o.yearPct = y.avg; o.year = gx.yearCalc === 'sum' ? y.sum : y.avg; o.pts = {};
      Object.keys(o.t).forEach(function (t) { if (!act) { tm[t] = (tm[t] || 0) + o.t[t]; tn[t] = (tn[t] || 0) + 1; } var g = gr_gradeOf_(o.t[t]); o.pts[t] = g.pts; if (p.gpaOn && !act) { gs[t] = (gs[t] || 0) + g.pts * hours(b); gsW[t] = (gsW[t] || 0) + bonusOf(b, g.pts) * hours(b); gw[t] = (gw[t] || 0) + hours(b); } });
      var yg = gr_gradeOf_(o.yearPct); o.pts.year = yg.pts; o.ptsW = bonusOf(b, yg.pts); if (p.gpaOn && !act) { gs.year = (gs.year || 0) + yg.pts * hours(b); gsW.year = (gsW.year || 0) + bonusOf(b, yg.pts) * hours(b); gw.year = (gw.year || 0) + hours(b); }
    });
    p.t = {}; Object.keys(tm).forEach(function (t) { p.t[t] = gr_round_(tm[t] / tn[t]); });
    var y = year(p.t); p.yearPct = y.avg == null ? null : gr_round_(y.avg); p.year = gx.yearCalc === 'sum' ? (y.sum == null ? null : gr_round_(y.sum)) : p.yearPct;
    p.gpa = {}; p.gpaW = {}; p._cs = gs.year || 0; p._csW = gsW.year || 0; p._ch = gw.year || 0;
    if (p.gpaOn) Object.keys(gs).forEach(function (k) { p.gpa[k] = Math.round(gs[k] / gw[k] * 100) / 100; p.gpaW[k] = Math.round(gsW[k] / gw[k] * 100) / 100; });
    p.letter = p.yearPct == null ? '' : gr_gradeOf_(p.yearPct).letter;
    return p;
  });
  var subs = Object.keys(subjects).sort(), groups = { 'class': [], stage: [], school: [] };
  var mean = function (xs) { xs = xs.filter(function (x) { return x != null; }); return xs.length ? Math.round(xs.reduce(function (a, b) { return a + b; }, 0) / xs.length * 100) / 100 : null; };
  var build = function (level, key, members) {
    ['*'].concat(subs).forEach(function (b) {
      var row = { level: level, key: key, subject: b, byTerm: {}, gpa: {}, year: null }, any = false;
      var pick = function (p, t) { return b === '*' ? p.t[t] : (p.subs[b] || { t: {} }).t[t]; };
      terms.forEach(function (t) { row.byTerm[t] = gr_agg_(members.map(function (p) { return { name: p.name, cls: p.cls, v: pick(p, t) }; })); if (row.byTerm[t].n) any = true;
        row.gpa[t] = mean(members.map(function (p) { return !p.gpaOn ? null : b === '*' ? p.gpa[t] : (p.subs[b] || { pts: {} }).pts[t]; })); });
      row.year = gr_agg_(members.map(function (p) { return { name: p.name, cls: p.cls, v: b === '*' ? p.year : (p.subs[b] || {}).year }; }));
      row.gpa.year = mean(members.map(function (p) { return !p.gpaOn ? null : b === '*' ? p.gpa.year : (p.subs[b] || { pts: {} }).pts.year; }));
      if (hasBonus) { row.gpaW = {}; terms.forEach(function (t) { row.gpaW[t] = mean(members.map(function (p) { return !p.gpaOn ? null : b === '*' ? p.gpaW[t] : (p.subs[b] && p.subs[b].t[t] != null ? bonusOf(b, p.subs[b].pts[t]) : null); })); }); row.gpaW.year = mean(members.map(function (p) { return !p.gpaOn ? null : b === '*' ? p.gpaW.year : (p.subs[b] || {}).ptsW; })); }
      if (any) groups[level].push(row);
    });
  };
  var by = function (fn) { var m = {}; stu.forEach(function (p) { var k = fn(p); if (k) (m[k] = m[k] || []).push(p); }); return m; };
  var C = by(function (p) { return p.cls; }), G = by(function (p) { return p.stage; });
  Object.keys(C).sort().forEach(function (k) { build('class', k, C[k]); }); Object.keys(G).sort().forEach(function (k) { build('stage', k, G[k]); }); if (stu.length) build('school', 'School', stu);
  stu.sort(function (a, b) { return a.cls < b.cls ? -1 : a.cls > b.cls ? 1 : a.name < b.name ? -1 : 1; });
  var cum = null; if (f.cumulative) { var ids = {}; stu.forEach(function (p) { if (p.gpaOn) ids[p.id] = 1; }); cum = gr_cumPast_(ids); }
  var out = stu.slice(0, 1500).map(function (p) {
    var o = { id: p.id, name: p.name, cls: p.cls, stage: p.stage, t: p.t, year: p.year, yearPct: p.yearPct, gpa: p.gpa, gpaW: hasBonus ? p.gpaW : null, letter: p.letter, gpaOn: p.gpaOn };
    if (cum && p.gpaOn) { var c = cum[p.id] || { s: 0, sw: 0, h: 0, years: [] }, H = c.h + p._ch; o.past = c.years; o.cum = H ? Math.round((c.s + p._cs) / H * 100) / 100 : null; o.cumW = hasBonus && H ? Math.round((c.sw + p._csW) / H * 100) / 100 : null; }
    if (f.detail) { o.subs = {}; Object.keys(p.subs).forEach(function (b) { var x = p.subs[b], g = x.yearPct == null ? null : gr_gradeOf_(x.yearPct); o.subs[b] = { t: x.t, yearPct: x.yearPct == null ? null : gr_round_(x.yearPct), letter: g ? g.letter : '', pts: g ? g.pts : null, hours: gx.gpa.mode === 'credit' && Number(gx.gpa.credits[b]) > 0 ? Number(gx.gpa.credits[b]) : 1, bonus: Number(gx.gpa.bonus[b]) || 0 }; }); }
    return o; });
  return { terms: terms, allTerms: all, yearFull: terms.length === all.length, termCalc: gx.termCalc, yearCalc: gx.yearCalc, weights: terms.map(function (t) { return tw(t); }), gpaAny: stu.some(function (p) { return p.gpaOn; }), hasBonus: hasBonus, cumulative: !!cum, subjects: subs, stages: GR_STAGES.map(function (x) { return x[0]; }), groups: groups, students: out, capped: stu.length > 1500 };
}

/** earlier school years of the students (GrHistory says which class / grade each was in): the year result per subject -> points. Returns {id: {s, sw, h, years: [{year, gpa}]}}; read only, the current year is added by the caller. */
function gr_cumPast_(ids) {
  var cur = gr_year_(), years = {}, hist = {}, gx = gr_gx_(), cfg = gr_cfg_(), out = {};
  Db.read('GrExams').forEach(function (x) { if (x[1] && x[1] !== cur && x[11]) years[x[1]] = 1; });
  Db.read('GrHistory').forEach(function (h) { if (/^(promoted|graduated|left)$/.test(h[4])) hist[h[1] + '|' + h[0]] = { cls: h[2], grade: h[3] }; });
  var tw = function (t) { var v = Number(gx.termW[t]); return gx.termW[t] != null && gx.termW[t] !== '' && v >= 0 ? v : 1; };
  var hours = function (b) { var h = Number(gx.gpa.credits[b]); return gx.gpa.mode === 'credit' && h > 0 ? h : 1; };
  Object.keys(years).sort().forEach(function (y) {
    GR_YR_ = y;
    try {
      var Ds = cfg.terms.map(function (t) { return gr_collect_(t, '', '', '', ''); }), seen = {};
      Ds[0].stu.forEach(function (s0) {
        if (!ids[s0[0]] || seen[s0[0]]) return; var h = hist[y + '|' + s0[0]]; if (!h) return; seen[s0[0]] = 1;
        var s = s0.slice(); s[3] = h.cls; s[4] = h.grade; if (!gx.gpa.stages[gr_stage_(h.grade)]) return;
        var subj = {}; Ds.forEach(function (D, i) { var sj = {}; D.ex.forEach(function (x) { sj[x[4]] = 1; }); Object.keys(sj).forEach(function (b) { if (D.pairs && !D.pairs[s[3] + '|' + b]) return; var r = gr_stuSubj_(s, b, D); if (r.pct != null) (subj[b] = subj[b] || {})[cfg.terms[i]] = r.pct; }); });
        var ys = 0, yw = 0, ysW = 0;
        Object.keys(subj).forEach(function (b) { var sm = 0, w = 0; Object.keys(subj[b]).forEach(function (t) { sm += subj[b][t] * tw(t); w += tw(t); }); if (!w) return; var g = gr_gradeOf_(sm / w), hh = hours(b); ys += g.pts * hh; ysW += (g.pts > 0 ? g.pts + (Number(gx.gpa.bonus[b]) || 0) : g.pts) * hh; yw += hh; });
        if (!yw) return; var o = out[s0[0]] = out[s0[0]] || { s: 0, sw: 0, h: 0, years: [] }; o.s += ys; o.sw += ysW; o.h += yw; o.years.push({ year: y, gpa: Math.round(ys / yw * 100) / 100 });
      });
    } finally { GR_YR_ = ''; }
  });
  return out;
}
/** GPA of one student's term report (api_grReport): letter + points per subject, and the GPA; null when GPA is not on for his stage */
function gr_gpaDecorate_(s, subs) {
  var gx = gr_gx_(); if (!gx.gpa.stages[gr_stage_(s[4])]) return null;
  var a = 0, aw = 0, h = 0, bonus = Object.keys(gx.gpa.bonus).length > 0;
  subs.forEach(function (x) { if (x.pct == null || x.exempt) return; var g = gr_gradeOf_(x.pct), hh = gx.gpa.mode === 'credit' && Number(gx.gpa.credits[x.subject]) > 0 ? Number(gx.gpa.credits[x.subject]) : 1; x.letter = g.letter; x.pts = g.pts; a += g.pts * hh; aw += (g.pts > 0 ? g.pts + (Number(gx.gpa.bonus[x.subject]) || 0) : g.pts) * hh; h += hh; });
  return h ? { gpa: Math.round(a / h * 100) / 100, gpaW: bonus ? Math.round(aw / h * 100) / 100 : null } : null;
}
