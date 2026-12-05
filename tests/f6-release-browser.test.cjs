'use strict';
const { test } = require('node:test');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

test('F6 official URL and existing PWA update, storage and offline launch', { timeout: 85000 }, () => {
 execFileSync('python3', [path.join(__dirname, 'preview_browser_f6_release.py')], { timeout: 80000, stdio: 'pipe' });
});
