'use strict';
// Canonicalize only approved action pins and the exact equivalent permission move.
const pins=require('../../.security/proposals/action-pins.json').pins;
const deltas=require('./approved-publishing-security-deltas.json');
const files=new Set(['.github/workflows/production-validation.yml','.github/workflows/build-content.yml','.github/workflows/deploy-azure-function.yml']);
module.exports=(file,text)=>{
 if(!files.has(file))return text;
 const approved=new Map(Object.entries(pins).map(([tag,p])=>[p.repository+'@'+p.sha+' # '+p.tag,tag]));
 let result=text;
 for(const delta of deltas.filter(d=>d.file===file))if(result.split(delta.after).length===2)result=result.replace(delta.after,delta.before);
 result=result.replace(/^(\s*(?:- )?uses: )([^\r\n]+)$/gm,(line,prefix,ref)=>approved.has(ref)?prefix+approved.get(ref):line);
 if(file==='.github/workflows/build-content.yml'){
  const root='permissions:\n  contents: read\n\nconcurrency:';
  const scoped='jobs:\n  build:\n    permissions:\n      contents: write\n      pages: write\n      actions: read\n      id-token: write\n';
  if(result.includes(root)&&result.includes(scoped))result=result.replace(root,'permissions:\n  contents: write\n  pages: write\n  actions: read\n  id-token: write\n\nconcurrency:').replace(scoped,'jobs:\n  build:\n');
 }
 return result;
};
