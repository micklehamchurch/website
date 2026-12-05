const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const cp = require('node:child_process');
const base = '4378e3f0766347601dda64523c4c23fef74d478a';
const before = file => cp.execFileSync('git', ['show', base + ':' + file], {encoding:'utf8'}).replace(/\r/g,'');
const read = file => require('./helpers/social-links-snapshot.cjs')(file,fs.readFileSync(file, 'utf8').replace(/\r/g,''));

test('Calendar active styling only appends scoped colours and preserves all existing header geometry', () => {
  const original = before('header-navigation.css');
  const current = read('header-navigation.css');
  assert(current.startsWith(original));
  const addition = current.slice(original.length);
  assert(addition.includes('.nav-calendar[aria-current="page"]'));
  assert(addition.includes(':is(:hover, :focus-visible)'));
  assert(addition.includes('color: #fff;'));
  assert(addition.includes('background: #193e30;'));
  assert(!/\b(?:width|height|padding|margin|font|outline|display|position)\s*:/.test(addition));
  for (const file of ['site.js','public-header.js','responsive-navigation.js','header-search.js','styles.css']) {
    assert.equal(read(file), before(file), file);
  }
});

test('the regenerated homepage only changes the shared stylesheet hash and preserves all seeded service data', () => {
  const withoutHash = text => text.replace(/home-critical\.css\?v=[a-f0-9]+/g,'home-critical.css?v=HASH');
  assert.equal(withoutHash(read('index.html')), withoutHash(before('index.html')));
  assert.equal(read('home-next-service-data.json'), before('home-next-service-data.json'));
});

test('Calendar release preserves current Google mode, every approved published record without manual-only additions', () => {
  const approved = file => cp.execFileSync('git', ['show', '4b2488e506086d6d334dc5e99caf07833374bf81:' + file], {encoding:'utf8'});
  for (const file of ['_sync/calendar-mode.json','_content/calendar.json','events.json','home-next-service-data.json']) {
    assert.deepEqual(JSON.parse(read(file)), JSON.parse(approved(file)), file);
  }
  assert.equal(JSON.parse(read('_sync/calendar-mode.json')).mode, 'google');
  const events = JSON.parse(read('events.json')).items;
  assert.equal(events.length, JSON.parse(approved('events.json')).items.length);
  assert.equal(new Set(events.map(event => event.id)).size, events.length);
  assert(!events.some(event => event.start.startsWith('2026-12-27T08:00') && /BCP|Book of Common Prayer/i.test(event.title)));
});
