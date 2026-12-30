# 전체 시험: python3 tests/e2e.py  (playwright 와 크롬 필요, 위치는 CHROME 으로 바꿈)
import os, threading, http.server, functools, pathlib
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_port}/'
STUB = (ROOT/'tests/fbstub.js').read_text()
n = 0
def ok(c, t):
    global n
    assert c, '걸림: ' + t
    n += 1
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'))
    errs = []
    def page(ctx):
        p = ctx.new_page(); p.set_default_timeout(6000); p.on('pageerror', lambda e: errs.append(str(e))); p.route('**/fonts.g*/**', lambda r: r.abort()); return p
    tab = lambda p, t: p.click(f'nav button:has-text("{t}")')
    def fill(p, id, v): p.fill(f'[id="{id}"]', str(v)); p.press(f'[id="{id}"]', 'Tab'); p.wait_for_timeout(30)

    # 1. 둘러보기
    p = page(b.new_context()); p.goto(URL + '?demo'); p.wait_for_selector('main')
    ok('고칠 곳이 2가지' in p.inner_text('h2'), '첫 화면 점검')
    p.click('.todo button >> nth=0'); ok(p.inner_text('h2') == '시간배당', '점검 줄을 누르면 그 화면으로')
    fill(p, 'alloc-now.g6.pe', 102); ok(p.evaluate('document.activeElement.id') == 'alloc-prev.g6.pe', '탭 키로 옆 칸 이동')
    tab(p, '종합 점검'); ok('기준에 모두 맞습니다' in p.inner_text('h2'), '고치면 점검이 사라짐')
    p.click('button:has-text("되돌리기") >> nth=0'); p.wait_for_timeout(50); ok('2가지' in p.inner_text('h2'), '되돌리기')
    tab(p, '학사일정'); ok('191일' in p.inner_text('main'), '수업일수')
    p.click('[id="d2027-06-10"]'); p.click('dialog button:has-text("쉬는 날 넣기")'); p.fill('dialog [name=name]', '개교기념일'); p.click('dialog button.pri'); p.wait_for_timeout(50)
    ok('190일' in p.inner_text('main') and '개교기념일' in p.inner_text('main'), '쉬는 날 넣기')
    p.click('.list div:has-text("개교기념일") >> button'); p.check('dialog [name=g1]'); p.click('dialog button.pri'); p.wait_for_timeout(50)
    ok('1학년 기준이고, 학년마다 다릅니다' in p.inner_text('main'), '쉬는 날을 한 학년만으로')
    p.click('.list div:has-text("개교기념일") >> button'); p.click('dialog button:has-text("지우기")'); p.wait_for_timeout(50); ok('191일' in p.inner_text('main'), '쉬는 날 지우기')
    p.click('[id="d2027-05-03"]'); p.click('dialog button:has-text("공휴일에서 빼기")'); p.wait_for_timeout(50); ok('192일' in p.inner_text('main'), '공휴일 빼기')
    p.click('button:has-text("다시 넣기")'); p.wait_for_timeout(50); ok('191일' in p.inner_text('main'), '공휴일 다시 넣기')
    p.click('[id="d2027-06-03"]'); p.click('dialog button:has-text("공휴일로 넣기")'); p.click('dialog button.pri'); p.wait_for_timeout(50); ok('190일' in p.inner_text('main'), '임시공휴일 넣기')
    p.fill('#dt-e2', '2027-12-31'); p.press('#dt-e2', 'Tab'); p.wait_for_timeout(50); ok('185일' in p.inner_text('main'), '겨울방학식 바꾸기')
    tab(p, '종합 점검'); ok('수업일수가 185일' in p.inner_text('main'), '190일보다 적으면 점검')
    p.click('text=처음 자료로 되돌리기'); p.wait_for_timeout(50)
    tab(p, '학교 행사'); p.click('button:has-text("행사 넣기")'); p.fill('dialog [name=name]', '<b>방학식</b>'); p.fill('dialog [name=from]', '2027-07-23'); ok(not p.is_visible('dialog [name=periods]'), '행사 종류에 맞는 칸만'); p.check('dialog [value=periods]'); ok(not p.is_visible('dialog [name=p1]'), '단축 수업 칸만')
    p.fill('dialog [name=periods]', '3'); p.click('dialog button.pri'); p.wait_for_timeout(50); ok('<b>방학식</b>' in p.inner_text('main'), '행사 넣기와 글자 그대로 보이기')
    tab(p, '요일별 시수'); ok('1102' in p.inner_text('main'), '단축 수업이 가능 시수에 반영')
    fill(p, 'weekly-g1.1.1', 6); p.click('text=1학기와 똑같이 채우기'); p.wait_for_timeout(50); ok(p.input_value('[id="weekly-g1.2.1"]') == '6', '2학기 채우기')
    fill(p, 'weekly-g1.1.1', 12); ok(p.input_value('[id="weekly-g1.1.1"]') == '6', '범위를 넘는 값 막기')
    tab(p, '학교 설정'); fill(p, 'setup-counts.3', 1); tab(p, '시간배당'); ok(p.locator('th:has-text("3학년")').count() == 2, '학급을 넣으면 학년 칸이 생김')
    p.click('text=빈 학년을 기준'); p.wait_for_timeout(50); ok(p.input_value('[id="alloc-now.g3.kor"]') == '204', '기준 시수로 채우기')
    tab(p, '학교 설정'); p.click('text=특별실 더하기'); p.wait_for_timeout(50); ok(p.locator('[data-arg^="rooms|"]').count() == 4, '특별실 더하기'); p.click('[data-arg^="rooms|"] >> nth=3'); p.wait_for_timeout(50); ok(p.locator('[data-arg^="rooms|"]').count() == 3, '특별실 지우기')
    # 칸을 고친 직후 바로 단추를 눌러도 눌림이 사라지지 않는지
    p.fill('[id="setup-counts.1"]', '3'); p.click('nav button:has-text("시간배당")'); ok(p.inner_text('h2') == '시간배당', '값을 넣고 바로 단추 누르기')
    p.reload(); p.wait_for_selector('main'); tab(p, '학교 설정'); ok(p.input_value('[id="setup-counts.1"]') == '3', '새로 열어도 남음')
    p.click('text=2028학년도 만들기'); p.wait_for_timeout(80); ok(p.input_value('#year') == '2028' and p.inner_text('h2') == '학사일정', '새 학년도'); tab(p, '시간배당'); ok(p.input_value('[id="alloc-prev.g6.kor"]') == '188', '작년 시수로 넘김')
    p.select_option('#year', '2027'); p.wait_for_timeout(50); ok(p.input_value('[id="alloc-now.g6.pe"]') == '98', '학년도 오가기')

    # 2. 로그인·권한·실시간 반영
    ctx = b.new_context(); ctx.route('**/config.js*', lambda r: r.fulfill(body='window.FIREBASE_CONFIG={apiKey:"x"};window.SCHOOL_SEARCH_URL="https://school.test/school-search";', content_type='text/javascript')); ctx.add_init_script(STUB)
    asks = []
    def neis(r):
        from urllib.parse import urlparse, parse_qs
        import json
        q = parse_qs(urlparse(r.request.url).query)['q'][0]; asks.append(q)
        S = [('1', '햇살초등학교', '초등학교', '가나도 푸른시 햇살로 1'), ('2', '햇살초등학교', '초등학교', '다라도 바다시 물결로 2'), ('3', '햇살중학교', '중학교', '가나도 푸른시 햇살로 3')]
        if q == '고장': return r.fulfill(status=500, body='x')
        r.fulfill(content_type='application/json', headers={'access-control-allow-origin': '*'}, body=json.dumps({'ok': True, 'list': [dict(code=c, name=m, kind=k, sido='', addr=d) for c, m, k, d in S if q in m]}))
    ctx.route('**/school-search*', neis)
    def come(uid, q=''):
        p = page(ctx); p.goto(URL + q); p.wait_for_selector('text=구글로 로그인'); p.evaluate(f'window.__who={{uid:"{uid}"}}'); p.click('text=구글로 로그인'); return p
    a = come('lead1'); a.fill('#m-name', '햇'); a.wait_for_timeout(600); ok(not asks, '한 글자는 찾지 않음')
    a.fill('#m-name', '고장'); a.wait_for_selector('.hits:has-text("그대로 써도")'); ok(True, '찾기가 안 되어도 이름을 적을 수 있음')
    a.fill('#m-name', '없는학교'); a.wait_for_selector('.hits:has-text("찾은 초등학교가 없습니다")')
    a.fill('#m-name', '햇살초'); a.wait_for_selector('.hits button'); ok(a.locator('.hits button').count() == 2, '초등학교만, 같은 이름은 주소로 구별')
    a.fill('#m-name', '바다시 햇살'); a.wait_for_timeout(600); ok(a.locator('.hits button').count() == 1, '지역을 함께 적어 좁히기')
    a.click('.hits button'); ok(a.input_value('#m-name') == '햇살초등학교' and '물결로 2' in a.inner_text('.hits'), '고르면 정식 이름과 주소'); a.fill('#m-me', '김교무'); a.select_option('#m-year', '2027'); a.click('text=학교 만들기'); a.wait_for_selector('main')
    ok(a.inner_text('h2') == '학교 설정' and '김교무' in a.inner_text('header'), '학교 만들기'); ok('다라도 바다시 물결로 2' in a.inner_text('main') and a.evaluate('school.neis') == '2', '고른 학교 번호와 주소 저장')
    a.click('text=학교 찾아서 바꾸기'); a.fill('#s-name', '푸른시 햇살'); a.click('dialog .hits button'); a.click('dialog button.pri'); a.wait_for_timeout(100); ok('햇살로 1' in a.inner_text('main') and a.evaluate('school.neis') == '1', '설정에서 학교 바꾸기')
    fill(a, 'sname', '햇살초'); a.wait_for_timeout(80); ok(a.evaluate("JSON.parse(localStorage.__fb)['schools/'+code].neis===undefined"), '손으로 고치면 학교 번호를 지움'); fill(a, 'sname', '햇살초등학교')
    fill(a, 'setup-counts.6', 1); a.click('text=복식학급 더하기'); a.wait_for_timeout(80); a.select_option('[id$=".a"]', '3'); a.wait_for_timeout(60); a.select_option('[id$=".b"]', '4'); a.wait_for_timeout(60)
    tab(a, '시간배당'); a.click('text=빈 학년을 기준'); a.wait_for_timeout(80); ok(a.locator('th:has-text("(복식)")').count() == 2, '복식학급 두 학년')
    code = a.evaluate('code')
    t = come('t1', '?s=' + code); t.wait_for_selector('#p-name'); ok(t.inner_text('h2') == '햇살초등학교', '초대 주소로 학교 찾기'); ok(t.locator('#p-role option[value=lead]').count() == 0, '스스로 담당이 될 수 없음')
    t.fill('#p-name', '이담임'); t.click('button.pri'); t.wait_for_selector('main'); tab(t, '시간배당'); ok(t.is_disabled('[id="alloc-now.g6.kor"]') and '보기 전용' in t.inner_text('body'), '담임은 보기 전용')
    fill(a, 'alloc-now.g6.kor', 199); t.wait_for_timeout(200); ok(t.input_value('[id="alloc-now.g6.kor"]') == '199', '담당이 고치면 담임 화면에 바로 반영')
    r = t.evaluate("firebase.firestore().collection('schools').doc(code).collection('years').doc('2027').collection('parts').doc('alloc').update({'now.g6.kor':1}).then(()=>'yes',()=>'no')"); ok(r == 'no', '담임이 억지로 저장해도 막힘')
    tab(a, '학교 설정'); a.select_option('#mem-t1', 'lead'); t.wait_for_timeout(250); ok(t.is_enabled('[id="alloc-now.g6.kor"]'), '담당으로 바꾸면 바로 고칠 수 있음')
    tab(a, '시간배당'); a.focus('[id="alloc-now.g6.math"]'); a.fill('[id="alloc-now.g6.math"]', '13'); fill(t, 'alloc-now.g6.kor', 201); a.wait_for_timeout(200)
    ok(a.input_value('[id="alloc-now.g6.kor"]') == '201' and a.input_value('[id="alloc-now.g6.math"]') == '13', '남이 고쳐도 쓰던 칸은 그대로'); a.fill('[id="alloc-now.g6.math"]', '130'); a.press('[id="alloc-now.g6.math"]', 'Tab'); t.wait_for_timeout(200)
    ok(t.input_value('[id="alloc-now.g6.math"]') == '130' and t.input_value('[id="alloc-now.g6.kor"]') == '201', '두 사람이 고친 칸이 모두 남음')
    a.reload(); a.wait_for_selector('main'); tab(a, '시간배당'); ok(a.input_value('[id="alloc-now.g6.math"]') == '130', '다시 열면 바로 우리 학교')
    tab(a, '학교 설정'); a.select_option('#mem-t1', 'out'); t.wait_for_selector('#j-code'); ok('볼 수 없습니다' in t.inner_text('body'), '내보내면 바로 닫힘'); t.fill('#j-code', code); t.click('text=들어가기 >> nth=-1'); t.wait_for_timeout(150); ok('내보낸 계정' in t.inner_text('body'), '내보낸 뒤 다시 못 들어옴')
    a.select_option('#mem-lead1', 'homeroom'); a.wait_for_timeout(80); ok(a.input_value('#mem-lead1') == 'lead', '마지막 담당은 내려올 수 없음')
    a.click('text=2028학년도 만들기'); a.wait_for_timeout(300); ok(a.input_value('#year') == '2028', '서버에서도 새 학년도')
    a.click('text=로그아웃'); a.wait_for_selector('text=구글로 로그인'); ok(True, '로그아웃')
    c = come('t9'); c.fill('#j-code', 'zzzzzzzz'); c.click('form[data-form=join] button'); c.wait_for_selector('.err'); ok('없는 학교' in c.inner_text('.err'), '없는 코드 안내')

    # 3. 휴대폰 너비에서 옆으로 밀리지 않는지
    m = page(b.new_context(viewport={'width': 360, 'height': 740}))
    for k in ['home', 'setup', 'calendar', 'weekly', 'alloc', 'events']:
        m.goto(URL + '?demo&x=' + k + '#' + k); m.wait_for_selector('main'); ok(m.evaluate('document.documentElement.scrollWidth') <= 360, '휴대폰 너비 ' + k)
    # 4. 휴대폰 화면: 아래 탭 막대, 한 달·한 학년씩, 표가 잘리지 않는지
    go = lambda t: m.click(f'.tabbar button:has-text("{t}")')
    ok(not m.is_visible('nav') and m.is_visible('.tabbar'), '아래 탭 막대')
    go('학사일정'); ok(m.locator('.month:visible').count() == 1, '한 달씩 보기'); m.click('.chips button:has-text("5월")'); ok('어린이날' in m.inner_text('.month:visible') and '재량휴업일' in m.inner_text('.month:visible'), '달을 고르면 그달 일정 목록')
    m.click('.month:visible button:text-is("12")'); m.click('dialog button:has-text("쉬는 날 넣기")'); m.fill('dialog [name=name]', '쉼'); m.click('dialog button.pri'); m.wait_for_timeout(60); ok('쉼' in m.inner_text('.month:visible') and '190일' in m.inner_text('main'), '휴대폰에서 쉬는 날 넣기'); m.click('header .undo'); m.wait_for_timeout(60); ok('쉼' not in m.inner_text('.month:visible'), '휴대폰에서 되돌리기')
    go('시수'); ok(m.evaluate("[...document.querySelectorAll('.wk')].every(x=>x.scrollWidth<=x.clientWidth+1)"), '요일별 시수 표가 한 화면에'); m.click('.chips button:has-text("시간배당")'); m.click('.chips button:has-text("6학년")')
    ok(m.is_visible('[id="alloc-now.g6.kor"]') and not m.is_visible('[id="alloc-now.g5.kor"]') and not m.is_visible('[id="alloc-now.g1.kor"]'), '한 학년씩 보기'); ok(m.evaluate("[...document.querySelectorAll('.al .scroll')].every(x=>x.scrollWidth<=x.clientWidth+1)"), '시간배당 표가 한 화면에')
    fill(m, 'alloc-now.g6.pe', 102); go('점검'); ok('기준에 모두 맞습니다' in m.inner_text('h2'), '휴대폰에서 고치고 점검'); go('시수'); ok(m.is_visible('[id="alloc-now.g6.pe"]'), '보던 시수 화면으로 돌아옴')
    go('설정'); ok('내 계정' in m.inner_text('main'), '설정에 내 계정')
    ok(not errs, '화면 오류 ' + '; '.join(errs)); print(f'전체 시험 {n}개 통과')
