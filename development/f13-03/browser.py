"""Read v8.1 results via the public UI in a fresh, disposable browser context."""
import sys
from playwright.sync_api import sync_playwright

case = sys.argv[1]
assert case in ('N', 'S', 'E')
team = ['サーナイト', 'エーフィ', 'ジュカイン', 'カメックス', 'フワライド']
if case == 'S':
    team[2:] = ['デンリュウ', 'ライチュウ', 'ヘルガー']

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page()
    page.goto("https://simulator.tofumentalpapa.com/optimizer.html", wait_until="domcontentloaded")
    page.locator('#enField').wait_for()
    page.set_default_timeout(8000)

    def click(label):
        page.get_by_text(label, exact=True).first.click()

    for key, value in [('enField', '50'), ('enPot', '69'), ('enRecipeLv', '70')]:
        page.locator('#' + key).fill(value)
    page.locator('#enGenre').select_option(label='カレー・シチュー')
    if case == 'E':
        page.locator('#enMode').select_option(label='ワカクサ本島EX')
        page.locator('#eventBuffToggleWrap').click()
        page.locator('#eventBuffToggleWrap.on').wait_for()
        click('＋ 効果を追加')
        for key, value in [('enMain', 'エスパー'), ('enSub1', 'くさ'), ('enSub2', 'かくとう'),
                           ('enExBuff', 'スキル発生確率 ×1.25')]:
            page.locator('#' + key).select_option(label=value)
        page.locator('select:visible').first.select_option(label='スキル発生確率 ×倍')
        page.locator('select:visible').nth(1).select_option(label='全員')
        page.locator('input[type=number]:visible').first.fill('1.8')
        page.locator('#enField').focus()
    else:
        for index in [4, 6, 10]:
            page.locator('input[type=checkbox]').nth(index).check()
    click('② ポケモン')
    for name in team:
        page.locator('#newcard_p').select_option(label=name)
        page.locator('#newcard_lv').fill('50')
        page.locator('#newcard_sl').fill('6')
        page.locator('#newcard_pat').select_option('aaa')
        page.locator('#newcard_label').fill(name)
        click('💾 保存')
        page.wait_for_timeout(600)
    assert all(name in page.locator('#newcard_saved').inner_text() for name in team)
    click('すべて選ぶ')
    click('③ 最適化')
    click('⚡ 最適化する →')
    page.get_by_text('⚡ 最適化計算の結果', exact=True).first.wait_for(timeout=30000)
    body = page.locator('body').inner_text()
    result = body.split('⚡ 最適化計算の結果')[-1]
    assert '5体固定の編成' in result
    print(body.splitlines()[0], result.split('曜日ごと')[0])
    browser.close()
