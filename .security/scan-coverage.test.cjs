'use strict';
const{test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const{equivalentCopy,relativeFile}=require('./scan-coverage.cjs');
for(const file of ['build-search-index.js','scripts/build-home-hero-images.cjs','scripts/check-bible-touch.cjs'])test('JS structure and regex semantics survive scanner formatting: '+file,()=>{const original=path.resolve(__dirname,'..',file),before=fs.readFileSync(original,'utf8');assert(equivalentCopy(before).length);assert.equal(fs.readFileSync(original,'utf8'),before);});
test('compact ternary is formatted without replacing its AST or following security sentinel',()=>{const result=equivalentCopy('const x=flag?.82:.2; eval(input);');assert.match(result,/flag \? \.82/);assert.match(result,/eval\(input\)/);});
test('directives, regex, template strings and bigint remain equivalent',()=>{assert(equivalentCopy('"use strict"; const rx=/<!--.*?-->/g; const n=12n; const text=`${n}`;').includes('use strict'));});
test('raw tagged-template content remains part of the equivalence proof',()=>{const {canonical}=require('./scan-coverage.cjs');assert.notEqual(canonical({type:'TemplateElement',value:{raw:'\\n',cooked:'\n'}}),canonical({type:'TemplateElement',value:{raw:'\n',cooked:'\n'}}));assert(equivalentCopy('const value=String.raw`\\n`;').includes('String.raw'));});
test('invalid JavaScript is rejected rather than skipped',()=>assert.throws(()=>equivalentCopy('const = ;')));
test('unreviewed files and traversal cannot receive a coverage waiver',()=>{assert.throws(()=>relativeFile('../unknown.js',path.resolve(__dirname,'..')));assert.throws(()=>relativeFile('admin/unknown.js',path.resolve(__dirname,'..')));});
test('regex escape preserves matching semantics but never masks flag changes',()=>{const{regexSemantics}=require('./scan-coverage.cjs');assert.equal(regexSemantics('<!--[\\s\\S]*?-->','g'),regexSemantics('<\\x21--[\\s\\S]*?-->','g'));assert.notEqual(regexSemantics('<!--','g'),regexSemantics('<!--','i'));});
test('regex workaround leaves ordinary strings and source text intact',()=>{const copy=equivalentCopy('const text="<!--"; const rx=/<!--/g;');assert.match(copy,/text = "<!--"/);assert.match(copy,/\\x21/);});
test('Semgrep detects all four unsafe sentinels after all three formerly unreadable files',()=>{
 const cp=require('node:child_process'),parent=process.env.SECURITY_TEST_TEMP;
 assert(parent,'Explicit restricted security-test directory required');fs.mkdirSync(parent,{recursive:true,mode:0o700});const directory=fs.mkdtempSync(path.join(parent,'parser-sentinels-'));
 const files=[];
 for(const file of ['build-search-index.js','scripts/build-home-hero-images.cjs','scripts/check-bible-touch.cjs']){const source=fs.readFileSync(path.resolve(__dirname,'..',file),'utf8')+'\neval(input); process.env.NODE_TLS_REJECT_UNAUTHORIZED="0"; spawn("tool",[],{shell:true}); console.log(accessToken);\n';const target=path.join(directory,path.basename(file));fs.writeFileSync(target,equivalentCopy(source),{mode:0o600});files.push(target);}
 const output=path.join(directory,'results.json'),r=cp.spawnSync('semgrep',['scan','--metrics=off','--disable-version-check','--error','--no-git-ignore','--config',path.join(__dirname,'semgrep.yml'),'--json','--output',output,...files],{encoding:'utf8',maxBuffer:8*1024*1024});
 assert.equal(r.status,1,'Unsafe synthetic scan must fail');const report=JSON.parse(fs.readFileSync(output));assert.equal(report.errors.length,0);assert.equal(report.paths.scanned.length,3);for(const file of files)assert.equal(new Set(report.results.filter(x=>path.resolve(x.path)===file).map(x=>x.check_id)).size,4);
});
