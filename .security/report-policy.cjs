'use strict';
function validateBaseline(b) {
  if(b?.schemaVersion!==1||!Array.isArray(b.historicalSecrets))throw Error('Invalid baseline');
  const seen=new Set();
  for(const x of b.historicalSecrets){
    if(!/^[a-f0-9]{40}$/.test(x.commit)||typeof x.file!=='string'||x.file.includes('..')||x.file.includes('*')||!/^[a-z0-9-]+$/.test(x.rule)
      ||!Number.isInteger(x.startLine)||x.startLine<1||!Number.isInteger(x.endLine)||x.endLine<x.startLine||typeof x.accepted!=='boolean'
      ||x.fingerprint!==`${x.commit}:${x.file}:${x.rule}:${x.startLine}`||seen.has(x.fingerprint))throw Error('Invalid exact baseline entry');
    seen.add(x.fingerprint);
  }
}
const infrastructure=()=>({status:'infrastructure-failure',blocking:true});
function historyExecution(result){
  if(!result||result.error||result.signal||!Number.isInteger(result.status)||![0,1].includes(result.status))return{...infrastructure(),reason:'history-execution-failed'};
  const log=(String(result.stderr||'')+'\n'+String(result.stdout||'')).replace(/\x1b\[[0-?]*[ -/]*[@-~]/g,'');
  if(/(?:^|\n)[^\n]*(?:\b(?:ERR|ERROR|FATAL)\b|fatal:|error=|command not found|unable to read files to diff)/i.test(log))return{...infrastructure(),reason:'history-execution-failed'};
  const completed=log.match(/(?:^|\n)[^\n]*?\b(\d+) commits? scanned\b/i);
  if(!completed||Number(completed[1])<1)return{...infrastructure(),reason:'history-scan-incomplete'};
  return null;
}
function sourceExecution(result,report){
  if(!result||result.error||result.signal||![0,1].includes(result.status))return{...infrastructure(),reason:'source-execution-failed'};
  if(!Array.isArray(report?.paths?.scanned)||report.paths.scanned.length===0)return{...infrastructure(),reason:'source-scan-incomplete'};
  return null;
}
function secrets(code,report,b){
  validateBaseline(b);
  if(![0,1].includes(code)||!Array.isArray(report)||(code===0)!==(report.length===0))return infrastructure();
  let accepted=0,pending=0,introduced=0;
  for(const x of report){const known=b.historicalSecrets.find(y=>y.fingerprint===x.Fingerprint&&y.commit===x.Commit&&y.file===x.File&&y.rule===x.RuleID&&y.startLine===x.StartLine&&y.endLine===x.EndLine);if(!known)introduced++;else if(known.accepted)accepted++;else pending++;}
  return{status:introduced?'new-exposure':pending?'known-pending-acceptance':accepted?'accepted-history-only':'pass',total:report.length,newFindings:introduced,knownPending:pending,knownAccepted:accepted,blocking:introduced>0||pending>0};
}
function workflows(code,report){
  if(!Array.isArray(report)||![0,11,12,13,14].includes(code)||(code===0)!==(report.length===0))return infrastructure();
  const rules={};for(const x of report){if(typeof x.ident!=='string'||!/^[a-z0-9-]+$/.test(x.ident))return infrastructure();rules[x.ident]=(rules[x.ident]||0)+1;}
  return{status:report.length?'findings':'pass',count:report.length,rules,blocking:report.length>0};
}
function dependencies(code,report,backend=false){
  const counts=report?.metadata?.vulnerabilities;
  if(![0,1].includes(code)||report?.error||!counts||!Number.isInteger(counts.total)||(code===0)!==(counts.total===0))return infrastructure();
  const severity={};for(const name of ['info','low','moderate','high','critical']){if(!Number.isInteger(counts[name])||counts[name]<0)return infrastructure();severity[name]=counts[name];}
  if(Object.values(severity).reduce((n,x)=>n+x,0)!==counts.total)return infrastructure();
  return{status:counts.total?'vulnerabilities':'pass',total:counts.total,severity,trackedRemediation:backend&&report.vulnerabilities?.['fast-xml-parser']?'BACKEND-XML-20261204':null,blocking:counts.total>0};
}
function source(code,report,b){
  if(![0,1].includes(code)||!Array.isArray(report?.results)||!Array.isArray(report?.errors))return infrastructure();
  if((code===1&&report.results.length===0&&report.errors.length===0)||(code===0&&report.results.length>0))return infrastructure();
  let known=0;for(const x of report.errors){const file=String(x.path||'').replaceAll('\\','/'),type=Array.isArray(x.type)?x.type[0]:x.type;if((b.parserCoverage||[]).some(y=>y.type===type&&(file===y.file||file.endsWith('/'+y.file))))known++;}
  return{status:report.results.length?'findings':report.errors.length?'incomplete-coverage':'pass',findings:report.results.length,diagnostics:report.errors.length,knownParserDiagnostics:known,otherDiagnostics:report.errors.length-known,blocking:report.results.length>0||report.errors.length>0};
}
module.exports={validateBaseline,historyExecution,sourceExecution,secrets,workflows,dependencies,source};
