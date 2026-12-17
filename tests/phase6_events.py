"""6-D. Two real root tabs, event editor and actual proposal workers."""
import json
from datetime import datetime
from preview_browser_f4c_v112 import BASE, key, seed, server, sync_playwright, expect

ROOT = BASE.split('/app/')[0] + '/'
POINTER = 'pokesleep-strategy-u3-e3-v1:selected'
NEXT = '2026-11-23'
FIELD = 'シアンの砂浜'
WEEK = '2026-11-16'
BANQUET = 'pokesleep-tool:bountiful banquet week vol1:' + WEEK
LOCK = 'pokesleep-strategy-f4c-v112:box-ledger'


def clock(stamp):
    return datetime.fromisoformat(stamp + '+09:00')


def launch(browser, stamp, state=seed):
    ctx = browser.new_context(viewport={'width': 412, 'height': 915}, timezone_id='Asia/Tokyo')
    ctx.route('https://**/*', lambda route: route.abort())
    page = ctx.new_page()
    page.goto(ROOT + 'app/e7-select.css')
    page.evaluate('d=>Object.assign(localStorage,d)', state)
    page.clock.set_fixed_time(clock(stamp))
    return ctx, page, open_plan(page)


def open_plan(page):
    page.goto(ROOT + '?tab=plan')
    page.wait_for_function("document.querySelector('#view-plan')?.contentWindow?.PokeF4CIntegratedUI")
    frame = page.locator('#view-plan').element_handle().content_frame()
    frame.locator('#event-details').evaluate('e=>e.open=true')
    return frame


def choose(f, name, value):
    f.locator('#event-' + name).evaluate("""(e,v)=>{
      e.value=v;
      if(e.value!==v)throw Error('missing option '+v);
      e.dispatchEvent(new Event('change',{bubbles:true}));
    }""", value)


def pair(page):
    return page.evaluate('ks=>ks.map(k=>localStorage.getItem(k))', [POINTER, key('conditions'), key('plan')])


def wait_saved(page, food):
    page.wait_for_function("([k,v])=>JSON.parse(localStorage[k]).confirmed.fields.food===v",
                           arg=[key('conditions'), food])


def propose(f):
    f.wait_for_function('PokeF4CIntegratedUI.status().identityReady')
    f.evaluate("""()=>{
      if(window.requests){requests.length=0;return;}
      window.requests=[];
      const post=Worker.prototype.postMessage;
      Worker.prototype.postMessage=function(m,...args){
        if(m.context)requests.push([m.context.fields.food,m.context.autoSleep,m.context.clock.phase]);
        return post.call(this,m,...args);
      };
    }""")
    f.locator('#e3-next').click()
    f.locator('#review-adopt').wait_for(timeout=90000)


def adopt(f):
    f.locator('#review-adopt').click()
    f.locator('#review-dialog').wait_for(state='hidden')


def two_tabs(browser, during, dirty=False):
    stamp = '2026-11-16T14:00' if during else '2026-11-16T00:10'
    state = seed.copy()
    if during:
        k = next(k for k in state if k.endswith(':timeline'))
        stock = json.loads(state[k])
        stock['currentInventory']['savedAt'] = stamp + ':00+09:00'
        state[k] = json.dumps(stock)
    ctx, page, a = launch(browser, stamp, state)
    other = ctx.new_page()
    other.clock.set_fixed_time(clock(stamp))
    b = open_plan(other)
    a.wait_for_function('PokeF4CIntegratedUI.status().identityReady')
    if dirty:
        a.locator('#event-camp').click()
    choose(b, 'food', 'salad')
    if dirty:
        hold(page)
    b.locator('#event-save').click()
    if dirty:
        queued(page)
        a.locator('#event-save').click()
        queued(page, 2)
        release(page)
    wait_saved(page, 'salad')
    latest = pair(page)
    if dirty:
        page.locator('#tab-box').click()
        page.locator('#tab-plan').click()
        a.locator('#event-save').click()
        a.locator('#manual-sleep').click()
        a.evaluate("dispatchEvent(new Event('pageshow'));dispatchEvent(new Event('beforeunload'))")
        a.evaluate("()=>PokeF4CRealStoreV112.boxLock(()=>true)")
        assert a.locator('#event-food').input_value() == 'curry'
        assert a.locator('#event-camp').get_attribute('aria-checked') == 'false'
        assert latest == pair(page)
        a = open_plan(page)
        expect(a.locator('#event-food')).to_have_value('salad')
        a.wait_for_function('PokeF4CIntegratedUI.status().identityReady')
        # No storage event in this document. Check both stale mode and normal save.
        a.evaluate("""([p,c])=>{
          const plan=JSON.parse(localStorage[p]),ledger=JSON.parse(localStorage[c]);
          plan.eventInfo.food=ledger.confirmed.fields.food='dessert';
          localStorage[p]=JSON.stringify(plan);localStorage[c]=JSON.stringify(ledger);
        }""", [key('plan'), key('conditions')])
        original = pair(page)
        a.evaluate("""()=>{
          window.workerCalls=0;
          const send=Worker.prototype.postMessage;
          Worker.prototype.postMessage=function(...args){workerCalls++;return send.apply(this,args)};
          document.querySelector('#e3-next').click();
        }""")
        assert not a.evaluate("PokeF4CIntegratedUI.isProposing()||workerCalls")
        a.locator('#manual-sleep').click()
        a.locator('#event-camp').click()
        a.locator('#event-save').click()
        a.evaluate("()=>PokeF4CRealStoreV112.boxLock(()=>true)")
        assert original == pair(page)
        a.evaluate("dispatchEvent(new Event('e7-calculation-input-saved'))")
        assert a.locator('#event-food').input_value() == 'salad'
        assert original == pair(page)
        print('D03 dirty tab, mode, autosave, reload and missed notification PASS')
    else:
        expect(a.locator('#event-food')).to_have_value('salad')
        propose(a)
        assert a.evaluate('requests') == [['salad', True, 'DURING' if during else 'BEFORE']]
        if not during:
            choose(b, 'food', 'dessert')
            b.locator('#event-save').click()
            wait_saved(page, 'dessert')
            a.wait_for_function('PokeF4CIntegratedUI.status().identityReady')
            a.locator('#review-adopt').click()
            expect(a.locator('#review-refusal')).not_to_be_empty()
            assert not page.evaluate("Object.keys(localStorage).some(k=>k.includes('f4c-v112:plan:'))")
            a.locator('#review-cancel').click()
            a = open_plan(page)
            propose(a)
            assert a.evaluate('requests') == [['dessert', True, 'BEFORE']]
        adopt(a)
        prefix = 'f5-v119:partial:' if during else 'f4c-v112:plan:'
        plan = page.evaluate("s=>JSON.parse(localStorage[Object.keys(localStorage).find(k=>k.includes(s))])", prefix)
        expected = 'salad' if during else 'dessert'
        assert json.loads(plan['planningBasis'])[0]['food'] == expected
        assert plan['conditionRevision'] == json.loads(pair(page)[1])['confirmed']['revision']
        a.locator('#event-details').evaluate('e=>e.open=true')
        a.locator('#event-camp').click()
        a.locator('#event-save').click()
        a.wait_for_function("k=>!JSON.parse(localStorage[k]).eventInfo.camp", arg=key('plan'))
        a.locator('#manual-sleep').click()
        a.wait_for_function("k=>!JSON.parse(localStorage[k]).autoSleep", arg=key('plan'))
        _, ledger, settings = pair(page)
        assert json.loads(ledger)['confirmed']['fields']['food'] == json.loads(settings)['eventInfo']['food'] == expected
        assert json.loads(ledger)['confirmed']['fields']['camp'] is False
        print('D03 real proposal, review, adoption, camp and manual mode PASS', prefix)
    ctx.close()


def new_week(browser, official, adopted=False):
    ctx, page, f = launch(browser, '2026-11-16T00:10' if adopted else NEXT+'T07:31')
    if adopted:
        propose(f)
        adopt(f)
        page.clock.set_fixed_time(clock(NEXT+'T03:59:59'))
        f.locator('#event-details').evaluate('e=>e.open=true')
        choose(f, 'food', 'dessert')
        assert f.locator('#event-save').is_enabled()
        page.clock.set_fixed_time(clock(NEXT+'T04:00'))
        f.evaluate("dispatchEvent(new Event('pageshow'))")
    else:
        choose(f, 'food', 'dessert')
    old = pair(page)
    assert f.locator('#event-save').is_disabled()
    f.locator('#event-save').dispatch_event('click')
    f.evaluate("()=>PokeF4CRealStoreV112.boxLock(()=>true)")
    assert pair(page) == old
    if official:
        source = 'pokesleep-tool:dream shard week 3:'+NEXT
        f.wait_for_function("id=>[...document.querySelector('#event-source-select').options].some(o=>o.value===id)", arg=source)
        choose(f, 'source-select', source)
    else:
        source = 'manual:'+NEXT
        choose(f, 'start', NEXT)
    assert f.locator('#event-save').is_enabled()
    assert f.locator('#event-field').input_value() == f.locator('#event-food').input_value() == ''
    choose(f, 'field', 'トープ洞窟')
    choose(f, 'food', 'salad')
    choose(f, 'field', FIELD)
    choose(f, 'food', 'curry')
    f.locator('#event-save').click()
    page.wait_for_function("([k,id])=>JSON.parse(localStorage[k]).id===id", arg=[POINTER, source])
    assert pair(page)[1:] == old[1:]
    cond = page.evaluate("""()=>JSON.parse(localStorage[Object.keys(localStorage).find(
        k=>k.includes(':2026-11-23:')&&k.endsWith(':conditions'))]).confirmed""")
    assert cond['status'] == 'CONFIRMED' and cond['fields']['field'] == FIELD and cond['fields']['food'] == 'curry'
    if adopted and not official:
        page.clock.set_fixed_time(clock(NEXT+'T07:35'))
        f.locator('#auto-sleep').click()
        expect(f.locator('#auto-sleep')).to_have_attribute('aria-pressed','true')
        page.locator('#tab-prep').click()
        prep = page.frame_locator('#view-prep')
        prep.locator('#btn-inventory').click()
        prep.locator('#inventory-panel [data-key=apple]').fill('30')
        prep.locator('#save-inventory').click()
        page.wait_for_function("Object.keys(localStorage).some(k=>k.includes(':2026-11-23:')&&k.endsWith(':timeline'))")
        page.locator('#tab-plan').click()
        f = page.locator('#view-plan').element_handle().content_frame()
        propose(f)
        assert f.evaluate('requests') == [['curry',True,'DURING']]
        assert page.evaluate("Object.keys(localStorage).some(k=>k.includes('f4c-v112:plan:2026-11-16'))")
    print('D02/D04 ended protection and same-value registration PASS', source, adopted)
    ctx.close()


def week_controls(browser):
    ctx, page, f = launch(browser, '2026-11-22T23:50')
    for field, food in [(FIELD, 'curry'), (FIELD, 'salad'), ('トープ洞窟', 'curry'),
                        ('トープ洞窟', 'salad'), ('', 'curry'), (FIELD, ''), ('', '')]:
        choose(f, 'start', NEXT)
        assert not f.locator('#event-field').input_value() and not f.locator('#event-food').input_value()
        choose(f, 'start', '2026-11-16')
        assert f.locator('#event-field').input_value() == FIELD and f.locator('#event-food').input_value() == 'curry'
        choose(f, 'start', NEXT)
        if field:
            choose(f, 'field', field)
        if food:
            choose(f, 'food', food)
        f.locator('#event-save').click()
        page.wait_for_function("k=>JSON.parse(localStorage[k]).weekStart==='2026-11-23'", arg=POINTER)
        info = page.evaluate("""()=>JSON.parse(localStorage[Object.keys(localStorage).find(
            k=>k.includes(':2026-11-23:')&&k.endsWith(':conditions'))]).confirmed""")
        assert (info['fields']['field'], info['fields']['food']) == (field, food)
        assert info['status'] == ('CONFIRMED' if field and food else 'MISSING')
        page.goto(ROOT+'app/e7-select.css')
        page.evaluate("d=>{localStorage.clear();Object.assign(localStorage,d)}", seed)
        f = open_plan(page)
    ctx.close()
    print('D04 field/food independence and reversal PASS')


def switched_owner(browser, same_week):
    ctx, page, a = launch(browser, '2026-11-16T00:10')
    other = ctx.new_page()
    b = open_plan(other)
    a.locator('#event-camp').click()
    page.locator('#tab-box').click()
    if same_week:
        source = 'pokesleep-tool:bountiful banquet week vol1:2026-11-16'
        b.wait_for_function("id=>[...document.querySelector('#event-source-select').options].some(o=>o.value===id)", arg=source)
        choose(b, 'source-select', source)
    else:
        source = 'manual:'+NEXT
        choose(b, 'start', NEXT)
    choose(b, 'field', FIELD)
    choose(b, 'food', 'salad')
    b.locator('#event-save').click()
    page.wait_for_function("([k,id])=>JSON.parse(localStorage[k]).id===id", arg=[POINTER, source])
    current = pair(page)
    page.locator('#tab-plan').click()
    assert a.locator('#event-camp').get_attribute('aria-checked') == 'false'
    a.locator('#event-save').click()
    a.evaluate("()=>PokeF4CRealStoreV112.boxLock(()=>true)")
    assert current == pair(page)
    ctx.close()
    print('D03 inactive dirty editor survives selection change PASS', source)


def two_weeks():
    state = seed.copy()
    for k in [key('conditions'), key('plan')]:
        state[k.replace(WEEK, NEXT)] = state[k].replace(WEEK, NEXT)
    return state


def hold(holder):
    holder.evaluate("""name=>{
      void navigator.locks.request(name,()=>new Promise(resolve=>window.release=resolve));
    }""", LOCK)
    holder.wait_for_function('!!window.release')


def queued(holder, count=1):
    holder.wait_for_function("""async ([name,n])=>
        (await navigator.locks.query()).pending.filter(l=>l.name===name).length>=n""", arg=[LOCK, count])


def release(holder):
    holder.evaluate("""name=>{
      window.release();delete window.release;
      return navigator.locks.request(name,()=>true);
    }""", LOCK)


def food_state(f):
    return [f.locator('#event-food').input_value(),
            f.locator('[aria-controls="event-food-listbox"]').inner_text()]


def select_source(f, source):
    f.wait_for_function("id=>[...document.querySelector('#event-source-select').options].some(o=>o.value===id)", arg=source)
    choose(f, 'source-select', source)


def unregistered(browser):
    state = {k: v for k, v in seed.items() if k not in [POINTER, key('conditions'), key('plan')]}
    return launch(browser, '2026-11-14T12:03', state)


def pending_edits(browser):
    ctx, page, f = launch(browser, '2026-11-15T15:00', two_weeks())
    holder = ctx.new_page()
    holder.goto(ROOT + 'app/e7-select.css')
    save, camp = f.locator('#event-save'), f.locator('#event-camp')
    calendar = f.locator('[data-event-id="manual:2026-11-23"]')
    toast = f.locator('#e7-feedback-toast')
    original = pair(page)

    # Hold the real lock in another page, then queue the application behind it.
    def pending(button, confirm=False):
        hold(holder)
        button.click()
        if confirm:
            f.locator('#e7-feedback-ok').click()
        queued(holder)

    def stopped(action, start=WEEK):
        release(holder)
        assert pair(page) == original
        expect(toast).to_contain_text(action + 'を中止')
        assert f.locator('#event-start').input_value() == start

    choose(f, 'food', 'salad')
    pending(save)
    choose(f, 'start', '2026-11-30')
    stopped('保存', '2026-11-30')
    choose(f, 'start', WEEK)
    assert food_state(f) == ['salad', 'サラダ']
    pending(save)
    camp.click()
    stopped('保存')
    assert food_state(f) == ['salad', 'サラダ'] and camp.get_attribute('aria-checked') == 'false'
    camp.click()
    pending(save)
    choose(f, 'food', 'curry')
    stopped('保存')
    assert food_state(f) == ['curry', 'カレー']

    pending(calendar)
    camp.click()
    stopped('イベントの切り替え')
    assert camp.get_attribute('aria-checked') == 'false'
    calendar.click()
    f.locator('#e7-feedback-cancel').click()
    assert pair(page) == original and camp.get_attribute('aria-checked') == 'false'
    pending(calendar, confirm=True)
    choose(f, 'food', 'dessert')
    stopped('イベントの切り替え')
    assert food_state(f) == ['dessert', 'デザート']

    # Date-based recall uses the same confirmation and lock as the calendar.
    hold(holder)
    choose(f, 'start', NEXT)
    f.locator('#e7-feedback-ok').click()
    queued(holder)
    choose(f, 'field', 'ワカクサ本島')
    stopped('イベントの切り替え')
    pending(save)
    f.locator('#e6-berry-main').evaluate("""e=>{
      e.value='みず';e.dispatchEvent(new Event('change',{bubbles:true}));
    }""")
    stopped('保存')
    assert f.locator('#e6-berry-main').input_value() == 'みず'
    choose(f, 'field', FIELD)
    pending(save)
    select_source(f, BANQUET)
    stopped('保存')
    assert food_state(f) == ['all', 'すべて']
    select_source(f, '')
    f.locator('#e7-feedback-cancel').click()
    assert f.locator('#event-source-select').input_value() == BANQUET

    # A subsequent explicit save supersedes the earlier recall.
    hold(holder)
    select_source(f, '')
    f.locator('#e7-feedback-ok').click()
    queued(holder)
    save.click()
    queued(holder, 2)
    release(holder)
    page.wait_for_function('([k,id])=>JSON.parse(localStorage[k]).id===id', arg=[POINTER, BANQUET])
    assert pair(page)[1] == original[1]
    assert food_state(f) == ['all', 'すべて']
    banquet = page.evaluate('k=>JSON.parse(localStorage[k])', key('conditions', BANQUET))
    assert banquet['confirmed']['fields']['food'] == 'all'
    ctx.close()

    ctx, page, f = launch(browser, '2026-11-15T15:00', two_weeks())
    holder = ctx.new_page()
    holder.goto(ROOT + 'app/e7-select.css')
    save = f.locator('#event-save')
    choose(f, 'food', 'salad')
    # Fail the second write once. Retry with the same form after rollback.
    before = pair(page)
    f.evaluate("""k=>{
        const put=Storage.prototype.setItem;
        Storage.prototype.setItem=function(name,value){
            if(name===k){
                Storage.prototype.setItem=put;
                window.quotaHit=true;
                throw new DOMException('test quota','QuotaExceededError');
            }
            return put.apply(this,arguments);
        };
    }""", key('conditions'))
    save.click()
    f.evaluate('()=>PokeF4CRealStoreV112.boxLock(()=>true)')
    assert f.evaluate('window.quotaHit') and pair(page) == before
    assert food_state(f) == ['salad', 'サラダ']
    pending(save)
    f.locator('#event-camp').click()
    save.click()
    queued(holder, 2)
    f.evaluate("dispatchEvent(new Event('pageshow'))")
    release(holder)
    wait_saved(page, 'salad')
    assert not json.loads(pair(page)[1])['confirmed']['fields']['camp']
    pending(f.locator('[data-event-id="manual:2026-11-23"]'))
    release(holder)
    page.wait_for_function('([k,d])=>JSON.parse(localStorage[k]).weekStart===d', arg=[POINTER, NEXT])
    expect(page.frame_locator('#view-plan').locator('#event-start')).to_have_value(NEXT)
    ctx.close()
    print('R1-01 locked save, recall, discard, retained edits and retries PASS')


def manual_food(browser):
    ctx, page, f = unregistered(browser)
    all_food = ['all', 'すべて']
    empty = ['', '未確定']
    select_source(f, BANQUET)  # No start date yet.
    assert food_state(f) == all_food
    select_source(f, '')
    assert food_state(f) == empty
    choose(f, 'field', FIELD)
    for choice in [['salad', 'サラダ'], ['dessert', 'デザート'], all_food, empty]:
        choose(f, 'food', choice[0])
        select_source(f, BANQUET)
        assert food_state(f) == all_food
        select_source(f, '')
        assert food_state(f) == choice
    assert pair(page) == [None, None, None]
    f.locator('#event-save').click()
    page.wait_for_function('k=>!!localStorage[k]', arg=POINTER)
    missing = json.loads(pair(page)[1])['confirmed']
    assert missing['status'] == 'MISSING' and missing['fields']['food'] == ''
    expect(f.locator('#e3-next')).to_have_attribute('data-action', 'SET_EVENT')
    ctx.close()

    ctx, page, f = unregistered(browser)
    choose(f, 'start', NEXT)
    choose(f, 'food', 'dessert')
    choose(f, 'start', WEEK)
    assert food_state(f) == empty
    choose(f, 'start', NEXT)
    assert food_state(f) == ['dessert', 'デザート']
    select_source(f, BANQUET)  # A different week must not acquire dessert.
    assert food_state(f) == all_food
    select_source(f, '')
    assert food_state(f) == empty
    choose(f, 'food', 'salad')
    select_source(f, BANQUET)
    choose(f, 'start', NEXT)
    select_source(f, '')
    assert food_state(f) == empty
    choose(f, 'food', 'curry')
    select_source(f, 'pokesleep-tool:dream shard week 3:' + NEXT)
    assert food_state(f) == ['curry', 'カレー']
    select_source(f, '')
    assert food_state(f) == ['curry', 'カレー']
    ctx.close()

    ctx, page, f = unregistered(browser)
    choose(f, 'start', WEEK)
    choose(f, 'field', FIELD)
    # Exercise the actual visible dropdowns on the complete adoption path.
    def pick(name, value):
        i = f.locator('#event-' + name).evaluate('(e,v)=>[...e.options].findIndex(o=>o.value===v)', value)
        assert i >= 0
        f.locator('[aria-controls="event-' + name + '-listbox"]').click()
        f.locator('#event-' + name + '-option-' + str(i)).click()

    f.locator('#event-source-select option[value="' + BANQUET + '"]').wait_for(state='attached')
    pick('food', 'curry')
    pick('source-select', BANQUET)
    assert food_state(f) == all_food
    pick('source-select', '')
    assert food_state(f) == ['curry', 'カレー']
    f.locator('#event-save').click()
    page.wait_for_function('k=>!!localStorage[k]', arg=POINTER)
    assert json.loads(pair(page)[1])['confirmed']['fields']['food'] == 'curry'
    assert json.loads(pair(page)[2])['eventInfo']['food'] == 'curry'
    f.locator('#auto-sleep').click()
    expect(f.locator('#auto-sleep')).to_have_attribute('aria-pressed', 'true')
    propose(f)
    assert f.evaluate('requests') == [['curry', True, 'BEFORE']]
    meals = f.locator('#review-slots .meal').all_inner_texts()
    curry = f.evaluate("PokeRecipes.filter(r=>r.type==='curry').map(r=>r.name)")
    assert len(meals) == 3 and all(m in curry for m in meals), meals
    adopt(f)
    saved = page.evaluate("""()=>JSON.parse(localStorage[Object.keys(localStorage).find(
        k=>k.includes('f4c-v112:plan:'))])""")
    assert json.loads(saved['planningBasis'])[0]['food'] == 'curry'
    expect(f.locator('#slots .meal')).to_have_text(meals)

    # A registered owner wins over a temporary value, including after cancellation.
    f.locator('#event-details').evaluate('e=>e.open=true')
    choose(f, 'food', 'salad')
    choose(f, 'start', NEXT)
    choose(f, 'start', WEEK)
    assert food_state(f) == ['salad', 'サラダ']
    select_source(f, BANQUET)
    select_source(f, '')
    f.locator('#e7-feedback-cancel').click()
    assert food_state(f) == all_food
    select_source(f, '')
    f.locator('#e7-feedback-ok').click()
    expect(page.frame_locator('#view-plan').locator('#event-food')).to_have_value('curry')
    expect(page.frame_locator('#view-plan').locator('[aria-controls="event-food-listbox"]')).to_have_text('カレー')
    assert json.loads(pair(page)[1])['confirmed']['fields']['food'] == 'curry'
    assert saved == page.evaluate("""()=>JSON.parse(localStorage[Object.keys(localStorage).find(
        k=>k.includes('f4c-v112:plan:'))])""")
    ctx.close()
    print('R1-02 visible and native categories, manual return, real Worker and adoption PASS')


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    pending_edits(browser)
    manual_food(browser)
    week_controls(browser)
    for same in [True, False]:
        switched_owner(browser, same)
    two_tabs(browser, False, True)
    for during in [True, False]:
        two_tabs(browser, during)
    for official in [False, True]:
        for adopted in [False, True]:
            new_week(browser, official, adopted)
    browser.close()
server.shutdown()
print('6-D event browser PASS')
