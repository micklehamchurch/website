const magazinePublication = require('./helpers/magazine-publication-snapshot.cjs');
const calendarRelease = require('./helpers/calendar-release-snapshot.cjs');
const givingExperience = require('./helpers/giving-experience-snapshot.cjs');
const validationPins = require('./helpers/workflow-security-snapshot.cjs');
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const baseline='6d8cf446b5416a9a5ec0c61716aa1a0d26cd492c',read=f=>fs.readFileSync(f,'utf8').replaceAll('\r',''),before=f=>cp.execFileSync('git',['show',baseline+':'+f],{encoding:'utf8'}).replaceAll('\r','');
test('enhanced photograph preserves the live homepage layout, overlays, controllers and publishing workflows',()=>{
 for(const f of ['home-hero-carousel.css','home-hero-carousel.js','home-hero-v3.css','home-shell.css','home-next-service.css','homepage-verses.css','site.js','header-navigation.css','.github/workflows/build-content.yml','.github/workflows/deploy-azure-function.yml','.github/workflows/production-validation.yml'])assert.equal(calendarRelease.header(f,validationPins(f,givingExperience.drawer(read(f)).replace(/          # Giving-only releases[^\n]*\n          elif grep -Eq [^\n]*\n             ! grep -Ev [^\n]*\n            node build-home-performance\.js\n/, ''))),before(f),f);
 const styleSources = JSON.parse(read('home-style-sources.json'));
 styleSources.sources = styleSources.sources.filter(source => source !== 'donation-actions.css?v=1');
 assert.deepEqual(styleSources, JSON.parse(before('home-style-sources.json')));
 const originalBundle = require('esbuild').transformSync(styleSources.sources.map(source => calendarRelease.header(source.split('?')[0],read(source.split('?')[0]))).join('\n'), {loader:'css',minify:true,legalComments:'inline'}).code;
 assert.equal(originalBundle,before('home-critical.css'));
 const marker='<div class="hero-overlay">';assert.equal(magazinePublication(givingExperience.card(read('index.html').split(marker)[1])),magazinePublication(givingExperience.card(before('index.html').split(marker)[1])));
 assert(!read('index.html').includes('data-hero-photo='));assert(!read('home-hero-carousel.css').includes('Congregation slide only'));
});
