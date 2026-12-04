'use strict';
// No raw scan output, source lines, credentials or private values enter CI logs.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),reports=path.resolve(process.env.SECURITY_REPORT_DIR||'.'),tools=process.env.SECURITY_TOOLS_DIR;
if(!tools||!process.env.SECURITY_REPORT_DIR)throw Error('Explicit tool and restricted report directories required');
if(reports===root||reports.startsWith(root+path.sep))throw Error('Reports must remain outside the repository');fs.mkdirSync(reports,{recursive:true,mode:0o700});
const env={...process.env,SEMGREP_SEND_METRICS:'off',SEMGREP_ENABLE_VERSION_CHECK:'0',GIT_TERMINAL_PROMPT:'0'};for(const k of ['GH_TOKEN','GITHUB_TOKEN','SEMGREP_APP_TOKEN'])delete env[k];
let failed=false;function run(name,exe,args,cwd=root){const result=cp.spawnSync(exe,args,{cwd,env,encoding:'utf8',maxBuffer:32*1024*1024});fs.writeFileSync(path.join(reports,name+'.log'),(result.stdout||'')+(result.stderr||''),{mode:0o600});const status=result.error||result.status===null?'infrastructure-failure':result.status===0?'pass':'findings-or-validation-failure';if(status!=='pass')failed=true;console.log(JSON.stringify({check:name,status,exitCode:result.status}));}
let revisionRange='--all';
if(process.env.GITHUB_EVENT_NAME==='push'){
 const event=JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH));
 if(!/^[a-f0-9]{40}$/.test(event.before)||!/^[a-f0-9]{40}$/.test(event.after))throw Error('Invalid push revisions');
 if(!/^0{40}$/.test(event.before))revisionRange=event.before+'..'+event.after;
}
run('secrets',path.join(tools,'gitleaks'),['git',root,'--log-opts='+revisionRange,'--redact=100','--no-banner','--report-format=json','--report-path='+path.join(reports,'secrets.json')]);
if(process.env.GITHUB_EVENT_NAME!=='push'){
run('source','semgrep',['scan','--metrics=off','--disable-version-check','--error','--config',path.join(__dirname,'semgrep.yml'),'--json','--output',path.join(reports,'source.json'),'.']);
try{const source=JSON.parse(fs.readFileSync(path.join(reports,'source.json')));if(source.errors.length){failed=true;console.log(JSON.stringify({check:'source-coverage',status:'incomplete',diagnostics:source.errors.length}));}}catch{failed=true;console.log(JSON.stringify({check:'source-coverage',status:'report-unavailable'}));}
run('workflows-syntax',path.join(tools,'actionlint'),['-shellcheck=','-pyflakes=','-oneline']);
run('workflows-security',path.join(tools,'zizmor'),['--offline','--format=json','.github']);
const npm=[process.env.npm_execpath,path.join(path.dirname(process.execPath),'node_modules/npm/bin/npm-cli.js'),path.resolve(path.dirname(process.execPath),'../lib/node_modules/npm/bin/npm-cli.js')].find(p=>p&&fs.existsSync(p));
if(!npm)throw Error('npm CLI unavailable; dependency checks cannot be skipped');
for(const [name,dir]of [['frontend',root],['backend',path.join(root,'azure-function')]])run('dependencies-'+name,process.execPath,[npm,'audit','--package-lock-only','--json'],dir);
}
process.exitCode=failed?1:0;
