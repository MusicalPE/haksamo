// 계산 시험: node tests/engine.test.mjs
import fs from 'fs'; import assert from 'assert';
(0, eval)(fs.readFileSync(new URL('../engine.js', import.meta.url), 'utf8'));
const E = globalThis.Engine; let n = 0; const t = (name, f) => { f(); n++; };
const wk = (...a) => Object.fromEntries(a.map((v, i) => [i + 1, v]));
function sample() {
  const Y = E.blankYear(2027);
  Y.setup.counts = { 1: 2, 2: 2, 5: 1, 6: 1 }; Y.setup.mixed = { a: { a: 3, b: 4, n: 1 } };
  Y.calendar.dates = { s1: '2027-03-02', e1: '2027-07-23', s2: '2027-08-23', e2: '2027-12-31', s3: '2028-02-07', e3: '2028-02-11' };
  for (const u of E.units(Y.setup)) Y.weekly[u.key] = { 1: wk(5, 5, 5, 5, 5), 2: wk(5, 5, 5, 5, 5) };
  for (const c of E.cols(Y.setup)) Y.alloc.now[c.key] = E.yearlyOf(c.grade);
  return Y;
}
// 엔진과 따로, 단순하게 다시 세어 견주는 함수
function brute(Y) { const H = E.schoolHolidays(Y.year, Y.calendar.hol), D = Y.calendar.dates; let k = 0; for (const [a, b] of [['s1', 'e1'], ['s2', 'e2'], ['s3', 'e3']]) for (let d = new Date(D[a] + 'T00:00Z'); d <= new Date(D[b] + 'T00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) if (d.getUTCDay() % 6 && !H[d.toISOString().slice(0, 10)]) k++; return k; }

t('2027 공휴일과 대체공휴일', () => {
  const h = E.schoolHolidays(2027), wd = Object.keys(h).filter(d => E.dow(d) % 6).sort();
  assert.deepEqual(wd, ['2027-03-01', '2027-05-03', '2027-05-05', '2027-05-13', '2027-07-19', '2027-08-16', '2027-09-14', '2027-09-15', '2027-09-16', '2027-10-04', '2027-10-11', '2027-12-27', '2028-01-26', '2028-01-27', '2028-01-28']);
});
t('2026 공휴일', () => { const h = E.schoolHolidays(2026), wd = Object.keys(h).filter(d => E.dow(d) % 6).sort();
  assert.deepEqual(wd, ['2026-03-02', '2026-05-01', '2026-05-05', '2026-05-25', '2026-06-03', '2026-07-17', '2026-08-17', '2026-09-24', '2026-09-25', '2026-10-05', '2026-10-09', '2026-12-25', '2027-01-01', '2027-02-08', '2027-02-09']); });
t('2028 추석과 개천절이 겹치면 하루 대체', () => { const h = E.holidaysOf(2028); assert.ok(h['2028-10-05']); assert.ok(!h['2028-10-06']); });
t('음력 명절이 달력 계산과 같음', () => { for (const y of [2026, 2027, 2028, 2029, 2030, 2031]) { const h = E.holidaysOf(y); for (const [k, nm] of [['1/1', '설날'], ['4/8', '부처님오신날'], ['8/15', '추석']]) { let hit; for (let d = new Date(Date.UTC(y, 0, 1, 3)); d.getUTCFullYear() === y; d = new Date(+d + 864e5)) if (new Intl.DateTimeFormat('en-u-ca-dangi', { month: 'numeric', day: 'numeric', timeZone: 'Asia/Seoul' }).format(d) === k) { hit = d.toISOString().slice(0, 10); break; } assert.ok(h[hit].split('·').includes(nm), y + nm); } } });
t('기준 시수 합과 한 해 몫', () => { for (const b of Object.values(E.BANDS)) { assert.equal(b.groups.reduce((a, x) => a + x.std, 0), b.min); for (const gr of b.grades) { const y = E.yearlyOf(gr); assert.equal(Object.values(y).reduce((a, v) => a + v, 0), b.min / 2); for (const x of b.groups) assert.equal(x.subs.reduce((a, s) => a + y[s], 0), x.std / 2); } } });
t('증감 한도', () => { assert.deepEqual(E.range(482), [386, 578]); assert.deepEqual(E.range(272), [218, 326]); assert.deepEqual(E.range(340), [272, 408]); assert.deepEqual(E.range(204, true), [204, 244]); assert.deepEqual(E.range(238), [191, 285]); });
t('복식학급은 단위 하나, 칸 둘', () => { const s = sample().setup; assert.deepEqual(E.units(s).map(u => u.key), ['g1', 'g2', 'ca', 'g5', 'g6']); assert.deepEqual(E.cols(s).map(c => c.key), ['g1', 'g2', 'ca-3', 'ca-4', 'g5', 'g6']); assert.equal(E.classes(s).length, 7); });
t('수업일수와 가능 시수', () => { const Y = sample(), r = E.compute(Y).res.g1; assert.equal(r.daysAll, brute(Y)); assert.equal(r.capAll, r.daysAll * 5); assert.equal(r.byDow[1].reduce((a, b) => a + b) + r.byDow[2].reduce((a, b) => a + b), r.daysAll); });
t('학년을 정한 휴업일은 그 학년만', () => { const Y = sample(), a = E.compute(Y).res; Y.calendar.offs.x = { name: '1학년 쉼', from: '2027-04-05', to: '2027-04-06', grades: { 1: true } }; const b = E.compute(Y).res; assert.equal(b.g1.daysAll, a.g1.daysAll - 2); assert.equal(b.g2.daysAll, a.g2.daysAll); });
t('공휴일을 수업일로 바꾸기, 새로 넣기', () => { const Y = sample(), a = E.compute(Y).res.g1.daysAll; Y.calendar.hol['2027-05-03'] = false; assert.equal(E.compute(Y).res.g1.daysAll, a + 1); Y.calendar.hol['2027-04-07'] = '임시공휴일'; assert.equal(E.compute(Y).res.g1.daysAll, a); });
t('단축·연장, 수업에서 빼기, 과목으로 세기', () => { const Y = sample(), a = E.compute(Y).res.g5;
  Y.events.s = { name: '단축', type: 'periods', from: '2027-04-05', periods: 3 }; let r = E.compute(Y).res.g5; assert.equal(r.capAll, a.capAll - 2); assert.equal(r.adj, -2);
  Y.events.n = { name: '빼기', type: 'event', subj: 'none', p1: 1, p2: 2, from: '2027-04-06', grades: { 5: true } }; let R = E.compute(Y).res; assert.equal(R.g5.capAll, a.capAll - 4); assert.equal(R.g6.capAll, a.capAll - 2);
  Y.events.p = { name: '체육대회', type: 'event', subj: 'pe', p1: 1, p2: 4, from: '2027-04-07' }; R = E.compute(Y).res; assert.equal(R.g5.ev.pe, 4); assert.equal(R.g5.capAll, a.capAll - 4); });
t('행사 겹침과 교시 넘침, 여러 날 행사는 수업일만', () => { const Y = sample(); Y.events = { a: { name: '가', type: 'event', subj: 'cc1', p1: 1, p2: 2, from: '2027-04-07' }, b: { name: '나', type: 'event', subj: 'pe', p1: 2, p2: 7, from: '2027-04-07' }, c: { name: '다', type: 'event', subj: 'cc1', p1: 1, p2: 1, from: '2027-05-03', to: '2027-05-07' } }; const r = E.compute(Y).res.g5; assert.equal(r.ev.cc, 2 + 3); assert.equal(r.ev.pe, 3); const k = E.check(Y).map(x => x.text).join('\n'); assert.match(k, /나: 4월 7일에 가와 교시가 겹칩니다/); assert.match(k, /나: .*교시 수를 넘는/); });
t('2년 합계 판정', () => { const Y = sample(); Y.alloc.prev.g6 = E.yearlyOf(5); let r = E.compute(Y).res.g6; assert.ok(r.two && r.minOk && r.groups.every(x => x.state === 'ok'));
  Y.alloc.now.g6.pe = 101; Y.alloc.now.g6.kor = 100; r = E.compute(Y).res.g6; assert.equal(r.groups.find(x => x.name === '체육').state, 'low'); assert.equal(r.groups.find(x => x.name === '국어').state, 'low'); assert.ok(!r.minOk);
  Y.alloc.now.g6.kor = 123; assert.equal(E.compute(Y).res.g6.groups[0].state, 'ok'); assert.ok(E.check(Y).some(x => x.level === 'bad' && /6학년: 체육은/.test(x.text))); });
t('작년 시수가 다 차야 2년 합계로 봄', () => { const Y = sample(); Y.alloc.prev.g6 = { kor: 204 }; const r = E.compute(Y).res.g6; assert.ok(!r.two); assert.equal(r.min, 1088); });
t('수업일수 190일 점검, 날짜 순서 점검', () => { const Y = sample(); Y.calendar.dates.e2 = '2027-12-01'; assert.ok(E.check(Y).some(x => /수업일수가/.test(x.text))); Y.calendar.dates.s2 = '2027-07-01'; assert.ok(E.check(Y).some(x => /뒤에 와야/.test(x.text))); });
t('빈 학교도 멈추지 않음', () => { const Y = E.blankYear(2027); assert.equal(Y.calendar.dates.s1, '2027-03-02'); assert.ok(E.check(Y).length > 1); E.check({ year: 2027 }); E.check(E.blankYear(2050)); });
t('새 학년도로 넘기면 5학년 편성이 6학년의 작년 시수', () => { const Y = sample(); Y.alloc.now.g5.kor = 199; const N = E.nextYear(Y, 2028); assert.equal(N.alloc.prev.g6.kor, 199); assert.equal(N.alloc.prev['ca-4'].kor, 204); assert.ok(!N.alloc.prev.g5); assert.deepEqual(N.events, {}); assert.equal(N.calendar.dates.s1, '2028-03-02'); });
console.log('계산 시험 ' + n + '개 통과');
