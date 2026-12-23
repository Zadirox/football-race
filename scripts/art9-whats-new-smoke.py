import os, json, pathlib, sys
from playwright.sync_api import sync_playwright
base=os.environ.get('ART9_BASE','http://127.0.0.1:32518')
root=pathlib.Path(os.environ.get('ART9_EVIDENCE', pathlib.Path(__file__).resolve().parents[2] / 'evidence' / 'whatsnew'))
root.mkdir(parents=True,exist_ok=True)
report=[]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    for w,h in [(1920,1080),(1366,768),(1280,720),(390,844),(320,568)]:
      page=browser.new_page(viewport={'width':w,'height':h},device_scale_factor=1, reduced_motion='reduce')
      errors=[]; bad_res=[]
      page.on('pageerror',lambda e: errors.append(str(e)))
      page.on('response', lambda r: bad_res.append((r.status,r.url)) if r.status>=400 else None)
      page.goto(base+'/ratings?mode=manager',wait_until='domcontentloaded',timeout=120000)
      page.wait_for_timeout(600)
      entry=page.get_by_role('button',name='Что нового',exact=False)
      try:
        # mobile compact utilities hidden behind "Ещё"
        if not entry.count() or not entry.first.is_visible():
            page.get_by_role('button',name='Меню разделов: ещё',exact=False).first.click(timeout=1000)
      except Exception:
        more=page.locator('summary[aria-label*="Меню разделов"]').first
        if more.count() and more.is_visible(): more.click()
      entry.first.click(timeout=30000)
      page.get_by_role('button',name='Линия поля',exact=False).first.click(timeout=30000)
      dialog=page.locator('dialog[data-line-of-field]')
      dialog.wait_for(state='visible')
      assert dialog.locator('[data-trailer-intro]').count()==1
      vid=dialog.locator('video')
      page.wait_for_timeout(650)
      media=vid.evaluate('(v)=>({ready:v.readyState,width:v.videoWidth,height:v.videoHeight,duration:Number.isFinite(v.duration)?v.duration:null,paused:v.paused,error:v.error?.message??null})')
      page.screenshot(path=str(root/f'{w}-trailer-first.png'))
      if w==1920:
        play_button=dialog.get_by_role('button',name='Смотреть трейлер',exact=True)
        if play_button.count() and play_button.is_visible(): play_button.click()
        page.wait_for_timeout(1500)
        play=vid.evaluate('(v)=>({time:v.currentTime,paused:v.paused,muted:v.muted,ready:v.readyState,error:v.error?.message??null})')
        if dialog.get_by_role('button',name='На весь экран').count():
            dialog.get_by_role('button',name='На весь экран').click()
            page.wait_for_timeout(250)
            play['fullscreen']=page.evaluate('!!document.fullscreenElement')
            if play['fullscreen']:
                page.evaluate('document.exitFullscreen()')
        if not play['paused']:
            # Real native playback + seek near end, not a synthetic ended event.
            vid.evaluate('(v)=>v.currentTime=63.7')
            dialog.locator('#release-title').wait_for(timeout=10000)
            terminal='native ended → chapter'
        else:
            terminal='cannot play media; skip tested separately'
            dialog.get_by_role('button',name='Пропустить трейлер',exact=False).click()
      else:
        play={}
        terminal='skip'
        dialog.get_by_role('button',name='Пропустить трейлер',exact=False).click()
      dialog.locator('#release-title').wait_for()
      page.screenshot(path=str(root/f'{w}-cover.png'))
      dialog.get_by_role('button',name='Что меняется',exact=False).click()
      page.wait_for_timeout(300)
      chapters=dialog.locator('nav[aria-label="Главы обновления"] button')
      assert chapters.count()==7
      overflow=[]; broken=[]
      for i in range(7):
        chapter=chapters.nth(i)
        chapter.click()
        page.wait_for_timeout(100)
        width=dialog.evaluate('(e)=>({scroll:e.scrollWidth,client:e.clientWidth,inner:window.innerWidth,viewport:e.querySelector("[class*=viewport]")?.scrollWidth})')
        if width['scroll']>width['client']+1 or width['viewport']>width['inner']+1: overflow.append((i,width))
        if i==0:
            for name in ['×1,5','×2','Матч идёт','До матча','Ждёт подтверждения','×1']:
                dialog.get_by_role('button',name=name,exact=True).click()
                if name=='×2': assert dialog.get_by_text('+20',exact=True).count()==1
                if name=='Матч идёт': assert dialog.get_by_text('Не подтверждено',exact=True).count()==1
            dialog.get_by_text('Почему предварительные очки не в истории?',exact=True).click()
            assert dialog.get_by_text('Матч может идти или ещё ожидать подтверждения.',exact=False).is_visible()
        if i==1:
            dialog.get_by_role('button',name='Мало прогнозов',exact=True).click(); assert dialog.get_by_text('Кубик не выдаётся',exact=True).is_visible()
            dialog.get_by_role('button',name='Банк полон',exact=True).click(); assert dialog.get_by_text('Нового кубика нет',exact=True).is_visible()
            dialog.get_by_role('button',name='Компенсация очков',exact=True).click(); assert dialog.get_by_text('В модели: бонус к выполненным действиям',exact=True).is_visible()
            dialog.get_by_role('button',name='Компенсационные кубики',exact=True).click()
        if i==6:
            dialog.get_by_role('button',name='Коллекционер',exact=True).click(); assert dialog.get_by_text('IV уровень',exact=True).count()==1
            dialog.get_by_role('button',name='Матч жизни',exact=True).click(); assert dialog.get_by_text('IV уровень',exact=True).count()==0
        # only images in active article, trigger lazy load first
        for img in dialog.locator('article img').all():
            img.scroll_into_view_if_needed()
            img.evaluate('(i)=>i.loading="eager"')
        page.wait_for_timeout(250)
        broken.extend(dialog.locator('article img').evaluate_all('(imgs)=>imgs.filter(i=>i.complete&&!i.naturalWidth).map(i=>i.src)'))
        dialog.locator('article').scroll_into_view_if_needed()
        page.screenshot(path=str(root/f'{w}-chapter-{i+1}.png'))
      # Top mast close and history replay check.
      dialog.get_by_role('button',name='Смотреть трейлер',exact=True).click()
      assert dialog.locator('[data-trailer-intro]').count()==1
      page.keyboard.press('Escape')
      dialog.locator('#release-title').wait_for()
      linked=False
      if w==1920:
        dialog.get_by_role('navigation',name='Главы обновления').get_by_role('button',name='Аналитика').click()
        dialog.get_by_role('link',name='Умный скаутинг',exact=False).click()
        page.wait_for_url('**/analytics?tab=scouting')
        linked=True
      else:
        page.keyboard.press('Escape')
      dialog.wait_for(state='hidden')
      report.append({'viewport':[w,h],'media':media,'play':play,'terminal':terminal,'chapters':7,'linkedNativeScouting':linked,'overflow':overflow,'broken':broken,'errors':errors,'bad_res':bad_res})
      (root/'results.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
      page.close()
    browser.close()
print(json.dumps(report,ensure_ascii=False,indent=2))
