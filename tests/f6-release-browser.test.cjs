'use strict';
const { test } = require('node:test');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

test('F6 official URL and existing PWA update, storage and offline launch', { timeout: 85000 }, () => {
 try {
   execFileSync('python3', [path.join(__dirname, 'preview_browser_f6_release.py')], { timeout: 80000, stdio: 'pipe' });
 } catch (error) {
   // A killed child still leaves flushed progress in the pipe. Only expose F6 markers.
   for (const line of String(error.stdout ?? '').split(/\r?\n/)) {
     if (/^F6 \d+\.\d{3}s (archive|launch|migrate|assets) v\d+(->v\d+)? (start|done)$/.test(line)) {
       console.error(line);
     }
   }
   throw error;
 }
});
