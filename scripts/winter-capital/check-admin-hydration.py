# Local-only browser regression. Requires Python Playwright, Chrome, a synthetic
# admin and one unused invitation expiring within ten days (see acceptance guide).
import os
from playwright.sync_api import sync_playwright

base = "http://127.0.0.1:32296"
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="chrome", headless=True)
    context = browser.new_context()
    context.add_init_script("localStorage.setItem('fg.onboarded.v1','1')")
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if "hydration failed" in msg.text.lower() else None)
    page.goto(base + "/login")
    page.locator("[name=login]").fill("admin@example.test")
    page.locator("[name=password]").fill(os.environ["WINTER_AUTH_TEST_PASSWORD"])
    page.locator("button[type=submit]").first.click()
    page.wait_for_url(base + "/")
    page.add_init_script("const realNow = Date.now.bind(Date); Date.now = () => realNow() + 864000000")
    page.goto(base + "/admin")
    page.locator("#invite-nick").wait_for()
    filters = page.locator(".admin-invites .filters button")
    filters.last.click()
    page.locator('.admin-invites .filters button:last-child[data-active=true]').wait_for()
    filters.first.click()
    page.locator(".admin-invite-row").first.wait_for()
    assert not errors, errors
    browser.close()
    print("Authenticated admin invitation filters hydrated under client clock skew")
