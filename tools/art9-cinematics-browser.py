"""ART-9: проверка реального Next.js QA-маршрута и аналитики, без внешнего API.

FOOTBALLRACE_VISUAL_QA=1, без production env, запустить на loopback.
python tools/art9-cinematics-browser.py --port 32740 --chromium /tmp/chromium --out ../evidence/cinematics
"""
import argparse,json,time
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

p=argparse.ArgumentParser()
p.add_argument('--port',type=int,required=True)
p.add_argument('--chromium',default='/tmp/chromium')
p.add_argument('--out',type=Path,required=True)
p.add_argument('--analytics',action='store_true')
a=p.parse_args()
a.out.mkdir(parents=True,exist_ok=True)
root=f'http://127.0.0.1:{a.port}'
results=[]
errors=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=a.chromium,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--disable-background-networking'])
    def context(width=1440,height=900,reduced=False):
        return browser.new_context(viewport={'width':width,'height':height},reduced_motion='reduce' if reduced else 'no-preference')
    def connect(ctx,url='/winter-master-qa/b8-demo'):
        page=ctx.new_page()
        page.add_init_script("try {localStorage.setItem('fg.onboarded.v1','1');localStorage.setItem('fr.dayResultsSeen.demo-season-2026.p-admin','demo-matchday-'+new Date(Date.now()-21600000).toISOString().slice(0,10));} catch {}")
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.goto(root+url,wait_until='domcontentloaded',timeout=90000)
        return page
    def check(name,run):
        try:
            details=run()
            results.append({'проверка':name,'статус':'PASS','факты':details})
        except Exception as e:
            results.append({'проверка':name,'статус':'FAIL','ошибка':str(e)})
    cine='[data-testid="art9-bonus-cinematic"]'
    ene='[data-testid="art9-elite-energy"]'
    c=context(); page=connect(c)
    page.get_by_text('Открыть кинематографическую сцену',exact=True).wait_for(timeout=90000)
    # Wait until hydration wires the click handler in both dev and prod.
    page.wait_for_timeout(450)
    def intro_finish():
        t=time.monotonic()
        page.get_by_text('Открыть кинематографическую сцену',exact=True).click()
        page.locator(cine+'[open]').wait_for()
        page.locator(cine+' video[data-presented="true"]').wait_for(timeout=1350,state='attached')
        src=page.locator(cine+' video').evaluate('v=>v.currentSrc')
        page.screenshot(path=a.out/'intro-desktop.png',animations='allow')
        page.locator(cine+'[open]').wait_for(state='detached',timeout=4500)
        dt=time.monotonic()-t
        assert 2.15<dt<4.2,dt
        return {'клип':src,'время_с':dt}
    check('Вступление / desktop / автозавершение',intro_finish)
    def intro_skip(escape=False):
        page.get_by_text('Открыть кинематографическую сцену',exact=True).click()
        page.locator(cine+'[open]').wait_for()
        if escape: page.keyboard.press('Escape')
        else: page.locator(cine).get_by_role('button',name='Пропустить').click()
        page.locator(cine+'[open]').wait_for(state='detached',timeout=800)
        assert page.locator(cine+' video').evaluate('v=>v.paused && !v.getAttribute("src")')
        return 'Закрыто; плеер остановлен, src очищен'
    check('Вступление / Пропустить',lambda:intro_skip())
    check('Вступление / Escape',lambda:intro_skip(True))
    def energy_run(pag,label,lev,shot=None,low=False,rm=False):
        t=time.monotonic()
        pag.get_by_text('Запустить '+label,exact=True).click()
        loc=pag.locator(ene)
        expect(loc).to_have_attribute('data-level',lev,timeout=1400)
        expect(loc).to_have_attribute('data-quality','low' if low else 'high',timeout=500)
        if rm:
            assert loc.locator('video').count()==0
        else:
            expect(loc).to_have_attribute('data-moving','true',timeout=750)
        src=loc.locator('video').evaluate('v=>v.currentSrc') if not rm else None
        if shot:
            if lev=='x2' and not rm: pag.wait_for_timeout(640)
            if lev=='x1_5' and not rm: pag.wait_for_timeout(230)
            pag.screenshot(path=a.out/shot,animations='allow')
        loc.wait_for(state='detached',timeout=3500)
        return {'время_с':time.monotonic()-t,'клип':src,'статик':rm}
    for label,lev in [('×1','x1'),('×1.5','x1_5'),('×2','x2')]:
        check('ELITE ENERGY desktop '+label,lambda label=label,lev=lev: energy_run(page,label,lev,'energy-'+lev+'-desktop.png'))
    def batch():
        page.get_by_text('Пачка ×1 / ×1,5 / ×2',exact=True).click()
        expect(page.locator(ene)).to_have_attribute('data-level','x2',timeout=1000)
        page.locator(ene).wait_for(state='detached',timeout=3500)
        page.wait_for_timeout(650)
        assert page.locator(ene).count()==0
        return 'Одна кульминация ×2, нет хвостовой очереди'
    check('ELITE ENERGY пачка',batch)
    def fallback():
        pattern='**/assets/art4/elite-energy/*.*'
        def fail_video(route):
            if route.request.url.endswith(('.mp4','.webm')): route.abort()
            else: route.continue_()
        page.route(pattern,fail_video)
        try:
            page.get_by_text('Запустить ×2',exact=True).click()
            loc=page.locator(ene)
            loc.wait_for(timeout=1000)
            expect(loc).to_have_attribute('data-moving','false')
            assert loc.get_by_text('Выступление подтверждено',exact=True).is_visible()
            page.screenshot(path=a.out/'energy-x2-fallback.png')
            loc.wait_for(state='detached',timeout=2000)
            return 'Оба кодека заблокированы; исходный WebP и текст доступны, эффект завершён'
        finally: page.unroute(pattern,fail_video)
    check('ELITE ENERGY ошибка ресурсов / fallback',fallback)
    def real_mode():
        page.get_by_text('Режим контракта: выкл.',exact=True).click()
        page.wait_for_timeout(500)
        assert page.locator(ene).count()==0
        assert page.evaluate('!!navigator.locks')
        result=energy_run(page,'×2','x2')
        page.get_by_text('Повтор последнего ID',exact=True).click()
        page.wait_for_timeout(300)
        assert page.locator(ene).count()==0
        return result
    check('Режим контракта / история при mount / новое событие / дубль',real_mode)
    def cross_tab():
        # Both pages run production claim policy via the strictly gated demo.
        page2=connect(c)
        page2.get_by_text('Режим контракта: выкл.',exact=True).click()
        page2.wait_for_timeout(450)
        page2.get_by_text('Единый ID ×2 (две вкладки)',exact=True).click()
        expect(page2.locator(ene)).to_have_attribute('data-level','x2',timeout=1000)
        page2.locator(ene).wait_for(state='detached',timeout=3300)
        page.bring_to_front()
        page.get_by_text('Единый ID ×2 (две вкладки)',exact=True).click()
        page.wait_for_timeout(400)
        assert page.locator(ene).count()==0
        page.reload(wait_until='domcontentloaded')
        page.get_by_text('Режим контракта: выкл.',exact=True).wait_for()
        page.wait_for_timeout(450)
        page.get_by_text('Режим контракта: выкл.',exact=True).click()
        page.get_by_text('Единый ID ×2 (две вкладки)',exact=True).click()
        page.wait_for_timeout(400)
        assert page.locator(ene).count()==0
        page2.close()
        return 'Стабильный ID один раз; вторая вкладка и F5 не повторяют'
    check('Две вкладки + F5',cross_tab)
    def priority():
        page.evaluate("document.documentElement.setAttribute('data-pack-opening','true')")
        page.get_by_text('Запустить ×2',exact=True).click()
        page.wait_for_timeout(300)
        assert page.locator(ene).count()==0
        page.evaluate("document.documentElement.removeAttribute('data-pack-opening')")
        page.get_by_text('Запустить ×2',exact=True).click()
        page.locator(ene).wait_for(timeout=1000)
        page.evaluate("document.documentElement.setAttribute('data-pack-opening','true')")
        page.locator(ene).wait_for(state='detached',timeout=750)
        page.evaluate("document.documentElement.removeAttribute('data-pack-opening')")
        page.wait_for_timeout(450)
        assert page.locator(ene).count()==0
        return 'Pack gate suppress/cancel; no late replay'
    check('Приоритет открытия пака (синтетический DOM-гейт)',priority)
    c.close()
    cm=context(390,844); mobile=connect(cm)
    mobile.get_by_text('Запустить ×2',exact=True).wait_for()
    mobile.wait_for_timeout(450)
    check('ELITE ENERGY mobile lightweight',lambda:energy_run(mobile,'×2','x2','energy-x2-mobile.png',low=True))
    def mobile_intro():
        mobile.get_by_text('Открыть кинематографическую сцену',exact=True).click()
        mobile.locator(cine+'[open]').wait_for()
        mobile.locator(cine+' video[data-presented="true"]').wait_for(timeout=1350,state='attached')
        src=mobile.locator(cine+' video').evaluate('v=>v.currentSrc')
        assert src.endswith('480.mp4'),src
        mobile.screenshot(path=a.out/'intro-mobile.png')
        mobile.locator(cine+'[open]').wait_for(state='detached',timeout=4500)
        return src
    check('Вступление / mobile 480p',mobile_intro)
    cm.close()
    cr=context(390,844,reduced=True); rm=connect(cr)
    rm.get_by_text('Запустить ×2',exact=True).wait_for()
    rm.wait_for_timeout(450)
    check('ELITE ENERGY Reduced Motion',lambda:energy_run(rm,'×2','x2','energy-x2-rm.png',low=True,rm=True))
    def reduced_intro():
        requests=[]
        rm.on('request',lambda req: requests.append(req.url) if '/art5/cinematic/' in req.url else None)
        t=time.monotonic()
        rm.get_by_text('Открыть кинематографическую сцену',exact=True).click()
        rm.wait_for_timeout(650)
        assert rm.locator(cine+'[open]').count()==0
        assert not any(u.endswith('.mp4') for u in requests),requests
        return {'запросы':requests,'длительность_с':time.monotonic()-t}
    check('Вступление / Reduced Motion без видео',reduced_intro)
    cr.close()
    if a.analytics:
        ca=context(); q=connect(ca,'/analytics')
        def actual_analytics():
            q.locator(cine+'[open]').wait_for(timeout=30000)
            q.locator(cine+' video[data-presented="true"]').wait_for(timeout=1300,state='attached')
            q.locator(cine+'[open]').wait_for(state='detached',timeout=4500)
            q.goto(root+'/analytics',wait_until='domcontentloaded')
            q.locator(cine+'[open]').wait_for(timeout=30000)
            assert q.locator(cine).get_attribute('data-short')=='true'
            assert not q.locator(cine+' video').get_attribute('src')
            q.locator(cine+'[open]').wait_for(state='detached',timeout=700)
            return 'Первый вход — видео, повтор — статический 0,44с без видеозапроса'
        check('Обычный маршрут аналитики / первый и повторный вход',actual_analytics)
        ca.close()
    browser.close()
report={'проверки':results,'ошибки_страницы':errors}
(a.out/'RESULTS.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
print(json.dumps(report,ensure_ascii=False,indent=2))
raise SystemExit(any(r['статус']!='PASS' for r in results))
