'use strict';
// Snapshot compatibility for precisely the three reviewed immutable references.
// Unknown SHAs and all other workflow text remain unchanged and fail comparison.
const approved=new Map([
 ['actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4','actions/checkout@v4'],
 ['actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020 # v4','actions/setup-node@v4'],
 ['actions/upload-artifact@b7c566a772e6b6bfb58ed0dc250532a479d7789f # v6','actions/upload-artifact@v6']
]);
module.exports=(file,text)=>file!=='.github/workflows/production-validation.yml'?text:text.replace(/^(\s*(?:- )?uses: )([^\r\n]+)$/gm,(line,prefix,ref)=>approved.has(ref)?prefix+approved.get(ref):line);
