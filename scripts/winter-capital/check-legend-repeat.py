"""Local QA only. Play the entire legend video twice without navigation or grants."""
from playwright.sync_api import sync_playwright
import time

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 1440, "height": 920}, locale="ru-RU")
    page.set_default_timeout(100000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("request", lambda r: errors.append("Unexpected POST") if r.method == "POST" and "next-action" in r.headers else None)
    page.on("response", lambda r: print(r.status, r.url.split("/")[-1], flush=True) if r.url.endswith((".mp3", ".ogg")) else None)
    page.add_init_script("""window.runs = [];
      for(const type of ['playing','ended','error'])document.addEventListener(type, ev=>{
        const el=ev.target;
        if(el.tagName==='VIDEO' && runs.length)runs.at(-1).video.push([type,el.currentTime,el.duration,el.volume,el.muted,el.getVideoPlaybackQuality().totalVideoFrames]);
      },true);
      new MutationObserver(()=>{
        const step=document.querySelector('.pr__step.is-on');
        if(step && runs.length && runs.at(-1).steps.at(-1)!==step.textContent)runs.at(-1).steps.push(step.textContent)
      }).observe(document,{subtree:true,attributes:true,childList:true,attributeFilter:['class']});
    """)
    page.goto("http://127.0.0.1:32294/winter-master-qa/rewards",wait_until="domcontentloaded")
    page.locator("canvas").first.wait_for()
    page.wait_for_timeout(5000)
    page.locator("select").first.select_option("promotion")
    page.get_by_text("Постановка адаптирована", exact=False).wait_for(timeout=15000)
    page.locator("select").nth(1).select_option("legend")
    page.wait_for_timeout(2400)
    assert page.locator("select").nth(1).input_value()=="legend"
    for i in [1,2]:
        print("start", i, flush=True)
        page.evaluate("runs.push({steps:[],video:[]})")
        page.get_by_text("Смотреть раскрытие",exact=True).click()
        start = time.monotonic()
        page.locator("video.pr__legendVideoEl").wait_for()
        page.locator(".pr__finalCard").wait_for()
        record = page.evaluate("runs.at(-1)")
        print("final",i,round(time.monotonic()-start,2),record,page.locator(".pr__finalCard").inner_text()[:100],flush=True)
        page.screenshot(path=f"legend-final-{i}.jpg")
        page.locator(".pr__actions button.btn--primary:enabled").click()
        page.locator(".pr__finalCard").wait_for(state="detached")
        page.wait_for_timeout(600)
    records = page.evaluate("runs")
    assert len(records)==2 and not errors, errors
    for run in records:
        assert [x[0] for x in run["steps"]]==list("12345"),run
        assert [x[0] for x in run["video"]].count("ended")==1
        event,end,duration,volume,muted,frames=run["video"][-1]
        assert event=="ended" and abs(end-duration)<0.1 and volume>0 and not muted and frames>0
    print("PASS")
    browser.close()
