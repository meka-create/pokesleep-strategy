"""v193 Holiday preparation through the shell and saved U3 conditions."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from playwright.sync_api import sync_playwright
import functools, json, threading
from urllib.parse import quote

root = Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args): pass
server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(root)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{server.server_port}/?previewNow=2026-12-12T12:00'
owner = 'pokesleep-tool:holiday 2026:2026-12-21'
prefix = 'pokesleep-strategy-u3-e3-v1:2026-12-21:' + quote(owner, safe='') + ':'

def choose(frame, selector, value):
    frame.locator(selector).select_option(value, force=True)

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    context = browser.new_context(viewport={'width': 393, 'height': 852}, timezone_id='Asia/Tokyo')
    page = context.new_page()
    page.set_default_timeout(6000)
    errors = []
    context.on('weberror', lambda e: errors.append(str(e.error)))
    page.goto(url)
    page.locator('#tab-prep').click()
    guidance = page.frame_locator('#view-prep').locator('#f3-prep-status[data-state="blocked"]')
    guidance.wait_for(state='visible')
    assert guidance.inner_text() == '作戦タブでイベントを選択してください。', guidance.inner_text()
    page.locator('#tab-plan').click()
    page.evaluate("""localStorage.setItem('pokesleep-strategy-e7-player-v1',
        JSON.stringify({version:1,pot:57,bag:600,bonuses:{}}))""")
    plan = page.frame_locator('#view-plan')
    plan.locator('#event-details').evaluate('el=>el.open=true')
    choose(plan, '#event-source-select', owner)
    choose(plan, '#event-field', 'ワカクサ本島EX')
    choose(plan, '#event-food', 'curry')
    plan.locator('#event-save').click()
    page.wait_for_function('key=>localStorage.getItem(key)', arg=prefix+'conditions')
    assert page.evaluate("k=>JSON.parse(localStorage.getItem(k)).eventInfo.berrySetup", prefix+'plan') == {
        'types': ['こおり', '', ''], 'exEffect': ''}
    for button in ['#generate', '#repropose']:
        assert plan.locator(button).count()==0
    page.locator('#tab-prep').click()
    prep = page.frame_locator('#view-prep')
    prep.locator('[data-stock-count="3"]').click()
    assert prep.locator('.prep-v121-row').count() == 3
    assert prep.locator(".prep-v121-row").first.locator("select").first.locator("option").count() > 1
    row = prep.locator('.prep-v121-row').first
    recipe, meals = row.get_by_role('combobox').all()
    recipe.click()
    row.get_by_role('option').nth(1).click()
    selected = row.locator('select').first.input_value()
    meals.press('Enter')
    meals.press('ArrowDown')
    meals.press('Enter')
    assert meals.inner_text() == '1食'
    pref = 'pokesleep-strategy-f3-v120:prep:2026-12-21:' + quote(owner, safe='')
    assert page.evaluate('k=>localStorage.getItem(k)', pref) is None
    def protected():
        return page.evaluate('''()=>Object.fromEntries(Object.entries(localStorage)
            .filter(([k])=>/u3-e3|f4c|f5-|u2-e2|actual|active/.test(k)))''')

    before = protected()
    prep.locator('#prep-save').click()
    assert protected() == before
    saved = page.evaluate('k=>localStorage.getItem(k)', pref)
    data = json.loads(saved)
    assert data['selectedRecipes']['curry'] == selected and data['allocatedMeals']['curry'] == 1

    recipes = prep.locator('body').evaluate('(el)=>window.PokeRecipes')
    expected = {}
    for category, recipe_id in data['selectedRecipes'].items():
        dish = next(r for r in recipes if r['id'] == recipe_id)
        for food, amount in dish['requirements'].items():
            expected[food] = max(expected.get(food, 0), amount * data['allocatedMeals'][category])

    def check_pending():
        prep.locator('#f3-prep-status[data-state="ready"]').wait_for(state='attached')
        assert prep.locator('#f3-prep-status').inner_text() in ('', '料理未確定の備蓄目安')
        assert prep.locator('#f3-b-production').is_hidden()
        total = sum(map(int, prep.locator('#goal-panel .food.needed .goal-value b').all_text_contents()))
        assert 0 < total == sum(expected.values()) <= 600
        actual = prep.locator('#inventory-panel .actual-grid .food').evaluate_all('''cells=>Object.fromEntries(
            cells.map(c=>[c.dataset.item, Number(c.querySelector('.target-chip')?.getAttribute('aria-label')
                .match(/\\d+/)[0] || 0)]))''')
        assert actual == {food: expected.get(food, 0) for food in actual}
        assert prep.locator('.prep-v121-capacity strong').inner_text() == f'{600-total} / 600個'
        assert page.evaluate('k=>localStorage.getItem(k)', pref) == saved
        return total

    total = check_pending()
    prep.locator('#btn-inventory').click()
    prep.locator('input[data-key="apple"]').fill('25')
    prep.locator('#save-inventory').click()
    inventory_saved = protected()
    assert inventory_saved != before
    page.evaluate('async()=>{await navigator.serviceWorker.ready}')
    page.close()
    context.set_offline(True)
    page = context.new_page()
    page.goto(url)
    page.locator('#tab-prep').click()
    prep = page.frame_locator('#view-prep')
    assert check_pending() == total
    assert protected() == inventory_saved
    prep.locator('#btn-inventory').click()
    assert prep.locator('input[data-key="apple"]').input_value() == '25'
    prep.locator('#btn-goal').click()
    page.locator('#tab-plan').click()
    plan = page.frame_locator('#view-plan')
    plan.locator('#event-details').evaluate('el=>el.open=true')
    choose(plan, '#e6-berry-sub1', 'くさ')
    choose(plan, '#event-food', '')
    plan.locator('#event-save').click()
    page.wait_for_function("k=>JSON.parse(localStorage.getItem(k)).eventInfo.food===''", arg=prefix+'plan')
    page.locator('#tab-prep').click()
    prep.get_by_text('料理未確定', exact=False).wait_for()
    assert check_pending() == total
    page.locator('#tab-plan').click()
    plan.locator('#event-details').evaluate('el=>el.open=true')
    choose(plan, '#event-food', 'curry')
    choose(plan, '#e6-berry-sub2', 'みず')
    choose(plan, '#e6-ex-effect', 'skill')
    plan.locator('#event-save').click()
    page.wait_for_function("k=>JSON.parse(localStorage.getItem(k)).eventInfo.berrySetup.exEffect==='skill'", arg=prefix+'plan')
    page.locator('#tab-prep').click()
    prep.locator('#f3-b-production').wait_for()
    assert '参考値' not in prep.locator('#f3-prep-status').inner_text()
    assert page.evaluate('k=>localStorage.getItem(k)', pref) == saved
    assert not errors, errors
    browser.close()
