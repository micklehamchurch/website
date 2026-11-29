const test = require('node:test');
const assert = require('node:assert/strict');
const { previewQuery, readPreview } = require('../src/admin-image-preview');
const { createContactsHandler } = require('../src/contacts');
const { createClergyHandler } = require('../src/clergy-publishing');
const { createPhotoAlbumsHandler } = require('../src/photo-albums');

const path = 'assets/images/albums/example/photo-12345678-1234-1234-1234-123456789012-480.webp';
const request = (method, params) => ({ method, headers: new Headers(), query: new URLSearchParams(params) });
const failure = (status, error) => ({ status, error });

test('preview query only accepts a derivative scoped to its own section', () => {
  assert.deepEqual(previewQuery(request('GET', { preview: path }), 'albums'), { path, jpeg: false });
  for (const [method, params] of [
    ['GET', { preview: 'azure-function/src/admin-identities.json' }],
    ['GET', { preview: path, ref: 'main' }],
    ['GET', [['preview', path], ['preview', path]]],
    ['POST', { preview: path }]
  ]) assert.equal(previewQuery(request(method, params), 'albums'), false);
  assert.equal(previewQuery(request('GET', { preview: path }), 'archive'), false);
});

test('all three preview routes authenticate before creating a GitHub client', async () => {
  for (const factory of [createContactsHandler, createClergyHandler, createPhotoAlbumsHandler]) {
    const handler = factory({ readConfiguration: () => assert.fail('GitHub accessed before authentication') });
    assert.equal((await handler(request('GET', { preview: path }))).status, 401);
  }
});

test('only listed image bytes at the server-selected commit are returned', async () => {
  const head = 'a'.repeat(40);
  const target = { owner: 'example', repo: 'fixture' };
  const preview = { path, jpeg: false };
  const body = Buffer.from('524946460400000057454250', 'hex');
  let calls = 0;
  let content = body.toString('base64');
  const reader = { rest: { repos: { getContent: async params => {
    calls++;
    assert.deepEqual(params, { ...target, ref: head, path });
    return { data: { type: 'file', encoding: 'base64', path, size: body.length, content } };
  } } } };
  const options = { reader, target, preview, head, failure };
  assert.equal((await readPreview({ ...options, paths: [] })).status, 404);
  assert.equal(calls, 0);
  const response = await readPreview({ ...options, paths: [path] });
  assert.equal(response.status, 200);
  assert.equal(response.headers['Cache-Control'], 'private, no-store');
  assert.equal(response.headers['X-Content-Type-Options'], 'nosniff');
  assert.deepEqual(response.body, body);
  content = Buffer.alloc(body.length).toString('base64');
  assert.equal((await readPreview({ ...options, paths: [path] })).status, 502);
});
