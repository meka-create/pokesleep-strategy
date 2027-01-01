"""M44: observe the real backup UI. Only upstream fetch is synthetic."""
from contextlib import contextmanager
from hashlib import sha256
import json
import sys
import time

CATALOG = 'pokesleep-strategy-f2-upstream-catalog-v1'
PLAYER = 'pokesleep-strategy-e7-player-v1'

# Install before navigation. Never race a real upstream response with restore.
# One separate page can release the automatic U3 refresh during confirmation.
INIT = r"""controlled => {
  if (!location.href.startsWith('http://127.0.0.1:')) return;
  const fetch0 = window.fetch;
  window.fetch = async function(url, options) {
    if (!String(url).includes('nitoyon/pokesleep-tool/'))
      return fetch0.call(this,url,options);
    if (!controlled || sessionStorage.catalogDone) throw Error('isolated');
    const meta = String(url).includes('commits/main');
    if (meta) await new Promise((resolve,reject)=>{
      top.releaseCatalog=resolve;
      options.signal.addEventListener('abort',()=>reject(Error('catalog deadline')));
    });
    if (options.signal.aborted) throw Error('catalog deadline');
    const data = meta ? {sha:'a'.repeat(40)} : String(url).endsWith('event.json') ?
      {bonus:[{name:'sample',start:'2026-11-16T04:00:00',end:'2026-11-23T04:00:00',
        target:{},effects:{}}],drowsy:[]} : {events:{sample:'合成'}};
    return new Response(JSON.stringify(data));
  };
  if (top!==window) return;
  const el = id=>document.getElementById('e7-'+id);
  const state = window.restoreTrace = {doc:crypto.randomUUID(),opens:[],statuses:[],locks:[]};
  function note(event,detail) {
    console.debug('restore:'+JSON.stringify({time:performance.timeOrigin+performance.now(),
      event,detail,doc:state.doc,raw:{...localStorage},tab:document.documentElement?.dataset.activeTab,
      settings:el('settings-dialog')?.open,open:el('feedback-dialog')?.open,
      title:el('feedback-title')?.textContent,status:el('backup-status')?.textContent}));
  }
  window.restoreNote=note;
  document.addEventListener('DOMContentLoaded',()=>{
    new MutationObserver(rows=>{
      for(const r of rows) {
        if(r.target.id==='e7-backup-status') {
          state.statuses.push(r.target.textContent); note('status');
        }
        if(r.target.id==='e7-feedback-dialog' && r.attributeName==='open') {
          if(r.oldValue===null) state.opens.push(el('feedback-title').textContent);
          note('dialog');
        }
      }
    }).observe(document.body,{subtree:true,childList:true,attributes:true,
      attributeOldValue:true,attributeFilter:['open']});
  });
  document.addEventListener('click',e=>{
    if(['e7-settings-restore','e7-feedback-ok','e7-feedback-cancel'].includes(e.target.id))
      note('click',e.target.id);
  },true);
  const request=navigator.locks.request.bind(navigator.locks);
  navigator.locks.request=(name,...args)=>{
    if(!el('settings-dialog')?.open) return request(name,...args);
    const cb=args.pop();
    note('request',name);
    return request(name,...args,lock=>{
      state.locks.push(name);note('acquired',name);
      try {return cb(lock)}
      catch(e){note('exception',e.message);throw e}
      finally {note('lock callback exit',name)}
    });
  };
  for(const op of ['setItem','removeItem']){
    const fn=Storage.prototype[op];
    Storage.prototype[op]=function(k,...args){
      if(this!==localStorage||!el('settings-dialog')?.open)return fn.call(this,k,...args);
      note('before '+op,k);
      try{return fn.call(this,k,...args)}finally{note('after '+op,k)}
    };
  }
}"""


def hashes(raw):
    return {k:sha256(v.encode()).hexdigest() for k,v in raw.items()}


def exact(actual, expected):
    if actual != expected:
        keys = sorted(k for k in actual.keys() | expected.keys() if actual.get(k)!=expected.get(k))
        raise AssertionError(('storage difference',keys,hashes(actual),hashes(expected)))


def require_success(result):
    assert result == 'complete', ('restore did not complete',result)


class Restore:
    def __init__(self, page, errors, controlled=False):
        self.page, self.errors = page, errors
        self.events = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', self.capture)
        page.on('framenavigated', lambda f: self.events.append([time.time(),'navigation',f.url]))
        page.add_init_script('('+INIT+')('+json.dumps(controlled)+')')

    def capture(self, message):
        if message.type=='debug' and message.text.startswith('restore:'):
            row = json.loads(message.text[8:])
            row['keys'] = hashes(row.pop('raw'))
            self.events.append(row)

    def storage(self):
        return self.page.evaluate('()=>({...localStorage})')

    @contextmanager
    def diagnostics(self):
        try:
            yield
        except Exception as primary:
            try:
                print('restore history',json.dumps(self.events,ensure_ascii=False),self.errors,file=sys.stderr)
                print('last keys',hashes(self.storage()),file=sys.stderr)
            except Exception as secondary:
                # Attach to the primary exception even when stderr is unavailable.
                primary.add_note('secondary diagnostic error: '+repr(secondary))
            raise

    def begin(self, label):
        p = self.page
        self.label = label
        self.events.append([time.time(),label])
        self.doc = p.evaluate("""()=>{
          if(document.getElementById('e7-feedback-dialog')?.open) throw Error('stale dialog');
          restoreTrace.opens=[]; restoreTrace.statuses=[]; restoreTrace.locks=[];
          restoreNote('begin');return restoreTrace.doc;
        }""")
        p.click('#e7-settings-restore',timeout=15000)
        p.wait_for_selector('#e7-feedback-dialog[open]',timeout=15000)
        assert p.locator('#e7-feedback-title').inner_text()=='バックアップを復元'
        assert p.evaluate('restoreTrace.opens')==['バックアップを復元']

    def confirm(self, expected=None, abort=None, locked=False):
        # Look for a new mutation, never stale text from a previous attempt.
        p = self.page
        before = self.storage()
        p.evaluate("restoreTrace.statuses=[]")
        p.click('#e7-feedback-ok',timeout=15000)
        if locked:
            p.wait_for_function("""async()=> (await navigator.locks.query()).pending
              .some(x=>x.name===PokeF4CRealStoreV112.LEDGER)""",timeout=15000)
            exact(self.storage(),before)
            p.evaluate('releaseLock()')
        result = p.wait_for_function("""doc=>{
          const t=restoreTrace, dialog=document.getElementById('e7-feedback-dialog');
          if(t.doc!==doc) return 'unexpected navigation';
          if(t.statuses.length) return 'status:'+t.statuses.join('|');
          if(t.opens.length===2 && t.opens[1]==='復元完了' && dialog.open &&
             document.getElementById('e7-feedback-title').textContent==='復元完了')return 'complete';
          return false;
        }""",arg=self.doc,timeout=15000).json_value()
        assert p.evaluate('restoreTrace.locks.includes(PokeF4CRealStoreV112.LEDGER)')
        if abort:
            assert result.startswith('status:') and abort in result, result
            assert abort in p.locator('#e7-backup-status').text_content()
            assert p.evaluate("!document.getElementById('e7-feedback-dialog').open && restoreTrace.opens.length===1")
            exact(self.storage(),before)
            print('restore:',self.label,result,'unchanged',file=sys.stderr)
            return
        require_success(result)
        exact(self.storage(),expected)
        with p.expect_navigation(wait_until='load',timeout=15000) as nav:
            p.click('#e7-feedback-ok',timeout=15000)
        assert nav.value and nav.value.ok
        assert p.evaluate("""doc=>restoreTrace.doc!==doc &&
          performance.getEntriesByType('navigation')[0].type==='reload'""",self.doc)
        p.wait_for_function("""()=>document.getElementById('status')?.hidden===true
          && document.getElementById('view-box')?.contentDocument?.readyState!=='loading'""",
          timeout=20000)
        actual = self.storage()
        exact(actual,expected)
        assert json.loads(actual[PLAYER])['pot']==57
        assert not self.errors,self.errors
        p.evaluate("restoreNote('verified reload')")
        print('restore:',self.label,'new document, exact keys',len(actual),'pot 57',file=sys.stderr)

    def cancel(self):
        before = self.storage()
        self.page.click('#e7-feedback-cancel')
        self.page.wait_for_function("!document.getElementById('e7-settings-restore').disabled",timeout=15000)
        assert self.page.evaluate("""doc=>restoreTrace.doc===doc && restoreTrace.opens.length===1 &&
          !restoreTrace.statuses.length && !document.getElementById('e7-feedback-dialog').open""",self.doc)
        exact(self.storage(),before)
        print('restore:',self.label,'cancelled, unchanged',file=sys.stderr)
