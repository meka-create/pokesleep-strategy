'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

function browserTest(name, script, marker, timeout) {
  test(name, { timeout: timeout + 5000 }, () => {
    // Run the script as __main__. -E ignores PYTHONOPTIMIZE, including in CI.
    const result = spawnSync('python3', ['-E', '-B', '-u', '-X', 'utf8', path.resolve(__dirname, script)], {
      cwd: path.resolve(__dirname, '..'),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'inherit'],
      timeout,
      killSignal: 'SIGKILL',
    });
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.error) throw result.error;
    assert.equal(result.status, 0, `${script} exited with ${result.signal || result.status}`);
    assert.ok(result.stdout.split(/\r?\n/).includes(marker), `${script} did not reach its final checks`);
  });
}

// Sequential tests. Allow one 90s proposal for ALT, two for F4 -> F5, plus browser work.
browserTest('Phase 5 Chromium: alternative meal (phase5_alt.py)',
  'phase5_alt.py', 'ALT browser PASS', 135000);
browserTest('Phase 5 Chromium: standalone U2 F5 interrupted UNDO (phase5_f5_undo.py)',
  'phase5_f5_undo.py', 'standalone U2 F5 journal before/after write and reload PASS', 225000);
// Reuse the fail-closed runner. All two-tab and week-boundary cases share one Chromium.
browserTest('6-D Chromium: event registration, two-tab conflicts and Worker adoption',
  'phase6_events.py', '6-D event browser PASS', 630000);
