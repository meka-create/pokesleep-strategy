"""Synthetic real-Box fixture for the existing UI geometry regression tests."""
def legal_items():
    items=[dict(pokemon='エーフィ',nickname='実個体'+str(i),level=60-i,skillLevel=4,
        ing1='モーモーミルク',ing2='リラックスカカオ',ing3='モーモーミルク',
        mainSkill='エナジーチャージM',nature='てれや',mint=False,
        lv10='きのみの数S',lv25='おてつだいボーナス',lv50='おてつだいスピードS',
        lv70='スキル確率アップM',lv80='食材確率アップM',ribbon=0,shiny=False,favorite='')
        for i in range(8)]
    return items

def sync_box(page, items, indices):
    # Run the production writer so Box rows, revision and identity ledger agree.
    page.evaluate("""async ([items,indices])=>{
      const store=PokeF4CRealStoreV112,key='pokesleep-strategy-e7-box-v1';
      const ids=()=>JSON.parse(localStorage.getItem(store.LEDGER)).ledger.entries.map(row=>row.id);
      const before=ids();
      await store.replaceBox(localStorage,localStorage.getItem(key),
        {version:1,source:'pokesleep-tool-header-mapped',items},indices,
        {identity:PokeF4CStableBoxIDs,crypto},()=>true);
      const after=ids();
      if(after.length!==items.length||new Set(after).size!==items.length||
         indices.some((i,n)=>i===null?before.includes(after[n]):after[n]!==before[i]))
        throw Error('unexpected identity mapping');
    }""",[items,indices])

def seed_real_box(page):
    items=legal_items()
    page.evaluate("""items=>localStorage.setItem('pokesleep-strategy-e7-box-v1',
        JSON.stringify({version:1,source:'pokesleep-tool-header-mapped',items}))""",items)
