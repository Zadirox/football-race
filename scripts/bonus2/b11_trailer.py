"""B75 only. Chromium traffic restricted to the local app and gateway."""
import re
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

url='http://127.0.0.1:32518'
readme=(Path(__file__).resolve().parents[4]/'B75_STAND/README_B75_STAND.md').read_text(encoding='utf-8-sig')
account,password=[re.search(r'^- '+field+r':\s*'+'\x60'+r'([^\x60]+)',readme,re.M)[1] for field in ('email','password')]
with sync_playwright() as api:
    browser=api.chromium.launch(channel='chrome',headless=True,args=['--disable-background-networking'])
    for width,height in [(1440,900),(390,844)]:
        ctx=browser.new_context(viewport={'width':width,'height':height},is_mobile=width<600,has_touch=width<600,service_workers='block')
        ctx.route('**/*', lambda r:r.continue_() if urlsplit(r.request.url).netloc in ('127.0.0.1:32518','127.0.0.1:32590') else r.abort())
        page=ctx.new_page()
        failures=[]
        page.on('pageerror',lambda err:failures.append(str(err)[:75]))
        page.on('response',lambda res:failures.append((res.status,urlsplit(res.url).path)) if res.status>=500 else None)
        page.goto(url+'/login')
        page.locator('#login').fill(account,timeout=8000)
        page.locator('#password').fill(password)
        page.locator('form:has(#login) button[type=submit]').click()
        page.wait_for_timeout(2500)
        if '/login' in page.url:
            raise RuntimeError('login')
        page.set_default_timeout(6500)
        page.goto(url+'/analytics?tab=history',wait_until='domcontentloaded')
        page.wait_for_timeout(1200)
        for label in ('Пропустить','Понятно','Пропустить'):
            button=page.get_by_text(label,exact=True).first
            if button.is_visible():
                button.click()
                page.wait_for_timeout(350)
        page.evaluate('''() => {
          window.starts=0;
          document.addEventListener('play',e=>{if(e.target.closest('[data-trailer-intro]')) window.starts++},true);
        }''')
        def intro(count,volume):
            for label in ('Пропустить','Понятно','Пропустить'):
                btn=page.locator('[role=dialog]').get_by_text(label,exact=True).first
                if btn.is_visible():
                    btn.click()
                    page.wait_for_timeout(300)
            updates=page.locator('button[title="Что нового"]:visible').first
            if not updates.is_visible():
                page.locator('summary[aria-label^="Меню разделов"]:visible').first.click()
            updates.click()
            page.get_by_role('group',name='История обновлений').get_by_role('button',name=re.compile('Линия поля',re.I)).first.click()
            video=page.locator('[data-trailer-intro] video')
            video.wait_for(state='visible')
            page.wait_for_timeout(800)
            state=video.evaluate('v=>[v.paused,v.currentTime,v.volume,window.starts,v.poster.endsWith("footballrace-art77-poster.webp")]')
            print(width,state,flush=True)
            assert state==[True,0,volume,count,True]
            return video.element_handle()
        def play(video):
            button=page.locator('[data-trailer-intro] button[aria-label="Смотреть трейлер"]')
            if width<600:button.tap()
            else:button.click()
            page.wait_for_function('v=>!v.paused && v.currentTime>0.1',arg=video)
        def close(video):
            page.get_by_role('button',name='Закрыть обновление',exact=True).click()
            page.wait_for_function('v=>v.paused && v.muted && !v.isConnected',arg=video)
        v=intro(0,0.5)
        play(v)
        v.evaluate('v=>{v.volume=0.27}')
        page.wait_for_timeout(300)
        close(v)
        v=intro(1,0.27)
        play(v)
        close(v)
        if width<600:
            page.evaluate('''() => Object.defineProperty(HTMLMediaElement.prototype,'volume',
              {configurable:true,get:()=>1,set:()=>{throw new DOMException('System only','NotSupportedError')}})''')
            v=intro(2,1)
            play(v)
            close(v)
            assert page.evaluate('localStorage.getItem("fr:line-of-field:volume:v1")')=='0.27'
        assert not failures,failures
        print(width,'OK',flush=True)
        ctx.close()
    browser.close()
