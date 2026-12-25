"""Mesure la fluidité au format iPhone, processeur ralenti 6 fois, avec des tracés aussi denses que les vrais."""
import os, sys, mimetypes, json, math, re
sys.path.insert(0, os.path.dirname(__file__))
import serveur, urllib.parse as U
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SLOW = float(os.environ.get('LENT', 6))
def dense(u, post=''):
    if 'brouter.de' not in u: return serveur.answer(u, post)
    q = U.parse_qs(U.urlparse(u).query); P = [list(map(float, p.split(','))) for p in q['lonlats'][0].split('|')]; c = []
    for a, b in zip(P, P[1:]):
        L = math.hypot((b[0] - a[0]) * 73000, (b[1] - a[1]) * 111195); n = max(4, int(L / 9))
        for i in range(n):
            t = i / n; w = math.sin(i * .7) * .00006; x = a[0] + (b[0] - a[0]) * t + w; y = a[1] + (b[1] - a[1]) * t + w * .7; c.append([x, y, serveur.alt(x, y) + 9 * math.sin(i * .11)])
    c.append([*P[-1], serveur.alt(*P[-1])])
    m = [['Longitude', 'Latitude', 'Elevation', 'Distance', 'WayTags']] + [['0', '0', '0', '90', t] for t in ('highway=residential surface=asphalt', 'highway=steps', 'highway=path surface=ground') * 30]
    return 'application/json', json.dumps({'features': [{'geometry': {'coordinates': c}, 'properties': {'messages': m}}]})
def serve(r):
    u = r.request.url
    if u.startswith('http://localhost/'):
        p = os.path.join(ROOT, u[17:].split('#')[0].split('?')[0] or 'index.html'); return r.fulfill(path=p, content_type=mimetypes.guess_type(p)[0] or 'application/json') if os.path.isfile(p) else r.fulfill(status=404)
    if u.startswith(('data:', 'blob:')): return r.continue_()
    t, b = dense(u, r.request.post_data or ''); r.fulfill(body=b, content_type=t, headers={'Access-Control-Allow-Origin': '*'})
REC = """window.__m=[];window.__l=[];new PerformanceObserver(l=>l.getEntries().forEach(e=>__l.push(Math.round(e.duration)))).observe({entryTypes:['longtask']});
window.__start=()=>{__m=[];__l.length=0;let a=performance.now(),on=true;const f=t=>{if(!on)return;__m.push(t-a);a=t;requestAnimationFrame(f)};requestAnimationFrame(t=>{a=t;requestAnimationFrame(f)});window.__stop=()=>{on=false;const s=[...__m].sort((x,y)=>x-y);return{images:s.length,median:Math.round(s[s.length>>1]||0),p95:Math.round(s[Math.floor(s.length*.95)]||0),pire:Math.round(s[s.length-1]||0),taches:__l.length,bloque:__l.reduce((a,b)=>a+b,0)}}}"""
with sync_playwright() as p:
    b = p.chromium.launch(); o = dict(p.devices['iPhone 14']); o.pop('default_browser_type', None)
    c = b.new_context(**o, color_scheme=os.environ.get('THEME', 'dark'), service_workers='block'); c.route('**/*', serve); g = c.new_page(); g.add_init_script(REC); g.on('pageerror', lambda e: print('ERREUR', e))
    g.goto('http://localhost/'); g.wait_for_selector('#gate', state='detached'); g.wait_for_timeout(600); cdp = c.new_cdp_session(g); cdp.send('Emulation.setCPUThrottlingRate', {'rate': SLOW}); W = g.wait_for_timeout
    def touch(pts, ms=14):
        x, y = pts[0]; cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
        for x, y in pts[1:]: cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x, 'y': y}]}); W(ms)
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    def mesure(nom, f, fin=500): g.evaluate('__start()'); f(); W(fin); print(f'{nom:34}', g.evaluate('__stop()'), flush=True)
    done = lambda: g.wait_for_function("document.getElementById('sugb').textContent!=='Recherche…'", timeout=200000)
    pan = lambda: touch([(200 + 90 * math.sin(i / 5), 200 + 50 * math.cos(i / 4)) for i in range(40)])
    mesure('accueil, déplacer la carte', pan)
    g.touchscreen.tap(190, 200); W(300); done(); W(500)
    g.evaluate("document.querySelector('[name=forme][value=hood]').click()"); mesure('recherche dans le quartier', lambda: (W(200), done()))
    mesure('boucles, déplacer la carte', pan)
    mesure('changer de boucle', lambda: g.evaluate("document.querySelectorAll('.sugl button')[2].click()"))
    mesure('utiliser la boucle', lambda: g.evaluate("document.getElementById('sugu').click()"), 1500); g.wait_for_function('__t.idle', timeout=60000); W(500)
    print('points', g.evaluate('__t.pts.length'), 'traits sur la carte', g.evaluate("document.querySelectorAll('.leaflet-overlay-pane path').length"), 'éléments', g.evaluate("document.querySelectorAll('*').length"))
    mesure('tracé, déplacer la carte', pan)
    y = lambda: g.locator('#grip').bounding_box()['y'] + 8
    a = y(); mesure('panneau, monter', lambda: touch([(195, a - i * 9) for i in range(30)])); a = y(); mesure('panneau, descendre', lambda: touch([(195, a + i * 12) for i in range(40)]))
    g.evaluate("Sheet.set('full')"); W(600); mesure('faire défiler le panneau', lambda: touch([(195, 600 - i * 9) for i in range(40)]))
    mesure('zoomer', lambda: g.evaluate("(Sheet.set('peek'),__t.map.setZoom(__t.map.getZoom()+1))"), 900)
    b.close()
