'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),reports=process.env.SECURITY_REPORT_DIR;
if(!reports||path.resolve(reports).startsWith(root+path.sep))throw Error('Restricted report directory required');
const proposal=path.join(__dirname,'proposals/backend-xml'),manifest=JSON.parse(fs.readFileSync(path.join(proposal,'manifest.json'))),fixture=path.join(reports,'backend-proposal-fixture'),target=path.join(fixture,'azure-function');
fs.mkdirSync(reports,{recursive:true,mode:0o700});if(fs.existsSync(fixture))throw Error('Preserve previous fixture');
const hash=b=>crypto.createHash('sha256').update(b.toString('utf8').replaceAll('\r\n','\n')).digest('hex');
for(const f of manifest.files){if(!['package.json','package-lock.json'].includes(f.name)||hash(fs.readFileSync(path.join(root,'azure-function',f.name)))!==f.beforeSha256||hash(fs.readFileSync(path.join(proposal,f.name)))!==f.afterSha256)throw Error('Proposal preimage differs');}
fs.cpSync(path.join(root,'azure-function'),target,{recursive:true,filter:p=>!p.split(path.sep).includes('node_modules')});
for(const dir of ['_content','_sync','test','admin'])if(fs.existsSync(path.join(root,dir)))fs.cpSync(path.join(root,dir),path.join(fixture,dir),{recursive:true,filter:p=>!p.split(path.sep).includes('node_modules')});
for(const name of ['events.json','parish-albums.json'])fs.copyFileSync(path.join(root,name),path.join(fixture,name));
for(const f of manifest.files)fs.copyFileSync(path.join(proposal,f.name),path.join(target,f.name));
const before=JSON.parse(fs.readFileSync(path.join(root,'azure-function/package-lock.json'))),after=JSON.parse(fs.readFileSync(path.join(target,'package-lock.json')));
const changed=[...new Set([...Object.keys(before.packages),...Object.keys(after.packages)])].filter(k=>JSON.stringify(before.packages[k])!==JSON.stringify(after.packages[k]));
const allowed=new Set(['fast-xml-parser','fast-xml-builder','is-unsafe','strnum','xml-naming'].map(n=>'node_modules/'+n));if(changed.some(k=>!allowed.has(k)))throw Error('Unrelated dependency difference');
const npm=[process.env.npm_execpath,path.join(path.dirname(process.execPath),'node_modules/npm/bin/npm-cli.js'),path.resolve(path.dirname(process.execPath),'../lib/node_modules/npm/bin/npm-cli.js')].find(p=>p&&fs.existsSync(p));if(!npm)throw Error('npm unavailable');
const env={};for(const key of ['PATH','Path','SystemRoot','WINDIR','TEMP','TMP','TMPDIR'])if(process.env[key])env[key]=process.env[key];
env.AZURE_CONFIG_DIR=path.join(fixture,'empty-azure-config');env.AZURE_TOKEN_CREDENTIALS='EnvironmentCredential';env.GIT_TERMINAL_PROMPT='0';
function run(name,args){const r=cp.spawnSync(process.execPath,args,{cwd:target,env,encoding:'utf8',timeout:180000,maxBuffer:16*1024*1024});fs.writeFileSync(path.join(reports,'backend-proposal-'+name+'.log'),(r.stdout||'')+(r.stderr||''),{mode:0o600});if(r.error||r.status!==0){console.error(JSON.stringify({check:'backend-proposal-'+name,status:'failed',exitCode:r.status}));process.exit(1);}return r.stdout;}
run('install',[npm,'ci','--ignore-scripts','--no-fund']);const audit=JSON.parse(run('audit',[npm,'audit','--json']));if(audit.metadata.vulnerabilities.total!==0)throw Error('Proposal audit not clean');
run('xml-regressions',[path.join(__dirname,'backend-xml-regression.cjs'),target]);
const api=run('api-tests',['--test','--test-reporter=tap']);
const counts=Object.fromEntries([...api.matchAll(/^# (tests|pass|fail) (\d+)$/gm)].map(m=>[m[1],Number(m[2])]));if(!counts.tests||counts.pass!==counts.tests||counts.fail!==0)throw Error('Incomplete API test evidence');
let preservedFiles=0;
function verifySource(dir,relative=''){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){if(entry.name==='node_modules')continue;const name=path.join(relative,entry.name),source=path.join(dir,entry.name);if(entry.isDirectory())verifySource(source,name);else if(!['package.json','package-lock.json'].includes(name)){if(!fs.readFileSync(source).equals(fs.readFileSync(path.join(target,name))))throw Error('Unrelated backend source/config changed');preservedFiles++;}}}
verifySource(path.join(root,'azure-function'));
const result={status:'pass',proposalOnly:true,changedRuntimeDependencies:changed.length,vulnerabilities:0,xmlRegressions:4,apiTests:counts.tests,apiTestsPassed:true,preservedBackendFiles:preservedFiles,noProductionCredentials:true,deployed:false};fs.writeFileSync(path.join(reports,'backend-proposal-summary.json'),JSON.stringify(result,null,2),{mode:0o600});console.log(JSON.stringify(result));
