'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),snapshot=require('./helpers/calendar-release-snapshot.cjs'),approved=require('./helpers/approved-calendar-header-addition.json');
test('only the exact approved Calendar styling append can normalize',()=>{
  const original='unchanged header';assert.equal(snapshot.header('header-navigation.css',original+approved.addition),original);
  for(const changed of [approved.addition.replace('#193e30','#193e31'),approved.addition+approved.addition])assert.equal(snapshot.header('header-navigation.css',original+changed),original+changed);
  assert.equal(snapshot.header('.github/workflows/build-content.yml',original+approved.addition),original+approved.addition);
});
test('seed normalization retains script attributes and all surrounding homepage markup',()=>{
  const a='<header>kept</header><script type="application/json" id="home-service-initial">{"version":1,"items":[]}</script><footer>kept</footer>';
  const b=a.replace('"items":[]','"items":[{"id":"synthetic"}]');assert.equal(snapshot.home(a),snapshot.home(b));
  assert.notEqual(snapshot.home(a),snapshot.home(a.replace('<header>kept','<header>changed')));
  assert.throws(()=>snapshot.home(a.replace('"version":1','"version":2')));assert.throws(()=>snapshot.home(a+a));
});
test('current homepage seed equals the actual published service projection',()=>{
  const html=fs.readFileSync('index.html','utf8'),data=JSON.parse(html.match(/<script type="application\/json" id="home-service-initial">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual(data,JSON.parse(fs.readFileSync('home-next-service-data.json','utf8')));
  assert.deepEqual(data,require('../build-home-next-service').projectActive(require('../events.json')));
});
