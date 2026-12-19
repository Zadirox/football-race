"""Local-only Chrome regression. Use fresh acceptance-fixture accounts.
Usage: python check-premium-react.py promotion|cooldown|city review-xxxxxxxx [--no-webgl]
The promotion scenario consumes two rolls and claims a real synthetic reward.
"""
import os
import re
import sys
from playwright.sync_api import sync_playwright

mode, user, *flags = sys.argv[1:]
if not re.fullmatch(r"review-[0-9a-f]{8}", user) or mode not in ("promotion", "cooldown", "city"):
    raise ValueError("A fresh local test identity is required")
base = "http://127.0.0.1:32296"
with sync_playwright() as pw:
    args = ["--disable-webgl"] if "--no-webgl" in flags else ["--enable-unsafe-swiftshader"]
    browser = pw.chromium.launch(channel="chrome", args=args)
    page = browser.new_page(viewport={"width": 1440, "height": 920}, locale="ru-RU")
    page.set_default_timeout(60000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.add_init_script("localStorage.setItem('fg.onboarded.v1','1')")
    page.goto(base + "/login")
    page.locator("[name=login]").fill(user + "@example.test")
    page.locator("[name=password]").fill(os.environ["WINTER_AUTH_TEST_PASSWORD"])
    page.locator("button[type=submit]").first.click()
    page.wait_for_url(base + "/", wait_until="domcontentloaded")
    if mode == "city":
        layer = page.locator(".winter-egg-overlay-layer")
        layer.wait_for(state="attached")
        canvas = layer.locator("canvas[data-engine]")
        if "--no-webgl" not in flags:
            canvas.wait_for()
            page.wait_for_function("""() => [...document.querySelectorAll('[aria-label^="Житель города:"]')]
                .some(el => el.getBoundingClientRect().width > 0)""")
        page.wait_for_timeout(2000)
        assert layer.count() == 1
        if "--no-webgl" in flags:
            assert not layer.locator("canvas").count()
        else:
            assert canvas.evaluate("c => c.width && c.height && !c.getContext('webgl2').isContextLost()")
        browser.close()
        assert not errors, [s[:180] for s in errors]
        print("PASS", mode, args)
        sys.exit(0)
    panel = page.locator(".promotion-dialog[open]")
    if mode == "promotion":
        for pos in [79, 80, 81]:
            page.locator(f'.token[data-me=true][aria-label*="клетка {pos}"]').wait_for()
            print("position", pos)
            if pos < 81:
                page.locator(".dice-roll-btn").click()
    panel.get_by_text("Позже", exact=True).click()
    page.reload(wait_until="domcontentloaded")
    panel.wait_for()
    if mode == "promotion":
        panel.get_by_text("Выбрать набор гонщика").click()
        page.locator("[data-racer-phase=receipt]").wait_for()
        print("receipt")
        for _ in range(2):
            page.reload(wait_until="domcontentloaded")
            page.locator("[data-map-hotspot=chimneySanta]").wait_for(state="attached")
            page.wait_for_timeout(1500)
            assert not page.locator(".promotion-dialog").count()
    else:
        panel.get_by_text("Позже", exact=True).click()
        page.locator("[data-map-hotspot=chimneySanta]").evaluate("e=>e.click()")
        cd = page.locator("[data-testid=egg-cooldown]")
        first = cd.inner_text()
        page.wait_for_timeout(2100)
        second = cd.inner_text()
        print(first, second)
        assert first != second
        cd.wait_for(state="hidden", timeout=70000)
    browser.close()
    assert not errors, [s[:180] for s in errors]
    print("PASS", mode, args)
