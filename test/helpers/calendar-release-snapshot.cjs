'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),approved=require('./approved-calendar-header-addition.json');
assert.equal(crypto.createHash('sha256').update(approved.addition).digest('hex'),approved.sha256);
function header(file,text){
  if(file!=='header-navigation.css'||!text.endsWith(approved.addition))return text;
  // Only this byte-exact approved append can be removed. Alterations remain visible.
  if(text.split(approved.addition).length!==2)return text;
  return text.slice(0,-approved.addition.length);
}
function home(text){
  const matches=[...text.matchAll(/(<script type="application\/json" id="home-service-initial">)([\s\S]*?)(<\/script>)/g)];
  assert.equal(matches.length,1,'Exactly one seeded service payload');
  const data=JSON.parse(matches[0][2]);assert.equal(data.version,1);assert(Array.isArray(data.items));
  return text.replace(matches[0][0],matches[0][1]+'APPROVED_DYNAMIC_SERVICE_DATA'+matches[0][3]);
}
module.exports={header,home};
