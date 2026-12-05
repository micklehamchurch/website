'use strict';
const{test}=require('node:test'),assert=require('node:assert/strict'),p=require('./report-policy.cjs'),baseline=require('./known-findings.json');
const clone=x=>structuredClone(x),b=baseline.historicalSecrets[0];
const known=()=>({Fingerprint:b.fingerprint,Commit:b.commit,File:b.file,RuleID:b.rule,StartLine:b.startLine,EndLine:b.endLine});
test('documented verifier remains blocking until explicit acceptance',()=>{const pending=clone(baseline);pending.historicalSecrets[0].accepted=false;const r=p.secrets(1,[known()],pending);assert.equal(r.status,'known-pending-acceptance');assert.equal(r.newFindings,0);assert(r.blocking);});
test('reviewed exact record can be accepted without broad matching',()=>{const x=clone(baseline);x.historicalSecrets[0].accepted=true;const r=p.secrets(1,[known()],x);assert.equal(r.knownAccepted,1);assert(!r.blocking);});
for(const field of ['Commit','File','RuleID','StartLine','EndLine','Fingerprint'])test('changed '+field+' is a new exposure even with same fingerprint',()=>{const x=known();x[field]=typeof x[field]==='number'?99:'new-value';const accepted=clone(baseline);accepted.historicalSecrets[0].accepted=true;const r=p.secrets(1,[x],accepted);assert.equal(r.newFindings,1);assert(r.blocking);});
test('new finding beside accepted historical record remains blocking',()=>{const x=clone(baseline);x.historicalSecrets[0].accepted=true;const fresh={...known(),Commit:'f'.repeat(40)};const r=p.secrets(1,[known(),fresh],x);assert.equal(r.knownAccepted,1);assert.equal(r.newFindings,1);assert(r.blocking);});
test('missing or inconsistent secret report fails closed',()=>{for(const [code,report]of [[2,[]],[1,[]],[0,[known()]],[1,null]])assert.equal(p.secrets(code,report,baseline).status,'infrastructure-failure');});
test('duplicate and wildcard baselines are rejected',()=>{const x=clone(baseline);x.historicalSecrets.push(clone(b));assert.throws(()=>p.validateBaseline(x));x.historicalSecrets=[{...b,file:'admin/*'}];assert.throws(()=>p.validateBaseline(x));});
test('zizmor exit14 is findings rather than scanner infrastructure failure',()=>{const r=p.workflows(14,[{ident:'unpinned-uses'}]);assert.equal(r.status,'findings');assert(r.blocking);});
test('zizmor execution errors and missing reports are infrastructure failures',()=>{for(const [code,report]of [[1,[]],[2,[]],[3,[]],[14,null]])assert.equal(p.workflows(code,report).status,'infrastructure-failure');});
test('known parser diagnostics remain visible and blocking',()=>{const r=p.source(0,{results:[],errors:[{type:['PartialParsing'],path:'build-search-index.js'},{type:['PartialParsing'],path:'new-file.js'}]},baseline);assert.equal(r.status,'incomplete-coverage');assert.equal(r.knownParserDiagnostics,1);assert.equal(r.otherDiagnostics,1);assert(r.blocking);});
test('backend advisory is tracked and cannot be converted into pass',()=>{const x={metadata:{vulnerabilities:{info:0,low:0,moderate:1,high:0,critical:0,total:1}},vulnerabilities:{'fast-xml-parser':{}}};const r=p.dependencies(1,x,true);assert.equal(r.trackedRemediation,'BACKEND-XML-20261204');assert(r.blocking);assert.equal(p.dependencies(0,x,true).status,'infrastructure-failure');});
test('npm service errors are not vulnerabilities',()=>{assert.equal(p.dependencies(1,{error:{code:'EAI_AGAIN'}}).status,'infrastructure-failure');});
test('inconsistent Semgrep exits and npm totals cannot report success',()=>{assert.equal(p.source(1,{results:[],errors:[]},baseline).status,'infrastructure-failure');assert.equal(p.source(0,{results:[{}],errors:[]},baseline).status,'infrastructure-failure');assert.equal(p.dependencies(0,{metadata:{vulnerabilities:{info:0,low:0,moderate:1,high:0,critical:0,total:0}}}).status,'infrastructure-failure');});
test('redacted summaries cannot contain secret/report payloads',()=>{const payload={...known(),Secret:'never-print-this-value',Match:'private-line'};const s=JSON.stringify(p.secrets(1,[payload],baseline));assert(!s.includes(payload.Secret));assert(!s.includes(payload.Match));});

test('completed history scans accept ordinary progress and finding exit codes',()=>{
  for(const status of [0,1])assert.equal(p.historyExecution({status,stdout:'',stderr:'INF 650 commits scanned.\nINF scanned text.\n'+(status?'WRN leaks found: 1':'INF no leaks found')}),null);
  assert.equal(p.historyExecution({status:0,stdout:'INF 1 commit scanned.',stderr:''}),null);
});

test('Git and converter failures cannot pass even when a report and completion exist',()=>{
  for(const status of [0,1])for(const failure of [
    'ERR [git] fatal: unable to read files to diff',
    'astextplain: docx2txt.exe: command not found',
    'ERR error="stderr is not empty"',
    '\u001b[31mERROR\u001b[0m Git revision unavailable',
    'fatal: bad revision',
  ]){
    const result=p.historyExecution({status,stdout:'',stderr:failure+'\nINF 7 commits scanned.\nINF no leaks found'});
    assert.equal(result.status,'infrastructure-failure');assert.equal(result.reason,'history-execution-failed');assert(result.blocking);
  }
});

test('missing and zero-commit completion are incomplete coverage, not a clean scan',()=>{
  for(const log of ['', 'INF no leaks found', 'INF 0 commits scanned.']){
    const result=p.historyExecution({status:0,stderr:log});assert.equal(result.reason,'history-scan-incomplete');assert(result.blocking);
  }
});

test('failed, interrupted and unstarted history processes fail closed with redacted diagnostics',()=>{
  for(const result of [null,{status:2},{status:null},{status:0,error:Error('private-detail-never-log')},{status:0,signal:'SIGTERM'}]){
    const summary=p.historyExecution(result);assert(summary.blocking);assert(!JSON.stringify(summary).includes('private-detail-never-log'));
  }
});

test('history execution failure cannot be overridden by an empty clean secret report',()=>{
  const summary=p.historyExecution({status:0,stderr:'ERR [git] private-detail-never-log\nINF 1 commits scanned.'})||p.secrets(0,[],baseline);
  assert(summary.blocking);assert.equal(summary.status,'infrastructure-failure');assert(!JSON.stringify(summary).includes('private-detail-never-log'));
});

test('all history and incremental scanners disable converters without suppressing secret rules',()=>{
  const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'run-checks.cjs'),'utf8');
  assert(source.includes("let revisionRange='--all --no-textconv'"));assert(source.includes("e.before+'..'+e.after+' --no-textconv'"));
  assert(source.includes('policy.historyExecution(r)||policy.secrets('));assert(source.includes('--redact=100'));assert(!source.includes('--ignore-gitleaks-allow'));
});

test('parser failures outside the exact AST recovery contract remain blocking',()=>{
  for(const type of ['LexicalError','ParseError','PartialParsing']){
    const result=p.source(0,{results:[],errors:[{type:[type],path:'new-source.js'}]},baseline);
    assert.equal(result.status,'incomplete-coverage');assert.equal(result.otherDiagnostics,1);assert(result.blocking);
  }
});

test('source scan must prove nonempty scanned paths before a clean result can pass',()=>{
  for(const report of [null,{}, {paths:{}},{paths:{scanned:[]}}]){
    const result=p.sourceExecution({status:0},report);assert(result.blocking);assert.equal(result.reason,'source-scan-incomplete');
  }
  assert.equal(p.sourceExecution({status:0},{paths:{scanned:['source.js']}}),null);
});

test('source process errors and cancellation cannot pass with an otherwise valid report',()=>{
  for(const result of [{status:127},{status:null},{status:0,error:Error('private-detail-never-log')},{status:0,signal:'SIGTERM'}]){
    const summary=p.sourceExecution(result,{paths:{scanned:['source.js']}});assert(summary.blocking);assert.equal(summary.reason,'source-execution-failed');assert(!JSON.stringify(summary).includes('private-detail-never-log'));
  }
});
