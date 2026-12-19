"""Local Playwright regression with two synthetic identities. No rolls or claims."""
import os
import re
import sys
from playwright.sync_api import sync_playwright

port, before, after = sys.argv[1:]
assert port in ("32294", "32296")
base = "http://127.0.0.1:" + port
errors = []
pattern = re.compile(r"#418|hydrat|unique .*key|same key", re.I)
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", args=["--enable-unsafe-swiftshader"])
    for name, pending in [(before, True), (after, False)]:
        assert re.fullmatch("review-[0-9a-f]{8}", name)
        page = browser.new_page(locale="ru-RU", viewport={"width": 1280, "height": 800})
        page.set_default_timeout(90000)
        page.add_init_script("""
          localStorage.setItem('fg.onboarded.v1','1');
          const clock = Date.now.bind(Date);
          Date.now = () => clock() - 3600000;
        """)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if pattern.search(m.text) and m.type in ("error", "warning") else None)
        page.goto(base + "/login", wait_until="domcontentloaded")
        page.locator("[name=login]").fill(name + "@example.test")
        page.locator("[name=password]").fill(os.environ["WINTER_AUTH_TEST_PASSWORD"])
        page.locator("button[type=submit]").first.click()
        page.wait_for_url(base + "/", wait_until="domcontentloaded")
        for i in range(3):
            if i:
                page.reload(wait_until="domcontentloaded")
            page.locator(".token[data-me=true]").wait_for()
            page.locator("[data-map-hotspot=chimneySanta]").wait_for(state="attached")
            page.wait_for_timeout(1200)
            if pending:
                page.locator(".promotion-dialog[open]").get_by_text("Позже", exact=True).click()
            else:
                assert not page.locator(".promotion-dialog").count()
            print("pending", pending, "load", i, "errors", len(errors), flush=True)
        page.close()
    browser.close()
assert not errors, [s[:180] for s in errors]
