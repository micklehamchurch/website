(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./image-preview'));else root.churchClergyImageURL=factory(root.churchAdminImagePreview);})(globalThis,preview=>{
  return function imageURL(src,headSha){
    if(/^assets\/images\/clergy\/uploads\/[a-f0-9-]+-(1600|360)\.jpg$/.test(src)&&/^[a-f0-9]{40}$/.test(headSha)){
      return preview('archive',src,headSha);
    }
    if(/^assets\/images\/clergy\/(?:uploads\/)?[a-zA-Z0-9-]+\.jpg$/.test(src))return '../'+src;
    return '';
  };
});
