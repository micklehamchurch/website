const test=require('node:test'),assert=require('node:assert/strict');
const {createFeedbackHandlers,SESSION_MS}=require('../src/feedback');
const {empty}=require('../src/feedback-store');
const principal={auth_typ:'aad',claims:Object.entries({tid:'9188040d-6c67-4c5b-b112-36a304b66dad',oid:'00000000-0000-0000-f978-44e4d44cc925',sub:'AAAAAAAAAAAAAAAAAAAAACmKQtkQPpxJMB93l8aduYc',iss:'https://login.microsoftonline.com/9188040d-6c67-4c5b-b112-36a304b66dad/v2.0'}).map(([typ,val])=>({typ,val}))};
const context={title:'Our History',path:'/website/our-history.html',canonicalPath:'/website/our-history.html'};
function fixture(){let data=empty(),clock=Date.parse('2026-10-18T12:00Z'),queue=Promise.resolve();const store={read:async()=>structuredClone(data),locked:fn=>{const next=queue.then(()=>fn(structuredClone(data),async value=>{data=structuredClone(value);}));queue=next.catch(()=>{});return next;}};const handlers=createFeedbackHandlers({store,now:()=>clock});
 function request(action,{body,admin=false,token,query={},origin='https://micklehamchurch.github.io',identity=principal}={}){const headers=new Headers({'Content-Type':'application/json',Origin:origin});if(admin&&identity)headers.set('x-ms-client-principal',Buffer.from(JSON.stringify(identity)).toString('base64'));if(token)headers.set('Authorization','Bearer '+token);return {method:body===undefined?'GET':'POST',headers,query:new URLSearchParams({action,...query}),body:body===undefined?null:new Blob([JSON.stringify(body)]).stream()};}
 const call=(action,options={})=>handlers[options.admin?'adminHandler':'publicHandler'](request(action,options));
 return {call,handlers,request,read:()=>structuredClone(data),advance:ms=>clock+=ms};
}
async function enable(f,mode='pcc'){assert.equal((await f.call('rotate-code',{admin:true,body:{code:'test-only-review-code-not-live'}})).status,200);assert.equal((await f.call('settings',{admin:true,body:{mode}})).status,200);}
async function join(f,name='Sandra'){const r=await f.call('access',{body:{name,code:'test-only-review-code-not-live'}});assert.equal(r.status,200);return r.jsonBody.token;}
async function topic(f,token,body='Could we include more information about the organ?'){const r=await f.call('create',{token,body:{body,page:context}});assert.equal(r.status,201);return r.jsonBody.id;}

test('production root feedback preserves legacy records and page filters across both base paths',async()=>{
 const f=fixture();await enable(f,'public');
 const old=await f.call('create',{body:{body:'Legacy synthetic feedback',page:context}});
 assert.equal(old.status,201);
 const before=f.read().topics[0];
 const page={title:'Our History',path:'/our-history.html',canonicalPath:'/our-history.html'};
 const next=await f.call('create',{origin:'https://mickleham.church',body:{body:'Production synthetic feedback',page}});
 assert.equal(next.status,201);
 for(const path of ['/our-history.html','/website/our-history.html']){
  const listed=await f.call('topics',{admin:true,query:{page:path}});
  assert.equal(listed.status,200);assert.equal(listed.jsonBody.topics.length,2);
 }
 assert.deepEqual(f.read().topics[0],before);
});

test('production feedback rejects foreign origins and unsafe root paths before storing records',async()=>{
 const f=fixture();await enable(f,'public');
 for(const origin of ['https://mickleham.church.evil.invalid','http://mickleham.church','https://evil.invalid']){
  assert.equal((await f.call('create',{origin,body:{body:'Synthetic feedback',page:context}})).status,403);
 }
 for(const path of ['//evil.invalid/','/../private','/%2e%2e/private','https://evil.invalid/','/admin?token=fixture']){
  assert.equal((await f.call('create',{origin:'https://mickleham.church',body:{body:'Synthetic feedback',page:{title:'Fixture',path,canonicalPath:path}}})).status,400);
 }
 assert.equal(f.read().topics.length,0);
});
test('Off is default, hides feedback, preserves discussions, and Admin keeps access',async()=>{const f=fixture();assert.equal((await f.call('config')).jsonBody.mode,'off');assert.equal((await f.call('topics')).status,403);await enable(f);const token=await join(f),id=await topic(f,token);await f.call('settings',{admin:true,body:{mode:'off'}});assert.equal((await f.call('topic',{token,query:{id}})).status,403);assert.equal((await f.call('topic',{admin:true,query:{id}})).status,200);assert.equal(f.read().topics.length,1);});
test('PCC access stores only a salted verifier and session digest, with expiry and rotation',async()=>{const f=fixture();await enable(f);const token=await join(f);const saved=JSON.stringify(f.read());assert(!saved.includes('test-only-review-code-not-live'));assert(!saved.includes(token));assert.equal((await f.call('topics',{token})).status,200);await f.call('rotate-code',{admin:true,body:{code:'another-test-only-review-code'}});assert.equal((await f.call('topics',{token})).status,401);const other=fixture();await enable(other);const expiring=await join(other);other.advance(SESSION_MS+1);assert.equal((await other.call('topics',{token:expiring})).status,401);});
test('repeated wrong codes are durably limited, including concurrent requests',async()=>{const f=fixture();await enable(f);const attempts=await Promise.all(Array.from({length:12},()=>f.call('access',{body:{name:'Tim',code:'wrong-review-code'}})));assert.equal(attempts.filter(r=>r.status===401).length,10);assert.equal(attempts.filter(r=>r.status===429).length,2);f.advance(5*60000);assert.equal((await f.call('access',{body:{name:'Tim',code:'wrong-review-code'}})).status,401);});
test('topics, reviewer replies, Admin replies and status history use server identity/time/IDs',async()=>{const f=fixture();await enable(f);const sandra=await join(f),tim=await join(f,'Tim'),id=await topic(f,sandra);f.advance(1000);assert.equal((await f.call('reply',{token:tim,query:{id},body:{body:'A photograph would be useful too.'}})).status,201);assert.equal((await f.call('reply',{admin:true,query:{id},body:{body:'I am collecting the information now.'}})).status,201);assert.equal((await f.call('moderate',{admin:true,query:{id},body:{status:'In development',reviewed:true}})).status,200);const data=(await f.call('topic',{token:sandra,query:{id}})).jsonBody.topic;assert.match(data.id,/^[a-f0-9-]{36}$/);assert.equal(data.author.name,'Sandra');assert.equal(data.author.role,'reviewer');assert.equal(data.replies[0].author.name,'Tim');assert.equal(data.replies[1].author.role,'admin');assert.equal(data.status,'In development');assert.equal(data.history[0].author.role,'admin');assert.equal(data.reviewed,true);await f.call('reply',{token:tim,query:{id},body:{body:'Thank you.'}});assert.equal(f.read().topics[0].reviewed,false);});
test('reviewers and forged fields cannot change statuses, settings, moderation or Admin identity',async()=>{const f=fixture();await enable(f);const token=await join(f),id=await topic(f,token);for(const [action,body]of [['moderate',{status:'Done'}],['settings',{mode:'public'}],['rotate-code',{code:'another-test-code'}]]){const r=await f.call(action,{token,query:{id},body});assert(r.status>=400);}
for(const key of ['author','role','status','id','createdAt','reviewed'])assert.equal((await f.call('create',{token,body:{body:'Test',page:context,[key]:'admin'}})).status,400);for(const action of ['config','topics'])assert.equal((await f.call(action,{admin:true,identity:null})).status,401);assert.equal((await f.call('moderate',{admin:true,identity:null,query:{id},body:{status:'Done'}})).status,401);assert.equal(f.read().topics[0].status,'New');});
test('Public mode is submission-only; PCC topics and all reply operations stay private',async()=>{const f=fixture();await enable(f);const token=await join(f),id=await topic(f,token);await f.call('settings',{admin:true,body:{mode:'public'}});assert.equal((await f.call('topics',{token})).status,403);assert.equal((await f.call('topic',{query:{id}})).status,403);const sent=await f.call('create',{body:{body:'The site is helpful.',page:context,name:''}});assert.equal(sent.status,201);assert.equal(f.read().topics[1].author.name,'Visitor');assert.equal(f.read().topics[1].audience,'public');assert.equal((await f.call('reply',{query:{id},body:{body:'Public reply'}})).status,403);await f.call('settings',{admin:true,body:{mode:'pcc'}});const restored=await join(f);const list=(await f.call('topics',{token:restored})).jsonBody.topics;assert.equal(list.length,1);assert.equal(list[0].audience,'pcc');assert.equal((await f.call('topics',{admin:true})).jsonBody.topics.length,2);});
test('moderation is reversible and never deletes feedback on mode changes',async()=>{const f=fixture();await enable(f);const token=await join(f),id=await topic(f,token);await f.call('moderate',{admin:true,query:{id},body:{removed:true}});assert.equal((await f.call('topic',{token,query:{id}})).status,404);assert.equal((await f.call('topics',{token})).jsonBody.topics.length,0);await f.call('moderate',{admin:true,query:{id},body:{removed:false}});assert.equal((await f.call('topic',{token,query:{id}})).status,200);});
test('plain text, origin, path, exact fields, length, payload and spam limits are enforced',async()=>{const f=fixture();await enable(f,'public');for(const body of [{body:'x'.repeat(5001),page:context},{body:'Test',page:{...context,path:'https://evil.example'}},{body:'Test',page:context,website:'spam'},{body:'Test',page:context,email:'not-collected'}])assert.equal((await f.call('create',{body})).status,400);assert.equal((await f.call('create',{origin:'https://evil.example',body:{body:'Test',page:context}})).status,403);const text='<script>alert("test")</script>';await f.call('create',{body:{body:text,page:context}});assert.equal(f.read().topics[0].body,text);assert(!JSON.stringify(f.read()).includes('email'));for(let n=0;n<9;n++)await f.call('create',{body:{body:'Test',page:context}});assert.equal((await f.call('create',{body:{body:'Test',page:context}})).status,429);const req=f.request('create',{body:{body:'x'.repeat(40000),page:context}});assert.equal((await f.handlers.publicHandler(req)).status,413);});
test('search, page/status filters and review count are server-side',async()=>{const f=fixture();await enable(f);const token=await join(f),id=await topic(f,token);await f.call('moderate',{admin:true,query:{id},body:{status:'Planned'}});assert.equal((await f.call('topics',{token,query:{status:'Done'}})).jsonBody.topics.length,0);assert.equal((await f.call('topics',{token,query:{q:'organ',page:context.path}})).jsonBody.topics.length,1);assert.equal((await f.call('config',{admin:true})).jsonBody.newCount,1);assert.deepEqual(Object.keys((await f.call('config')).jsonBody).sort(),['mode','ok','requireCode']);});

test('legacy records keep code required; correct, wrong and omitted code are enforced',async()=>{
 const f=fixture();await enable(f);assert.equal(f.read().requireCode,undefined);assert.equal((await f.call('config')).jsonBody.requireCode,true);
 for(const body of [{name:'Tim',code:'incorrect-code'},{name:'Tim'},{name:'Tim',code:''}])assert.equal((await f.call('access',{body})).status,401);
 await join(f);
});
test('name-only PCC access retains discussions, expiry, role checks, and the stored verifier',async()=>{
 const f=fixture();await enable(f);const originalCode=f.read().code;
 assert.equal((await f.call('settings',{admin:true,body:{requireCode:false}})).status,200);
 assert.deepEqual(f.read().code,originalCode);assert.equal((await f.call('config')).jsonBody.requireCode,false);
 for(const body of [{},{name:''},{name:'   '}])assert.equal((await f.call('access',{body})).status,400);
 const access=await f.call('access',{body:{name:'Sandra'}});assert.equal(access.status,200);assert.equal(access.jsonBody.name,'Sandra');const token=access.jsonBody.token;
 const id=await topic(f,token);assert.equal((await f.call('reply',{token,query:{id},body:{body:'Thank you'}})).status,201);
 assert((await f.call('settings',{token,body:{requireCode:true}})).status>=400);
 assert.equal((await f.call('settings',{admin:true,identity:null,body:{requireCode:false}})).status,401);
 assert.equal((await f.call('settings',{admin:true,body:{requireCode:'false'}})).status,400);
 f.advance(SESSION_MS+1);assert.equal((await f.call('topics',{token})).status,401);
});
test('turning protection back on revokes existing access immediately without deleting code or discussions',async()=>{
 const f=fixture();await enable(f);const code=f.read().code;await f.call('settings',{admin:true,body:{requireCode:false}});
 const token=(await f.call('access',{body:{name:'Sandra'}})).jsonBody.token;const id=await topic(f,token);
 await f.call('settings',{admin:true,body:{requireCode:true}});
 assert.equal((await f.call('topics',{token})).status,401);assert.equal((await f.call('reply',{token,query:{id},body:{body:'Test'}})).status,401);
 assert.equal((await f.call('access',{body:{name:'Sandra'}})).status,401);await join(f);assert.deepEqual(f.read().code,code);assert.equal(f.read().topics.length,1);
 await f.call('settings',{admin:true,body:{requireCode:false}});assert.equal((await f.call('access',{body:{name:'Tim'}})).status,200);
});
test('name-only review needs no configured code; Off overrides access and keeps its requirement',async()=>{
 const f=fixture();await f.call('settings',{admin:true,body:{requireCode:false}});assert.equal((await f.call('access',{body:{name:'Tim'}})).status,403);
 assert.equal((await f.call('settings',{admin:true,body:{mode:'pcc'}})).status,200);
 const token=(await f.call('access',{body:{name:'Tim'}})).jsonBody.token;assert.equal((await f.call('topics',{token})).status,200);
 assert.equal((await f.call('settings',{admin:true,body:{requireCode:true}})).status,400);
 assert.equal((await f.call('config')).jsonBody.requireCode,false);
 await f.call('settings',{admin:true,body:{mode:'off'}});assert.equal((await f.call('topics',{token})).status,403);assert.equal((await f.call('access',{body:{name:'Tim'}})).status,403);assert.equal(f.read().requireCode,false);
});
test('name-only access preserves the durable access throttle',async()=>{
 const f=fixture();await f.call('settings',{admin:true,body:{mode:'pcc',requireCode:false}});
 for(let n=0;n<10;n++)assert.equal((await f.call('access',{body:{name:'Reviewer'}})).status,200);
 assert.equal((await f.call('access',{body:{name:'Reviewer'}})).status,429);
});
