// 코드 검사: 문법, 단추가 부르는 기능, 판 번호, 규칙 괄호 짝, 신상 정보
import fs from 'fs'; import { execFileSync } from 'child_process';
const R = new URL('..', import.meta.url).pathname, rd = f => fs.readFileSync(R + f, 'utf8'); let bad = 0; const ng = t => { bad++; console.log('걸림: ' + t); };
for (const f of ['engine.js', 'app.js', 'config.js']) try { execFileSync(process.execPath, ['--check', R + f], { stdio: 'pipe' }); } catch (e) { ng(f + ' 문법\n' + e.stderr); }
const app = rd('app.js'), html = rd('index.html'), has = (block, k) => new RegExp(`^  (async )?${k}(\\(|:)`, 'm').test(block);
const part = (a, b) => app.slice(app.indexOf(a), app.indexOf(b, app.indexOf(a)));
const act = part('const ACT = {', '\n};'), form = part('const FORM = {', '\n};');
const acts = new Set([...app.matchAll(/data-act="([a-zA-Z]+)"/g)].map(m => m[1]).concat([...app.matchAll(/(?:btns|chips)\('([a-zA-Z]+)'/g)].map(m => m[1])));
for (const a of acts) if (!has(act, a)) ng('단추가 부르는 기능 없음: ' + a);
for (const m of app.matchAll(/data-form="([a-z]+)"/g)) if (!has(form, m[1])) ng('양식 처리 없음: ' + m[1]);
const v = app.match(/VERSION = '([\d.]+)'/)[1]; for (const m of html.matchAll(/\?v=([\d.]+)/g)) if (m[1] !== v) ng('판 번호 다름: ' + m[1]);
for (const [f, t] of [['index.html', html.match(/<style>([\s\S]*?)<\/style>/)[1]], ['firebase-rules.txt', rd('firebase-rules.txt')]]) if (t.split('{').length !== t.split('}').length) ng(f + ' 괄호 짝');
JSON.parse(rd('manifest.webmanifest'));
console.log(bad ? `코드 검사 ${bad}곳 걸림` : `코드 검사 통과 (판 ${v}, 단추 ${acts.size}개)`); process.exit(bad ? 1 : 0);
