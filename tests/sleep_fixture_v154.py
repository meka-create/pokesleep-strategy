"""Synthetic real-Box fixture for the existing UI geometry regression tests."""
def seed_real_box(page):
    items=[dict(pokemon='エーフィ',nickname='実個体'+str(i),level=60-i,skillLevel=4,
        ing1='モーモーミルク',ing2='リラックスカカオ',ing3='モーモーミルク',
        mainSkill='エナジーチャージM',nature='てれや',mint=False,
        lv10='きのみの数S',lv25='おてつだいボーナス',lv50='おてつだいスピードS',
        lv70='スキル確率アップM',lv80='食材確率アップM',ribbon=0,shiny=False,favorite='')
        for i in range(8)]
    page.evaluate("""items=>localStorage.setItem('pokesleep-strategy-e7-box-v1',
        JSON.stringify({version:1,source:'pokesleep-tool-header-mapped',items}))""",items)
