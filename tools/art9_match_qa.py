#!/usr/bin/env python3
"""Целевые браузерные проверки ART-9: реальный Next.js (только no-DB демо)."""
import argparse
import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

VIEWPORTS = [(1920,1080),(1366,768),(1280,720),(390,844),(320,568)]

def run_checks(page, base_url, evidence_dir):
    base_url=base_url.rstrip('/')
    out=Path(evidence_dir); out.mkdir(parents=True,exist_ok=True)
    records = []
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))

    def route(path, selector):
        response = page.goto(base_url + path, wait_until='domcontentloaded', timeout=60_000)
        assert response is not None and response.ok, f'HTTP {path}'
        page.locator(selector).wait_for(state='visible', timeout=30_000)
        page.evaluate("document.fonts.ready")
        page.wait_for_timeout(350)

    def geometry(name, width):
        metrics = page.locator('.fr74-content .fr-match').evaluate("""e => {
           const panel=e.closest('.panel__body');
           const rect=e.getBoundingClientRect();
           return {width:rect.width,height:rect.height,scrollWidth:e.scrollWidth,clientWidth:e.clientWidth,
              panelScrollWidth:panel.scrollWidth,panelClientWidth:panel.clientWidth,
              scoreboard:getComputedStyle(e.querySelector('.mc-scoreboard')??e).gridTemplateRows,
              images:[...e.querySelectorAll('img')].filter(i=>i.complete&&!i.naturalWidth).map(i=>i.src)};
        }""")
        assert metrics['scrollWidth']<=metrics['clientWidth']+2, (name,width,metrics)
        assert metrics['panelScrollWidth']<=metrics['panelClientWidth']+2, (name,width,metrics)
        assert not metrics['images'], (name,width, metrics['images'])
        records.append({'view':name,'width':width,**metrics})
        page.screenshot(path=str(out / f'{name}-{width}.png'), animations='disabled', timeout=30_000)

    for width,height in VIEWPORTS:
        page.set_viewport_size({'width':width,'height':height})
        route('/matches?tab=overview', '.mc-scoreboard')
        expect(page.locator('.fr74-demo')).to_contain_text('Демонстрационные')
        expect(page.locator('.mc-score')).to_have_text('3:1')
        expect(page.locator('.mc-stat-row')).to_have_count(4)
        expect(page.locator('.mc-contrib-row')).to_have_count(2)
        geometry('04-match',width)
        route('/matches?tab=archive','.mc-archive-top')
        expect(page.locator('.mc-fixture-list li')).to_have_count(3)
        geometry('05-archive',width)

    # Полный маршрут с интерактивностью при desktop и mobile.
    for width,height in [(1366,768),(390,844)]:
        page.set_viewport_size({'width':width,'height':height})
        route('/matches?tab=overview','.mc-scoreboard')
        page.locator('.mc-contrib-row').first.click()
        expect(page.locator('.mc-player-body h3')).to_contain_text('Холанд')
        expect(page.locator('.mc-award .mc-mult')).to_have_text('×2')
        expect(page.locator('.mc-award .mc-credit')).to_contain_text('+100')
        expect(page.locator('.mc-player-card img')).to_have_attribute('src','/assets/art5/analytics/people/haaland-card.webp')
        page.get_by_role('button',name='Букайо Сака',exact=True).click()
        expect(page.locator('.mc-award .mc-mult')).to_have_text('×1')
        expect(page.locator('.mc-award .mc-credit')).to_contain_text('+50')
        page.get_by_role('button',name='Статистика команд',exact=True).click()
        expect(page.locator('.mc-stat-list .mc-stat-row')).to_have_count(4)
        page.locator('.mc-match-chip').nth(1).click()
        expect(page.locator('.mc-scoreboard .mc-badge')).to_contain_text('Ожидает подтверждения')
        page.get_by_role('button',name='Выступления',exact=True).click()
        expect(page.locator('.mc-award .mc-credit')).to_have_text('—')
        page.locator('.mc-match-chip').nth(2).click()
        expect(page.locator('.mc-comparison .mc-empty')).to_contain_text('Статистики пока нет')
        expect(page.locator('.mc-contribution .mc-empty')).to_contain_text('Состав в ожидании')
        page.get_by_role('tab',name='Архив матчей').click()
        page.locator('.mc-archive-top').wait_for()
        page.get_by_role('button',name='На проверке',exact=True).click()
        expect(page.locator('.mc-fixture-list li')).to_have_count(1)
        page.get_by_role('button',name='Все',exact=True).click()
        page.get_by_role('searchbox',name='Найти клуб или турнир').fill('Арсенал')
        expect(page.locator('.mc-fixture-list li')).to_have_count(2)
        page.get_by_role('searchbox',name='Найти клуб или турнир').fill('несуществующий')
        expect(page.locator('.mc-empty')).to_contain_text('Матчей не найдено')
        page.get_by_role('searchbox',name='Найти клуб или турнир').fill('Реал')
        expect(page.locator('.mc-fixture-list li')).to_have_count(1)
        page.locator('.mc-fixture').click()
        expect(page.locator('.mc-score')).to_have_text('2:2')
        route('/matches?tab=overview&match=city-arsenal&player=saka&pane=player','.mc-player-body')
        expect(page.locator('.mc-player-body h3')).to_contain_text('Сака')
        expect(page.locator('.mc-award .mc-mult')).to_have_text('×1')
        expect(page.locator('.mc-award .mc-text-button')).to_have_attribute('href','/analytics?tab=history')
        geometry('04-player',width)
        records.append({'view':'interaction','width':width,'pass':True})
    assert not errors, errors
    (out/'matches-art9-result.json').write_text(json.dumps({'screens':records,'errors':errors},ensure_ascii=False,indent=2),encoding='utf-8')
    return records

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port',type=int,required=True)
    parser.add_argument('--chromium',required=True)
    parser.add_argument('--evidence',required=True)
    args=parser.parse_args()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chromium,args=['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        page=browser.new_page(viewport={'width':1366,'height':768},reduced_motion='reduce')
        print(json.dumps(run_checks(page,f'http://127.0.0.1:{args.port}',args.evidence),ensure_ascii=False))
        browser.close()

if __name__=='__main__': main()
