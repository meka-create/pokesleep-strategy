'use strict';
const {test}=require('node:test');
const {execFileSync}=require('node:child_process');
const path=require('node:path');

test('UI-01 Chromium: four real proposals, modal, live rotation, parity and adoption',t=>{
 const log=execFileSync('python3',[path.join(__dirname,'preview_browser_ui01.py')],{
  encoding:'utf8',timeout:150000
 });
 t.diagnostic(log);
});
