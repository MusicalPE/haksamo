/* 학사모 화면과 저장 — 만든 사람: 음악적체육인 */
'use strict';
const VERSION = '0.3.0';
const E = window.Engine, $ = (s, r) => (r || document).querySelector(s), num = E.num;
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = v => JSON.parse(JSON.stringify(v));
const newId = () => 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const CFG = window.FIREBASE_CONFIG || {}, DEMO = !CFG.apiKey || /[?&]demo(=|&|$)/.test(location.search);
const PARTS = ['setup', 'calendar', 'weekly', 'alloc', 'events'];
const ROLES = { lead: '교무·연구 담당', homeroom: '담임', subject: '전담', support: '비교과', out: '내보냄' };
const TABS = [['home', '종합 점검'], ['setup', '학교 설정'], ['calendar', '학사일정'], ['weekly', '요일별 시수'], ['alloc', '시간배당'], ['events', '학교 행사']];
// 휴대폰 아래 탭 막대. 시수는 요일별 시수와 시간배당을 함께 맡습니다.
const BAR = [['calendar', '학사일정'], ['events', '행사'], ['home', '점검'], ['hours', '시수'], ['setup', '설정']];
const ICON = {"calendar": "<rect x=\"4\" y=\"5\" width=\"16\" height=\"15\" rx=\"2\"/><path d=\"M4 10h16M9 3v4M15 3v4\"/>", "events": "<path d=\"M6 21V4M6 5h12l-2.500 4L18 13H6\"/>", "home": "<path d=\"M4 11l8-7 8 7v8.500a1.500 1.500 0 0 1-1.500 1.500H15v-6H9v6H5.500A1.500 1.500 0 0 1 4 19.500z\"/>", "hours": "<circle cx=\"12\" cy=\"12\" r=\"8.500\"/><path d=\"M12 7v5l3.500 2\"/>", "setup": "<circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M16.600 7.400l2.100-2.100\"/>"};
const HOURS = ['weekly', 'alloc'];
const TABNAME = Object.fromEntries(TABS);
const ui = { tab: 'home', screen: 'loading' };
let code = '', school = null, me = null, uid = '', members = {}, Y = null, undo = [], store = null;
const lead = () => !!me && me.role === 'lead';

const todayS = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(v => String(v).padStart(2, '0')).join('-'); };
function toast(t) { const e = $('#toast'); e.textContent = t; clearTimeout(toast.t); toast.t = setTimeout(() => { e.textContent = ''; }, 3200); }
function getAt(o, path) { return path.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o); }
function putAt(o, path, v) { const ks = path.split('.'), last = ks.pop(); let a = o; for (const k of ks) a = a[k] && typeof a[k] === 'object' ? a[k] : (a[k] = {}); if (v === undefined) delete a[last]; else a[last] = v; }

/* ---------- 저장 ---------- */
// 칸마다 따로 저장하므로 두 사람이 다른 칸을 고쳐도 서로 덮어쓰지 않습니다.
const demoStore = {
  key: 'hanhae-demo-1',
  load() { let d = null; try { d = JSON.parse(localStorage.getItem(this.key)); } catch (e) {} return d && d.years ? d : demoData(); },
  save() { this.data.years[Y.year] = clone(Y); this.data.year = Y.year; this.data.name = school.name; try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch (e) {} },
  async patch() { this.save(); },
  async rename() { this.save(); },
  openYear(y) { Y = clone(this.data.years[y]); this.data.year = y; undo = []; render(); },
  async addYear(d) { this.data.years[d.year] = clone(d); school.years = yearsOf(this.data.years); this.openYear(d.year); this.save(); }
};
const yearsOf = o => Object.fromEntries(Object.keys(o).map(y => [y, true]));
const cloud = {
  off: [], yoff: [],
  ref() { return firebase.firestore().collection('schools').doc(code); },
  part(p, y) { return this.ref().collection('years').doc(String(y || Y.year)).collection('parts').doc(p); },
  async patch(part, ch) {
    const del = firebase.firestore.FieldValue.delete(), v = {};
    for (const [k, x] of Object.entries(ch)) v[k] = x === undefined ? del : x;
    await this.part(part).update(v);
  },
  async rename(name, pick) { const del = firebase.firestore.FieldValue.delete(); await this.ref().update({ name, neis: pick ? pick.code : del, addr: pick ? pick.addr : del }); },
  async writeYear(d) { const b = firebase.firestore().batch(); for (const p of PARTS) b.set(this.part(p, d.year), clone(d[p])); await b.commit(); },
  async addYear(d) { await this.writeYear(d); await this.ref().update({ ['years.' + d.year]: true }); this.openYear(d.year); },
  openYear(y) {
    this.yoff.forEach(f => f()); undo = []; Y = null; const got = {}; let fixing = false;
    const target = String(y); this.year = target;
    this.yoff = PARTS.map(p => this.part(p, y).onSnapshot(s => {
      if (this.year !== target) return;
      if (!s.exists) { if (lead() && !fixing) { fixing = true; const blank = E.blankYear(+y); this.part(p, y).set(blank[p]).catch(fail); fixing = false; } return; }
      got[p] = s.data();
      if (PARTS.every(k => got[k])) { Y = Object.assign({ year: +y }, clone(got)); ui.screen = 'main'; render(); }
    }, lost));
    saveMine({ year: +y });
  },
  close() { this.off.concat(this.yoff).forEach(f => f()); this.off = []; this.yoff = []; this.year = ''; }
};
function fail(e) { console.error(e); toast(e && e.code === 'permission-denied' ? '저장하지 못했습니다. 교무·연구 담당만 고칠 수 있습니다.' : '저장하지 못했습니다. 인터넷 연결을 확인해 주세요.'); }
function lost(e) { console.error(e); cloud.close(); school = me = Y = null; ui.screen = 'code'; ui.err = '이 학교 자료를 볼 수 없습니다. 교무·연구 담당 선생님께 확인해 주세요.'; render(); }
function saveMine(o) { firebase.firestore().collection('users').doc(uid).set(o, { merge: true }).catch(console.error); }

// 고치기: 먼저 화면에 반영하고 저장. 되돌리기에 쓸 옛 값을 함께 남깁니다.
function change(part, ch, isUndo) {
  if (!lead()) return;
  const old = {}; let same = true;
  for (const [k, v] of Object.entries(ch)) { const was = getAt(Y[part], k); old[k] = was === undefined ? undefined : was !== null && typeof was === 'object' ? clone(was) : was; if (JSON.stringify(was) !== JSON.stringify(v)) same = false; }
  if (same) return;
  for (const [k, v] of Object.entries(ch)) putAt(Y[part], k, v);
  if (!isUndo) { undo.push([part, old]); if (undo.length > 50) undo.shift(); }
  store.patch(part, ch).catch(e => { for (const [k, v] of Object.entries(old)) putAt(Y[part], k, v); fail(e); later(); });
  later();
}

/* ---------- 그리기 ---------- */
// 값을 넣다가 다시 그려도 커서와 누르던 단추가 사라지지 않게 잠깐 미룹니다.
let down = false, waiting = false;
addEventListener('pointerdown', () => { down = true; }, true);
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { down = false; if (waiting) later(); }, true);
function later() { waiting = true; setTimeout(() => { if (waiting && !down) render(); }, 0); }
function render() {
  waiting = false;
  const a = document.activeElement, id = a && a.id, typed = a && a.matches && a.matches('#app input:not([type=checkbox])') && a.value !== a.defaultValue ? a.value : null;
  const cl = [...document.querySelectorAll('.chips')].map(x => x.scrollLeft), sc = [...document.querySelectorAll('.scroll')].map(x => x.scrollLeft), nav = $('nav .wrap'), nl = nav ? nav.scrollLeft : 0;
  $('#app').innerHTML = (SCREENS[ui.screen] || SCREENS.loading)();
  document.querySelectorAll('.scroll').forEach((x, i) => { x.scrollLeft = sc[i] || 0; });
  document.querySelectorAll('.chips').forEach((x, i) => { const on = $('.on', x); x.scrollLeft = cl[i] || 0; if (on && (on.offsetLeft < x.scrollLeft || on.offsetLeft + on.offsetWidth > x.scrollLeft + x.clientWidth)) x.scrollLeft = on.offsetLeft - x.clientWidth / 2 + on.offsetWidth / 2; });
  if ($('nav .wrap')) $('nav .wrap').scrollLeft = nl;
  if (id) { const n = document.getElementById(id); if (n && n.closest('#app')) { if (typed != null) n.value = typed; n.focus({ preventScroll: true }); } }
}
const opt = (v, label, cur) => `<option value="${esc(v)}"${String(cur) === String(v) ? ' selected' : ''}>${esc(label)}</option>`;
const dis = () => (lead() ? '' : ' disabled');
const cell = (part, path, v, o = {}) => `<input type="number" inputmode="numeric" min="0" max="${o.max || 999}" id="${part}-${path}" data-num="${part}|${path}" value="${v == null ? '' : esc(v)}" aria-label="${esc(o.label || '')}" class="${o.cls || ''}"${dis()}>`;
const txt = (part, path, v, ph, w) => `<input type="text" id="${part}-${path}" data-txt="${part}|${path}" value="${esc(v)}" placeholder="${esc(ph)}" aria-label="${esc(ph)}" maxlength="40" style="width:${w || 160}px"${dis()}>`;
const gradeNames = gs => (E.allGrades(gs) ? '전 학년' : Object.keys(gs).filter(k => gs[k]).join('·') + '학년');
const period = o => E.md(o.from) + `(${E.WD[E.dow(o.from)]})` + (E.evTo(o) !== o.from ? ` ~ ${E.md(o.to)}(${E.WD[E.dow(o.to)]})` : '');
const door = inner => `<div class="door"><div class="art"><h1><img src="icons/logo.png" alt="학사모"></h1><p><b>학사일정, 모두 여기에.</b><br>학년 초에 쓰고, 학년 말에 던지세요.</p></div><div class="in">${inner}${ui.err ? `<p class="err">${esc(ui.err)}</p>` : ''}</div></div>`;

const SCREENS = {
  loading: () => '<p class="wrap" style="padding-top:40px">불러오는 중입니다.</p>',
  offline: () => door('<h2>연결하지 못했습니다</h2><p>인터넷 연결을 확인한 뒤 새로 고침해 주세요.</p>'),
  login: () => door(`<h2>선생님 구글 계정으로 들어오세요</h2><p class="sub">교무·연구 담당 선생님이 한 해를 짜면 모든 선생님 화면에 바로 보입니다.</p><div class="row"><button class="pri" data-act="login">구글로 로그인</button><a href="?demo">지어낸 학교로 둘러보기</a></div>`),
  code: () => door(`<form data-form="join"><h2>우리 학교로 들어가기</h2><label class="f"><span>학교 코드 (여덟 글자)</span><input id="j-code" name="code" value="${esc(ui.code || '')}" maxlength="8" autocomplete="off" autocapitalize="none" required></label><div><button class="pri">들어가기</button></div></form>
    <form data-form="make"><h3>우리 학교가 처음이라면</h3><p class="sub">만든 사람이 교무·연구 담당이 됩니다. 코드는 자동으로 생깁니다.</p>${finder('m-name', '')}<label class="f"><span>내 이름</span><input id="m-me" name="me" maxlength="20" required></label><label class="f"><span>학년도</span><select id="m-year" name="year">${yearChoices().map(y => opt(y, y + '학년도', yearChoices()[1])).join('')}</select></label><div><button>학교 만들기</button></div></form><div><button class="txt" data-act="logout">다른 계정으로 로그인</button></div>`),
  profile: () => door(`<form data-form="profile"><h2>${esc(school.name)}</h2><label class="f"><span>이름</span><input id="p-name" name="name" maxlength="20" required></label><label class="f"><span>맡은 일</span><select id="p-role" name="role">${['homeroom', 'subject', 'support'].map(r => opt(r, ROLES[r])).join('')}</select></label><p class="sub">교무·연구 담당이라면 들어온 뒤 지금 담당 선생님이 권한을 바꿔 줍니다.</p><div class="row"><button class="pri">들어가기</button><button type="button" class="txt" data-act="leave">다른 학교 코드 넣기</button></div></form>`),
  main() {
    const C = E.compute(Y), list = E.check(Y, C), n = {};
    for (const x of list) if (x.level === 'bad') n[x.tab] = (n[x.tab] || 0) + 1;
    return `<header><div class="wrap"><div class="logo"><img src="icons/mark.png" alt="">학사모</div><span class="sch">${esc(school.name)}</span>
      <select id="year" data-year aria-label="학년도">${Object.keys(school.years || {}).sort().map(y => opt(y, y + '학년도', Y.year)).join('')}</select>
      <div class="who">${lead() ? `<button class="undo" data-act="undo"${undo.length ? '' : ' disabled'}>되돌리기</button>` : ''}${self === top ? '<button data-act="print">인쇄</button>' : ''}<span>${esc(me.name)} (${ROLES[me.role]})</span>${DEMO ? '' : '<button data-act="logout">로그아웃</button>'}</div></div></header>
      <nav><div class="wrap">${TABS.map(([k, t]) => `<button data-act="tab" data-arg="${k}" class="${ui.tab === k ? 'on' : ''}"${ui.tab === k ? ' aria-current="page"' : ''}>${t}${n[k] ? `<b title="고칠 곳">${n[k]}</b>` : ''}</button>`).join('')}</div></nav>
      ${DEMO ? '<div class="bar"><div class="wrap"><span>둘러보기입니다. 지어낸 학교 자료이고, 고친 것은 이 기기에만 남습니다.</span><button class="txt" data-act="resetDemo">처음 자료로 되돌리기</button></div></div>' : lead() ? '' : '<div class="bar"><div class="wrap">보기 전용입니다. 교무·연구 담당 선생님이 고치면 바로 바뀝니다.</div></div>'}
      <main class="wrap">${VIEWS[ui.tab](C, list)}</main>${tabbar(n)}<footer class="pc"><div class="wrap">학사모 ${VERSION} · 만든 사람 음악적체육인</div></footer>`;
  }
};
const tabbar = n => `<div class="tabbar" role="navigation" aria-label="메뉴">${BAR.map(([k, t]) => {
  const on = k === ui.tab || (k === 'hours' && HOURS.includes(ui.tab)), go = k !== 'hours' ? k : HOURS.includes(ui.hours) ? ui.hours : 'weekly', c = k === 'hours' ? (n.weekly || 0) + (n.alloc || 0) : k === 'home' ? 0 : n[k] || 0;
  return `<button data-act="tab" data-arg="${go}" class="${k === 'home' ? 'main' : ''}${on ? ' on' : ''}"${on ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>${t}${c ? `<b title="고칠 곳">${c}</b>` : ''}</button>`;
}).join('')}</div>`;
const chips = (act, list, cur, label) => `<div class="chips m noprint" role="group" aria-label="${label}">${list.map(([k, t]) => `<button data-act="${act}" data-arg="${k}" class="${k === cur ? 'on' : ''}" aria-pressed="${k === cur}">${esc(t)}</button>`).join('')}</div>`;
const hourChips = () => chips('tab', HOURS.map(k => [k, TABNAME[k]]), ui.tab, '시수 화면');
// 휴대폰에서 고른 것만 보이게 (컴퓨터에서는 모두 보임)
const onlyMobile = css => `<style>@media screen and (max-width:700px){${css}{display:none!important}}</style>`;
const yearChoices = () => { const d = new Date(), y = d.getFullYear() - (d.getMonth() < 2 ? 1 : 0); return [y, y + 1, y + 2]; };
const head = (t, s, right) => `<div class="top"><div><h2>${t}</h2>${s ? `<p class="sub">${s}</p>` : ''}</div>${right && lead() ? `<div class="row noprint">${right}</div>` : ''}</div>`;
const noGrades = () => `<p class="empty">학교 설정에서 학년별 학급 수를 먼저 넣어 주세요.</p><button data-act="tab" data-arg="setup">학교 설정으로 가기</button>`;
const monthsOf = y => Array.from({ length: 12 }, (_, i) => { const m = (i + 2) % 12 + 1; return (i < 10 ? y : y + 1) + '-' + String(m).padStart(2, '0'); });
const evDay = C => { const s = new Set(); for (const e of C.events) for (let d = e.from, i = 0; d <= E.evTo(e) && i < 370; d = E.addDays(d, 1), i++) s.add(d); return s; };

const VIEWS = {
  home(C, list) {
    const ev = evDay(C), bad = list.filter(x => x.level === 'bad').length, warn = list.filter(x => x.level === 'warn').length;
    const strip = monthsOf(Y.year).map(m => {
      let n = 0, h = '';
      for (let i = 1; i <= 31; i++) { const d = m + '-' + String(i).padStart(2, '0'), x = C.days[d]; if (!x) { h += '<i class="none"></i>'; continue; } if (x.kind === 'school') n++; const e = x.kind === 'school' && ev.has(d); h += `<i class="${x.kind}${x.sem === 2 && x.kind === 'school' ? ' t2' : ''}${e ? ' ev' : ''}" title="${esc(E.md(d) + '(' + E.WD[x.w] + ') ' + [x.hol, ...x.offs.map(o => o.name)].filter(Boolean).join(', '))}"></i>`; }
      return `<b>${+m.slice(5)}월</b>${h}<span class="n">${n}일</span>`;
    }).join('');
    const rows = C.cols.map(c => { const r = C.res[c.key], low = r.capAll < r.yearMin; return `<tr><td>${c.label}</td><td class="pc">${r.days[1]}</td><td class="pc">${r.days[2]}</td><td class="${r.daysAll < E.MIN_DAYS ? 'bad' : ''}">${r.daysAll}</td><td class="pc">${r.cap[1]}</td><td class="pc">${r.cap[2]}</td><td class="${low ? 'bad' : ''}">${r.capAll}</td><td>${r.yearMin}</td><td>${r.total}</td><td class="${r.left < 0 ? 'bad' : ''}">${r.left > 0 ? '+' : ''}${r.left}</td></tr>`; }).join('');
    const nm = { bad: '고치기', warn: '확인', note: '참고' };
    return `<section>${head(bad ? `고칠 곳이 ${bad}가지 있습니다` : warn ? `기준은 모두 맞고, 확인할 곳이 ${warn}가지 있습니다` : '기준에 모두 맞습니다', `${Y.year}학년도 한 해입니다. 칸 하나가 하루입니다.`)}
      <div class="year" role="img" aria-label="${Y.year}학년도 달마다 수업일수">${strip}</div>
      <div class="key"><span style="--c:var(--petal)">1학기 수업일</span><span style="--c:var(--petal2)">2학기 수업일</span><span style="--c:var(--red)">공휴일</span><span style="--c:var(--sun)">휴업일·단기방학</span><span style="--c:var(--leafwash)">방학</span><span style="--c:#f0f0f5">주말</span>${ev.size ? '흰 점은 학교 행사가 있는 날' : ''}</div></section>
      <section><div class="top"><h3>점검할 것</h3></div>${list.length ? `<ul class="todo">${list.map(x => `<li><button data-act="tab" data-arg="${x.tab}"><b class="l${x.level[0]}">${nm[x.level]}</b><span>${esc(x.text)}</span><em>${TABNAME[x.tab]}</em></button></li>`).join('')}</ul>` : '<p class="empty">고치거나 확인할 것이 없습니다.</p>'}</section>
      ${C.cols.length ? `<section><div class="top"><h3>학년별 수업일수와 시수</h3></div><div class="scroll"><table class="wide"><thead><tr><th>학년</th><th class="pc">1학기<br>일수</th><th class="pc">2학기<br>일수</th><th>수업<br>일수</th><th class="pc">1학기<br>가능</th><th class="pc">2학기<br>가능</th><th>가능<br>시수</th><th>올해<br>최소</th><th>편성<br>시수</th><th>가능<br>-편성</th></tr></thead><tbody>${rows}</tbody></table></div></section>` : ''}`;
  },

  setup(C) {
    const s = Y.setup, cnt = s.counts || {}, L = o => Object.entries(o || {});
    const subj = Object.entries(E.SUBJ).filter(([k]) => k !== 'cc' && k !== 'auto');
    const block = (key, title, desc, add, row, tail) => `<section>${`<div class="top"><div><h3>${title}</h3><p class="sub">${desc}</p></div>${lead() ? `<button class="noprint" data-act="addRow" data-arg="${key}">${add}</button>` : ''}</div>`}<div class="list">${L(s[key]).map(([id, o]) => `<div>${row(id, o)}${lead() ? `<button class="txt del noprint" data-act="delRow" data-arg="${key}|${id}">지우기</button>` : ''}</div>`).join('') || '<p class="empty">아직 없습니다.</p>'}</div>${tail || ''}</section>`;
    const grades = (p, gs) => `<span class="row">${[1, 2, 3, 4, 5, 6].map(i => `<label class="ck" style="margin-right:4px"><input type="checkbox" id="setup-${p}.${i}" data-chk="setup|${p}.${i}"${gs && gs[i] ? ' checked' : ''}${dis()}>${i}</label>`).join('')}학년</span>`;
    const sel = (path, cur, opts) => `<select id="setup-${path}" data-sel="setup|${path}"${dis()}>${opts}</select>`;
    const all = E.classes(s).length;
    return `<section>${head('학교 설정', '여기에 넣은 학급에 맞춰 다른 화면의 학년 칸이 생깁니다.')}
      <div class="row" style="margin-bottom:20px"><label class="f"><span>학교 이름</span><input id="sname" data-school value="${esc(school.name)}" maxlength="40" style="width:240px"${dis()}></label>${lead() && self === top ? '<button class="noprint" style="align-self:end" data-act="findSchool">학교 찾아서 바꾸기</button>' : ''}</div>${school.addr ? `<p class="sub" style="margin:-10px 0 20px">${esc(school.addr)}</p>` : ''}
      <h3>학년별 학급 수</h3><p class="sub">한 학년으로만 된 학급 수입니다. 두 학년이 한 반이면 아래 복식학급에 넣고, 그 학년은 비워 두세요. 지금 모두 ${all}학급입니다.</p>
      <div class="row counts" style="margin-top:10px">${[1, 2, 3, 4, 5, 6].map(i => `<label class="f"><span>${i}학년</span>${cell('setup', 'counts.' + i, cnt[i], { max: 30, label: i + '학년 학급 수' })}</label>`).join('')}</div></section>
      <div class="two">${block('mixed', '복식학급', '요일별 시수는 한 줄로, 시간배당은 학년마다 따로 짭니다.', '복식학급 더하기', (id, o) => `${sel(`mixed.${id}.a`, o.a, opt('', '학년', o.a) + [1, 2, 3, 4, 5, 6].map(i => opt(i, i + '학년', o.a)).join(''))}${sel(`mixed.${id}.b`, o.b, opt('', '학년', o.b) + [1, 2, 3, 4, 5, 6].map(i => opt(i, i + '학년', o.b)).join(''))}${cell('setup', `mixed.${id}.n`, o.n, { max: 9, label: '학급 수' })}학급`)}
      ${block('subjT', '전담', '전담 선생님과 맡은 과목·학년입니다. 배정과 겹침 검사는 2단계에서 이어집니다.', '전담 더하기', (id, o) => `${txt('setup', `subjT.${id}.name`, o.name, '이름', 110)}${sel(`subjT.${id}.subj`, o.subj, opt('', '과목', o.subj) + subj.map(([k, v]) => opt(k, v, o.subj)).join(''))}${grades(`subjT.${id}.grades`, o.grades)}`)}
      ${block('nonT', '비교과', '보건·영양·사서·상담 선생님입니다.', '비교과 더하기', (id, o) => `${sel(`nonT.${id}.kind`, o.kind, ['보건', '영양', '사서', '상담', '기타'].map(k => opt(k, k, o.kind)).join(''))}${txt('setup', `nonT.${id}.name`, o.name, '이름', 140)}`)}
      ${block('rooms', '특별실', '동시에 쓸 수 있는 학급 수를 함께 넣어 주세요.', '특별실 더하기', (id, o) => `${txt('setup', `rooms.${id}.name`, o.name, '특별실 이름')}동시에 ${cell('setup', `rooms.${id}.cap`, o.cap, { max: 20, label: '동시 사용 학급 수' })}학급`)}
      ${block('depts', '업무부서', '부서와 맡은 선생님입니다.', '부서 더하기', (id, o) => `${txt('setup', `depts.${id}.name`, o.name, '부서 이름')}${txt('setup', `depts.${id}.who`, o.who, '맡은 선생님', 140)}`)}
      ${DEMO ? '' : `<section><div class="top"><div><h3>선생님</h3><p class="sub">학교 코드 <b>${esc(code)}</b> 또는 초대 주소로 들어옵니다. 교무·연구 담당은 여러 명이어도 됩니다.</p></div><button class="noprint" data-act="copyLink">초대 주소 복사</button></div><div class="list">${L(members).sort((a, b) => a[1].role > b[1].role ? 1 : -1).map(([id, m]) => `<div><span class="grow">${esc(m.name)}${id === uid ? ' (나)' : ''}</span>${lead() ? `<select id="mem-${esc(id)}" data-member="${esc(id)}" aria-label="${esc(m.name)} 권한">${Object.entries(ROLES).map(([k, v]) => opt(k, v, m.role)).join('')}</select>` : ROLES[m.role]}</div>`).join('')}</div></section>`}</div>
      ${lead() ? `<section class="noprint"><h3>새 학년도</h3><p class="sub">학교 설정·요일별 시수·시간배당을 가져오고, 올해 편성 시수는 한 학년 올라간 학생의 작년 시수로 옮깁니다. 학사일정과 행사는 새로 넣습니다.</p><p style="margin-top:10px"><button data-act="newYear"${(school.years || {})[Y.year + 1] ? ' disabled' : ''}>${Y.year + 1}학년도 만들기</button></p></section>` : ''}
      <section class="m noprint"><h3>내 계정</h3><p class="sub">${esc(me.name)} (${ROLES[me.role]})</p><div class="row" style="margin-top:10px">${self === top ? '<button data-act="print">인쇄</button>' : ''}${DEMO ? '' : '<button data-act="logout">로그아웃</button>'}</div><p class="sub" style="margin-top:14px">학사모 ${VERSION}, 만든 사람 음악적체육인</p></section>`;
  },

  calendar(C) {
    const dt = Y.calendar.dates || {}, marks = {}, ev = evDay(C); for (const [k, d] of Object.entries(dt)) if (d) marks[d] = E.DATE_NAMES[k];
    const first = C.cols[0] && C.res[C.cols[0].key], offs = Object.entries(Y.calendar.offs || {}).sort((a, b) => a[1].from < b[1].from ? -1 : 1), wk = Object.entries(E.schoolHolidays(Y.year, Y.calendar.hol)).filter(([d]) => E.dow(d) % 6).sort();
    const removed = Object.entries(Y.calendar.hol || {}).filter(([, v]) => v === false);
    const all = monthsOf(Y.year), today = todayS().slice(0, 7), cur = all.includes(ui.month) ? ui.month : all.includes(today) ? today : all[0];
    const months = all.map(m => {
      let n = 0, seen = new Set(), sched = [], h = '<span></span>'.repeat(E.dow(m + '-01'));
      for (let i = 1; i <= 31; i++) { const d = m + '-' + String(i).padStart(2, '0'), x = C.days[d]; if (!x) continue; if (x.kind === 'school') n++; const part = x.kind === 'school' && x.offs.length, note = [marks[d], x.hol, ...x.offs.map(o => o.name + (E.allGrades(o.grades) ? '' : `(${gradeNames(o.grades)})`)), ...C.events.filter(e => d >= e.from && d <= E.evTo(e)).map(e => e.name)].filter(Boolean).join(', ');
        if (marks[d]) sched.push([d, marks[d], '']); if (x.hol && !seen.has(x.hol)) { seen.add(x.hol); sched.push([d, x.hol, '']); }
        for (const o of x.offs) if (!seen.has(o.id)) { seen.add(o.id); sched.push([d, o.name, o]); } for (const e of C.events) if (d >= e.from && d <= E.evTo(e) && !seen.has(e.id)) { seen.add(e.id); sched.push([d, e.name, e]); }
        h += `<button id="d${d}" data-act="day" data-arg="${d}" class="${x.kind}${part ? ' part' : ''}${marks[d] ? ' mark' : ''}${ev.has(d) ? ' ev' : ''}" title="${esc(note)}" aria-label="${esc(E.md(d) + ' ' + note)}">${i}</button>`; }
      return `<div class="month" data-m="${m}"><h3>${+m.slice(5)}월 <small>수업일 ${n}일</small></h3><div class="g">${E.WD.map(w => `<span>${w}</span>`).join('')}${h}</div><div class="list m" style="margin-top:18px">${sched.map(([d, t, o]) => `<div><span class="grow"><b>${o ? period(o) : E.md(d) + `(${E.WD[E.dow(d)]})`}</b> ${esc(t)}${o && !E.allGrades(o.grades) ? ` <small>${gradeNames(o.grades)}</small>` : ''}</span></div>`).join('') || '<p class="empty">이달에는 행사나 쉬는 날이 없습니다.</p>'}</div></div>`;
    }).join('');
    return `${onlyMobile(`.month:not([data-m="${cur}"])`)}<section>${head('학사일정', first ? `수업일수 ${first.daysAll}일 (1학기 ${first.days[1]}일, 2학기 ${first.days[2]}일)${C.cols.some(c => C.res[c.key].daysAll !== first.daysAll) ? ` — ${C.cols[0].label} 기준이고, 학년마다 다릅니다.` : ''}` : '', '<button class="pri" data-act="newOff">쉬는 날 넣기</button>')}</section>
      <section class="dt"><div class="dates">${Object.entries(E.DATE_NAMES).map(([k, t]) => `<label class="f"><span>${t}</span><input type="date" id="dt-${k}" data-date="${k}" value="${esc(dt[k])}" min="${Y.year}-03-01" max="${Y.year + 1}-02-29"${dis()}></label>`).join('')}</div>
      <p class="sub" style="margin-top:10px">방학식 날까지 수업일로 셉니다. 겨울방학 전에 한 해를 마치는 학교는 겨울방학식에 종업식 날짜를 넣고 뒤의 두 칸은 비워 두세요.</p></section>
      <section class="cal">${lead() ? '<p class="sub noprint" style="margin-bottom:14px">날짜를 누르면 쉬는 날이나 행사를 넣을 수 있습니다.</p>' : ''}${chips('month', all.map(m => [m, +m.slice(5) + '월']), cur, '달 고르기')}<div class="months">${months}</div>
      <div class="key"><span style="--c:var(--petal)">학기 시작·끝</span><span style="--c:var(--wash)">수업일</span><span style="--c:var(--redwash)">공휴일</span><span style="--c:var(--sun)">쉬는 날(밑줄은 일부 학년)</span><span style="--c:var(--leafwash)">방학</span>점은 행사</div></section>
      <div class="two"><section><h3 style="margin-bottom:8px">휴업일·단기방학</h3><div class="list">${offs.map(([id, o]) => `<div><span class="grow"><b>${esc(o.name)}</b> ${period(o)} <small>${gradeNames(o.grades)}</small></span>${lead() ? `<button class="txt noprint" data-act="editOff" data-arg="${id}">고치기</button>` : ''}</div>`).join('') || '<p class="empty">아직 없습니다.</p>'}</div></section>
      <section><h3 style="margin-bottom:8px">평일 공휴일 ${wk.length}일</h3><div class="list">${wk.map(([d, n]) => `<div><span class="grow">${E.md(d)}(${E.WD[E.dow(d)]}) ${esc(n)}</span></div>`).join('')}${removed.map(([d]) => `<div><span class="grow">${E.md(d)}(${E.WD[E.dow(d)]}) 공휴일에서 뺌</span>${lead() ? `<button class="txt noprint" data-act="holBack" data-arg="${d}">다시 넣기</button>` : ''}</div>`).join('')}</div></section></div>`;
  },

  weekly(C) {
    if (!C.units.length) return head('요일별 시수') + noGrades();
    const one = sem => `<section><div class="top"><h3>${sem}학기</h3>${sem === 2 && lead() ? '<button class="noprint" data-act="copySem">1학기와 똑같이 채우기</button>' : ''}</div><div class="scroll wk"><table class="wide"><thead><tr><th>학년</th>${[1, 2, 3, 4, 5].map(w => `<th>${E.WD[w]}</th>`).join('')}<th>한<br class="m"> 주</th>${[1, 2, 3, 4, 5].map(w => `<th class="pc">${E.WD[w]}요일<br>수업일</th>`).join('')}<th>가능<br>시수</th></tr></thead><tbody>${C.units.map(u => {
      const w = ((Y.weekly[u.key] || {})[sem]) || {}, cs = C.cols.filter(c => c.unit === u.key), r = C.res[cs[0].key], caps = [...new Set(cs.map(c => C.res[c.key].cap[sem]))];
      return `<tr><td>${u.mixed ? `${u.grades.join('·')}학년<br class="m"> 복식` : u.label}</td>${[1, 2, 3, 4, 5].map(d => `<td>${cell('weekly', `${u.key}.${sem}.${d}`, w[d], { max: 9, label: `${u.label} ${sem}학기 ${E.WD[d]}요일 교시 수` })}</td>`).join('')}<td><b>${[1, 2, 3, 4, 5].reduce((a, d) => a + num(w[d]), 0)}</b></td>${[1, 2, 3, 4, 5].map(d => `<td class="pc">${r.byDow[sem][d]}</td>`).join('')}<td><b>${caps.join(' / ')}</b></td></tr>`;
    }).join('')}</tbody></table></div><details class="m" style="margin-top:10px"><summary>${sem}학기 요일마다 수업일수</summary><table class="wide"><thead><tr><th>학년</th>${[1, 2, 3, 4, 5].map(w => `<th>${E.WD[w]}</th>`).join('')}</tr></thead><tbody>${C.cols.map(c => `<tr><td>${c.label}</td>${[1, 2, 3, 4, 5].map(w => `<td>${C.res[c.key].byDow[sem][w]}</td>`).join('')}</tr>`).join('')}</tbody></table></details></section>`;
    return hourChips() + head('요일별 시수', '요일마다 몇 교시까지 하는지 넣으면 수업일수에 곱해 가능 시수를 셉니다. 단축·연장 수업일과 수업에서 빼는 행사는 이미 반영한 값입니다.') + one(1) + one(2) +
      `<section><h3 style="margin-bottom:8px">한 해 가능 시수와 최소 시수</h3><div class="scroll"><table class="wide"><thead><tr><th>학년</th><th>가능 시수</th><th>올해 최소</th><th>차이</th><th>단축<br>·연장</th><th>뺀<br>행사</th></tr></thead><tbody>${C.cols.map(c => { const r = C.res[c.key], d = r.capAll - r.yearMin; return `<tr><td>${c.label}</td><td>${r.capAll}</td><td>${r.yearMin}</td><td class="${d < 0 ? 'bad' : 'good'}">${d > 0 ? '+' : ''}${d}</td><td>${r.adj > 0 ? '+' : ''}${r.adj}</td><td>${r.lost ? '-' + r.lost : 0}</td></tr>`; }).join('')}</tbody></table></div></section>`;
  },

  alloc(C) {
    if (!C.cols.length) return head('시간배당') + noGrades();
    const now = Y.alloc.now || {}, prev = Y.alloc.prev || {}, bands = [1, 2, 3].map(b => C.cols.filter(c => Math.ceil(c.grade / 2) === b)).filter(a => a.length);
    const sg = v => (v > 0 ? '+' : '') + (Number.isInteger(v) ? v : v.toFixed(1));
    const cur = C.cols.some(c => c.key === ui.col) ? ui.col : C.cols[0].key;
    return hourChips() + onlyMobile(`.al [data-c]:not([data-c="${cur}"]),.al [data-cs]:not([data-cs~="${cur}"])`) + head('시간배당', '올해 편성한 시수를 넣으면 기준과 견준 증감을 셉니다. 2·4·6학년은 작년(1·3·5학년 때) 시수까지 넣으면 학년군 2년 합계로 봅니다.', '<button data-act="fillStd">빈 학년을 기준 시수로 채우기</button>') +
      `<div class="key" style="margin:0 0 20px"><span style="--c:var(--redwash)">2년 합계가 기준을 벗어남</span><span style="--c:var(--sunwash)">한 해 몫으로 보아 벗어남</span>체육과 예술은 기준보다 줄일 수 없습니다</div>${chips('col', C.cols.map(c => [c.key, c.label]), cur, '학년 고르기')}<div class="bands al">` + bands.map(cs => {
      const band = E.bandOf(cs[0].grade), subs = E.subjectsOf(cs[0].grade);
      const hd = `<tr><th rowspan="2">교과</th>${cs.map(c => `<th data-c="${c.key}" colspan="${c.grade % 2 ? 2 : 3}" style="text-align:center">${c.label}</th>`).join('')}</tr><tr class="h2">${cs.map(c => `<th data-c="${c.key}">편성</th>${c.grade % 2 ? '' : `<th data-c="${c.key}">작년</th>`}<th data-c="${c.key}">증감</th>`).join('')}</tr>`;
      const line = s => {
        const gi = band.groups.findIndex(x => x.subs.includes(s)), gr = band.groups[gi], many = gr && gr.subs.length > 1, last = gr && gr.subs[gr.subs.length - 1] === s;
        return `<tr><td>${E.SUBJ[s]}${gr && !many ? ` <small>${gr.std}</small>` : ''}</td>${cs.map(c => {
          const r = C.res[c.key], x = gi >= 0 ? r.groups[gi] : null, cls = x && (x.state === 'low' || x.state === 'high') ? (r.two ? 'bad' : 'warn') : '';
          return `<td data-c="${c.key}">${cell('alloc', `now.${c.key}.${s}`, (now[c.key] || {})[s], { cls, label: `${c.label} ${E.SUBJ[s]} 편성 시수` })}</td>${c.grade % 2 ? '' : `<td data-c="${c.key}">${cell('alloc', `prev.${c.key}.${s}`, (prev[c.key] || {})[s], { label: `${c.label} ${E.SUBJ[s]} 작년 시수` })}</td>`}<td data-c="${c.key}" class="${x && !many ? cls : ''}">${x && !many && x.mine ? `${sg(x.diff)}<br><small>${sg(Math.round(x.pct * 10) / 10)}%</small>` : ''}</td>`;
        }).join('')}</tr>` + (many && last ? `<tr><td>${gr.name} 합 <small>${gr.std}</small></td>${cs.map(c => { const r = C.res[c.key], x = r.groups[gi], cls = x.state === 'low' || x.state === 'high' ? (r.two ? 'bad' : 'warn') : ''; return `<td data-c="${c.key}">${x.mine}</td>${c.grade % 2 ? '' : `<td data-c="${c.key}">${x.before}</td>`}<td data-c="${c.key}" class="${cls}">${x.mine ? `${sg(x.diff)}<br><small>${sg(Math.round(x.pct * 10) / 10)}%</small>` : ''}</td>`; }).join('')}</tr>` : '');
      };
      const foot = (t, f, cls) => `<tr class="${cls || ''}"><td>${t}</td>${cs.map(c => f(c, C.res[c.key])).join('')}</tr>`, pad = (c, a, b, k) => `<td data-c="${c.key}">${a}</td>${c.grade % 2 ? '' : `<td data-c="${c.key}">${b}</td>`}<td data-c="${c.key}" class="${k || ''}">`;
      return `<section data-cs="${cs.map(c => c.key).join(' ')}"><div class="top"><h3>${band.grades.join('·')}학년 <small>학년군 최소 ${band.min}시간</small></h3></div><div class="scroll"><table><thead>${hd}</thead><tbody>${subs.map(line).join('')}
        ${foot('총 시수', (c, r) => pad(c, r.total, r.prevTotal, r.minOk || !r.total ? '' : r.two ? 'bad' : 'warn') + (r.total ? sg(r.haveAll - r.min) : '') + '</td>', 'sum')}
        ${foot('가능 시수', (c, r) => pad(c, r.capAll, '', r.total && r.left < 0 ? 'bad' : '') + (r.total ? (r.left < 0 ? `${-r.left} 넘침` : r.left ? `${r.left} 남음` : '딱 맞음') : '') + '</td>')}
        ${Object.entries(E.CC).map(([k, t]) => foot('<small>창체 중</small> ' + t, c => pad(c, cell('alloc', `now.${c.key}.${k}`, (now[c.key] || {})[k], { label: `${c.label} ${t} 시수`, cls: C.res[c.key].ccOk ? '' : 'warn' }), '') + '</td>')).join('')}</tbody></table></div></section>`;
    }).join('') + '</div><p class="sub">교과 이름 옆 숫자는 학년군 2년 기준 시수입니다(2022 개정 교육과정). 창체 영역별 시수는 넣지 않아도 됩니다.</p>';
  },

  events(C) {
    const what = e => (e.type === 'periods' ? `${e.periods}교시까지 (단축·연장)` : `${e.p1}${e.p2 > e.p1 ? '~' + e.p2 : ''}교시, ${e.subj === 'none' ? '수업 시수에서 빼기' : E.CC[e.subj] || E.SUBJ[e.subj]}`);
    const sum = C.cols.filter(c => Object.keys(C.res[c.key].ev).length);
    return `<section>${head('학교 행사', '행사를 넣으면 해당 학년의 시수에 바로 반영됩니다. 여러 날 행사는 수업일만 셉니다.', '<button class="pri" data-act="newEvent">행사 넣기</button>')}
      <div class="list evs">${C.events.map(e => `<div><span class="grow"><b>${esc(e.name)}</b> ${period(e)} <small>${gradeNames(e.grades)}</small></span><span>${esc(what(e))}</span>${lead() ? `<button class="txt noprint" data-act="editEvent" data-arg="${e.id}">고치기</button>` : ''}</div>`).join('') || '<p class="empty">아직 행사가 없습니다. 학사일정 달력에서 날짜를 눌러 넣을 수도 있습니다.</p>'}</div></section>
      ${sum.length ? `<section><h3 style="margin-bottom:8px">행사로 잡힌 과목 시수</h3><div class="scroll"><table><thead><tr><th>학년</th><th style="text-align:left">과목별 시수</th></tr></thead><tbody>${sum.map(c => `<tr><td>${c.label}</td><td style="text-align:left;white-space:normal">${Object.entries(C.res[c.key].ev).map(([s, n]) => `${E.SUBJ[s]} ${n}`).join(', ')}</td></tr>`).join('')}</tbody></table></div></section>` : ''}`;
  }
};

/* ---------- 창(대화상자) ---------- */
const dlg = $('#dlg');
function openDlg(html) { dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); }
const gradeBoxes = gs => { const have = [...new Set(E.cols(Y.setup).map(c => c.grade))]; return `<div><span style="color:var(--sub);font-size:15px">학년 (아무것도 고르지 않으면 전 학년)</span><div>${(have.length ? have : [1, 2, 3, 4, 5, 6]).map(i => `<label class="ck"><input type="checkbox" name="g${i}"${gs && gs[i] ? ' checked' : ''}>${i}학년</label>`).join('')}</div></div>`; };
const span = o => `<div class="pair"><label class="f"><span>시작</span><input type="date" name="from" value="${esc(o.from)}" min="${Y.year}-03-01" max="${Y.year + 1}-02-29" required></label><label class="f"><span>끝 (하루면 비워 두기)</span><input type="date" name="to" value="${esc(o.to)}" min="${Y.year}-03-01" max="${Y.year + 1}-02-29"></label></div>`;
const btns = (kind, id) => `<p class="err"></p><div class="row"><button class="pri">${id ? '고친 내용 저장' : '넣기'}</button><button type="button" data-act="closeDlg">닫기</button>${id ? `<button type="button" class="txt del" data-act="${kind}" data-arg="${id}">지우기</button>` : ''}</div>`;
function offForm(id, o) { openDlg(`<form data-form="off" data-id="${id || ''}"><h3>${id ? '쉬는 날 고치기' : '쉬는 날 넣기'}</h3><label class="f"><span>이름</span><input name="name" list="offn" value="${esc(o.name)}" maxlength="40" required><datalist id="offn"><option>재량휴업일</option><option>단기방학</option><option>개교기념일</option></datalist></label>${span(o)}${gradeBoxes(o.grades)}${btns('delOff', id)}</form>`); }
function eventForm(id, o) {
  const t = o.type || 'event';
  openDlg(`<form data-form="event" data-id="${id || ''}"><h3>${id ? '행사 고치기' : '행사 넣기'}</h3><label class="f"><span>이름</span><input name="name" value="${esc(o.name)}" maxlength="40" required></label>${span(o)}${gradeBoxes(o.grades)}
    <div><label class="ck"><input type="radio" name="type" value="event" data-kind${t === 'event' ? ' checked' : ''}>정한 교시에 하는 행사</label><label class="ck"><input type="radio" name="type" value="periods" data-kind${t === 'periods' ? ' checked' : ''}>단축·연장 수업일</label></div>
    <div data-for="event" class="pair"${t === 'event' ? '' : ' hidden'}><label class="f"><span>시작 교시</span><input type="number" name="p1" min="1" max="9" value="${o.p1 || 1}"></label><label class="f"><span>끝 교시</span><input type="number" name="p2" min="1" max="9" value="${o.p2 || 1}"></label></div>
    <label data-for="event" class="f"${t === 'event' ? '' : ' hidden'}><span>어느 과목 시수로 셀까요</span><select name="subj">${Object.entries(E.CC).map(([k, v]) => opt(k, '창체 ' + v, o.subj)).join('')}${Object.entries(E.SUBJ).filter(([k]) => k !== 'cc').map(([k, v]) => opt(k, v, o.subj)).join('')}${opt('none', '수업 시수에서 빼기', o.subj)}</select></label>
    <label data-for="periods" class="f"${t === 'periods' ? '' : ' hidden'}><span>그날 몇 교시까지 하나요</span><input type="number" name="periods" min="0" max="9" value="${o.periods == null ? 4 : o.periods}"></label>${btns('delEvent', id)}</form>`);
}
function dayDlg(d) {
  const C = E.compute(Y), x = C.days[d], offs = x.offs, evs = C.events.filter(e => d >= e.from && d <= E.evTo(e)), state = { school: '수업일', weekend: '주말', holiday: '공휴일', off: '쉬는 날', vacation: '방학' }[x.kind];
  openDlg(`<h3>${E.md(d)}(${E.WD[x.w]}) <small>${state}${x.hol ? ', ' + esc(x.hol) : ''}</small></h3><div class="list" style="margin:14px 0">${offs.map(o => `<div><span class="grow">${esc(o.name)} <small>${gradeNames(o.grades)}</small></span>${lead() ? `<button class="txt" data-act="editOff" data-arg="${o.id}">고치기</button>` : ''}</div>`).join('')}${evs.map(e => `<div><span class="grow">${esc(e.name)} <small>${gradeNames(e.grades)}</small></span>${lead() ? `<button class="txt" data-act="editEvent" data-arg="${e.id}">고치기</button>` : ''}</div>`).join('')}${offs.length + evs.length ? '' : '<p class="empty">넣은 것이 없습니다.</p>'}</div>
    <div class="row">${lead() ? `<button class="pri" data-act="newEvent" data-arg="${d}">행사 넣기</button><button data-act="newOff" data-arg="${d}">쉬는 날 넣기</button>${x.hol ? `<button data-act="holOff" data-arg="${d}">공휴일에서 빼기</button>` : x.w % 6 ? `<button data-act="holNew" data-arg="${d}">공휴일로 넣기</button>` : ''}` : ''}<button data-act="closeDlg">닫기</button></div>`);
}

/* ---------- 단추 ---------- */
const NEWROW = { mixed: { a: '', b: '', n: 1 }, subjT: { name: '', subj: '', grades: {} }, nonT: { kind: '보건', name: '' }, rooms: { name: '', cap: 1 }, depts: { name: '', who: '' } };
const ACT = {
  tab(k) { ui.tab = k; if (HOURS.includes(k)) ui.hours = k; render(); scrollTo(0, 0); if (!DEMO || location.protocol.startsWith('http')) try { history.replaceState(null, '', '#' + k); } catch (e) {} },
  month(m) { ui.month = m; render(); },
  col(k) { ui.col = k; render(); },
  undo() { const u = undo.pop(); if (u) { change(u[0], u[1], true); toast('되돌렸습니다.'); } },
  print() { window.print(); },
  addRow(k) { const id = newId(); change('setup', { [`${k}.${id}`]: clone(NEWROW[k]) }); },
  delRow(a) { const [k, id] = a.split('|'); change('setup', { [`${k}.${id}`]: undefined }); toast('지웠습니다. 되돌리기로 살릴 수 있습니다.'); },
  day: dayDlg,
  findSchool() { ui.pick = null; openDlg(`<form data-form="school"><h3>학교 찾아서 바꾸기</h3>${finder('s-name', '')}<div class="row"><button class="pri">이 이름으로 바꾸기</button><button type="button" data-act="closeDlg">닫기</button></div></form>`); },
  pickSchool(i) { ui.pick = ui.hits[+i]; const b = ui.findBox, t = $('input', b); t.value = ui.pick.name; $('.hits', b).innerHTML = `<p class="good">골랐습니다. ${esc(ui.pick.addr)}</p>`; t.focus(); },
  newOff(d) { offForm('', { from: d || '', name: '' }); },
  editOff(id) { offForm(id, Y.calendar.offs[id]); },
  delOff(id) { change('calendar', { ['offs.' + id]: undefined }); dlg.close(); toast('지웠습니다. 되돌리기로 살릴 수 있습니다.'); },
  newEvent(d) { eventForm('', { from: d || '' }); },
  editEvent(id) { eventForm(id, Y.events[id]); },
  delEvent(id) { change('events', { [id]: undefined }); dlg.close(); toast('지웠습니다. 되돌리기로 살릴 수 있습니다.'); },
  holOff(d) { const auto = E.schoolHolidays(Y.year)[d]; change('calendar', { ['hol.' + d]: auto ? false : undefined }); dlg.close(); },
  holBack(d) { change('calendar', { ['hol.' + d]: undefined }); },
  holNew(d) { openDlg(`<form data-form="hol" data-id="${d}"><h3>${E.md(d)} 공휴일로 넣기</h3><label class="f"><span>이름 (임시공휴일, 선거일 등)</span><input name="name" maxlength="40" value="임시공휴일" required></label>${btns('', '')}</form>`); },
  closeDlg() { dlg.close(); },
  copySem() { const ch = {}; for (const u of E.units(Y.setup)) ch[u.key + '.2'] = clone((Y.weekly[u.key] || {})[1] || {}); change('weekly', ch); toast('1학기 시수를 2학기에 채웠습니다.'); },
  fillStd() { const ch = {}, C = E.compute(Y); for (const c of C.cols) if (!C.res[c.key].total) ch['now.' + c.key] = E.yearlyOf(c.grade); if (!Object.keys(ch).length) return toast('비어 있는 학년이 없습니다.'); change('alloc', ch); toast('기준 시수로 채웠습니다. 학교에 맞게 고쳐 주세요.'); },
  newYear() { const n = E.nextYear(Y, Y.year + 1); store.addYear(n).then(() => { ui.tab = 'calendar'; render(); toast(n.year + '학년도를 만들었습니다. 학사일정부터 넣어 주세요.'); }).catch(fail); },
  copyLink() { const u = location.origin + location.pathname + '?s=' + code; navigator.clipboard.writeText(u).then(() => toast('초대 주소를 복사했습니다.'), () => toast(u)); },
  resetDemo() { demoStore.data = demoData(); demoStore.openYear(demoStore.data.year); school = { name: demoStore.data.name, years: yearsOf(demoStore.data.years) }; demoStore.save(); render(); },
  login() {
    const p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); ui.err = '';
    firebase.auth().signInWithPopup(p).catch(e => { if (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment') return firebase.auth().signInWithRedirect(p); if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') { ui.err = '로그인하지 못했습니다. 카카오톡 안에서 열었다면 크롬 같은 브라우저로 다시 열어 주세요.'; render(); } });
  },
  logout() { cloud.close(); firebase.auth().signOut(); },
  leave() { cloud.close(); school = null; ui.code = ''; ui.screen = 'code'; render(); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) ACT[b.dataset.act](b.dataset.arg); });
dlg.addEventListener('close', () => { dlg.innerHTML = ''; });

document.addEventListener('change', e => {
  const t = e.target, d = t.dataset, cut = s => { const i = s.indexOf('|'); return [s.slice(0, i), s.slice(i + 1)]; };
  if (d.num) {
    const [p, path] = cut(d.num), raw = t.value.trim();
    if (raw === '' && !t.validity.badInput) return change(p, { [path]: undefined });
    const v = Number(raw); if (raw === '' || !Number.isInteger(v) || v < 0 || v > +t.max) { t.value = t.defaultValue; return toast(`0부터 ${t.max}까지 정수로 넣어 주세요.`); }
    change(p, { [path]: v });
  } else if (d.txt) { const [p, path] = cut(d.txt); change(p, { [path]: t.value.trim() }); }
  else if (d.chk) { const [p, path] = cut(d.chk); change(p, { [path]: t.checked || undefined }); }
  else if (d.sel) { const [p, path] = cut(d.sel); change(p, { [path]: /\.[ab]$/.test(path) && t.value ? +t.value : t.value }); }
  else if (d.date) { if (t.validity.badInput) return; change('calendar', { ['dates.' + d.date]: t.value || undefined }); }
  else if ('year' in d) store.openYear(+t.value);
  else if ('school' in d) { const n = t.value.trim(), was = school.name; if (!n) { t.value = was; return; } renameSchool(n); }
  else if (d.member) setRole(d.member, t.value);
  else if ('kind' in d) dlg.querySelectorAll('[data-for]').forEach(x => { x.hidden = x.dataset.for !== t.value; });
});
function setRole(id, r) {
  const leads = Object.values(members).filter(m => m.role === 'lead').length;
  if (members[id].role === 'lead' && r !== 'lead' && leads < 2) { toast('교무·연구 담당이 한 명은 있어야 합니다. 다른 선생님을 먼저 담당으로 바꿔 주세요.'); return render(); }
  cloud.ref().collection('members').doc(id).update({ role: r }).then(() => toast('권한을 바꿨습니다.')).catch(e => { fail(e); render(); });
}

/* ---------- 학교 찾기 ---------- */
// 적는 동안 나이스 학교 정보에서 초등학교를 찾아 보여 줍니다. 찾지 못해도 적은 이름 그대로 쓸 수 있습니다.
const finder = (id, value) => `<div class="find"><label class="f"><span>학교 이름</span><input id="${id}" name="name" data-find value="${esc(value)}" maxlength="40" autocomplete="off" placeholder="두 글자 넘게 적으면 찾아 드립니다" required></label><div class="hits" role="status"></div></div>`;
const pickOf = name => (ui.pick && ui.pick.name === name ? ui.pick : null);
const asked = new Map();
async function searchSchools(text) {
  // 말마다 따로 물어 합친 뒤, 이름과 주소에 모든 말이 들어간 곳만 남깁니다 ("전주시 서곡" 처럼 지역을 함께 적어도 됨)
  const words = text.trim().split(/\s+/).filter(Boolean), found = new Map();
  await Promise.all(words.filter(w => w.length > 1).slice(0, 3).map(async q => {
    if (!asked.has(q)) {
      const r = await fetch(window.SCHOOL_SEARCH_URL + '?q=' + encodeURIComponent(q), { redirect: 'follow' }), j = await r.json();
      if (!j.ok) throw new Error(j.error); asked.set(q, j.list.filter(x => x.kind === '초등학교'));
    }
    for (const x of asked.get(q)) found.set(x.code, x);
  }));
  return [...found.values()].filter(x => words.every(w => (x.name + ' ' + x.addr).includes(w))).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
}
let findTimer = 0, findNo = 0;
document.addEventListener('input', e => {
  const t = e.target; if (!('find' in t.dataset)) return;
  const box = t.closest('.find'), out = $('.hits', box), no = ++findNo, text = t.value.trim();
  clearTimeout(findTimer); ui.pick = null; out.innerHTML = '';
  if (!window.SCHOOL_SEARCH_URL || Math.max(...text.split(/\s+/).map(w => w.length)) < 2) return;
  findTimer = setTimeout(async () => {
    out.innerHTML = '<p class="sub">찾는 중입니다.</p>'; let html;
    try {
      const l = await searchSchools(text); if (no !== findNo) return;
      ui.hits = l.slice(0, 20); ui.findBox = box;
      html = l.length ? ui.hits.map((x, i) => `<button type="button" data-act="pickSchool" data-arg="${i}"><b>${esc(x.name)}</b> <small>${esc(x.addr.split(/\s+/).slice(0, 3).join(' '))}</small></button>`).join('') + (l.length > 20 ? `<p class="sub">${l.length}곳 가운데 20곳입니다. 지역이나 이름을 더 적어 주세요.</p>` : '') : '<p class="sub">찾은 초등학교가 없습니다. 적은 이름 그대로 써도 됩니다.</p>';
    } catch (x) { console.error(x); if (no !== findNo) return; html = '<p class="sub">학교 찾기가 되지 않습니다. 적은 이름 그대로 써도 됩니다.</p>'; }
    out.innerHTML = html;
  }, 400);
});
function renameSchool(name, pick) {
  const was = Object.assign({}, school); school.name = name; delete school.neis; delete school.addr; if (pick) { school.neis = pick.code; school.addr = pick.addr; }
  store.rename(name, pick).catch(x => { Object.assign(school, was); fail(x); later(); }); later();
}

/* ---------- 양식 ---------- */
const FORM = {
  off(f, v, id) { const o = ranged(f, v); if (!o) return; change('calendar', { ['offs.' + (id || newId())]: o }); dlg.close(); },
  event(f, v, id) {
    const o = ranged(f, v); if (!o) return; o.type = v.type;
    if (v.type === 'periods') { o.periods = +v.periods; if (v.periods === '' || !Number.isInteger(o.periods)) return bad(f, '교시 수를 넣어 주세요.'); }
    else { o.p1 = +v.p1; o.p2 = +v.p2; o.subj = v.subj; if (!(o.p1 >= 1)) return bad(f, '시작 교시를 넣어 주세요.'); if (o.p2 < o.p1) return bad(f, '끝 교시가 시작 교시보다 앞섭니다.'); }
    change('events', { [id || newId()]: o }); dlg.close();
  },
  hol(f, v, id) { change('calendar', { ['hol.' + id]: v.name.trim() || '임시공휴일' }); dlg.close(); },
  school(f, v) { const n = v.name.trim(); if (!n) return; renameSchool(n, pickOf(n)); dlg.close(); toast('학교 이름을 바꿨습니다.'); },
  join(f, v) { enter(v.code.trim().toLowerCase()); },
  async make(f, v) {
    const name = v.name.trim(), mine = v.me.trim(); if (!name || !mine) return;
    const abc = 'abcdefghjkmnpqrstuvwxyz23456789', c = Array.from(crypto.getRandomValues(new Uint32Array(8)), n => abc[n % abc.length]).join('');
    try {
      code = c; const pick = pickOf(name); await cloud.ref().set(Object.assign({ name, ownerUid: uid, years: { [v.year]: true }, createdAt: Date.now() }, pick ? { neis: pick.code, addr: pick.addr } : {}));
      await cloud.ref().collection('members').doc(uid).set({ name: mine, role: 'lead' });
      await cloud.writeYear(E.blankYear(+v.year)); ui.tab = 'setup'; saveMine({ year: +v.year }); ui.year = +v.year; await enter(c);
    } catch (e) { fail(e); }
  },
  async profile(f, v) {
    if (!v.name.trim()) return;
    try { await cloud.ref().collection('members').doc(uid).set({ name: v.name.trim(), role: v.role }); await enter(code); } catch (e) { fail(e); }
  }
};
const bad = (f, t) => { $('.err', f).textContent = t; };
function ranged(f, v) {
  const o = { name: v.name.trim(), from: v.from }; if (!o.name) return bad(f, '이름을 넣어 주세요.');
  if (!E.isDate(v.from)) return bad(f, '시작 날짜를 넣어 주세요.'); if (v.to && v.to < v.from) return bad(f, '끝 날짜가 시작 날짜보다 앞섭니다.');
  if (v.to && v.to !== v.from) o.to = v.to; const gs = {}; for (let i = 1; i <= 6; i++) if (v['g' + i]) gs[i] = true; if (Object.keys(gs).length) o.grades = gs; return o;
}
document.addEventListener('submit', e => { const f = e.target; if (!f.dataset.form) return; e.preventDefault(); FORM[f.dataset.form](f, Object.fromEntries(new FormData(f)), f.dataset.id); });

/* ---------- 들어오기 ---------- */
async function enter(c) {
  ui.err = ''; ui.code = c;
  const no = t => { ui.err = t; ui.screen = 'code'; render(); };
  if (!/^[a-z0-9]{8}$/.test(c)) return no('학교 코드는 영어와 숫자 여덟 글자입니다.');
  cloud.close(); code = c;
  try {
    const s = await cloud.ref().get(); if (!s.exists) return no('없는 학교 코드입니다. 다시 확인해 주세요.');
    school = s.data();
    const m = await cloud.ref().collection('members').doc(uid).get();
    if (!m.exists) { ui.screen = 'profile'; return render(); }
    me = m.data(); if (me.role === 'out') return no('이 학교에서 내보낸 계정입니다. 교무·연구 담당 선생님께 확인해 주세요.');
    saveMine({ code: c });
    if (new URLSearchParams(location.search).has('s')) history.replaceState(null, '', location.pathname + location.hash);
    cloud.off.push(cloud.ref().onSnapshot(x => { if (!x.exists) return; const d = x.data(); if (school && JSON.stringify(d) === JSON.stringify(school)) return; school = d; if (ui.screen === 'main') later(); }, lost));
    cloud.off.push(cloud.ref().collection('members').onSnapshot(q => { members = {}; q.forEach(x => { members[x.id] = x.data(); }); if (members[uid]) { me = members[uid]; if (me.role === 'out') return lost(new Error('out')); } if (ui.screen === 'main') later(); }, lost));
    const ys = Object.keys(school.years || {}).sort(); cloud.openYear(ys.includes(String(ui.year)) ? ui.year : +ys[ys.length - 1]);
  } catch (e) { console.error(e); no('들어가지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.'); }
}
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });

/* ---------- 둘러보기 자료 (지어낸 학교) ---------- */
function demoData() {
  const y = E.blankYear(2027), wk = (...a) => Object.fromEntries(a.map((v, i) => [i + 1, v]));
  y.setup = { counts: { 1: 2, 2: 2, 5: 1, 6: 1 }, mixed: { m1: { a: 3, b: 4, n: 1 } },
    subjT: { t1: { name: '전담 가', subj: 'eng', grades: { 3: true, 4: true, 5: true, 6: true } }, t2: { name: '전담 나', subj: 'pe', grades: { 5: true, 6: true } } }, nonT: { n1: { kind: '보건', name: '보건 선생님' } },
    rooms: { r1: { name: '강당', cap: 1 }, r2: { name: '컴퓨터실', cap: 1 }, r3: { name: '운동장', cap: 2 } }, depts: { d1: { name: '교무부', who: '' }, d2: { name: '연구부', who: '' } } };
  y.calendar = { dates: { s1: '2027-03-02', e1: '2027-07-23', s2: '2027-08-23', e2: '2028-01-07' }, hol: {}, offs: { o1: { name: '재량휴업일', from: '2027-05-04' }, o2: { name: '재량휴업일', from: '2027-05-14' }, o3: { name: '재량휴업일', from: '2027-09-17' } } };
  y.weekly = { g1: { 1: wk(5, 5, 4, 5, 4), 2: wk(5, 5, 4, 5, 4) }, g2: { 1: wk(5, 5, 4, 5, 4), 2: wk(5, 5, 4, 5, 4) }, cm1: { 1: wk(5, 5, 5, 6, 5), 2: wk(5, 5, 5, 6, 5) }, g5: { 1: wk(6, 6, 5, 6, 6), 2: wk(6, 6, 5, 6, 6) }, g6: { 1: wk(6, 6, 5, 6, 6), 2: wk(6, 6, 5, 6, 6) } };
  const a = (gr, o) => Object.assign(E.yearlyOf(gr), o);
  y.alloc = { now: { g1: a(1, { kor: 245 }), g2: a(2, { kor: 243 }), 'cm1-3': a(3, { kor: 190, soc: 95, math: 128, auto: 29 }), 'cm1-4': a(4, { kor: 190, soc: 95, math: 128, auto: 29 }), g5: a(5, { kor: 188, soc: 94, math: 128, auto: 32 }), g6: a(6, { kor: 188, soc: 94, math: 128, pe: 98, auto: 32 }) }, prev: { g2: a(1), 'cm1-4': a(3), g6: a(5) } };
  y.events = { e1: { name: '학부모 공개수업', type: 'periods', from: '2027-03-19', periods: 4 }, e2: { name: '봄 체육대회', type: 'event', from: '2027-04-30', p1: 1, p2: 4, subj: 'cc1' }, e3: { name: '수학여행', type: 'event', from: '2027-10-20', to: '2027-10-22', p1: 1, p2: 5, subj: 'cc1', grades: { 6: true } }, e4: { name: '학예발표회', type: 'event', from: '2027-11-12', p1: 1, p2: 4, subj: 'cc2' } };
  return { name: '햇살초등학교', year: 2027, years: { 2027: y } };
}

(async function start() {
  const h = location.hash.slice(1); if (TABNAME[h]) ui.tab = h;
  if (DEMO) { store = demoStore; store.data = store.load(); me = { name: '둘러보는 선생님', role: 'lead' }; school = { name: store.data.name, years: yearsOf(store.data.years) }; ui.screen = 'main'; store.openYear(store.data.year); return; }
  store = cloud;
  try {
    if (!window.firebase) for (const m of ['app', 'auth', 'firestore']) await script(`https://www.gstatic.com/firebasejs/10.12.2/firebase-${m}-compat.js`);
    firebase.initializeApp(CFG);
  } catch (e) { console.error(e); ui.screen = 'offline'; return render(); }
  firebase.auth().onAuthStateChanged(async u => {
    if (!u) { cloud.close(); uid = ''; school = me = Y = null; members = {}; ui.screen = 'login'; return render(); }
    uid = u.uid; const inv = (new URLSearchParams(location.search).get('s') || '').toLowerCase(); let mine = {};
    try { const d = await firebase.firestore().collection('users').doc(uid).get(); mine = (d.exists && d.data()) || {}; } catch (e) { console.error(e); }
    ui.year = mine.year; if (inv || mine.code) enter(inv || mine.code); else { ui.screen = 'code'; render(); }
  });
})();
