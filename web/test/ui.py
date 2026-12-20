"""Проверка собранного приложения: подменная сеть, все размеры экрана, калькулятор, ошибки связи. Снимки в shots/."""
import json, pathlib, re, sys, time, xml.etree.ElementTree as X
from playwright.sync_api import sync_playwright
W = pathlib.Path(__file__).resolve().parent.parent
shots = W / 'shots'; shots.mkdir(exist_ok=True)
now = int(time.time()); fail = []


def xd(e):
    if len(e) == 0: return e.text
    r = {}
    for c in e:
        v = xd(c)
        if c.tag in r: r[c.tag] = (r[c.tag] if isinstance(r[c.tag], list) else [r[c.tag]]) + [v]
        else: r[c.tag] = v
    return r


S = W.parent / 'vendor/samples'
neo = xd(X.parse(S / 's1.xml').getroot()); ceo = json.loads((S / 'a320.json').read_text('utf-8'))
for d in (neo, ceo): d['params']['time_generated'] = str(now - 600); d['times']['est_off'] = str(now + 1800); d['times']['est_on'] = str(now + 7200)
state = dict(plan=neo, wet=False, down=False)
OPS = [0]


def met(i, wet): return dict(icaoId=i, obsTime=now - 900, temp=19, dewp=8, wdir=28, wspd=12, altim=1018, wxString='-RA' if wet else '', rawOb=f'METAR {i} 111430Z 02812KT 9999 {"-RA " if wet else ""}SCT030 19/08 Q1018', clouds=[dict(cover='SCT', base=3000)], fltCat='VFR')


def route(r):
    u = r.request.url; OPS[0] += 1
    if state['down']: return r.abort()
    ids = re.search(r'ids=([^&]+)', u); ids = ids[1].replace('%2C', ',').split(',') if ids else []
    if 'simbrief' in u:
        if 'nobody' in u: return r.fulfill(status=400, json={'fetch': {'status': 'Error: Unknown UserID'}}, headers={'Access-Control-Allow-Origin': '*'})
        b = state['plan']
    elif '/metar' in u: b = [met(i, state['wet']) for i in ids]
    elif '/taf' in u: b = [dict(icaoId=i, rawTAF=f'TAF {i} <img src=x onerror=window.XSS=1>') for i in ids]
    elif '/airport' in u: b = [dict(icaoId=i, elev=35, freqs='ATIS,132.5;TWR,121.5', name='TEST FIELD', runways=[dict(id='08/26', dimension='13327x148', alignment=76)]) for i in ids]
    elif 'vatsim' in u:
        b = dict(pilots=[dict(cid=777, callsign='TEST1', latitude=45.5, longitude=5.5, altitude=34000, groundspeed=440, last_updated='2026-12-14T00:00:00Z')],
                 controllers=[dict(callsign=neo['origin']['icao_code'] + '_TWR', facility=4, frequency='118.200', text_atis=[])], atis=[dict(callsign=neo['origin']['icao_code'] + '_ATIS', atis_code='K', frequency='124.130', text_atis=['INFO K', 'RWY 30R'])])
    elif 'api.github.com' in u:
        if state.get('gh') == 404: return r.fulfill(status=404, json={}, headers={'Access-Control-Allow-Origin': '*'})
        b = [dict(tag_name=t, prerelease='beta' in t, draft=False, body='Новое <img src=x onerror=window.XSS=1>', assets=[dict(name='Tornado-Deck.apk', size=400000, digest='sha256:' + 'a' * 64)]) for t in state.get('gh') or []]
    elif 'bridge.denflight' in u:
        if not state.get('sim'): return r.abort()
        b = dict(sim='KittyHawk', error=None, at=time.time(), data=state['sim'])
    else: b = dict(clients=dict(pilots=[], atcs=[]))
    r.fulfill(json=b, headers={'Access-Control-Allow-Origin': '*'})


def ok(name, c, extra=''):
    print('OK ' if c else 'НЕТ', name, extra if not c else '')
    if not c: fail.append(name)


D = [('phone', 412, 892, 2), ('phone-wide', 892, 412, 2), ('tablet', 1005, 600, 2), ('tablet-tall', 601, 1006, 2), ('pc', 1920, 1080, 1)]
url = (W / 'dist/index.html').as_uri()
with sync_playwright() as p:
    b = p.chromium.launch()
    def page(w=601, h=1006, dsf=1, ua=None, **cfg):
        c = b.new_context(viewport=dict(width=w, height=h), device_scale_factor=dsf, user_agent=ua); g = c.new_page(); g.errs = []
        g.on('pageerror', lambda e: g.errs.append(str(e))); g.on('console', lambda m: m.type == 'error' and 'ERR_FAILED' not in m.text and '400' not in m.text and g.errs.append(m.text))
        g.route(re.compile('^https?:'), route); store = {'df.cfg': json.dumps(dict(theme='day', **cfg)), 'df.tab': '2'}
        g.add_init_script('if(!localStorage.getItem("df.cfg")){const s=%s;for(const k in s)localStorage.setItem(k,s[k])}' % json.dumps(store)); g.goto(url); g.wait_for_timeout(500); g.errs and print('   консоль', g.errs); return g
    tab = lambda g, i: (g.click(f'nav button[data-t="{i}"]'), g.wait_for_timeout(150))
    big = lambda g: g.eval_on_selector_all('.pf b', 'a=>a.map(x=>x.textContent)')
    # калькулятор по настоящему плану A320neo
    g = page(sb='x'); ok('план A320neo: четыре числа', all(re.match(r'\d+', x) for x in big(g)), big(g)); print('   расчёт', big(g), '| сверка', g.inner_text('.cmp').replace('\t', ' ').replace('\n', ' / '))
    a = big(g); g.fill('[data-e=tow]', '78'); g.keyboard.press('Enter'); g.wait_for_timeout(100); h = big(g); ok('масса 78 т: Flex меньше, V2 больше', int(h[3][:-1]) < int(a[3][:-1]) and int(h[2]) >= int(a[2]), h)
    ok('правка помечена', 'вручную' in g.inner_text('[data-b=ti]')); g.fill('[data-e=tow]', '95'); g.keyboard.press('Enter'); ok('95 т: отказ', g.locator('.note.red').count() == 1 and big(g)[0] == '—', big(g))
    g.click('[data-a=reset]'); ok('сброс правок', big(g) == a, big(g)); g.click('[data-e=toga][data-v="1"]'); ok('TOGA', big(g)[3] == 'TOGA', big(g)); g.click('[data-a=reset]')
    g.fill('[data-e=cg]', '28'); g.keyboard.press('Enter'); ok('триммер по CG', 'UP' in g.inner_text('[data-b=tn]') or 'DN' in g.inner_text('[data-b=tn]')); g.fill('[data-e=wind]', 'abc'); g.keyboard.press('Enter'); ok('неверный ветер: подсказка', 'ветер' in g.inner_text('[data-b=tn]')); ok('ошибок в консоли нет', not g.errs, g.errs)
    state['wet'] = True; g = page(sb='x'); ok('дождь в METAR: полоса мокрая', g.input_value('[data-e=cond]') == 'Wet'); state['wet'] = False
    ok('мокрая полоса: главные цифры SimBrief, но план был для сухой', big(g)[0] == '139' and 'полоса уже не сухая' in g.inner_text('[data-b=tn]') and g.locator('.pf.off').count() == 1, big(g))
    state['plan'] = ceo; g = page(sb='x'); tx = g.inner_text('[data-b=tn]'); ok('A320ceo: цифры SimBrief, отличия от плана видны', big(g) == ['136', '144', '145', '49°'] and 'теплее на 19' in tx and 'Предел' in tx, (big(g), tx)); ok('лишних полей нет', g.locator('[data-e=cg]').count() == 0)
    for k, w in (('oat', '-1'), ('qnh', '1000'), ('wind', '190/3'), ('tow', '67')): g.fill(f'[data-e={k}]', w); g.keyboard.press('Enter'); g.wait_for_timeout(60)
    g.select_option('[data-e=cond]', 'Wet'); g.wait_for_timeout(100); ok('условия не хуже плана: предупреждения нет', g.locator('.pf.off').count() == 0 and 'хуже' not in g.inner_text('[data-b=tn]'), g.inner_text('[data-b=tn]'))
    g.select_option('[data-ac]', 'iniBuilds A350-1000'); g.wait_for_timeout(100); h = g.get_attribute('[data-b=tn] a.btn', 'href'); ok('другой самолёт: скоростей нет, есть ссылка на новый план', big(g)[0] == '—' and 'type=A35K' in h and 'orig=ENGM' in h and 'tlr=1' in h, h); g.screenshot(path=str(shots / 'other.png'))
    g.select_option('[data-ac]', 'Fenix A320 IAE'); g.wait_for_timeout(100); ok('двигатель не тот: цифры погашены', 'двигатель CFM56' in g.inner_text('[data-b=tn]') and g.locator('.pf.off').count() == 1)
    pw = json.loads(json.dumps(neo)); pw['aircraft']['engines'] = 'PW1127G-JM'; state['plan'] = pw; q = page(sb='x'); ok('A320neo с PW: таблицы LEAP не применяются', big(q)[:3] == ['139', '142', '143'] and q.locator('[data-e=cg]').count() == 0, big(q)); state['plan'] = ceo
    UA = 'Mozilla/5.0 Chrome DENFlight/0.2'; o = ceo['origin']; state['sim'] = dict(title='FenixA320 CFM SL', path='FNX_320_CFM_SL', icao='A320', model='', lat=float(o['pos_lat']), lon=float(o['pos_long']), alt=700, gs=0, ground=True, weight=68100, cg=26.4, fuel=10000, hdg=190)
    g = page(sb='x', ua=UA); g.wait_for_timeout(300); tx = g.inner_text('#m1'); ok('самолёт и масса из симулятора', 'Fenix A320 CFM' in tx and 'запущен в симуляторе' in tx and g.input_value('[data-e=tow]') == '67,9', (g.input_value('[data-e=tow]'), tx[:200])); g.screenshot(path=str(shots / 'sim.png'))
    state['sim'].update(title='Airbus A320 Neo FlyByWire', path='FlyByWire_A320_NEO', icao='A20N', weight=47000); g.click('[data-a=go]'); g.wait_for_timeout(600); tx = g.inner_text('[data-b=tn]') + g.inner_text('[data-b=ta]'); ok('сменил самолёт: узнан, а пустой не считается', 'A20N' in tx and 'ещё не загружен' in tx, tx)
    state['sim'].update(title='Sukhoi SuperJet 100 Aeroflot', path='Headwind_SU95', icao='SU95', weight=40000); g.click('[data-a=go]'); g.wait_for_timeout(600); ok('самолёта нет в SimBrief: чужих цифр нет', big(g)[0] == '—' and 'SuperJet' in g.inner_text('#m1') and 'данных нет' in g.inner_text('[data-b=tn]'), (big(g), g.inner_text('[data-b=tn]')))
    state['sim'] = None; g.wait_for_timeout(11000); ok('мост пропал: честно сказано', 'не запущен' in g.inner_text('[data-b=tz]'), g.inner_text('[data-b=tz]')); ok('без ошибок', not g.errs, g.errs); state['plan'] = neo
    ok('порядок меню', [x.inner_text() for x in g.query_selector_all('nav button')] == ['Погода', 'План', 'Взлёт', 'Полёт', 'Связь', 'Ещё'])
    # посадка
    L = lambda g: (g.click('[data-m=l]'), g.wait_for_timeout(120))
    tn = lambda g: g.inner_text('[data-b=tn]')
    def put(g, **k):
        for x, y in k.items(): g.fill(f'[data-e={x}]', y); g.keyboard.press('Enter'); g.wait_for_timeout(60)
    state['plan'] = neo; g = page(sb='x'); L(g); put(g, lwind='020/3'); ok('посадка A320neo', big(g)[:3] == ['136', '141', 'FULL'] and 'LOW' in tn(g) and 'запас' in tn(g), (big(g), tn(g))); g.screenshot(path=str(shots / 'ldg.png')); r0 = int(big(g)[3])
    put(g, lwind='200/12'); ok('попутный: длиннее и предупреждение', int(big(g)[3]) > r0 and 'Попутный ветер 1' in tn(g), (big(g), tn(g)))
    put(g, lwind='020/3', lw='75'); ok('масса вне таблицы: прочерк', big(g)[0] == '—' and 'нужен новый план' in tn(g), tn(g))
    put(g, lw='66', lda='900'); ok('короткая полоса', 'Полоса короче' in tn(g) and g.locator('.pf.off').count() == 1, tn(g))
    put(g, lda='2407'); g.select_option('[data-e=lcond]', 'Contaminated13mmSlush'); g.wait_for_timeout(100); ok('слякоть: дистанция только из таблицы FBW', big(g)[3] == '—' and 'LOW' in tn(g), (big(g), tn(g)))
    g.click('[data-m=t]'); g.wait_for_timeout(100); ok('взлёт не пострадал', re.match(r'\d+', big(g)[0]) is not None and g.locator('[data-e=tow]').count() == 1); ok('без ошибок посадки', not g.errs, g.errs)
    g.reload(); g.wait_for_timeout(500); L(g); ok('таблица пережила перезапуск', big(g)[0] != '—', big(g))
    state['plan'] = ceo; g = page(sb='x'); L(g); ok('посадка A320ceo: таблиц FBW нет', big(g)[:3] == ['132', '137', 'FULL'] and 'LOW' not in tn(g), (big(g), tn(g))); g.select_option('[data-ac]', 'iniBuilds A350-1000'); g.wait_for_timeout(100); ok('посадка: чужой самолёт', big(g)[0] == '—' and 'Нужен новый план' in tn(g), tn(g))
    no = json.loads(json.dumps(ceo)); no.pop('text'); state['plan'] = no; g = page(sb='x'); L(g); ok('нет таблицы: объяснение', 'Runway Analysis' in tn(g), tn(g)); state['plan'] = ceo
    o = ceo['destination']; state['sim'] = dict(title='FenixA320 CFM', path='FNX_320_CFM', icao='A320', model='', lat=float(o['pos_lat']) + .2, lon=float(o['pos_long']), alt=3000, gs=180, ground=False, weight=62500, cg=26, fuel=4000, hdg=100)
    g = page(sb='x', ua='Mozilla/5.0 Chrome DENFlight/0.3'); g.wait_for_timeout(400); ok('в воздухе сама открывается посадка, масса из симулятора', g.locator('[data-e=lw]').count() == 1 and g.input_value('[data-e=lw]') == '62,5', g.inner_text('#m1')[-600:]); g.screenshot(path=str(shots / 'ldg2.png')); state['sim'] = None; state['plan'] = neo
    for nm, w, h, s in D:
        g = page(w, h, s, sb='x'); L(g); g.wait_for_timeout(100); ok(f'посадка {nm}: нет боковой прокрутки', g.evaluate("[...document.querySelectorAll('#m1,#m2')].every(m=>m.scrollWidth<=m.clientWidth+1)") and not g.errs); g.screenshot(path=str(shots / f'ldg-{nm}.png'))
    g = page(); g.fill('[data-e=icao]', 'llbg'); g.keyboard.press('Enter'); g.wait_for_timeout(400); g.select_option('[data-ac]', 'FlyByWire A32NX (A320neo)'); g.fill('[data-e=tow]', '66,4'); g.keyboard.press('Enter'); g.wait_for_timeout(100); ok('без плана, по аэропорту и массе', re.match(r'\d+', big(g)[0]) is not None, big(g)); print('   LLBG', g.input_value('[data-e=rwy]'), big(g))
    g = page(sb='nobody'); tab(g, 1); ok('неверное имя SimBrief: понятная ошибка', 'не знает такого имени' in g.inner_text('#m1'), g.inner_text('#m1'))
    state['down'] = True; g = page(sb='x'); tab(g, 1); ok('нет сети: понятная ошибка', 'нет связи' in g.inner_text('#m1'), g.inner_text('#m1')); tab(g, 4); state['down'] = False
    g = page(sb='x', id='777'); tab(g, 0); ok('полёт из сети', '440' in g.inner_text('#m1') and 'Top of Descent' in g.inner_text('#m1'), g.inner_text('#m1')); g.screenshot(path=str(shots / 'flight-live.png'))
    tab(g, 4); ok('диспетчер и ATIS', '118.200' in g.inner_text('#m1')); g.click('[data-a=atis]'); ok('текст ATIS', 'RWY 30R' in g.inner_text('#m1')); tab(g, 3); ok('чужой HTML не исполняется', not g.evaluate('window.XSS'))
    g = page(sb='x'); tab(g, 3); g.wait_for_timeout(300); n0 = OPS[0]; tab(g, 1); tab(g, 2); tab(g, 3); ok('переключение вкладок не дёргает сеть', OPS[0] == n0, OPS[0] - n0)
    # обновления
    M = lambda g: g.inner_text('[data-b=mu]'); ua = 'Mozilla/5.0 Chrome DENFlight/0.3'; g = page(sb='x', ua=ua); tab(g, 5); ok('обновлений нет', 'Новых нет' in M(g), M(g))
    state['gh'] = ['v9.1.0-beta.1', 'v9.0.0']; g.click('[data-a=upd]'); g.wait_for_timeout(200); h = g.get_attribute('[data-b=mu] a.btn', 'href'); ok('готовая версия найдена', h == 'denflight:update?v9.0.0&' + 'a' * 64 and g.locator('nav .dot').count() == 1, (h, M(g))); g.click('[data-s=chan][data-v=beta]'); g.wait_for_timeout(200); ok('бета по желанию', '9.1.0-beta.1' in M(g) and not g.evaluate('window.XSS'), M(g)); g.screenshot(path=str(shots / 'upd.png'))
    g.evaluate("dfUpd('load','40')"); ok('ход загрузки', 'Скачиваю, 40%' in M(g)); g.evaluate("dfUpd('fail','нет связи')"); ok('ошибка обновления понятна', 'нет связи' in M(g) and g.locator('[data-b=mu] a.btn').count() == 1, M(g)); ok('обновления: без ошибок', not g.errs, g.errs)
    g = page(sb='x'); tab(g, 5); ok('на компьютере ссылка на GitHub', 'github.com/DenisUgarov/Tornado-Deck/releases' in (g.get_attribute('[data-b=mu] a.btn', 'href') or ''), M(g)); state['gh'] = 404; g.click('[data-s=chan][data-v=beta]'); g.wait_for_timeout(200); ok('страница закрыта: понятно', 'закрыта' in M(g), M(g)); state['gh'] = None
    # приложения планшета
    g = page(sb='x', ua='Mozilla/5.0 Chrome DENFlight/0.3'); tab(g, 5); g.evaluate("dfApps([['YouTube','com.google.android.youtube'],['<img src=x onerror=window.XSS=1>','a.b'],['Плохой','x\"y']])"); g.wait_for_timeout(100); A = g.locator('.apps a')
    ok('список приложений', A.count() == 2 and A.nth(0).get_attribute('href') == 'denflight:app?com.google.android.youtube' and not g.evaluate('window.XSS'), A.all_inner_texts()); g.screenshot(path=str(shots / 'apps.png')); ok('приложения: без ошибок', not g.errs, g.errs)
    g = page(sb='x'); tab(g, 5); ok('на компьютере списка нет', g.locator('.apps').count() == 0)
    # прежний вид меню и возврат
    g = page(sb='x'); bg = lambda: g.evaluate("getComputedStyle(document.querySelector('nav')).backgroundColor"); n1 = bg(); tab(g, 5); g.click('[data-s=skin][data-v=old]'); g.wait_for_timeout(100); ok('прежнее меню', bg() != n1 and not g.locator('nav svg').first.is_visible()); g.reload(); g.wait_for_timeout(300); ok('выбор вида сохранён', bg() != n1); g.screenshot(path=str(shots / 'old.png'))
    for s in range(6): tab(g, s); ok(f'прежний вид {s}: помещается', g.evaluate("[...document.querySelectorAll('main:not([hidden]),nav button')].every(m=>m.scrollWidth<=m.clientWidth+1)"))
    tab(g, 5); g.click('[data-s=skin][data-v=new]'); g.wait_for_timeout(100); ok('новое меню вернулось', bg() == n1 and not g.errs, g.errs); g.screenshot(path=str(shots / 'new.png'))
    # погода: аэропорт, ATIS, расшифровка
    F, A_, T_ = neo['origin']['icao_code'], neo['destination']['icao_code'], lambda g: g.inner_text('#m1'); g = page(sb='x'); tab(g, 3); g.wait_for_timeout(400); tx = T_(g)
    ok('погода: вылет из SimBrief, живой ATIS и частота', F in g.inner_text('.tabs .k') and 'INFO K RWY 30R' in tx and '132.500' in tx, tx); g.click('[data-v=atis]'); w = g.inner_text('#w'); ok('окно: ATIS по частям', 'читается Kilo' in w and '30R' in w and 'пример' not in w, w)
    g.click('#w [data-v=metar]'); w = g.inner_text('#w'); ok('окно: METAR', 'скорость 12 узлов' in w and 'QNH 1018 гПа' in w, w); g.click('#w [data-v=units]'); ok('окно: единицы', '1,852' in g.inner_text('#w')); g.click('#w [data-v=taf]'); ok('окно: чужой HTML не исполняется', not g.evaluate('window.XSS') and g.locator('#w img').count() == 0)
    g.keyboard.press('Escape'); ok('Esc закрывает', g.locator('#w').is_hidden()); ok('«назад» без окна не мешает', g.evaluate('dfBack()') is False); g.click('[data-v=metar]'); ok('«назад» закрывает окно', g.evaluate('dfBack()') is True and g.locator('#w').is_hidden())
    g.fill('[data-w]', 'tlv'); g.keyboard.press('Enter'); g.wait_for_timeout(100); ok('три буквы: подсказка', 'четыре буквы' in T_(g)); g.fill('[data-w]', 'llbg'); g.keyboard.press('Enter'); g.wait_for_timeout(500); tx = T_(g); ok('аэропорт вручную', 'LLBG · TEST FIELD' in tx and 'METAR LLBG' in tx and 'нет ATIS для LLBG' in tx, tx)
    g.click('[data-v=atis]'); ok('нет ATIS: учебный пример помечен', 'учебный пример' in g.inner_text('#w')); g.click('[data-a=winx]'); g.click('[data-a=wx1]'); ok('вернулся к прибытию', A_ in g.inner_text('.tabs .k') and 'LLBG' not in T_(g)); ok('погода: без ошибок', not g.errs, g.errs)
    g = page(); tab(g, 3); ok('без плана есть ввод аэропорта', g.locator('[data-w]').count() == 1); g.fill('[data-w]', 'eddf'); g.click('[data-a=wxgo]'); g.wait_for_timeout(500); ok('без плана: погода по коду', 'METAR EDDF' in T_(g), T_(g))
    d = neo['destination']; state['sim'] = dict(title='FenixA320 CFM', path='x', icao='A320', model='', lat=45, lon=5, alt=30000, gs=430, ground=False, weight=62500, cg=26, fuel=4000, hdg=100); g = page(sb='x', ua='Mozilla/5.0 Chrome DENFlight/0.3'); tab(g, 3); g.wait_for_timeout(400); ok('в воздухе сразу прибытие', A_ in g.inner_text('.tabs .k'), g.inner_text('.tabs')); state['sim'] = None
    for nm, w, h, s in D:
        g = page(w, h, s, sb='x'); tab(g, 3); g.wait_for_timeout(300); g.click('#t main:not([hidden]) [data-v=metar]'); g.wait_for_timeout(100); ok(f'окно {nm}: помещается', g.evaluate("(()=>{const a=document.querySelector('.wb').getBoundingClientRect(),s=document.querySelector('.ws');return a.left>=0&&a.top>=0&&a.right<=innerWidth+1&&a.bottom<=innerHeight+1&&s.scrollWidth<=s.clientWidth+1})()")); g.screenshot(path=str(shots / f'win-{nm}.png'))
    for name, w, H, dsf in D:
        g = page(w, H, dsf, sb='x')
        for s in range(6):
            tab(g, s); m = g.evaluate("(()=>{const m=[...document.querySelectorAll('main')].filter(x=>!x.hidden).pop();let c=[];m.querySelectorAll('.cells b,.pf b,.seg button,.btn,td,nav button,a.btn').forEach(e=>{if(e.scrollWidth>e.clientWidth+1)c.push(e.textContent.slice(0,30))});return [m.scrollHeight-m.clientHeight,m.scrollWidth-m.clientWidth,c]})()")
            ok(f'{name} {s}: по ширине помещается', m[1] <= 0 and not m[2], m); print('   прокрутка вниз', m[0]) if m[0] > 0 else None; g.screenshot(path=str(shots / f'{name}-{s}.png'))
        ok(f'{name}: без ошибок', not g.errs, g.errs)
    g = page(601, 1006, 2); g.evaluate("localStorage.setItem('df.cfg',JSON.stringify({theme:'night'}))"); g.reload(); g.wait_for_timeout(300); g.click('nav button:nth-child(2)'); g.click('[data-a=demo]'); g.wait_for_timeout(500); g.click('nav button:nth-child(3)'); ok('пример помечен ДЕМО', g.is_visible('#demo')); g.wait_for_timeout(200); g.screenshot(path=str(shots / 'demo-night.png'))
    b.close()
print('ИТОГ:', 'всё прошло' if not fail else fail); sys.exit(bool(fail))
