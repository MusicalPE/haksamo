/* 학사모 계산 엔진 — 화면과 떨어져 있어 node 에서도 시험할 수 있습니다.
   만든 사람: 음악적체육인 */
(function (root) {
'use strict';
const DAY = 864e5;
const toD = s => new Date(s + 'T00:00:00Z');
const toS = d => d.toISOString().slice(0, 10);
const addDays = (s, n) => toS(new Date(+toD(s) + n * DAY));
const dow = s => toD(s).getUTCDay();
const isDate = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(toD(s)) && toS(toD(s)) === s;
const num = v => (typeof v === 'number' && isFinite(v) ? v : 0);
const WD = ['일', '월', '화', '수', '목', '금', '토'];

/* ---------- 공휴일 ---------- */
// 음력 명절의 양력 날짜 [설날, 부처님오신날, 추석]
const LUNAR = {
  2026: ['02-17', '05-24', '09-25'], 2027: ['02-07', '05-13', '09-15'], 2028: ['01-27', '05-02', '10-03'],
  2029: ['02-13', '05-20', '09-22'], 2030: ['02-03', '05-09', '09-12'], 2031: ['01-23', '05-28', '10-01']
};
// 해마다 정해지지 않는 공휴일(선거일 등)
const ONCE = { 2026: { '2026-06-03': '전국동시지방선거' } };
function holidaysOf(y) {
  const base = [], L = LUNAR[y];
  const put = (md, name, sub) => base.push({ d: y + '-' + md, name, sub }); // sub: 대체공휴일 규칙
  put('01-01', '새해 첫날', ''); put('03-01', '삼일절', 'week'); put('05-01', '노동절', 'week'); put('05-05', '어린이날', 'week');
  put('06-06', '현충일', ''); put('07-17', '제헌절', 'week'); put('08-15', '광복절', 'week'); put('10-03', '개천절', 'week');
  put('10-09', '한글날', 'week'); put('12-25', '성탄절', 'week');
  if (L) {
    put(L[1], '부처님오신날', 'week');
    for (const [i, nm] of [[0, '설날'], [2, '추석']]) {
      const c = y + '-' + L[i];
      base.push({ d: addDays(c, -1), name: nm + ' 연휴', sub: 'sun', g: nm }, { d: c, name: nm, sub: 'sun', g: nm }, { d: addDays(c, 1), name: nm + ' 연휴', sub: 'sun', g: nm });
    }
  }
  const out = {};
  for (const h of base) out[h.d] = out[h.d] ? out[h.d] + '·' + h.name : h.name;
  Object.assign(out, ONCE[y] || {});
  const count = {}; for (const h of base) count[h.d] = (count[h.d] || 0) + 1;
  // 설·추석은 연휴가 끝난 뒤, 나머지는 바로 다음 첫 평일로 옮깁니다. 겹친 날은 한 번만 옮깁니다.
  const done = {};
  for (const h of base.slice().sort((a, b) => a.d < b.d ? -1 : 1)) {
    if (!h.sub || done[h.d]) continue;
    const w = dow(h.d), clash = count[h.d] > 1 && w !== 0 && w !== 6;
    if (!((h.sub === 'week' && (w === 0 || w === 6)) || (h.sub === 'sun' && w === 0) || clash)) continue;
    done[h.d] = true;
    let t = addDays(h.d, 1);
    while (out[t] || dow(t) === 0 || dow(t) === 6) t = addDays(t, 1);
    out[t] = '대체공휴일(' + (h.g || h.name) + ')';
  }
  return out;
}
const lunarKnown = y => !!LUNAR[y];
// 학년도(3월 1일부터 다음 해 2월 말)의 공휴일 + 학교에서 고친 것
function schoolHolidays(year, over) {
  const out = {};
  for (const y of [year, year + 1]) for (const [d, n] of Object.entries(holidaysOf(y))) if (d >= year + '-03-01' && d < (year + 1) + '-03-01') out[d] = n;
  for (const [d, n] of Object.entries(over || {})) { if (n === false) delete out[d]; else if (typeof n === 'string' && n) out[d] = n; }
  return out;
}

/* ---------- 교과와 기준 시수 (2022 개정 교육과정, 학년군 2년 합계) ---------- */
const SUBJ = {
  kor: '국어', soc: '사회', mor: '도덕', math: '수학', sci: '과학', prac: '실과', pe: '체육', mus: '음악', art: '미술', eng: '영어',
  bar: '바른 생활', seul: '슬기로운 생활', jeul: '즐거운 생활', cc: '창의적 체험활동', auto: '학교자율시간'
};
const CC = { cc1: '자율·자치 활동', cc2: '동아리 활동', cc3: '진로 활동' };
const g = (name, subs, std, noCut) => ({ name, subs, std, noCut: !!noCut });
const BANDS = {
  1: { grades: [1, 2], min: 1744, groups: [g('국어', ['kor'], 482), g('수학', ['math'], 256), g('바른 생활', ['bar'], 144), g('슬기로운 생활', ['seul'], 224), g('즐거운 생활', ['jeul'], 400), g('창의적 체험활동', ['cc'], 238)] },
  2: { grades: [3, 4], min: 1972, groups: [g('국어', ['kor'], 408), g('사회/도덕', ['soc', 'mor'], 272), g('수학', ['math'], 272), g('과학', ['sci'], 204), g('체육', ['pe'], 204, 1), g('예술(음악/미술)', ['mus', 'art'], 272, 1), g('영어', ['eng'], 136), g('창의적 체험활동', ['cc'], 204)] },
  3: { grades: [5, 6], min: 2176, groups: [g('국어', ['kor'], 408), g('사회/도덕', ['soc', 'mor'], 272), g('수학', ['math'], 272), g('과학/실과', ['sci', 'prac'], 340), g('체육', ['pe'], 204, 1), g('예술(음악/미술)', ['mus', 'art'], 272, 1), g('영어', ['eng'], 204), g('창의적 체험활동', ['cc'], 204)] }
};
const bandNo = grade => Math.ceil(grade / 2);
const bandOf = grade => BANDS[bandNo(grade)];
const subjectsOf = grade => bandOf(grade).groups.flatMap(x => x.subs).concat(grade >= 3 ? ['auto'] : []);
// 기준 시수를 한 학년 몫으로 나눈 값
const YEARLY = {
  1: { kor: 241, math: 128, bar: 72, seul: 112, jeul: 200, cc: 119 },
  2: { kor: 204, soc: 102, mor: 34, math: 136, sci: 102, pe: 102, mus: 68, art: 68, eng: 68, cc: 102 },
  3: { kor: 204, soc: 102, mor: 34, math: 136, sci: 102, prac: 68, pe: 102, mus: 68, art: 68, eng: 102, cc: 102 }
};
const yearlyOf = grade => Object.assign({}, YEARLY[bandNo(grade)]);
const range = (std, noCut) => [noCut ? std : Math.ceil(std * 8 / 10), Math.floor(std * 12 / 10)];

/* ---------- 학급과 편성 단위 ---------- */
// 단위(unit): 요일별 교시 수를 함께 쓰는 묶음. 보통 한 학년, 복식학급은 두 학년이 한 단위
// 칸(col): 시수를 편성하는 단위. 복식학급은 학년마다 한 칸
function units(setup) {
  const out = [], n = (setup && setup.counts) || {};
  for (let i = 1; i <= 6; i++) if (num(n[i]) > 0) out.push({ key: 'g' + i, grades: [i], n: num(n[i]), label: i + '학년' });
  for (const [id, c] of Object.entries((setup && setup.mixed) || {})) {
    const a = num(c.a), b = num(c.b);
    if (a && b && a !== b && num(c.n) > 0) { const gs = [a, b].sort(); out.push({ key: 'c' + id, grades: gs, n: num(c.n), mixed: true, label: gs.join('·') + '학년 복식' }); }
  }
  return out.sort((x, y) => x.grades[0] - y.grades[0] || x.grades.length - y.grades.length);
}
function cols(setup) {
  return units(setup).flatMap(u => u.grades.map(gr => ({ key: u.mixed ? u.key + '-' + gr : u.key, unit: u.key, grade: gr, mixed: !!u.mixed, label: gr + '학년' + (u.mixed ? '(복식)' : '') })));
}
function classes(setup) {
  return units(setup).flatMap(u => Array.from({ length: u.n }, (_, i) => ({ id: u.key + '-' + (i + 1), unit: u.key, label: u.mixed ? u.label + (u.n > 1 ? ' ' + (i + 1) + '반' : '반') : u.grades[0] + '학년 ' + (i + 1) + '반' })));
}

/* ---------- 학사일정 ---------- */
const TERMS = [['s1', 'e1', 1], ['s2', 'e2', 2], ['s3', 'e3', 2]];
const DATE_NAMES = { s1: '시업식', e1: '여름방학식', s2: '2학기 개학식', e2: '겨울방학식', s3: '겨울방학 뒤 개학식', e3: '종업식·졸업식' };
const inYear = (year, d) => d >= year + '-03-01' && d < (year + 1) + '-03-01';
function terms(cal) {
  const dt = (cal && cal.dates) || {};
  return TERMS.filter(([a, b]) => isDate(dt[a]) && isDate(dt[b]) && dt[a] <= dt[b]).map(([a, b, sem]) => ({ from: dt[a], to: dt[b], sem }));
}
const allGrades = gs => !gs || !Object.values(gs).some(Boolean);
const hasGrade = (gs, grade) => allGrades(gs) || !!gs[grade];
function dayMap(Y) {
  const year = Y.year, cal = Y.calendar || {}, hol = schoolHolidays(year, cal.hol), ts = terms(cal), out = {};
  const offs = Object.entries(cal.offs || {}).filter(([, o]) => isDate(o.from));
  for (let d = year + '-03-01'; inYear(year, d); d = addDays(d, 1)) {
    const w = dow(d), t = ts.find(t => d >= t.from && d <= t.to);
    const x = { d, w, sem: t ? t.sem : 0, hol: hol[d] || '', offs: offs.filter(([, o]) => d >= o.from && d <= (isDate(o.to) ? o.to : o.from)).map(([id, o]) => Object.assign({ id }, o)) };
    x.kind = w === 0 || w === 6 ? 'weekend' : x.hol ? 'holiday' : !t ? 'vacation' : x.offs.some(o => allGrades(o.grades)) ? 'off' : 'school';
    if (x.hol && (w === 0 || w === 6)) x.kind = 'holiday';
    out[d] = x;
  }
  return out;
}
const isSchoolDay = (x, grade) => x.kind === 'school' && !x.offs.some(o => hasGrade(o.grades, grade));

/* ---------- 행사 ---------- */
// type 'event': 교시를 정해 과목 시수로 세기(subj 가 none 이면 수업 시수에서 빼기)
// type 'periods': 단축·연장 수업일. 그날의 교시 수를 periods 로 바꾸기
const evTo = e => (isDate(e.to) ? e.to : e.from);
const evOn = (e, d) => isDate(e.from) && d >= e.from && d <= evTo(e);
const evSubj = s => (CC[s] ? 'cc' : s);

/* ---------- 모두 계산 ---------- */
function compute(Y) {
  const days = dayMap(Y), list = Object.values(days), cs = cols(Y.setup), weekly = Y.weekly || {}, alloc = Y.alloc || {};
  const events = Object.entries(Y.events || {}).map(([id, e]) => Object.assign({ id }, e)).filter(e => isDate(e.from)).sort((a, b) => a.from < b.from ? -1 : a.from > b.from ? 1 : 0);
  const res = {};
  for (const c of cs) {
    const r = { days: { 1: 0, 2: 0 }, byDow: { 1: [0, 0, 0, 0, 0, 0], 2: [0, 0, 0, 0, 0, 0] }, cap: { 1: 0, 2: 0 }, adj: 0, lost: 0, ev: {}, evDays: {}, clash: {}, over: {} };
    const wk = weekly[c.unit] || {};
    for (const x of list) {
      if (!isSchoolDay(x, c.grade)) continue;
      r.days[x.sem]++; r.byDow[x.sem][x.w]++;
      const base = num((wk[x.sem] || {})[x.w]);
      let p = base;
      const today = events.filter(e => evOn(e, x.d) && hasGrade(e.grades, c.grade));
      for (const e of today) if (e.type === 'periods') { p = num(e.periods); r.evDays[e.id] = (r.evDays[e.id] || 0) + 1; }
      r.adj += p - base;
      const slot = {}; let lost = 0;
      for (const e of today) if (e.type !== 'periods') {
        r.evDays[e.id] = (r.evDays[e.id] || 0) + 1;
        for (let i = num(e.p1) || 1; i <= (num(e.p2) || num(e.p1) || 1); i++) {
          if (i > p) { r.over[e.id] = x.d; continue; }
          if (slot[i]) { r.clash[e.id] = [slot[i], x.d]; continue; }
          slot[i] = e.id;
          if (e.subj === 'none') lost++; else { const s = evSubj(e.subj); r.ev[s] = (r.ev[s] || 0) + 1; }
        }
      }
      r.lost += lost; r.cap[x.sem] += p - lost;
    }
    r.daysAll = r.days[1] + r.days[2]; r.capAll = r.cap[1] + r.cap[2];
    Object.assign(r, judge(c, alloc));
    r.left = r.capAll - r.total;
    res[c.key] = r;
  }
  return { days, cols: cs, units: units(Y.setup), events, res };
}
// 시간배당 판정. 짝수 학년은 작년 시수가 있으면 2년 합계로, 없으면 한 해 몫으로 봅니다.
function judge(c, alloc) {
  const band = bandOf(c.grade), now = (alloc.now || {})[c.key] || {}, prev = (alloc.prev || {})[c.key] || {}, second = c.grade % 2 === 0;
  const subs = subjectsOf(c.grade), sum = (o, ks) => ks.reduce((a, k) => a + num(o[k]), 0);
  const total = sum(now, subs), prevTotal = sum(prev, subs);
  const two = second && band.groups.every(gr => sum(prev, gr.subs) > 0);
  const groups = band.groups.map(gr => {
    const mine = sum(now, gr.subs), before = sum(prev, gr.subs), std = two ? gr.std : gr.std / 2, have = two ? mine + before : mine, [lo, hi] = range(std, gr.noCut);
    return { name: gr.name, subs: gr.subs, noCut: gr.noCut, std, have, mine, before, lo, hi, diff: have - std, pct: (have - std) / std * 100, state: !mine ? 'empty' : have < lo ? 'low' : have > hi ? 'high' : 'ok' };
  });
  const min = two ? band.min : band.min / 2, haveAll = two ? total + prevTotal : total;
  const ccSum = num(now.cc1) + num(now.cc2) + num(now.cc3);
  return { total, prevTotal, second, two, groups, min, yearMin: two ? Math.max(0, band.min - prevTotal) : band.min / 2, haveAll, minOk: haveAll >= min, ccSum, ccOk: !ccSum || ccSum === num(now.cc) };
}

/* ---------- 종합 점검 ---------- */
const MIN_DAYS = 190;
function check(Y, C) {
  C = C || compute(Y);
  const out = [], add = (level, tab, text) => out.push({ level, tab, text });
  const dt = (Y.calendar || {}).dates || {}, evs = C.events;
  if (!C.cols.length) add('bad', 'setup', '학년별 학급 수를 넣어 주세요. 다른 화면의 학년 칸이 여기에 맞춰 생깁니다.');
  for (const [id, m] of Object.entries((Y.setup || {}).mixed || {})) if (!(num(m.a) && num(m.b) && m.a !== m.b)) add('bad', 'setup', '복식학급의 두 학년을 서로 다르게 골라 주세요.');
  const need = ['s1', 'e1', 's2', 'e2'].filter(k => !isDate(dt[k]));
  if (need.length) add('bad', 'calendar', need.map(k => DATE_NAMES[k]).join(', ') + ' 날짜를 넣어 주세요.');
  if (!isDate(dt.s3) !== !isDate(dt.e3)) add('bad', 'calendar', '겨울방학 뒤 개학식과 종업식은 둘 다 넣거나 둘 다 비워 주세요.');
  const seq = ['s1', 'e1', 's2', 'e2', 's3', 'e3'].filter(k => isDate(dt[k]));
  for (let i = 1; i < seq.length; i++) if (dt[seq[i]] <= dt[seq[i - 1]]) add('bad', 'calendar', `${DATE_NAMES[seq[i]]}이 ${DATE_NAMES[seq[i - 1]]}보다 뒤에 와야 합니다.`);
  for (const k of seq) {
    if (!inYear(Y.year, dt[k])) add('bad', 'calendar', `${DATE_NAMES[k]} 날짜가 ${Y.year}학년도를 벗어났습니다.`);
    else if (['weekend', 'holiday', 'off'].includes(C.days[dt[k]].kind)) add('bad', 'calendar', `${DATE_NAMES[k]}(${md(dt[k])})이 쉬는 날입니다.`);
  }
  if (!lunarKnown(Y.year) || !lunarKnown(Y.year + 1)) add('warn', 'calendar', '설날·추석·부처님오신날 날짜가 들어 있지 않은 해입니다. 달력에서 직접 넣어 주세요.');
  const cal = !need.length;
  // 같은 내용은 학년을 묶어 한 줄로
  const group = (level, tab, f) => { const m = new Map(); for (const c of C.cols) { const t = f(c, C.res[c.key]); if (t) m.set(t, (m.get(t) || []).concat(c.label)); } for (const [t, ls] of m) add(level, tab, ls.join(', ') + ': ' + t); };
  if (cal) group('bad', 'calendar', (c, r) => r.daysAll < MIN_DAYS && `수업일수가 ${r.daysAll}일로 ${MIN_DAYS}일보다 ${MIN_DAYS - r.daysAll}일 모자랍니다.`);
  const noWeek = c => ![1, 2].every(s => [1, 2, 3, 4, 5].some(w => num((((Y.weekly || {})[c.unit] || {})[s] || {})[w])));
  group('bad', 'weekly', c => noWeek(c) && '요일별 교시 수가 비어 있습니다.');
  if (cal) {
    group('bad', 'weekly', (c, r) => !noWeek(c) && r.capAll < r.yearMin && `가능 시수 ${r.capAll}시간이 올해 필요한 최소 ${r.yearMin}시간보다 ${r.yearMin - r.capAll}시간 모자랍니다.`);
    group('bad', 'alloc', (c, r) => !noWeek(c) && r.total > 0 && r.left < 0 && `편성 시수가 가능 시수보다 ${-r.left}시간 많습니다.`);
    group('note', 'alloc', (c, r) => !noWeek(c) && r.total > 0 && r.left > 0 && `가능 시수가 편성 시수보다 ${r.left}시간 남습니다.`);
  }
  group('bad', 'alloc', (c, r) => !r.total && '교과별 시수가 비어 있습니다.');
  for (const c of C.cols) {
    const r = C.res[c.key]; if (!r.total) continue;
    const lv = r.two ? 'bad' : 'warn', basis = r.two ? '2년 합계' : '한 해 몫';
    if (!r.minOk) add(lv, 'alloc', `${c.label}: 총 시수가 ${basis} 기준 ${r.min}시간보다 ${r.min - r.haveAll}시간 적습니다.`);
    for (const x of r.groups) {
      if (x.state === 'empty') add('bad', 'alloc', `${c.label}: ${x.name} 시수가 비어 있습니다.`);
      else if (x.state === 'low') add(lv, 'alloc', x.noCut ? `${c.label}: ${x.name}은 기준보다 줄일 수 없는데 ${basis}로 ${-x.diff}시간 적습니다.` : `${c.label}: ${x.name} 시수가 ${basis} 기준에서 20% 넘게 줄었습니다(${x.have}시간, 아래 한도 ${x.lo}).`);
      else if (x.state === 'high') add(lv, 'alloc', `${c.label}: ${x.name} 시수가 ${basis} 기준에서 20% 넘게 늘었습니다(${x.have}시간, 위 한도 ${x.hi}).`);
    }
    if (!r.ccOk) add('warn', 'alloc', `${c.label}: 창체 영역별 시수의 합(${r.ccSum})이 창체 시수(${num(((Y.alloc.now || {})[c.key] || {}).cc)})와 다릅니다.`);
  }
  group('note', 'alloc', (c, r) => r.second && !r.two && '작년 시수를 넣으면 학년군 2년 합계로 정확히 봅니다. 지금은 한 해 몫과 견줍니다.');
  group('warn', 'alloc', (c, r) => c.grade >= 3 && r.total > 0 && !num(((Y.alloc.now || {})[c.key] || {}).auto) && '학교자율시간 시수가 비어 있습니다.');
  const nameOf = id => (evs.find(e => e.id === id) || {}).name || '행사';
  for (const e of evs) {
    const target = C.cols.filter(c => hasGrade(e.grades, c.grade)), hit = target.filter(c => C.res[c.key].evDays[e.id]);
    if (evTo(e) < e.from) add('bad', 'events', `${e.name}: 끝 날짜가 시작 날짜보다 앞섭니다.`);
    else if (cal && target.length && !hit.length) add('warn', 'events', `${e.name}(${md(e.from)}): 수업일이 아니어서 시수에 들어가지 않습니다.`);
    if (e.type !== 'periods' && e.subj !== 'none') { const no = [...new Set(target.filter(c => !subjectsOf(c.grade).includes(evSubj(e.subj))).map(c => c.grade))]; if (no.length) add('warn', 'events', `${e.name}: ${no.join('·')}학년에는 ${CC[e.subj] || SUBJ[e.subj]} 과목이 없습니다.`); }
    const ov = target.find(c => C.res[c.key].over[e.id]); if (ov) add('warn', 'events', `${e.name}: ${ov.label}의 ${md(C.res[ov.key].over[e.id])} 교시 수를 넘는 부분은 세지 않았습니다.`);
    const cl = target.find(c => C.res[c.key].clash[e.id]); if (cl) { const [o, d] = C.res[cl.key].clash[e.id]; add('warn', 'events', `${e.name}: ${md(d)}에 ${nameOf(o)}와 교시가 겹칩니다(${cl.label}).`); }
  }
  group('warn', 'events', (c, r) => { const now = ((Y.alloc || {}).now || {})[c.key] || {}; const o = Object.entries(r.ev).filter(([s, n]) => num(now[s]) && n > num(now[s])); return o.length && o.map(([s, n]) => `행사로 잡힌 ${SUBJ[s]} ${n}시간이 편성 ${now[s]}시간보다 많습니다.`).join(' '); });
  const order = { bad: 0, warn: 1, note: 2 };
  return out.map((x, i) => [x, i]).sort((a, b) => order[a[0].level] - order[b[0].level] || a[1] - b[1]).map(x => x[0]);
}
const md = d => `${+d.slice(5, 7)}월 ${+d.slice(8)}일`;

/* ---------- 새 학년도 ---------- */
function firstSchoolDay(year) { const h = schoolHolidays(year); let d = year + '-03-01'; while (h[d] || dow(d) === 0 || dow(d) === 6) d = addDays(d, 1); return d; }
function blankYear(year) {
  return { year, setup: { counts: {}, mixed: {}, subjT: {}, nonT: {}, rooms: {}, depts: {} }, calendar: { dates: { s1: firstSchoolDay(year) }, hol: {}, offs: {} }, weekly: {}, alloc: { now: {}, prev: {} }, events: {} };
}
// 작년 자료에서 학교 설정·요일별 시수·시간배당을 가져오고, 작년 편성은 한 학년 올라간 학생의 '작년 시수'로 옮깁니다.
function nextYear(old, year) {
  const n = blankYear(year), copy = v => JSON.parse(JSON.stringify(v || {}));
  n.setup = Object.assign(n.setup, copy(old.setup)); n.weekly = copy(old.weekly); n.alloc.now = copy((old.alloc || {}).now);
  if (year === old.year + 1) for (const c of cols(old.setup)) if (c.grade % 2 === 0) {
    const from = cols(old.setup).filter(x => x.grade === c.grade - 1), f = from.find(x => x.unit === c.unit) || from[0];
    const v = f && ((old.alloc || {}).now || {})[f.key]; if (v) n.alloc.prev[c.key] = copy(v);
  }
  return n;
}
root.Engine = { WD, SUBJ, CC, BANDS, DATE_NAMES, MIN_DAYS, num, isDate, dow, addDays, md, inYear, holidaysOf, schoolHolidays, lunarKnown, bandOf, subjectsOf, yearlyOf, range, units, cols, classes, terms, dayMap, isSchoolDay, allGrades, hasGrade, evTo, compute, judge, check, blankYear, nextYear, firstSchoolDay };
})(typeof window !== 'undefined' ? window : globalThis);
