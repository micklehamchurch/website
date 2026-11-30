import test from 'node:test';
import assert from 'node:assert/strict';
import { createImagePreview } from '../image-preview-api.mjs';

const url = 'https://preview.invalid/api/contacts';
const path = 'assets/images/contacts/profiles/photo-12345678-1234-1234-1234-123456789012-400.webp';

test('saved preview uses only the scoped bearer request and returns an image Blob', async () => {
  const signal = new AbortController().signal;
  const preview = createImagePreview({ url, getToken: async () => 'fixture-token', fetchImpl: async (input, options) => {
    const endpoint = new URL(input);
    assert.equal(endpoint.origin + endpoint.pathname, url);
    assert.deepEqual([...endpoint.searchParams], [['preview', path]]);
    assert.equal(options.headers.Authorization, 'Bearer fixture-token');
    assert.equal(options.redirect, 'error');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.signal, signal);
    return new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/webp' } });
  } });
  const image = await preview(path, signal);
  assert.equal(image.type, 'image/webp');
  assert.equal(image.size, 3);
});

test('missing tokens, denied access, wrong media and oversized streams fail closed', async () => {
  await assert.rejects(createImagePreview({ url, getToken: async () => '', fetchImpl: () => assert.fail() })(path));
  for (const response of [
    new Response('', { status: 403 }),
    new Response('<html>', { headers: { 'Content-Type': 'text/html' } }),
    new Response(new Uint8Array(10 * 1024 * 1024 + 1), { headers: { 'Content-Type': 'image/webp' } })
  ]) {
    await assert.rejects(createImagePreview({ url, getToken: async () => 'fixture', fetchImpl: async () => response })(path));
  }
});
