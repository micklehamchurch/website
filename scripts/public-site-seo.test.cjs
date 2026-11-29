const test=require('node:test');
const assert=require('node:assert/strict');
const seo=require('./public-site-seo.cjs');

test('canonical URLs and sitemap use exactly the selected origin and base path',()=>{
 for(const [origin,base] of [['https://mickleham.church','/'],['https://micklehamchurch.github.io','/website/']]){
  const input='<html><head><title>Fixture</title><link rel="canonical" href="https://obsolete.invalid/"></head><body><h1>Approved fixture</h1></body></html>';
  const output=seo.htmlMetadata(input,'news/fixture.html',origin,base);
  assert.ok(output.includes('href="'+origin+base+'news/fixture.html"'));
  assert.equal((output.match(/rel="canonical"/g)||[]).length,1);
  assert.ok(output.includes('<h1>Approved fixture</h1>'));
  assert.equal(seo.htmlMetadata(output,'news/fixture.html',origin,base),output);
  const map=seo.sitemap(['index.html','news/fixture.html'],origin,base);
  assert.ok(map.includes('<loc>'+origin+base+'</loc>'));
  assert.ok(seo.robots(origin,base).includes('Sitemap: '+origin+base+'sitemap.xml'));
 }
});

test('private pages and redirect aliases are excluded while public editions remain indexable',()=>{
 for(const file of ['admin/index.html','404.html','search.html','feedback.html','parish-contact-directory.html','news-stories.html']){
  assert.equal(seo.indexable(file,'<head></head>'),false);
 }
 assert.equal(seo.indexable('pews-news.html','<meta name="search-index" content="exclude">'),true);
 assert.equal(seo.indexable('private.html','<meta name="robots" content="noindex">'),false);
 assert.ok(seo.htmlMetadata('<head></head>','parish-contact-directory.html','https://mickleham.church','/').includes('href="https://mickleham.church/our-team.html"'));
});
