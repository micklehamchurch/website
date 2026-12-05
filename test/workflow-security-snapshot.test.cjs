'use strict';
const{test}=require('node:test'),assert=require('node:assert/strict'),normalize=require('./helpers/workflow-security-snapshot.cjs');
const file='.github/workflows/build-content.yml';
test('exact approved permission relocation preserves the old effective grant snapshot',()=>{const text='permissions:\n  contents: read\n\nconcurrency:\n  group: test\njobs:\n  build:\n    permissions:\n      contents: write\n      pages: write\n      actions: read\n      id-token: write\n';const old=normalize(file,text);assert.match(old,/permissions:\n  contents: write\n  pages: write/);assert(!old.includes('build:\n    permissions:'));});
test('missing or broadened job grants cannot be normalized away',()=>{for(const grant of ['contents: read','packages: write']){const text='permissions:\n  contents: read\n\nconcurrency:\njobs:\n  build:\n    permissions:\n      '+grant+'\n';assert.equal(normalize(file,text),text);}});
test('credential, trigger and unknown action changes remain visible',()=>{const text='on: workflow_dispatch\n          persist-credentials: false\n        uses: actions/checkout@'+'f'.repeat(40);assert.equal(normalize(file,text),text);});

test('only exact reviewed credential/guard hunks can normalize; changed or duplicated hunks remain detectable',()=>{
 const deltas=require('./helpers/approved-publishing-security-deltas.json');
 for(const d of deltas){assert.equal(normalize(d.file,d.after),d.before);assert.notEqual(normalize(d.file,d.after+'\n'+d.after),d.before);const changed=d.after.replace(/false|write|push|Dev|GH_TOKEN/,'UNREVIEWED');assert.notEqual(changed,d.after);assert.notEqual(normalize(d.file,changed),d.before);}
});
