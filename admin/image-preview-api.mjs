const maxBytes = 10 * 1024 * 1024;

export function createImagePreview({ url, getToken, fetchImpl }) {
  return async (path, signal) => {
    const token = await getToken();
    if (!token) throw Error('Sign in to preview the saved photograph.');
    const endpoint = new URL(url);
    endpoint.searchParams.set('preview', path);
    const response = await fetchImpl(endpoint.href, {
      cache: 'no-store', credentials: 'omit', redirect: 'error',
      headers: { Authorization: `Bearer ${token}` }, signal
    });
    const mime = path.endsWith('.jpg') ? 'image/jpeg' : 'image/webp';
    if (!response.ok || response.headers.get('Content-Type') !== mime) throw Error('Photograph preview unavailable.');
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    try {
      for (;;) {
        const next = await reader.read();
        if (next.done) break;
        size += next.value.byteLength;
        if (size > maxBytes) {
          await reader.cancel();
          throw Error('Photograph preview too large.');
        }
        chunks.push(next.value);
      }
    } finally {
      reader.releaseLock();
    }
    if (!size) throw Error('Empty photograph preview.');
    return new Blob(chunks, { type: mime });
  };
}
