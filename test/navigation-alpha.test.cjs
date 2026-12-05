const givingExperience = require('./helpers/giving-experience-snapshot.cjs');
const calendarRelease = require('./helpers/calendar-release-snapshot.cjs');
const test=require('node:test'),assert=require('assert/strict'),fs=require('./helpers/header-information-snapshot.cjs').fs,cp=require('child_process'),vm=require('vm');const src=fs.readFileSync('site.js','utf8'),old=f=>cp.execFileSync('git',['show','0c41b2c:'+f],{encoding:'utf8'}).replaceAll('\r',''),categories=s=>JSON.parse(JSON.stringify(vm.runInNewContext(s.slice(0,s.indexOf('const socialArea'))+'\nnavigationCategories')));
test('only Alpha is added after Pastoral Care, with all category order and other links unchanged',()=>{const a=categories(old('site.js').replace("[['News','news.html']","[['Parish News','news.html']").replace(",['Parish Magazine','news.html#latest-parish-magazine']",'')),b=categories(src);assert.deepEqual(b.map(x=>x.id),a.map(x=>x.id));const community=b.find(x=>x.id==='community');assert.deepEqual(community.links[community.links.findIndex(x=>x[1]==='pastoral-care.html')+1],['Alpha Course','alpha.html']);community.links=community.links.filter(x=>x[1]!=='alpha.html');b.find(x=>x.id==='about').links=b.find(x=>x.id==='about').links.filter(x=>x[1]!=='give.html');assert.deepEqual(b,a);});
test('Alpha existing current destination, Search and contextual discovery are preserved without old-host links',()=>{const h=fs.readFileSync('alpha.html','utf8').replaceAll('\r','');assert(h.includes('Ask about Alpha'));assert(h.includes('href="contact.html"'));assert(h.includes('data-site-header')&&h.includes('data-site-footer'));assert(!/https?:\/\/[^" ]*micklehamchurch\.(?:org|com|co\.uk)/.test(h));assert(require('../search-index.json').some(x=>x.url==='alpha.html'));assert(fs.readFileSync('church-life.html','utf8').includes('href="alpha.html"'));assert(!h.includes('alpha.org'));});
test('Alpha remains reachable through the approved release navigation and shared page shell', () => {
  const approved = '4f8addf273dfe90827ad5f46c96bb858d0fb5eda';
  const startup = '40f45b2b71bfb5d14ff827f4d867d7aaa018503d';
  const startupFiles = new Set(['site.js', 'public-header.js', 'styles.css']);
  for (const file of ['site.js','public-header.js','responsive-navigation.js','header-navigation.css','styles.css','alpha.html']) {
    const expected = cp.execFileSync('git', ['show', (startupFiles.has(file) ? startup : approved) + ':' + file], {encoding:'utf8'}).replaceAll('\r','');
    let actual=require('./helpers/social-links-snapshot.cjs')(file,require('node:fs').readFileSync(file,'utf8').replaceAll('\r','')).replace('&social=20261205-facebook-1','');
    if(file==='styles.css')actual=actual.replace(/\n\/\* Semantic Calendar rows retain the existing seven-column layout\. \*\/\n\.calendar-week\{display:contents\}\n$/,'');
    assert.equal(calendarRelease.header(file,givingExperience.drawer(actual)), expected, file);
  }
});
