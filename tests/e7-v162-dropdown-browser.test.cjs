'use strict';
const {test}=require('node:test'),path=require('node:path'),cp=require('node:child_process');
test('v162 mobile Chromium: all event dropdown choices hit-testable across EX switches, viewport and card changes',
 {timeout:125000},()=>{
 cp.execFileSync('python3',[path.resolve(__dirname,'preview_browser_e7_v162_dropdown.py')],{
  cwd:path.resolve(__dirname,'..'),stdio:'pipe',timeout:115000});
});
