"""UI01-I01..03. Isolated Chromium contexts, real solver and real lock/journal format."""
import json
import sys
from preview_browser_ui01 import (BEFORE, DURING, ORIGIN, STOCK, BUSY, REVIEW,
                                  fixture, open_plan, server, sync_playwright, expect, isolated, unchanged)

PREFIX = 'pokesleep-strategy-f4c-v112:'
LEDGER = PREFIX+'box-ledger'
UNDO = PREFIX+'undo-pending'
BOX_PENDING = PREFIX+'box-sync-pending'
NEXT = '#e3-next[data-action^="F"]:enabled'

# Keep a real response for deterministic event ordering, even after terminate().
HOLD = """()=>{
 window.Worker=class extends Worker{
  set onmessage(fn){
   super.onmessage=e=>{
    window.answer=e.data;
    window.deliver=()=>fn(e);
   };
  }
  terminate(){window.stopped=true;super.terminate()}
 };
}"""

def hold(v):
    v.evaluate(HOLD)
    v.locator(NEXT).click()
    v.wait_for_function('!!window.deliver')
    assert v.evaluate('answer.result.status')=='PROVISIONAL'

def read(page):
    return page.evaluate('({...localStorage})')

def lock(other):
    other.evaluate('k=>{navigator.locks.request(k,()=>new Promise(r=>window.release=r))}',LEDGER)
    other.wait_for_function('!!window.release')

def adopt(v):
    v.locator('#review-adopt').click()
    expect(v.locator(REVIEW)).to_have_count(0)
    expect(v.locator('#week-plan-body')).to_be_visible()

def adopted(page,now):
    v=open_plan(page,fixture(9,now),now,True)
    v.locator(NEXT).click()
    adopt(v)
    # Serialize the original U3 settings before comparing across reloads.
    page.reload()
    page.locator('#week-plan-body').wait_for()
    data=read(page)
    stock=json.loads(data[STOCK])
    stock['currentInventory'].update(revision='testAgain')
    stock['currentInventory']['values']['とくせんリンゴ']=51
    data[STOCK]=json.dumps(stock)
    # Include unrelated ownership, actual skills and a real stable-ID night
    # in the byte-for-byte recovery comparison.
    data[STOCK.replace('2026-11-16','2026-11-23')]=' { "other": true } '
    ids=[row['id'] for row in json.loads(data[LEDGER])['ledger']['entries']]
    data[PREFIX+'sleep-template-global-v126']=json.dumps(dict(
        version=1,kind='GLOBAL_MANUAL_SLEEP_V126',revision='night',teams=[ids[:5]]*7))
    data[PREFIX+'actual-skills:2026-11-16:manual%3A2026-11-16']=json.dumps(dict(
        version=3,weekStart='2026-11-16',eventId='manual:2026-11-16',origins={}))
    return data

def journal(v,mid_write):
    # Capture a legitimate pre-write transaction using a private storage copy.
    return v.evaluate("""async ([stock,midWrite])=>{
      const S=PokeF4CRealStoreV112,mem=new Map(Object.entries(localStorage));
      const key=[...mem.keys()].find(k=>k.startsWith(S.PREFIX+'undo:'));
      const {weekStart,eventId,revision,stock:after,conditions}=JSON.parse(mem.get(key));
      const writes=[[stock,mem.get(stock),after]];
      if(midWrite){
       const cond=[...mem.keys()].find(k=>k.endsWith(':conditions'));
       writes.push([cond,mem.get(cond),conditions]);
      }
      let marker;
      await S.commitUndo({getItem:k=>mem.get(k)??null,removeItem:k=>mem.delete(k),
        setItem:(k,value)=>{mem.set(k,value);if(k===S.UNDO_PENDING)marker=value}},
        {weekStart,eventId,revision},writes);
      return [marker,after,conditions];
    }""",[STOCK,mid_write])

def interrupted(browser,data,now,standalone,stage):
    ctx=isolated(browser)
    page=ctx.new_page()
    other=ctx.new_page()
    other.goto(ORIGIN+'/e7-manifest-v50.webmanifest')
    mid_write=stage=='prefix'
    cond=next(k for k in data if k.endswith(':conditions'))
    if mid_write:
        data={**data,cond:data[cond]+' '}
    v=open_plan(page,data,now,standalone)
    before=read(other)
    raw,after,conditions=journal(v,mid_write)
    lock(other)
    hold(v)
    if stage!='response':
        v.evaluate('deliver()')
        v.locator(REVIEW).wait_for()
    if stage=='lock':
        v.locator('#review-adopt').click()
        other.wait_for_function('async k=>(await navigator.locks.query()).pending.some(x=>x.name===k)',arg=LEDGER)
    if mid_write:
        # The process stopped after the first of two writes. Only recovery
        # may now restore the second value (the original condition bytes).
        other.evaluate('([k,v])=>localStorage.setItem(k,v)',[STOCK,after])
        before[STOCK]=after
    other.evaluate('([k,value])=>localStorage.setItem(k,value)',[UNDO,raw])
    v.wait_for_function("document.querySelector('main').inert")
    expect(page.locator(BUSY)).to_have_count(0)
    assert v.evaluate('stopped')
    v.evaluate("""()=>{deliver();document.querySelector('#review-adopt')
        .dispatchEvent(new MouseEvent('click',{bubbles:true}))}""")
    assert not v.locator(REVIEW).count() and v.locator('#review-adopt').is_disabled()
    unchanged(other,{**before,UNDO:raw})
    with v.expect_navigation(wait_until='domcontentloaded'):
        other.evaluate('release()')
    if mid_write:
        before[cond]=conditions
        v.locator('#week-plan-body').wait_for()
        unchanged(other,before)
        assert not v.locator(REVIEW).count()
        print('written prefix recovered, previous adoption preserved')
        ctx.close()
        return
    v.locator(NEXT).wait_for()
    unchanged(other,before)
    assert not v.locator(REVIEW).count()
    v.locator(NEXT).click()
    adopt(v)
    key=next(k for k in before if ('f4c-v112:plan:' if now==BEFORE else 'f5-v119:partial:') in k)
    assert json.loads(read(other)[key])['inventoryRevision']=='testAgain'
    print('recovered and re-adopted',now,standalone,stage)
    ctx.close()

def markers(browser):
    def checkpoint(stage):
        print('markers', journal, stage, file=sys.stderr, flush=True)

    journal='BOX before dispatch'
    checkpoint('start')
    ctx=isolated(browser)
    page=ctx.new_page()
    other=ctx.new_page()
    other.goto(ORIGIN+'/e7-manifest-v50.webmanifest')
    v=open_plan(page,fixture(9,BEFORE),BEFORE,True)
    before=read(other)
    # Capture both interruption points from a real sync on a storage copy.
    marker=v.evaluate("""async()=>{
      const s=PokeF4CRealStoreV112,box='pokesleep-strategy-e7-box-v1';
      const original=new Map(Object.entries(localStorage)),mem=new Map(original);
      const db={get length(){return mem.size},key:i=>[...mem.keys()][i],getItem:k=>mem.get(k)??null,
        removeItem:k=>mem.delete(k),setItem(k,value){
          mem.set(k,value);
          if(k===s.BOX_PENDING)pre=new Map(mem);
          if(k===box)post=new Map(mem);
        }};
      let pre,post;
      const next=JSON.parse(mem.get(box));
      next.items.reverse();
      const deps={crypto,identity:PokeF4CStableBoxIDs};
      await s.replaceBox(db,mem.get(box),next,next.items.map((_,i)=>next.items.length-1-i),deps,()=>true);
      const final=new Map(mem),marker=pre.get(s.BOX_PENDING),parsed=JSON.parse(marker);
      const load=state=>{mem.clear();for(const [k,v] of state)mem.set(k,v)};
      const equal=state=>mem.size===state.size&&[...state].every(([k,v])=>mem.get(k)===v);
      if(parsed.ledger.version!==2||parsed.revision!==parsed.ledger.syncRevision||
         JSON.parse(post.get(box)).syncRevision!==parsed.revision)throw Error('invalid fixture');
      load(post);
      s.recoverBox(db,deps.identity);
      if(!equal(final)||!equal(new Map([...original].map(([k,v])=>
        [k,k===box||k===s.LEDGER?final.get(k):v]))))throw Error('post-commit recovery');
      const refs=await s.verifyExistingIdentities(db,next.items,deps);
      if(refs.status!=='IDENTITIES_READY')throw Error('identity lost');
      for(const bad of [{...parsed,revision:'wrong'},
          {...parsed,ledger:{...parsed.ledger,check:'invalid'}}]){
        load(post);
        mem.set(s.BOX_PENDING,JSON.stringify(bad));
        const before=new Map(mem);
        let rejected=false;
        try{s.recoverBox(db,deps.identity)}catch(error){rejected=error.message==='INVALID_PENDING_BOX_SYNC'}
        if(!rejected||!equal(before))throw Error('damaged journal accepted');
      }
      return marker;
    }""")
    lock(other)
    checkpoint('journal verified and locked')
    # Same-document marker before the first animation frame, without a storage event.
    v.evaluate("""([k,value])=>{
      document.querySelector('#e3-next').click();
      localStorage.setItem(k,value);
    }""",[BOX_PENDING,marker])
    page.locator(BUSY).wait_for(state='detached')
    assert v.evaluate('calls===0') and read(other)=={**before,BOX_PENDING:marker}
    checkpoint('dispatch blocked, storage verified')
    other.evaluate('release()')
    v.locator(NEXT).wait_for()
    assert read(other)==before
    checkpoint('recovery verified')
    for key in [BOX_PENDING,UNDO]:
        journal='BOX transient' if key==BOX_PENDING else 'UNDO transient'
        checkpoint('start')
        v=open_plan(page,fixture(9,DURING),DURING,True)
        before=read(other)
        other.evaluate('delete window.release')
        lock(other)
        hold(v)
        checkpoint('response held under lock')
        other.evaluate('k=>{localStorage.setItem(k,"{}");localStorage.removeItem(k)}',key)
        page.locator(BUSY).wait_for(state='detached')
        checkpoint('busy detached')
        v.evaluate('deliver()')
        checkpoint('late response delivered')
        if v.locator('main').evaluate('m=>m.inert'):
            with v.expect_navigation(wait_until='domcontentloaded'):
                other.evaluate('release()')
        else:
            other.evaluate('release()')
        checkpoint('lock released')
        v.locator(NEXT).wait_for()
        checkpoint('next ready')
        assert not v.locator(REVIEW).count() and read(other)==before
        checkpoint('storage and review verified')
    print('BOX recovery before dispatch and transient journals PASS')
    ctx.close()

def history_case(browser,data,now):
    ctx=isolated(browser,viewport={'width':320,'height':740})
    page=ctx.new_page()
    v=open_plan(page,data,now)
    page.locator('#tab-box').click()
    page.locator('#tab-plan').click()
    page.locator('#tab-prep').click()
    page.go_back()
    before=read(page)
    hold(v)
    for move,target in [(page.go_forward,'prep'),(page.go_back,'plan'),(page.go_back,'box')]:
        move()
        page.wait_for_function('t=>document.documentElement.dataset.activeTab===t',arg=target)
        assert page.evaluate("""t=>new URL(location).searchParams.get('tab')===t&&
          history.state.e7Tab===t&&document.activeElement.id==='tab-'+t&&
          document.querySelector('[aria-current=page]').id==='tab-'+t&&
          !document.querySelector('#view-'+t).hidden""",target)
        assert not page.locator(BUSY).count() and not v.locator(REVIEW).count()
    v.evaluate('deliver()')
    page.locator('#tab-plan').click()
    v.locator(NEXT).wait_for()
    assert v.evaluate('stopped') and not v.locator(REVIEW).count() and read(page)==before
    print('history and stale response',now)
    ctx.close()

def invalid(browser):
    ctx=isolated(browser)
    p=ctx.new_page()
    v=open_plan(p,fixture(9,DURING),DURING,True)
    before=read(p)
    hold(v)
    assert v.evaluate('answer.result.anchorIndex')==10
    # Reuse one real response for each isolated corruption.
    v.evaluate("""()=>{
      const original=structuredClone(answer);
      window.Worker=class {
       terminate(){}
       postMessage({id}){
        window.answer=structuredClone(original);
        answer.id=id;
        window.deliver=()=>this.onmessage({data:answer});
       }
      };
    }""")
    for change in ['r.anchorIndex=28','s.team=["p00000"]','s.team=[]',
                   's.team[0]="p0"+s.team[0].slice(1)','s.team[0]=s.team[1]']:
        v.evaluate('()=>{const r=answer.result,s=r.slots[12];'+change+';deliver()}')
        p.locator(BUSY).wait_for(state='detached')
        assert not v.locator(REVIEW).count() and read(p)==before
        expect(v.locator('#e3-warning')).to_contain_text('作戦を計算できません')
        v.evaluate('window.deliver=null')
        v.locator(NEXT).click()
        v.wait_for_function('!!window.deliver')
    v.evaluate('deliver()')
    v.locator(REVIEW).wait_for()
    assert read(p)==before
    print('five invalid replies rejected, legal empty prefix accepted')
    ctx.close()

if __name__=='__main__':
    try:
        with sync_playwright() as pw:
            b=pw.chromium.launch()
            setup=isolated(b)
            page=setup.new_page()
            weekly=adopted(page,BEFORE)
            partial=adopted(page,DURING)
            setup.close()
            interrupted(b,weekly,BEFORE,True,'response')
            interrupted(b,weekly,BEFORE,False,'review')
            interrupted(b,partial,DURING,True,'lock')
            interrupted(b,weekly,BEFORE,True,'prefix')
            markers(b)
            history_case(b,fixture(9,BEFORE),BEFORE)
            history_case(b,partial,DURING)
            invalid(b)
            b.close()
    finally:
        server.shutdown()
