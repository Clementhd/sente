"""Parcours complet au format iPhone puis ordinateur, avec de faux services. Lancer : python3 tests/essai.py"""
import os, sys, mimetypes, json
sys.path.insert(0, os.path.dirname(__file__))
from serveur import answer
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = os.environ.get('SORTIE', '/tmp/essai'); os.makedirs(OUT, exist_ok=True)
errs, bad = [], []
def serve(r):
    u = r.request.url
    if u.startswith('http://localhost/'):
        p = os.path.join(ROOT, u[17:].split('#')[0].split('?')[0] or 'index.html')
        return r.fulfill(path=p, content_type=mimetypes.guess_type(p)[0] or 'application/json') if os.path.isfile(p) else r.fulfill(status=404)
    if u.startswith(('data:', 'blob:')): return r.continue_()
    t, b = answer(u, r.request.post_data or ''); r.fulfill(body=b, content_type=t, headers={'Access-Control-Allow-Origin': '*'})
def ok(n, c, x=''):
    print(('ok  ' if c else 'KO  ') + n, x, flush=True)
    if not c: bad.append(n)
import subprocess, glob, shutil
if shutil.which('node'): ok('syntaxe des fichiers', all(subprocess.run(['node', '--check', f]).returncode == 0 for f in glob.glob(ROOT + '/js/*.js') + [ROOT + '/sw.js']))
ok('version de sw.js à jour', subprocess.run([sys.executable, ROOT + '/outils/version.py', '--verifier']).returncode == 0)
with sync_playwright() as p:
    b = p.chromium.launch()
    def page(phone=True, **k):
        o = dict(p.devices['iPhone 14']) if phone else {'viewport': {'width': 1440, 'height': 900}}
        o.pop('default_browser_type', None); c = b.new_context(**{**o, 'geolocation': {'latitude': 48.8848, 'longitude': 2.3375}, 'permissions': ['geolocation'], 'accept_downloads': True, 'service_workers': 'block', **k}); c.route('**/*', serve)
        g = c.new_page(); g.on('pageerror', lambda e: errs.append(str(e))); g.on('console', lambda m: m.type == 'error' and errs.append(m.text)); g.goto('http://localhost/'); g.wait_for_selector('#gate', state='detached'); g.wait_for_timeout(500); return g
    def tools(g, pre):
        W = g.wait_for_timeout
        def sug(): W(150); g.wait_for_function("document.getElementById('sugb').textContent!=='Recherche…'", timeout=60000); W(500)
        def idle(): W(200); g.wait_for_function('__t.idle&&!__t.st.segs.some(s=>s.status=="todo")', timeout=60000); W(500)
        return W, sug, idle, lambda n: g.screenshot(path=f'{OUT}/{pre}{n}.png')
    S = lambda g: g.evaluate('({v:__t.view,w:__t.st.wps.length,s:__t.st.segs.length,d:Math.round(__t.an.total),u:Math.round(__t.an.up)})')
    top = lambda g: round(g.locator('.side').bounding_box()['y'])
    g = page(); W, sug, idle, shot = tools(g, 'i')
    ok('accueil : carte et panneau', S(g)['v'] == 'home' and g.is_visible('#hs') and 300 < top(g) < 420, top(g)); ok('conseil iPhone', g.is_visible('#a2hs')); shot(0)
    g.touchscreen.tap(190, 200); sug(); ok('toucher la carte : boucles', g.locator('.sugl button').count() == 4, g.inner_text('#sugs')); shot(1)
    x = g.locator('.sugl button').first.bounding_box(); ok('résultats visibles sans défiler', x['y'] + x['height'] < 664, x)
    ok('boucle visible au-dessus du panneau', g.evaluate("(()=>{const t=document.querySelector('.bar').getBoundingClientRect().top,o=document.querySelector('#map').getBoundingClientRect().top;return Math.max(...__t.loops.list[__t.loops.on].p.map(p=>__t.map.latLngToContainerPoint([p.y,p.x]).y))+o<t})()"))
    g.tap('#sugu'); idle(); ok('boucle utilisée', S(g)['s'] > 3, S(g)); shot(2)
    g.tap('#grip'); W(500); ok('panneau ouvert en grand', top(g) < 90, top(g)); shot(3); g.tap('#grip'); W(400)
    a = g.locator('#grip').bounding_box(); g.mouse.move(195, a['y'] + 8); g.mouse.down(); g.mouse.move(195, 560, steps=6); W(120); g.mouse.up(); W(500); ok('glisser vers le bas replie', top(g) > 480, top(g)); shot(4)
    n = S(g)['w']; g.tap('#draw'); W(200); bx = g.locator('#map').bounding_box()
    g.evaluate("""([x,y])=>{const m=document.getElementById('map'),f=(t,i)=>(t==='pointerdown'?m:document).dispatchEvent(new PointerEvent(t,{bubbles:true,cancelable:true,pointerId:7,isPrimary:true,pointerType:'touch',clientX:x+i*9,clientY:y+Math.sin(i/3)*50}));f('pointerdown',0);for(let i=1;i<18;i++)f('pointermove',i);f('pointerup',18)}""", [80, bx['y'] + 150]); idle(); ok('dessin au doigt', S(g)['w'] > n, S(g)); g.tap('#act'); W(200); ok('fin du dessin', g.get_attribute('#draw', 'aria-pressed') == 'false')
    g.tap('#undo'); idle(); g.tap('#fit'); W(600)
    q = g.evaluate("(()=>{const m=__t.map,o=document.getElementById('map').getBoundingClientRect(),p=__t.pts,W=__t.st.wps.map(w=>m.latLngToContainerPoint([w.y,w.x]));for(const r of p){const a=m.latLngToContainerPoint([r.y,r.x]);if(a.y>150&&a.y<330&&a.x>60&&a.x<300&&W.every(w=>w.distanceTo(a)>28))return[a.x+o.left,a.y+o.top]}})()")
    g.touchscreen.tap(*q); W(400); ok('toucher le tracé : menu', g.is_visible('.pop'), g.inner_text('.pop')[:40].replace('\n', ' ')); shot(5); g.tap('.pop >> text=Ajouter un repère'); W(400); g.fill('.pf input', 'Escaliers'); g.select_option('.pf select', 'view'); g.touchscreen.tap(60, 120); W(400); ok('repère nommé', g.evaluate("__t.st.wps.some(w=>w.name==='Escaliers')"))
    g.tap('#layb'); W(300); shot(6); g.keyboard.press('Escape'); g.tap('#snd'); W(700); shot(7); ok('partage', g.is_enabled('#shl')); g.keyboard.press('Escape')
    t = S(g); url = g.evaluate("(async()=>{const l=__t.pts.map(p=>[p.x,p.y]);const m=__t.st.wps.filter(w=>w.name||w.type).map(w=>[w.x,w.y,w.name||'',w.type||'']);return Share.link({name:'Test É',line:l,marks:m})})()"); print('longueur du lien', len(url))
    with g.expect_download() as d: g.tap('#snd'); W(500); g.tap('#shd')
    x = open(d.value.path()).read(); ok('GPX', x.count('<trkpt') > 50 and 'Escaliers' in x, d.value.suggested_filename)
    g.tap('#sav'); W(300); g.tap('#gohome'); W(700); ok('enregistré, retour à la carte', S(g)['v'] == 'home' and g.locator('#lib li').count() == 1); shot(8)
    g.tap('#here'); W(700); sug(); ok('partir de ma position', S(g)['w'] == 1 and abs(g.evaluate('__t.st.wps[0].y') - 48.8848) < 1e-6); g.tap('#gohome'); W(300)
    g.tap('#hs'); W(300); g.fill('#q', 'butte'); W(900); shot(9); g.tap('#res [role=option]'); sug(); ok('recherche : boucles', g.locator('.sugl button').count() == 4); g.tap('label:has-text("Dans le quartier")'); sug(); shot(10); ok('quartier', g.locator('.sugl button').count() > 1)
    g.tap('#gohome'); W(300); g.touchscreen.tap(190, 200); g.wait_for_selector('#sugu:visible', timeout=60000); early = g.evaluate('__t.loops.wait'); g.tap('#sugu'); idle(); ok('boucle utilisable avant la fin', S(g)['s'] > 3, early)
    g.tap('#gohome'); W(400); g.tap('#grip'); W(500)
    with g.expect_download() as d: g.tap('#bks')
    bk = d.value.path(); W(600); g.reload(); g.wait_for_selector('#gate', state='detached'); W(500); ok('tracé gardé après rechargement', g.locator('#lib li').count() >= 1)
    h = page(); h.goto('about:blank'); h.goto(url); h.wait_for_selector('#gate', state='detached'); h.wait_for_timeout(1500); u = S(h); ok('lien reçu : même tracé', u['v'] == 'edit' and abs(u['d'] - t['d']) < t['d'] * .02 and h.evaluate("__t.st.wps.some(w=>w.name==='Escaliers'&&w.type==='view')") and '#' not in h.url, (t['d'], u['d'])); h.screenshot(path=f'{OUT}/i11.png')
    ok('lien reçu : cadré', h.evaluate("(()=>{const y=__t.pts.map(p=>__t.map.latLngToContainerPoint([p.y,p.x]).y),o=document.querySelector('#map').getBoundingClientRect().top;return Math.min(...y)>0&&Math.max(...y)+o<document.querySelector('.bar').getBoundingClientRect().top})()"))
    h.tap('#gohome'); h.wait_for_timeout(400); h.set_input_files('#bkf', bk); h.wait_for_timeout(500); ok('restauration', h.locator('#lib li').count() >= 2, h.inner_text('#msgt'))
    ok('pas de débordement horizontal', g.evaluate('document.documentElement.scrollWidth<=innerWidth'))
    small = [x for x in g.evaluate("[...document.querySelectorAll('button,select,input:not([type=radio]):not([type=checkbox])')].filter(e=>e.getClientRects().length).map(e=>[e.id||e.textContent.slice(0,18),Math.round(e.getBoundingClientRect().height)]).filter(e=>e[1]<36)")]; print('petites cibles', small)
    d = page(phone=True, color_scheme='dark'); W, sug, idle, shot = tools(d, 'n'); shot(0); d.touchscreen.tap(190, 200); sug(); shot(1); d.tap('#sugu'); idle(); shot(2)
    o = page(False); W, sug, idle, shot = tools(o, 'o'); shot(0); o.mouse.click(850, 400); sug(); o.click('#sugu'); idle(); shot(1); o.click('#snd'); W(900); ok('ordinateur : QR du lien', o.is_visible('#qrc svg')); shot(2); o.keyboard.press('Escape')
    m = page(viewport={'width': 844, 'height': 390}); m.wait_for_timeout(300); m.screenshot(path=f'{OUT}/c0.png')
print('erreurs', errs); sys.exit(bool(bad or errs))
