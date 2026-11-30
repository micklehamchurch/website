// Public HTML inventory already used by Search; no private/admin destinations.
const fs=require('fs'),path=require('path');
const seo=require('./scripts/public-site-seo.cjs');
const pages=JSON.parse(fs.readFileSync(path.join(__dirname,'search-index.json'),'utf8'))
  .map(page=>page.url).filter(file=>seo.indexable(file,fs.readFileSync(path.join(__dirname,file),'utf8')));
fs.writeFileSync(path.join(__dirname,'sitemap.xml'),seo.sitemap(pages,'https://mickleham.church','/'));
