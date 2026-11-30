((root) => {
  const marker = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7#church-preview/';
  const scopes = {
    archive: 'churchClergyApi',
    albums: 'churchPhotoAlbumsApi',
    contacts: 'churchContactsApi'
  };
  function previewURL(section, path, head) {
    return Object.hasOwn(scopes, section) && /^[a-f0-9]{40}$/.test(head || '')
      ? marker + [section, head, encodeURIComponent(path)].join('/')
      : '../' + path;
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = previewURL;
    return;
  }
  root.churchAdminImagePreview = previewURL;

  const entries = new Map();
  const images = new Map();
  let active = 0;
  function render(entry, img) {
    if (entry.url) img.src = entry.url;
    if (entry.failed) {
      img.removeAttribute('src');
      img.title = 'Photograph preview unavailable. Reload the shared version to retry.';
    }
  }
  function startPreviews() {
    for (const entry of entries.values()) {
      if (active >= 4) return;
      if (entry.controller) continue;
      entry.controller = new AbortController();
      const signal = entry.controller.signal;
      const timeout = setTimeout(() => entry.controller.abort(), 30000);
      active++;
      Promise.resolve().then(() => {
        const [section, , path] = entry.key.slice(marker.length).split('/');
        return root[scopes[section]].preview(decodeURIComponent(path), signal);
      }).then(blob => {
        if (!signal.aborted) entry.url = URL.createObjectURL(blob);
      }).catch(() => {
        entry.failed = true;
      }).finally(() => {
        clearTimeout(timeout);
        active--;
        for (const img of entry.images) render(entry, img);
        startPreviews();
      });
    }
  }
  function attach(img) {
    const key = img.getAttribute('src');
    if (!key?.startsWith(marker) || images.get(img)?.key === key) return;
    const previous = images.get(img);
    if (previous) previous.images.delete(img);
    if (!entries.has(key)) entries.set(key, { key, images: new Set() });
    const entry = entries.get(key);
    entry.images.add(img);
    images.set(img, entry);
    render(entry, img);
  }
  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'attributes') attach(record.target);
      for (const node of record.addedNodes) {
        if (node.nodeName === 'IMG') attach(node);
        else node.querySelectorAll?.('img').forEach(attach);
      }
    }
    for (const [img, entry] of images) {
      if (img.isConnected && [entry.key, entry.url, null].includes(img.getAttribute('src'))) continue;
      entry.images.delete(img);
      images.delete(img);
    }
    for (const [key, entry] of entries) {
      if (entry.images.size) continue;
      entry.controller?.abort();
      if (entry.url) URL.revokeObjectURL(entry.url);
      entries.delete(key);
    }
    startPreviews();
  });
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
  root.addEventListener('admin-access-lost', () => {
    for (const entry of entries.values()) {
      entry.controller?.abort();
      if (entry.url) URL.revokeObjectURL(entry.url);
      for (const img of entry.images) img.removeAttribute('src');
      entry.images.clear();
    }
    entries.clear();
    images.clear();
  });
})(globalThis);
