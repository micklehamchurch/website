const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('site.js','utf8');
const {socialLinks,headerSocials,socialArea}=vm.runInNewContext(source.slice(0,source.indexOf('const footer ='))+'\n({socialLinks,headerSocials,socialArea})');
test('confirmed social destinations are shared in Facebook, Instagram, YouTube order',()=>{
 assert.deepEqual(Array.from(socialLinks,x=>x.name),['Facebook','Instagram','YouTube']);
 assert.equal(socialLinks[0].url,'https://www.facebook.com/people/St-Michael-and-All-Angels-Church-Mickleham/100067897223882/');
 for(const html of [headerSocials,socialArea]){
  assert.equal((html.match(/<a /g)||[]).length,3);
  assert(html.indexOf('facebook.com')<html.indexOf('instagram.com'));assert(html.indexOf('instagram.com')<html.indexOf('youtube.com'));
  for(const account of socialLinks){assert(html.includes(`href="${account.url}"`));assert(html.includes(`aria-label="${account.label}"`));assert(html.includes(`title="${account.label}"`));}
  assert.equal((html.match(/target="_blank" rel="noopener noreferrer"/g)||[]).length,3);
 }
});
test('Facebook uses an inline brand-blue icon without tracking resources',()=>{
 assert.match(socialLinks[0].icon,/fill="#0866ff"/);assert.match(socialLinks[0].icon,/aria-hidden="true" focusable="false"/);
 assert.doesNotMatch(source,/connect\.facebook|facebook\.net|fbq\(|FB\.init|facebook\.com\/(?:plugins|tr)/);
});
