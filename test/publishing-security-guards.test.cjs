'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const base='f922477212b1952bef7eaa39d66e888a032f014b';
const read=f=>fs.readFileSync(f,'utf8').replaceAll('\r\n','\n');
const before=f=>cp.execFileSync('git',['show',base+':'+f],{encoding:'utf8'}).replaceAll('\r\n','\n');
const veto="!(github.event_name == 'push' && contains(github.event.head_commit.message, '[no-deploy:pr18-security]'))";
for(const [name,job]of [['build-content.yml','build'],['deploy-azure-function.yml','deploy']])test('exact deployment veto preserves original restriction: '+name,()=>{
 const f='.github/workflows/'+name,current=read(f),original=before(f),line=s=>s.slice(s.indexOf('\n  '+job+':\n')).split('\n').find(l=>l.startsWith('    if: '));
 assert.equal(line(current),'    if: '+'$'+'{{ '+veto+' && ('+line(original).slice(8)+') }}');
 assert.equal(current.split('\non:')[1].split('\npermissions:')[0],original.split('\non:')[1].split('\npermissions:')[0]);
 if(job==='build'){const normalized=require('./helpers/workflow-security-snapshot.cjs')(f,current);assert.equal(normalized.slice(normalized.indexOf('\n  restore:\n')),original.slice(original.indexOf('\n  restore:\n')));}
});
test('marker is a current-push deployment veto, never a security skip or inherited flag',()=>{
 const pages=read('.github/workflows/build-content.yml'),azure=read('.github/workflows/deploy-azure-function.yml');
 for(const s of [pages,azure]){assert(s.includes(veto));assert(!s.includes('github.event.commits'));assert(!s.includes('github.event.pull_request.body'));}
 for(const f of ['.github/workflows/free-security.yml','.github/workflows/production-validation.yml'])assert(!read(f).includes('[no-deploy:pr18-security]'));
 const deploy=(event,message,original)=>!(event==='push'&&message.includes('[no-deploy:pr18-security]'))&&original;
 assert.equal(deploy('push','Security merge [no-deploy:pr18-security]',true),false);
 assert.equal(deploy('push','Next ordinary content update',true),true);
 assert.equal(deploy('workflow_dispatch','[no-deploy:pr18-security]',true),true);
 for(const event of ['push','workflow_dispatch'])for(const message of ['ordinary','[no-deploy:pr18-security]'])assert.equal(deploy(event,message,false),false);
});
test('writer authentication is temporary, scoped and preserves generated-content destination',()=>{
 const s=read('.github/workflows/build-content.yml');
 assert(s.includes('          fetch-depth: 0\n          persist-credentials: false'));
 assert(s.includes('          GH_TOKEN: '+'$'+'{{ github.token }}'));
 assert(s.includes('git -c credential.helper= -c http.extraheader= push origin HEAD:Dev'));
 assert(s.includes("trap 'rm -f -- \"$auth_helper\"' EXIT"));
 assert(s.includes('Build Dev website content [skip pages]'));
 assert(!s.includes('https://$GH_TOKEN')&&!s.includes('https://${GH_TOKEN}'));
});
