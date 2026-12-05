'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const file=path.join(__dirname,'proposals/default-branch/free-security-manual.yml'),source=fs.readFileSync(file,'utf8');
test('inactive default-main proposal reads only Dev and cannot publish or deploy',()=>{
 assert(source.includes("github.repository == 'micklehamchurch/website' && github.ref == 'refs/heads/main'"));
 assert(source.includes('ref: Dev'));assert(source.includes('permissions:\n  contents: read'));
 assert(!/\b(?:pages|id-token|actions): write|environment:|azure\/login|functions-action|deploy-pages|git push|upload-artifact|secrets\./i.test(source));
 assert(!source.includes('[no-deploy:pr18-security]'));assert(!source.includes('schedule:'));assert(!fs.existsSync(path.join(__dirname,'../.github/workflows/free-security-manual.yml')));
});
test('inactive dependency configuration preserves the approved Dev target schedules',()=>{
 assert.equal(fs.readFileSync(path.join(__dirname,'proposals/default-branch/dependabot.yml'),'utf8'),fs.readFileSync(path.join(__dirname,'../.github/dependabot.yml'),'utf8'));
});
test('manual proposal action refs are immutable and credentials remain unpersisted',()=>{
 const uses=[...source.matchAll(/uses: ([^\s]+)/g)].map(m=>m[1]);assert.equal(uses.length,3);for(const use of uses)assert.match(use,/@[a-f0-9]{40}$/);
 assert(source.includes('persist-credentials: false'));assert(source.includes('fetch-depth: 0'));assert(source.includes('node .security/check.cjs'));
});
