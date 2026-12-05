'use strict';
// Raw reports remain outside source; only allowlisted counters reach CI logs.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),policy=require('./report-policy.cjs');
const root=path.resolve(__dirname,'..'),reports=path.resolve(process.env.SECURITY_REPORT_DIR||'.'),tools=process.env.SECURITY_TOOLS_DIR;
if(!tools||!process.env.SECURITY_REPORT_DIR||reports===root||reports.startsWith(root+path.sep)){console.error('Explicit tools and restricted reports outside source required.');process.exit(1);}
fs.mkdirSync(reports,{recursive:true,mode:0o700});
const baseline=JSON.parse(fs.readFileSync(path.join(__dirname,'known-findings.json')));policy.validateBaseline(baseline);
const env={...process.env,SEMGREP_SEND_METRICS:'off',SEMGREP_ENABLE_VERSION_CHECK:'0',GIT_TERMINAL_PROMPT:'0'};for(const k of ['GH_TOKEN','GITHUB_TOKEN','SEMGREP_APP_TOKEN'])delete env[k];
const results=[];
function run(check,exe,args,classify,cwd=root){try{const r=cp.spawnSync(exe,args,{cwd,env,encoding:'utf8',maxBuffer:32*1024*1024});fs.writeFileSync(path.join(reports,check+'.log'),(r.stdout||'')+(r.stderr||''),{mode:0o600});const summary=r.error||r.status===null?{status:'infrastructure-failure',blocking:true}:classify(r);const safe={check,exitCode:r.status,...summary};results.push(safe);console.log(JSON.stringify(safe));}catch{const safe={check,status:'report-or-policy-failure',blocking:true};results.push(safe);console.log(JSON.stringify(safe));}}
const json=name=>JSON.parse(fs.readFileSync(path.join(reports,name)));
let revisionRange='--all --no-textconv';
if(process.env.GITHUB_EVENT_NAME==='push'){const e=JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH));if(!/^[a-f0-9]{40}$/.test(e.before)||!/^[a-f0-9]{40}$/.test(e.after))throw Error('Invalid push revisions');if(!/^0{40}$/.test(e.before))revisionRange=e.before+'..'+e.after+' --no-textconv';}
run('secrets',path.join(tools,'gitleaks'),['git',root,'--log-opts='+revisionRange,'--redact=100','--no-banner','--report-format=json','--report-path='+path.join(reports,'secrets.json')],r=>policy.historyExecution(r)||policy.secrets(r.status,json('secrets.json'),baseline));
if(process.env.GITHUB_EVENT_NAME!=='push'){
 run('source','semgrep',['scan','--metrics=off','--disable-version-check','--error','--config',path.join(__dirname,'semgrep.yml'),'--json','--output',path.join(reports,'source.json'),'.'],r=>{
  if(![0,1].includes(r.status))return{status:'infrastructure-failure',reason:'source-execution-failed',blocking:true};
  const original=json('source.json'),execution=policy.sourceExecution(r,original);if(execution)return execution;
  const initial=policy.source(r.status,original,baseline);
  if(initial.status==='infrastructure-failure')return initial;
  const supplemental=require('./scan-coverage.cjs').supplement(original,{root,reports,rules:path.join(__dirname,'semgrep.yml'),env});
  const summary=policy.source(supplemental.report.results.length?1:0,supplemental.report,baseline);
  return{...summary,originalDiagnostics:supplemental.originalDiagnostics,astEquivalentFiles:supplemental.coveredFiles,resolvedParserFiles:supplemental.resolvedFiles};
 });
 run('workflows-syntax',path.join(tools,'actionlint'),['-shellcheck=','-pyflakes=','-oneline'],r=>({status:r.status===0?'pass':'validation-failure',blocking:r.status!==0}));
 run('workflows-security',path.join(tools,'zizmor'),['--offline','--format=json','.github'],r=>policy.workflows(r.status,JSON.parse(r.stdout)));
 const npm=[process.env.npm_execpath,path.join(path.dirname(process.execPath),'node_modules/npm/bin/npm-cli.js'),path.resolve(path.dirname(process.execPath),'../lib/node_modules/npm/bin/npm-cli.js')].find(p=>p&&fs.existsSync(p));
 if(!npm){results.push({check:'dependencies',status:'infrastructure-failure',blocking:true});console.log(JSON.stringify(results.at(-1)));}
 else for(const[name,dir]of [['frontend',root],['backend',path.join(root,'azure-function')],['security-tools',__dirname]])run('dependencies-'+name,process.execPath,[npm,'audit','--package-lock-only','--json'],r=>policy.dependencies(r.status,JSON.parse(r.stdout),name==='backend'),dir);
}
fs.writeFileSync(path.join(reports,'redacted-summary.json'),JSON.stringify(results,null,2),{mode:0o600});process.exitCode=results.some(r=>r.blocking)?1:0;
