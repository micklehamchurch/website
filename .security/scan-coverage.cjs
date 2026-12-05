'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process');
const acorn=require('acorn'),astring=require('astring');
const {RegExpParser}=require('@eslint-community/regexpp');
const supported=new Set(['build-search-index.js','scripts/build-home-hero-images.cjs','scripts/check-bible-touch.cjs']);
const reviewedRules='be479c00c8315de2d08a06bc664864e4e8b987e01e8f32a6a188afb296322755';
function regexSemantics(pattern,flags){const ast=new RegExpParser({ecmaVersion:2025}).parseLiteral('/'+pattern+'/'+flags);return JSON.stringify(ast,(key,value)=>['parent','start','end','raw','references','resolved'].includes(key)?undefined:value);}
function canonical(ast){return JSON.stringify(ast,function(key,value){if(key==='regex'&&this.type==='Literal')return regexSemantics(value.pattern,value.flags);return['start','end','loc','range'].includes(key)||(key==='raw'&&this.type==='Literal')?undefined:typeof value==='bigint'?'bigint:'+value:value;});}
function equivalentCopy(source){
 const options={ecmaVersion:'latest',sourceType:'script',allowHashBang:true};
 const before=acorn.parse(source,options);
 const generator={...astring.GENERATOR,Literal(node,state){if(node.regex){state.write('(');if(node.regex.pattern.includes('<!--')){const pattern=node.regex.pattern.replaceAll('<!--','<\\x21--');if(regexSemantics(pattern,node.regex.flags)!==regexSemantics(node.regex.pattern,node.regex.flags))throw Error('Regex semantics differ');node={...node,raw:'/'+pattern+'/'+node.regex.flags};}}astring.GENERATOR.Literal.call(this,node,state);if(node.regex)state.write(')');}};
 const formatted=astring.generate(before,{generator}),after=acorn.parse(formatted,options);
 if(canonical(before)!==canonical(after))throw Error('AST mismatch');
 return formatted;
}
function relativeFile(file,root){const normalized=String(file||'').replaceAll('\\','/'),absolute=path.resolve(normalized);const relative=path.relative(root,absolute).split(path.sep).join('/');if(supported.has(normalized))return normalized;if(supported.has(relative))return relative;throw Error('Unreviewed parser diagnostic');}
function supplement(report,{root,reports,rules,env}){
 if(!Array.isArray(report.errors)||!Array.isArray(report.results))throw Error('Invalid source report');
 if(!report.errors.length)return{report,coveredFiles:0,originalDiagnostics:0,resolvedFiles:0};
 const ruleHash=crypto.createHash('sha256').update(fs.readFileSync(rules,'utf8').replaceAll('\r\n','\n')).digest('hex');
 if(ruleHash!==reviewedRules)throw Error('Rules require renewed fallback review');
 const files=new Set();
 for(const error of report.errors){if((Array.isArray(error.type)?error.type[0]:error.type)!=='PartialParsing')throw Error('Non-parser diagnostic');files.add(relativeFile(error.path,root));}
 const directory=path.join(reports,'ast-equivalent-source');fs.mkdirSync(directory,{mode:0o700});
 const targets=[];
 for(const file of files){const original=path.join(root,file);if(!fs.lstatSync(original).isFile()||fs.lstatSync(original).isSymbolicLink())throw Error('Invalid source file');
  const target=path.join(directory,file);fs.mkdirSync(path.dirname(target),{recursive:true,mode:0o700});fs.writeFileSync(target,equivalentCopy(fs.readFileSync(original,'utf8')),{flag:'wx',mode:0o600});targets.push(target);
 }
 const output=path.join(reports,'source-equivalent.json');
 const scan=cp.spawnSync('semgrep',['scan','--metrics=off','--disable-version-check','--error','--no-git-ignore','--config',rules,'--json','--output',output,...targets],{cwd:root,env,encoding:'utf8',maxBuffer:32*1024*1024});
 fs.writeFileSync(path.join(reports,'source-equivalent.log'),(scan.stdout||'')+(scan.stderr||''),{mode:0o600});
 if(scan.error||![0,1].includes(scan.status))throw Error('Supplemental scanner failure');
 const supplemental=JSON.parse(fs.readFileSync(output));
 if(!Array.isArray(supplemental.results)||!Array.isArray(supplemental.errors)||supplemental.paths?.scanned?.length!==files.size)throw Error('Supplemental coverage incomplete');
 if((scan.status===1)!==(supplemental.results.length>0))throw Error('Supplemental exit mismatch');
 const unresolved=new Set();
 const errors=supplemental.errors.map(error=>{const file=path.relative(directory,path.resolve(error.path)).split(path.sep).join('/');if(!files.has(file))throw Error('Unmapped coverage diagnostic');unresolved.add(file);return{...error,path:file};});
 return{report:{...report,results:[...report.results,...supplemental.results],errors},coveredFiles:files.size,originalDiagnostics:report.errors.length,resolvedFiles:files.size-unresolved.size};
}
module.exports={equivalentCopy,canonical,supplement,relativeFile,regexSemantics};
