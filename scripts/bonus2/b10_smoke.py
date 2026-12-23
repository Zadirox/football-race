"""B75 only. Chromium traffic restricted to the local app and gateway."""
import re
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

url='http://127.0.0.1:32518'
readme=(Path(__file__).resolve().parents[4]/'B75_STAND/README_B75_STAND.md').read_text(encoding='utf-8-sig')
account,password=[re.search(r'^- '+field+r':\s*'+'\x60'+r'([^\x60]+)',readme,re.M)[1] for field in ('email','password')]
routes=['/matches?tab=overview&match=b1000000-0000-4000-8000-000000000010','/analytics?tab=history','/analytics?tab=form','/analytics?tab=reports','/analytics?tab=scouting','/analytics?tab=totw','/ratings','/achievements']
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
            print('login',page.locator('body').inner_text()[-200:])
            raise RuntimeError('login')
        for route in routes:
            response=page.goto(url+route,wait_until='domcontentloaded')
            page.wait_for_timeout(850)
            skip=page.get_by_text('Пропустить',exact=True).first
            if skip.is_visible():
                skip.click(timeout=2000)
                page.wait_for_timeout(300)
            body=' '.join(page.locator('body').inner_text().split())
            overflow=page.evaluate('document.documentElement.scrollWidth-innerWidth')
            print(width,route[:23],response.status,overflow,body[-160:],flush=True)
            if route.startswith('/matches'):
                assert all(v in body for v in ['×1','×1.5','×2'])
            if route.endswith('history'):
                assert all(v in body for v in ['+50','+94','+125'])
            if route.endswith('totw'):
                assert 'Покрытие данных неполное' in body
            assert page.url.startswith(url+route.split('?')[0]) and response.ok and overflow<=1 and len(body)>60
        print('errors',failures[:3],flush=True)
        assert not failures
        ctx.close()
    browser.close()
