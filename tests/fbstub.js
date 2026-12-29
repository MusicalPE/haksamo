// 시험용 가짜 파이어베이스: localStorage 를 서버로 삼아 탭끼리 실시간 반영과 역할별 권한을 흉내 냅니다.
(function () {
  const KEY = '__fb', DEL = { __del: 1 }, subs = [], clone = v => JSON.parse(JSON.stringify(v));
  const all = () => JSON.parse(localStorage.getItem(KEY) || '{}'), role = c => (all()[`schools/${c}/members/${user && user.uid}`] || {}).role;
  let user = JSON.parse(sessionStorage.getItem('__u') || 'null'); const cbs = [];
  const no = () => Object.assign(new Error('permission-denied'), { code: 'permission-denied' });
  function may(op, path, v) {
    const p = path.split('/'), c = p[1], r = role(c), was = all()[path]; if (!user) return false;
    if (p[0] === 'users') return p[1] === user.uid;
    if (p.length === 2) return op === 'read' ? true : was ? r === 'lead' : v.ownerUid === user.uid;
    if (p[2] === 'members') { if (op === 'read') return p[3] === user.uid || (r && r !== 'out'); if (was) return r === 'lead' || (p[3] === user.uid && v.role === was.role); return p[3] === user.uid && (v.role !== 'lead' || all()['schools/' + c].ownerUid === user.uid) && v.role !== 'out'; }
    return op === 'read' ? !!r && r !== 'out' : r === 'lead';
  }
  function write(path, v) { const d = all(); d[path] = v; localStorage.setItem(KEY, JSON.stringify(d)); fire(); }
  function fire() { subs.slice().forEach(s => setTimeout(s, 0)); } addEventListener('storage', fire);
  const snap = path => { const d = all()[path]; return { id: path.split('/').pop(), exists: !!d, data: () => d && clone(d) }; };
  function watch(f, ok, cb, err) { let last; const s = () => { if (!subs.includes(s)) return; if (!ok()) { subs.splice(subs.indexOf(s), 1); return err && err(no()); } const [k, v] = f(); if (k !== last) { last = k; cb(v); } }; subs.push(s); setTimeout(s, 0); return () => { const i = subs.indexOf(s); if (i >= 0) subs.splice(i, 1); }; }
  function hasUndef(v) { return v === undefined || (v && typeof v === 'object' && v !== DEL && Object.values(v).some(hasUndef)); }
  function doc(path) {
    return {
      collection: n => coll(path + '/' + n),
      async get() { if (!may('read', path)) throw no(); return snap(path); },
      async set(v, o) { if (hasUndef(v)) throw new Error('undefined 값'); if (!may('write', path, v)) throw no(); write(path, clone(o && o.merge ? Object.assign(all()[path] || {}, v) : v)); },
      async update(v) {
        const d = all()[path]; if (!d) throw new Error('not-found'); if (Object.values(v).some(hasUndef)) throw new Error('undefined 값');
        for (const [k, x] of Object.entries(v)) { if (/[~*/[\]]/.test(k) || k.split('.').some(s => !s)) throw new Error('잘못된 길 ' + k); const ks = k.split('.'), last = ks.pop(); let a = d; for (const s of ks) a = a[s] = a[s] || {}; if (x === DEL) delete a[last]; else a[last] = clone(x); }
        if (!may('write', path, d)) throw no(); write(path, d);
      },
      onSnapshot: (cb, err) => watch(() => { const s = snap(path); return [JSON.stringify(s.data()) || '', s]; }, () => may('read', path), cb, err)
    };
  }
  function coll(p) { return { doc: id => doc(p + '/' + id), onSnapshot: (cb, err) => watch(() => { const l = Object.keys(all()).filter(k => k.startsWith(p + '/') && !k.slice(p.length + 1).includes('/')).map(snap); return [JSON.stringify(l.map(x => [x.id, x.data()])), l]; }, () => may('read', p + '/x'), cb, err) }; }
  const db = { collection: coll, batch() { const q = []; return { set: (r, v) => q.push([r, v]), async commit() { for (const [r, v] of q) await r.set(v); } }; } };
  const tell = () => { sessionStorage.setItem('__u', JSON.stringify(user)); cbs.forEach(f => setTimeout(() => f(user), 0)); };
  const A = { onAuthStateChanged(f) { cbs.push(f); setTimeout(() => f(user), 0); }, async signInWithPopup() { user = window.__who; tell(); }, async signOut() { user = null; tell(); } };
  const auth = () => A; auth.GoogleAuthProvider = function () { this.setCustomParameters = () => {}; };
  const firestore = () => db; firestore.FieldValue = { delete: () => DEL };
  window.firebase = { initializeApp() {}, auth, firestore };
})();
