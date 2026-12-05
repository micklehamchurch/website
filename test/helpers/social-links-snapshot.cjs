// Discount only the exact Facebook additions in older preservation comparisons.
// Current destinations, rendering and security are tested in social-links.test.cjs.
const approved=require('../fixtures/social-links-approved.json');
module.exports=(file,text)=>{
 for(const [after,before] of approved[file]||[])if(text.split(after).length===2)text=text.replace(after,before);
 return text;
};
