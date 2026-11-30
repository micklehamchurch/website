'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

test('the real Admin build rejects unsupported import.meta rather than emitting a broken IIFE', t => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'church-admin-bundle-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  fs.mkdirSync(path.join(directory, 'admin'));
  fs.copyFileSync('build-admin-auth.js', path.join(directory, 'build-admin-auth.js'));
  fs.writeFileSync(path.join(directory, 'admin/msal-auth.js'), 'console.log(import.meta.url);');
  const modules = path.dirname(path.dirname(require.resolve('esbuild/package.json')));
  const result = spawnSync(process.execPath, ['build-admin-auth.js'], { cwd: directory, encoding: 'utf8', env: { ...process.env, NODE_PATH: modules } });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /empty-import-meta/);
  assert(!fs.existsSync(path.join(directory, 'admin/msal-auth.bundle.js')));
});
