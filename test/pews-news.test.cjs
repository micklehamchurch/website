const approvedNavigationSnapshot=require('./helpers/approved-navigation.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('./helpers/header-information-snapshot.cjs').fs;
const path = require('node:path');
const os = require('node:os');
const { build, text } = require('../build-pews-news');
const source = path.resolve(__dirname, '..');
test('edition retains authoritative Zoom details, notices, contacts and original artwork', () => {
  const html = fs.readFileSync(path.join(source, 'pews-news/2026-10-25.html'), 'utf8');
  const data = require('../_content/pews-news/2026-10-25.json');
  for (const section of data.sections) for (const notice of section.notices) {
    assert(html.includes(notice.title.replaceAll('&','&amp;')), notice.title);
    for (const paragraph of notice.paragraphs) assert(html.includes(text(paragraph)), `Full source paragraph retained: ${notice.title}`);
  }
  for (const value of ['812 6812 6840','221883','893 9609 9494','967011','0131 460 1196','0208 080 6591','0203 481 5237','0203 481 5240','0203 901 7895','aewadsworth@hotmail.com','admin@micklehamchurch.org.uk','01372 376443','07905 985928','07787 126966','07789 775354','adiamond714@gmail.com','St Michael’s Church, not the Village Hall','Sunday, 6 December','Long Life Fruit Juice']) assert(html.includes(value), value);
  for (const z of [data.zoom, data.sections[1].notices[1].zoom]) assert(html.includes(z.url.replaceAll('&','&amp;')));
  const images = require('../_content/pews-news-images.json')['2026-10-25'];
  for (const key of ['fall-back','macmillan','link-to-hope','coffee-cake','remembrance','poppy-qr','lights','snowman','soup','pumpkins','foodbank']) assert(html.includes(images[key].src), key);
  const size = Object.values(images).reduce((n, im) => n + fs.statSync(path.join(source, im.src)).size, 0);
  assert(size < 450000);
  assert.match(html, /href="assets\/documents\/news\/pews-news\/pews-news-2026-10-25.pdf" download/);
});
test('future editions share layout; publication status controls archive, output and removal', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'pews-build-'));
  try {
    fs.mkdirSync(path.join(root,'_content/pews-news'),{recursive:true});
    fs.cpSync(path.join(source,'assets/images/pews-news'),path.join(root,'assets/images/pews-news'),{recursive:true});
    const data = require('../_content/pews-news/2026-10-25.json');
    const images = require('../_content/pews-news-images.json')['2026-10-25'];
    const dates = ['2026-10-25','2027-01-03','2025-01-05'];
    const records = dates.map((date,i)=>({id:`pews-news-${date}`,type:'pews-news',date,title:'Pews News',published:i!==2,pdf:`assets/documents/news/pews-news/pews-news-${date}.pdf`}));
    for (const date of dates) fs.writeFileSync(path.join(root,'_content/pews-news',`${date}.json`),JSON.stringify({...data,date,subtitle:'Fixture <script>alert(1)</script>',...(date==='2027-01-03'?{clock:undefined,pumpkins:undefined,foodbank:undefined,sections:[{id:'january',layout:'grid',title:'January dates',notices:[{title:'A future parish gathering',when:'Sunday 3 January · 10am',dates:[date],paragraphs:['Future-edition test fixture only.']}]}]}:{})}));
    fs.writeFileSync(path.join(root,'_content/pews-news-images.json'),JSON.stringify(Object.fromEntries(dates.map(d=>[d,images]))));
    const save = () => fs.writeFileSync(path.join(root,'_content/publications.json'),JSON.stringify({publications:records}));
    save(); build(root);
    let html = fs.readFileSync(path.join(root,'pews-news.html'),'utf8');
    assert.match(html,/2027-01-03/); assert.match(html,/&lt;script&gt;/); assert(!html.includes('2025-01-05'));
    assert.match(html,/January dates/); assert(!html.includes('Clocks go back')); assert(!html.includes('November dates'));
    assert(!fs.existsSync(path.join(root,'pews-news/2025-01-05.html')));
    records[1].published = false; save(); build(root);
    assert(!fs.existsSync(path.join(root,'pews-news/2027-01-03.html')));
    assert.match(fs.readFileSync(path.join(root,'pews-news.html'),'utf8'),/2026-10-25/);
    records[0].published = false; save(); build(root);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root,'pews-news-data.json'))).editions,[]);
    assert(!fs.existsSync(path.join(root,'pews-news/2026-10-25.html')));
    assert(!fs.readFileSync(path.join(root,'pews-news.html'),'utf8').includes('221883'));
  } finally { fs.rmSync(root,{recursive:true,force:true}); }
});
test('edition projects a compact timeline, event grid and selected side feature without dropping notices', () => {
  const html = fs.readFileSync(path.join(source,'pews-news/2026-10-25.html'),'utf8');
  assert.equal((html.match(/class="pews-notice pews-timeline-row"/g)||[]).length,4);
  assert.equal((html.match(/class="pews-notice pews-calendar-card/g)||[]).length,11);
  assert.equal((html.match(/class="pews-notice pews-feature-panel"/g)||[]).length,1);
  assert.equal((html.match(/class="pews-notice-details"/g)||[]).length,11);
  assert.equal((html.match(/id="join-online"/g)||[]).length,1);
  assert.match(html,/<aside class="pews-support"[\s\S]*Chapel Farm Macmillan Coffee Morning/);
  assert.match(html,/id="poppy-donations"/);
  assert.match(html,/id="edition-archive"/);
});
test('News hub preserves real online editions, PDF resources and the Harvest destination',()=>{
 const html=fs.readFileSync(path.join(source,'news.html'),'utf8');
 for(const date of ['2026-10-25','2026-10-18'])assert(html.includes(`pews-news/${date}.html`));
 for(const date of ['2026-10-10','2026-10-04','2026-09-27'])assert(html.includes(`pews-news-${date}.pdf`));
 assert(html.includes('pews-news.html#edition-archive'));
 assert(html.includes('news/a-harvest-of-thankfulness.html'));
 assert(html.includes('Open red church doors frame autumn flowers'));
});

test('plain text is escaped and only contacts become actionable links', () => {
  assert.equal(text('<script>'), '&lt;script&gt;');
  assert.match(text('Email admin@micklehamchurch.org.uk, call 01372 376443.'), /href="mailto:admin@micklehamchurch.org.uk"/);
  assert.match(text('Call 01372 376443.'), /href="tel:01372376443"/);
});
test('18 October retains its own service, collect, notices, contacts, images and Food Bank requirements', () => {
  const data = require('../_content/pews-news/2026-10-18.json');
  const html = fs.readFileSync(path.join(source,'pews-news/2026-10-18.html'),'utf8');
  assert.equal(data.services.length,1); assert.equal(data.services[0].time,'10am');
  for (const value of [data.subtitle,data.collect,data.readings,data.foodbank.intro,data.foodbank.note,data.foodbank.donations]) assert(html.includes(text(value)),value);
  for (const section of data.sections) for (const n of section.notices) {
    assert(html.includes(text(n.title)),n.title);
    assert(html.includes(text(n.when)),n.when);
    for (const p of n.paragraphs) assert(html.includes(text(p)),n.title);
    if (n.zoom) assert(html.includes(n.zoom.url));
  }
  for (const value of ['siberrman@btinternet.com','aewadsworth@hotmail.com','admin@micklehamchurch.org.uk','adiamond714@gmail.com','01372 376443','07905 985928','07789 775354','07787 126966','Tinned Rice Pudding','Sunday 17 November']) assert(html.includes(value),value);
  for (const value of ['Last Sunday after Trinity','Snowman','Christingle','Take a little Harvest home','Clocks go back','1 Timothy']) assert(!html.includes(value),value);
  assert.equal((html.match(/class="pews-notice pews-timeline-row"/g)||[]).length,8);
  assert.equal((html.match(/class="pews-notice pews-calendar-card/g)||[]).length,9);
  const images = require('../_content/pews-news-images.json')['2026-10-18'];
  for (const key of ['link-to-hope','bible-study','bible','alpha','soup','mens-breakfast','macmillan','coffee-cake','remembrance','poppy-qr','lights','foodbank']) assert(html.includes(images[key].src),key);
  assert(Object.values(images).reduce((n,im)=>n+fs.statSync(path.join(source,im.src)).size,0)<350000);
  const pdf = fs.readFileSync(path.join(source,'assets/documents/news/pews-news/pews-news-2026-10-18.pdf'));
  assert.equal(require('node:crypto').createHash('sha256').update(pdf).digest('hex'),'c999695e51666802c0180494d4f53705b28cc8961dce7915a67c5c19e6a5df1f');
});
test('online archive has eight real HTML editions and disjoint PDF-only archive on every page', () => {
  for (const date of ['2026-12-06','2026-11-29','2026-11-15','2026-11-22','2026-11-08','2026-11-01','2026-10-25','2026-10-18']) {
    const html = fs.readFileSync(path.join(source,`pews-news/${date}.html`),'utf8');
    const online = html.match(/<section class="pews-archive-section pews-online-archive"[\s\S]*?<\/section>/)[0];
    const pdfs = html.match(/<section class="pews-archive-section pews-pdf-archive"[\s\S]*?<\/section>/)[0];
    assert.match(online,/2026<span>7 editions<\/span>/);
    assert(online.indexOf('2026-11-29.html')<online.indexOf('2026-11-22.html'));
    assert(online.indexOf('2026-11-15.html')<online.indexOf('2026-11-08.html'));
    assert(online.indexOf('2026-11-08.html')<online.indexOf('2026-11-01.html'));
    assert(online.indexOf('2026-11-01.html')<online.indexOf('2026-10-25.html')); assert(online.indexOf('2026-10-25.html')<online.indexOf('2026-10-18.html'));
    assert.match(online,new RegExp(`href="pews-news/${date}.html" aria-current="page"`));
    assert(!online.includes('target=')); assert(!online.includes('.pdf'));
    assert(!pdfs.includes('2026-11-15')); assert(!pdfs.includes('2026-11-22')); assert(!pdfs.includes('2026-11-29'));assert(!pdfs.includes('2026-12-06')); assert(!pdfs.includes('2026-11-08')); assert(!pdfs.includes('2026-11-01')); assert(!pdfs.includes('2026-10-18')); assert(!pdfs.includes('2026-10-25'));
    for (const d of ['2026-10-10','2026-10-04','2026-09-27']) assert(pdfs.includes(`${d}.pdf`));
  }
  const landing = fs.readFileSync(path.join(source,'news.html'),'utf8');
  assert.match(landing,/href="pews-news\/2026-10-18.html"/); assert.match(landing,/datetime="2026-10-18"/);
  assert.deepEqual(require('../pews-news-data.json').editions,['2026-12-06','2026-11-29','2026-11-22','2026-11-15','2026-11-08','2026-11-01','2026-10-25','2026-10-18']);
});
test('25 October edition body remains unchanged outside the archive and masthead', () => {
  const cp = require('node:child_process');
  const previous = file => approvedNavigationSnapshot(cp.execFileSync('git',['show',`2a57cb7:${file}`],{cwd:source,encoding:'utf8'})).replace(/\r/g,'').replace(/header=(?:202610(?:26-hub|27-(?:photos|motion))-1|20261101-(?:alpha|give)-1)/g,'header=20261022-inline-2').replace(/footer=20261027-(?:links|clean|layout)-1/g,'footer=20261010-v2').replaceAll('optional-translation-2','optional-translation-1');
  assert.deepEqual(require('../_content/pews-news/2026-10-25.json'),JSON.parse(previous('_content/pews-news/2026-10-25.json')));
  const withoutQR = images => Object.fromEntries(Object.entries(images).filter(([key])=>key!=='poppy-qr'));
  assert.deepEqual(withoutQR(require('../_content/pews-news-images.json')['2026-10-25']),withoutQR(JSON.parse(previous('_content/pews-news-images.json'))['2026-10-25']));
  const stripArchive = value => value.match(/<main[\s\S]*?<\/main>/)[0].replace(/<a class="pews-qr"[\s\S]*?<\/a>/g,'DONATION_QR').replace(/<section class="pews-hero"[\s\S]*?<\/section>/,'MASTHEAD').replace(/headerPhoto=[^&"]+/g,'headerPhoto=version').replace(/<nav class="pews-archive"[\s\S]*?<\/nav>/,'ARCHIVE').replace(/pews-news.css\?v=[^"]+/g,'pews-news.css?version');
  assert.equal(stripArchive(fs.readFileSync(path.join(source,'pews-news/2026-10-25.html'),'utf8').replace(/\r/g,'').replace(/header=(?:202610(?:26-hub|27-(?:photos|motion))-1|20261101-(?:alpha|give)-1)/g,'header=20261022-inline-2').replace(/footer=20261027-(?:links|clean|layout)-1/g,'footer=20261010-v2').replaceAll('optional-translation-2','optional-translation-1')),stripArchive(cp.execFileSync('git',['show','13bc799e8b576628606f764da3e9381d0d9a3018:pews-news/2026-10-25.html'],{cwd:source,encoding:'utf8'}).replace(/\r/g,'')));
});

test('publication masthead is shared, responsive and date-independent without changing edition bodies',()=>{
 const cp=require('node:child_process');let masthead;
 for(const file of ['pews-news/2026-10-18.html','pews-news/2026-10-25.html']){
  const html=fs.readFileSync(path.join(source,file),'utf8').replace(/\r/g,'').replace(/header=(?:202610(?:26-hub|27-(?:photos|motion))-1|20261101-(?:alpha|give)-1)/g,'header=20261022-inline-2').replace(/footer=20261027-(?:links|clean|layout)-1/g,'footer=20261010-v2').replaceAll('optional-translation-2','optional-translation-1'),previous=approvedNavigationSnapshot(cp.execFileSync('git',['show',`13bc799e8b576628606f764da3e9381d0d9a3018:${file}`],{cwd:source,encoding:'utf8'})).replace(/\r/g,'').replace(/header=(?:202610(?:26-hub|27-(?:photos|motion))-1|20261101-(?:alpha|give)-1)/g,'header=20261022-inline-2').replace(/footer=20261027-(?:links|clean|layout)-1/g,'footer=20261010-v2').replaceAll('optional-translation-2','optional-translation-1');
  const hero=html.match(/<section class="pews-hero"[\s\S]*?<\/section>/)[0];
  assert(!hero.includes('2026-10'));assert(hero.includes('Weekly news, services and events'));assert(hero.includes('church-card.webp 720w'));assert(hero.includes('church-hero.webp 1600w'));assert(hero.includes('alt=""'));assert.equal((hero.match(/<h1\b/g)||[]).length,1);
  if(masthead)assert.equal(hero,masthead);masthead=hero;
  const strip=s=>s.match(/<main[\s\S]*?<\/main>/)[0].replace(/<nav class="pews-archive"[\s\S]*?<\/nav>/,'ARCHIVE').replace(/<a class="pews-qr"[\s\S]*?<\/a>/g,'DONATION_QR').replace(/<section class="pews-hero"[\s\S]*?<\/section>/,'MASTHEAD').replace(/pews-news.css\?v=[^"]+/g,'pews-news.css?version').replace(/headerPhoto=[^&"]+/g,'headerPhoto=version');
  assert.equal(strip(html),strip(previous),file+' outside masthead changed');
 }
});

test('every RBL collection QR uses the shared scalable asset and exact verified donation destination',()=>{
 const url='https://www.mygivinghub.com/go?id=jZ7arYjOPa';
 const catalogue=require('../_content/pews-news-images.json');
 for(const images of Object.values(catalogue))if(images['poppy-qr'])assert.equal(images['poppy-qr'].href,url);
 for(const file of ['pews-news/2026-11-08.html','pews-news/2026-10-18.html','pews-news/2026-10-25.html']){
 const html=fs.readFileSync(path.join(source,file),'utf8');
 const qr=html.match(/<a class="pews-qr"[\s\S]*?<\/a>/g);assert.equal(qr.length,1);
 assert(qr[0].includes('href="'+url+'"'));assert(qr[0].includes('rbl-mickleham-westhumble-qr.svg'));
 assert(qr[0].includes('alt="QR code for the Mickleham and Westhumble Royal British Legion collection"'));
 assert(!html.includes('/poppy-qr.png'));assert(qr[0].includes('Donate to the Royal British Legion'));
 }
});

test('1 November contains its exact collect, updated notices, Food Bank needs and source-backed Wintershall feature',()=>{
 const data=require('../_content/pews-news/2026-11-01.json'),html=fs.readFileSync(path.join(source,'pews-news/2026-11-01.html'),'utf8');
 assert.equal(data.subtitle,'All Saints’ Day'); assert.equal(data.services.length,1); assert.equal(data.services[0].time,'10am');
 for(const value of [data.readings,data.collect,data.foodbank.intro,data.foodbank.donations])assert(html.includes(text(value)),value);
 for(const section of data.sections)for(const notice of section.notices){for(const p of notice.paragraphs)assert(html.includes(text(p)),notice.title);assert(html.includes(text(notice.when)));if(notice.zoom)assert(html.includes(notice.zoom.url));}
 for(const feature of data.features){assert(html.includes(feature.title));for(const p of feature.paragraphs)assert(html.includes(text(p)));for(const link of feature.links)assert(html.includes(`href="${link.url.replaceAll('&','&amp;')}"`));}
 assert.deepEqual(data.foodbank.items,['Long Life Milk','Long Life Fruit Juice','Meat Meals for 1 (Frays pies, tinned spaghetti bolognese, beans and sausage etc)','Muesli/Cereal Bars','Toothbrushes (adults)','Squash']);
 for(const value of ['Tinned Rice Pudding','Shaving Foam','Chapel Farm Macmillan','Take a little Harvest home','Twentieth Sunday after Trinity'])assert(!html.includes(value),value);
 assert(html.indexOf('id="wintershall-nativity"')>html.indexOf('id="foodbank"'));
 assert.equal(require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(source,'assets/documents/news/pews-news/pews-news-2026-11-01.pdf'))).digest('hex'),'13a9d61e65c1a2dc7a51afe7c68c5e91966c0d90118c22f278a00a7ad25f679e');
 const images=require('../_content/pews-news-images.json')['2026-11-01'];for(const k of ['autumn-leaves','bible','bible-study','alpha','remembrance','poppy-qr','lights','snowman','soup','christingle','foodbank','nativity'])assert(html.includes(images[k].src),k);
 assert.equal(images.alpha.src,require('../_content/pews-news-images.json')['2026-10-25'].alpha.src);
});
test('all generated editions share one masthead and latest alias promotes the newest published source',()=>{
 let hero;
 for(const file of ['pews-news.html',...require('../pews-news-data.json').editions.map(date=>`pews-news/${date}.html`)]){
  const html=fs.readFileSync(path.join(source,file),'utf8'),current=html.match(/<section class="pews-hero"[\s\S]*?<\/section>/)[0];
  if(hero)assert.equal(current,hero);hero=current;
  assert(!current.includes('2026-11-01'));assert(!current.includes('2026-10-25'));
 }
 const alias=fs.readFileSync(path.join(source,'pews-news.html'),'utf8');assert(alias.includes('datetime="2026-12-06"'));assert(alias.includes('The Second Sunday of Advent'));
 for(const date of ['2026-10-18','2026-10-25'])assert.deepEqual(require(`../_content/pews-news/${date}.json`),JSON.parse(approvedNavigationSnapshot(require('node:child_process').execFileSync('git',['show',`75794f2:_content/pews-news/${date}.json`],{cwd:source,encoding:'utf8'}))));
});


test('8 November preserves Remembrance services, source notices, links and original PDF', () => {
  const date = '2026-11-08';
  const edition = require('../_content/pews-news/2026-11-08.json');
  const html = fs.readFileSync(path.join(source,'pews-news',date+'.html'),'utf8');
  for (const phrase of [edition.collect,edition.readings,edition.serviceNote,edition.serviceNotice,
    edition.zoom.intro,edition.zoom.dialIn,...edition.zoom.phones,'4.45pm','Retiring collection in aid of UNICEF','£2,546.50']) {
    assert(html.includes(text(phrase)),phrase);
  }
  assert.deepEqual(edition.services.map(s=>s.time),['10am','11am']);
  assert.deepEqual(edition.foodbank.items,['Tinned Meat','Tinned Meat Meals for 1','Toilet Tissue','Shower Gel','Toothbrushes','Tinned Potatoes']);
  assert.equal(edition.sections.flatMap(s=>s.notices).length,17);
  for (const entry of [...edition.sections.flatMap(s=>s.notices),...edition.features]) {
    assert(html.includes(text(entry.title)),entry.title);
    for (const p of entry.paragraphs) assert(html.includes(text(p)),entry.title);
    if (entry.emphasis) assert(html.includes(text(entry.emphasis)),entry.title);
    for (const link of entry.links || []) assert(html.includes(link.url),entry.title);
  }
  assert.match(html,/href="https:\/\/www\.micklehamchoral\.org\.uk">www\.mickleham choral\.org\.uk/);
  assert.equal(require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(source,'assets/documents/news/pews-news/pews-news-'+date+'.pdf'))).digest('hex'),
    'e09291157f2d8ab11eca3deb54a1a53ab978e147257614e52eb8c74d86de7c0b');
});

test('15 November edition renders the original source details and artwork', () => {
  const date = '2026-11-15';
  const edition = require('../_content/pews-news/2026-11-15.json');
  const html = fs.readFileSync(path.join(source, 'pews-news', date + '.html'), 'utf8');
  assert.deepEqual(edition.services, [{time:'10am', title:'Holy Communion Service', place:'in Church'}]);
  assert.equal(edition.sections.flatMap(section => section.notices).length, 16);
  for (const value of [edition.readings, edition.collect, edition.zoom.intro, edition.zoom.dialIn, ...edition.zoom.phones]) assert(html.includes(text(value)), value);
  assert(html.includes(edition.zoom.url));
  for (const entry of [...edition.sections.flatMap(section => section.notices), ...edition.features]) {
    for (const paragraph of entry.paragraphs) assert(html.includes(text(paragraph)), entry.title);
    for (const link of entry.links || []) assert(html.includes(link.url), entry.title);
  }
  const lists = [...html.match(/<section class="pews-foodbank"[\s\S]*?<\/section>/)[0].matchAll(/<ul>(.*?)<\/ul>/g)]
    .map(match => [...match[1].matchAll(/<li>(.*?)<\/li>/g)].map(item => item[1]));
  assert.deepEqual(lists, [['Spreads (honey, jam, peanut butter)', 'Tinned potatoes', 'Meat Meals for 1', 'Adult Toothbrushes', 'Shampoo', 'Washing-up liquid'],
    ['Christmas Cake', 'Christmas Biscuits', 'Christmas Pudding', 'Chocolate Coins', 'Chocolate Advent Calendars']]);
  const art = Object.values(require('../_content/pews-news-images.json')[date]);
  assert.equal(art.length, 13);
  for (const image of art) assert(html.includes('src="' + image.src + '"') && image.alt, image.src);
  const pdf = fs.readFileSync(path.join(source, 'assets/documents/news/pews-news', 'pews-news-' + date + '.pdf'));
  assert.equal(require('node:crypto').createHash('sha256').update(pdf).digest('hex'), 'e0d46f875f58ba9fda665917d4cb251b30bc6a630a14a162748358b24be4cc26');
});

{
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const crypto=require('node:crypto');
const {text}=require('../build-pews-news');
const edition=require('../_content/pews-news/2026-11-22.json');
const images=require('../_content/pews-news-images.json')['2026-11-22'];
const html=fs.readFileSync('pews-news/2026-11-22.html','utf8');
test('22 November keeps all four source pages, original artwork and complete notices',()=>{
 assert.equal(edition.sourcePages,4);
 assert.equal(edition.services.length,2);
 for(const value of [edition.collect,edition.readings,edition.serviceNote])assert(html.includes(text(value)),value);
 for(const section of edition.sections)for(const notice of section.notices){assert([2,3].includes(notice.sourcePage));for(const p of notice.paragraphs)assert(html.includes(text(p)),notice.title);}
 for(const feature of edition.features){assert.equal(feature.sourcePage,4);for(const p of feature.paragraphs)assert(html.includes(text(p)),feature.id);for(const link of feature.links||[])assert(html.includes(link.url));}
 assert.equal(Object.keys(images).length,9);
 for(const image of Object.values(images)){assert(fs.existsSync(image.src));assert(html.includes(image.src));assert(image.alt.trim());}
 assert(html.includes('postponed till January'));
 assert(html.includes('29th November at 5pm'));
 assert(html.includes('Refreshments served from 4.30pm'));
 assert(html.includes('Christmas-themed chocolate, Mince Pies'));
 assert(html.includes('1 January 2027'));
 assert.equal(edition.zoom.meeting,'812 6812 6840');assert.equal(edition.zoom.passcode,'221883');
 assert.equal(edition.homeSummary,'Christmas tree lighting and Advent news.');
});
test('22 November original PDF is preserved byte for byte',()=>{
 const bytes=fs.readFileSync('assets/documents/news/pews-news/pews-news-2026-11-22.pdf');
 assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),'4319d10f694dddbd19fba227a4a35f36048711538fd5af4abd4d381063cdbdb3');
 assert.match(html,/href="assets\/documents\/news\/pews-news\/pews-news-2026-11-22.pdf" download/);
});


}

{
 const edition=require('../_content/pews-news/2026-11-29.json');
 const images=require('../_content/pews-news-images.json')['2026-11-29'];
 const html=fs.readFileSync(path.join(source,'pews-news/2026-11-29.html'),'utf8');
 test('29 November preserves all four source pages, ten illustrations, original links and updated appeals',()=>{
  assert.equal(edition.sourcePages,4);
  assert.deepEqual(edition.services,[{time:'10am',title:'Morning Worship for Advent',place:'in Church'}]);
  for(const value of [edition.collect,edition.readings])assert(html.includes(text(value)));
  for(const section of edition.sections)for(const notice of section.notices)for(const paragraph of notice.paragraphs)assert(html.includes(text(paragraph)),notice.title);
  for(const feature of edition.features){for(const paragraph of feature.paragraphs)assert(html.includes(text(paragraph)),feature.title);for(const link of feature.links||[])assert(html.includes(link.url));}
  assert.equal(Object.keys(images).length,10);
  assert.deepEqual([...new Set(Object.values(images).map(image=>image.sourcePage))],[1,2,3,4]);
  for(const image of Object.values(images)){assert(fs.existsSync(path.join(source,image.src)));assert(html.includes(image.src));assert(image.alt);}
  const snowman=edition.sections[0].notices.find(notice=>notice.image==='snowman');
  assert.equal(snowman.when,'Sunday 3 January 2027 at 4pm');assert.deepEqual(snowman.dates,['2027-01-03']);
  assert(html.includes('Sunday 29th November at 5pm'));assert(html.includes('Refreshments served from 4.30pm'));
  assert.deepEqual(edition.foodbank.items,['Tinned Custard','Tinned Meat','Washing-Up Liquid','Instant Coffee','Chocolate bars and Biscuits']);
  for(const value of [edition.foodbank.intro,edition.foodbank.note,edition.foodbank.donations])assert(html.includes(text(value)));
  assert(html.includes('best before date after 25/12'));assert(html.includes('1 January 2027'));
  assert.equal(edition.zoom.meeting,'812 6812 6840');assert.equal(edition.zoom.passcode,'221883');
  assert.equal(edition.homeSummary,'Advent worship and Christmas celebrations.');
 });
 test('29 November original PDF bytes are preserved',()=>{
  const pdf=fs.readFileSync(path.join(source,'assets/documents/news/pews-news/pews-news-2026-11-29.pdf'));
  assert.equal(require('node:crypto').createHash('sha256').update(pdf).digest('hex'),'01f059b44125c612b3f441fb4c8e2c128eb78cd4b56e6b2ffab6a03c2b145763');
  assert.match(html,/href="assets\/documents\/news\/pews-news\/pews-news-2026-11-29.pdf" download/);
 });
}
