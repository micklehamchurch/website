'use strict';
const cp=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict');
const directory=path.resolve(process.argv[2]),modulePath=require.resolve('fast-xml-parser',{paths:[directory]});
const cases={
 valid:`const p=new XMLParser({ignoreAttributes:false});const x=p.parse('<EnumerationResults><Blobs><Blob><Name>sample.txt</Name></Blob></Blobs></EnumerationResults>',true);assert.equal(x.EnumerationResults.Blobs.Blob.Name,'sample.txt');`,
 unicode:`const xml=new XMLBuilder({ignoreAttributes:false}).build({root:{'@_xmlns':'urn:fixture',value:'Café & peace'}});assert.equal(XMLValidator.validate(xml),true);assert.equal(new XMLParser({ignoreAttributes:false}).parse(xml,true).root.value,'Café & peace');`,
 attributes:`const xml='<root '+ ' '.repeat(200000)+'="fixture"></root>';assert.notEqual(XMLValidator.validate(xml),true);assert.throws(()=>new XMLParser().parse(xml,true));`,
 stopNodes:`const xml='<root><script>'+ '<a '.repeat(20000);try{new XMLParser({stopNodes:['*.script']}).parse(xml);}catch(error){assert(error instanceof Error);}`
};
for(const[name,source]of Object.entries(cases)){
 const code='const assert=require("node:assert/strict");const{XMLParser,XMLBuilder,XMLValidator}=require('+JSON.stringify(modulePath)+');'+source;
 const r=cp.spawnSync(process.execPath,['--max-old-space-size=128','-e',code],{encoding:'utf8',timeout:8000,maxBuffer:1024*1024});
 if(r.error||r.status!==0){console.error(JSON.stringify({test:name,status:'failed',timeout:!!r.error}));process.exit(1);}
}
console.log(JSON.stringify({xmlRegressions:4,passed:true,syntheticOnly:true,boundedProcesses:true}));
