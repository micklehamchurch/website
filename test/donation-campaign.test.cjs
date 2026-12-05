const magazinePublication = require('./helpers/magazine-publication-snapshot.cjs');
const calendarRelease = require('./helpers/calendar-release-snapshot.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const campaign = 'https://givealittle.co/c/micklehamchurch';
const read = file => fs.readFileSync(file, 'utf8');

test('all donation controls use the official campaign and open a protected new tab', () => {
  for (const [file, total] of [['give.html', 3], ['index.html', 1]]) {
    const links = [...read(file).matchAll(/<a\b[^>]*href="https:\/\/givealittle\.co\/[^"]+"[^>]*>/g)];
    assert.equal(links.length, total);
    for (const [link] of links) {
      assert.ok(link.includes('href="' + campaign + '"'));
      assert.match(link, /target="_blank" rel="noopener noreferrer"/);
    }
  }
  const giving = read('give.html');
  assert.match(giving, /<img src="assets\/images\/giving\/mickleham-donation-qr\.png"[^>]+alt="QR code/);
  // Fingerprint of the QR image independently decoded to the campaign URL.
  const qr = fs.readFileSync('assets/images/giving/mickleham-donation-qr.png');
  assert.equal(createHash('sha256').update(qr).digest('hex'),
    '6da53766a119c291fa64015d5dc47d64549a4d8b7f8c7b95241ca11c87e75278');
  assert.doesNotMatch(giving, /<form\b|<iframe\b|does not currently take online donations/);
  assert.match(read('index.html'), /href="give.html">Other ways to give<\/a>/);
});

test('Give is inserted directly after Bible in the shared responsive drawer', () => {
  const drawer = read('responsive-navigation.js');
  assert.match(drawer, /give\.href = url\('give\.html'\)/);
  assert.match(drawer, /visit\.before\(give,contacts\)/);
  assert.match(drawer, /utilities\.append\(give,contacts\)/);
  assert.match(drawer, /if\(e\.target\.closest\('a'\)&&dialog\.open\)close\(\)/);
  assert.match(read('drawer-giving.css'), /\.drawer-give \{ display: none; \}/);
});


test('the homepage markup outside the existing donation card matches the Dev baseline', () => {
  const { execFileSync } = require('node:child_process');
  const baseline = execFileSync('git', ['show', '93a6db653ae229a701026bee9a35bc903844e392:index.html'], {encoding:'utf8'});
  const normalize = html => html.replaceAll('\r','').replace('&giving=20261203-production', '')
    .replace(/home-critical\.css\?v=[a-f0-9]+/, 'home-critical.css')
    .replace(/<(?:a class="home-involvement-card" href="give\.html"|article class="home-involvement-card home-donation-card"[^>]*)><picture class="home-giving-artwork">[\s\S]*?\n(?=<a class="home-involvement-card")/, 'DONATION_CARD\n');
  assert.equal(calendarRelease.home(magazinePublication(normalize(read('index.html')))), calendarRelease.home(magazinePublication(normalize(baseline))));
});
