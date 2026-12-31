"""Synthetic Chromium proposal test. --large also runs cold workers against the original synchronous API."""
import json
import sys
from playwright.sync_api import sync_playwright, expect
from preview_browser_f4c_v112 import BASE, server, seed, individual, mons

ORIGIN = BASE.split('/app/')[0]
BOX = 'pokesleep-strategy-e7-box-v1'
STOCK = next(k for k in seed if k.endswith(':timeline'))
BEFORE = '2026-11-16T00:10'
DURING = '2026-11-18T12:10'
BUSY = '#proposal-busy[open]'
REVIEW = '#review-dialog[open]'

# Observe the actual worker's input and output without delaying either.
PROBE = """()=>{
 window.calls=0;
 window.Worker=class extends Worker {
  constructor(url){
   super(url);calls++;
   window.lastWorker=this;
   this.addEventListener('message',e=>{
    window.elapsed=performance.now()-start;
    // Freeze the actual Worker reply before the review UI appends reviewCodes.
    window.response=structuredClone(e.data.result);
    window.reviewResult=e.data.result;
    window.interval=e.data.interval;
   });
  }
  postMessage(input){
   window.input=input;
   window.start=performance.now();
   window.framesSeen=[];
   window.ticks=[];
   const dialog=parent.document.querySelector('#proposal-busy[open]');
   window.shown=!!dialog?.getBoundingClientRect().width;
   function sample(){
    if(!dialog.open)return;
    ticks.push(Date.now());
    framesSeen.push(parent.getComputedStyle(dialog.querySelector('i')).transform);
    requestAnimationFrame(sample);
   }
   sample();
   super.postMessage(input);
  }
 };
}"""
# The worker imports the individual engine lazily. Resolve its real dependencies
# for the independent synchronous call only after observing the reply.
COMPARE = """async()=>{
 if(input.options.individualWeek&&!window.PokeEnergyAnchor){
  for(const name of ['energy-state','week-comparison','energy-anchor']){
   await new Promise((ok,fail)=>{
    const s=document.createElement('script');
    s.onload=ok;s.onerror=fail;s.src='../f4/f4-'+name+'.js';document.head.append(s);
   });
  }
 }
 const {context:c,options:o,models,previous,identity}=input;
 const auto=PokeF4CAutoV112,base=PokeF4ChronologicalCore,policy=PokeF4CHealerPolicy;
 const deps={...models,weekClock:PokeF4BGameWeek,bridge:PokeF4BE7ReadOnly,
  roster:PokeF4F1RosterAdapter,legal:PokeF1LegalBuild,rates:PokeF1BaseRates,baseCore:base,
  healerSearch:PokeF4CHealerSearch,healerPolicy:policy,itemRank:PokeF4CItemAwareRank,
  skillValues:PokeF1SkillValues,cookingSkills:PokeF4CCookingSkillState,m1Lite:PokeM1LiteEnergyV128,
  diversity:PokeF4CStrategyDiversityV125,independentStrategySearch:true,extraFoodRerank:true,
  master:PokeMaster,recipes:PokeRecipes};
 const t=performance.now();
 const result=c.clock.phase==='BEFORE'?auto.propose(c,o,deps):
  PokeF5MidweekV119.reference(c,previous,identity,{...deps,...o,auto,base,policy,
    store:PokeF4CRealStoreV112,storage:localStorage,initial:!previous});
 const ref=o.individualWeek?PokeEnergyAnchor.finish(result,c,deps.master.ingredients):result;
 // Timing is sampled independently. Compare every deterministic field.
 const decision=x=>{
  const copy=structuredClone(x);
  if(copy.individualWeek?.timing){
   for(const k of ['replayMs','evaluationMs','additionalMs']){
    const n=copy.individualWeek.timing[k];
    if(!Number.isFinite(n)||n<0)throw Error(k);
    delete copy.individualWeek.timing[k];
   }
  }
  return JSON.stringify(copy);
 };
 const sync=Math.round(performance.now()-t);
 const tail='p'+(c.privateBoxRows.length-1);
 return {sync,worker:Math.round(elapsed),frames:framesSeen.length,angles:new Set(framesSeen).size,
  same:decision(ref)===decision(response)&&JSON.stringify(reviewResult.reviewCodes)===
   JSON.stringify(PokeF5MidweekV119.selectedOmissions(ref.slots,c.privateBoxRows,models.snapshot,deps.legal,deps.skillValues)),
  changed:Object.keys({...ref,...response}).filter(k=>decision({[k]:ref[k]})!==decision({[k]:response[k]})),
  pair:[ref.selectedPrimary,ref.selectedSecondary],
  tail:ref.slots.filter(s=>s.team.includes(tail)).length};
}"""

def fixture(count, now, healers=2):
    data = dict(seed)
    rows = [dict(individual(mons[i%4]),level=30,nickname=str(i)) for i in range(count-healers-1)]
    rows += [dict(individual(mons[4] if i%2==0 else mons[6]),nickname='H'+str(i)) for i in range(healers)]
    rows.append(dict(individual('ライチュウ'),level=60,nickname='tail'))
    data[BOX] = json.dumps(dict(version=1,items=rows))
    stock = json.loads(data[STOCK])
    if now != BEFORE:
        stock['currentInventory']['savedAt'] = now+':00+09:00'
    data[STOCK] = json.dumps(stock)
    return data

def isolated(browser,**options):
    # Live F2 refresh writes a timestamped catalog on load. Keep all storage
    # assertions exact by isolating external traffic, including on recovery reload.
    ctx=browser.new_context(timezone_id='Asia/Tokyo',**options)
    ctx.route('https://**/*',lambda route:route.abort())
    return ctx

def unchanged(page,expected):
    actual=page.evaluate('()=>({...localStorage})')
    assert actual==expected, sorted(k for k in actual.keys()|expected.keys()
                                    if actual.get(k)!=expected.get(k))

def open_plan(page, data, now, standalone=False):
    page.goto(ORIGIN+'/e7-manifest-v50.webmanifest')
    page.evaluate('d=>{localStorage.clear();Object.assign(localStorage,d)}',data)
    page.goto(BASE.replace(BEFORE,now) if standalone else ORIGIN+'/?tab=plan&previewNow='+now)
    view = page.main_frame if standalone else page.frame_locator('#view-plan').locator('body').element_handle().owner_frame()
    view.locator('#e3-next[data-action^="F"]:enabled').wait_for()
    view.evaluate(PROBE)
    return view

def proposal(page,view,action,adopt=False):
    before = view.evaluate('()=>({...localStorage})')
    button=view.locator('#e3-next[data-action="'+action+'"]:enabled')
    button.scroll_into_view_if_needed()
    bounds=button.bounding_box()
    button.click()
    busy = page.locator(BUSY)
    busy.wait_for()
    assert busy.inner_text().replace('\n','')=='作戦を計算中…計算が完了するまでお待ちください'
    assert busy.evaluate("""d=>{
      const r=d.getBoundingClientRect();
      return Math.abs(r.x*2+r.width-innerWidth)<2&&Math.abs(r.y*2+r.height-innerHeight)<2&&
       d.querySelector('span').getClientRects().length===1&&d.scrollWidth===d.clientWidth&&r.width<=innerWidth-30&&d.contains(document.activeElement);
    }""")
    page.keyboard.press('Escape')
    page.mouse.click(3,3)
    page.mouse.click(bounds['x']+5,bounds['y']+5)
    if view!=page.main_frame:
        tab=page.locator('#tab-box').bounding_box()
        page.mouse.click(tab['x']+15,tab['y']+15)
        page.locator('#tab-box').evaluate('b=>b.click()')
        page.locator('#tab-prep').evaluate('b=>b.click()')
        assert page.locator('#view-plan').is_visible()
    view.evaluate("()=>document.querySelector('#e3-next').click()")
    busy.wait_for(state='detached',timeout=120000)
    assert view.locator(REVIEW).is_visible(), view.evaluate('PokeF4CIntegratedUI.status()')
    assert view.evaluate('document.querySelector("#review-dialog").contains(document.activeElement)')
    assert view.evaluate('shown && calls===1 && new Set(framesSeen).size>=3')
    unchanged(view,before)
    metrics = view.evaluate(COMPARE)
    if '--trace' in sys.argv:
        inside=view.evaluate('''()=>{
          const angles=framesSeen.filter((_,i)=>ticks[i]>interval[0]&&ticks[i]<interval[1]);
          return [interval[1]-interval[0],angles.length,new Set(angles).size];
        }''')
        assert inside[2]>=3
        metrics['calculation_ms_frames_angles']=inside
    print(action,metrics,flush=True)
    assert metrics['same'] and metrics['tail']>0,metrics
    if adopt:
        view.locator('#review-adopt').click()
        expect(view.locator(REVIEW)).to_have_count(0,timeout=12000)
        expect(view.locator('#week-plan-body')).to_be_visible()
    return metrics

def compare(browser, count, healers):
    print(count,healers,flush=True)
    ctx=isolated(browser,viewport={'width':320,'height':740},
                            service_workers='block' if '--trace' in sys.argv else 'allow')
    if '--trace' in sys.argv:
        # Only bracket the worker handler, excluding script downloads and structured input cloning.
        def trace(route):
            response=route.fetch()
            route.fulfill(response=response,body=response.text()+"""
const handle=self.onmessage, send=self.postMessage.bind(self);
let started;
self.onmessage=e=>{started=Date.now();handle(e)};
self.postMessage=m=>send({...m,interval:[started,Date.now()]});
""")
        ctx.route('**/e7-proposal-worker.js',trace)
    page=ctx.new_page()
    page.on('pageerror',lambda e:print('pageerror',e))
    for now in [BEFORE,DURING]:
        data=fixture(count,now,healers)
        # Check the busy dialog and frozen tabs in the installed shell in both phases.
        # Standalone interruption remains covered by preview_browser_ui01_recovery.
        view=open_plan(page,data,now)
        stats=proposal(page,view,'F4C_PROPOSE',True)
        if healers==2:
            assert set(stats['pair'])=={'p'+str(count-3),'p'+str(count-2)}
        saved=view.evaluate('()=>({...localStorage})')
        stock=json.loads(saved[STOCK])
        stock['currentInventory'].update(revision='rev2')
        stock['currentInventory']['values']['とくせんリンゴ']-=1
        saved[STOCK]=json.dumps(stock)
        page.set_viewport_size({'width':350 if now==BEFORE else 393,'height':720})
        view=open_plan(page,saved,now)
        proposal(page,view,'F4C_REPROPOSE' if now==BEFORE else 'F5_REPROPOSE',True)
    ctx.close()

if __name__=='__main__':
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch()
            for size,h in ([(100,2),(360,2),(1000,2),(150,75)] if '--large' in sys.argv else [(9,2)]):
                compare(browser,size,h)
            browser.close()
    finally:
        server.shutdown()
