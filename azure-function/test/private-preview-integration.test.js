const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash, randomBytes } = require('node:crypto');
const sharp = require('sharp');
const { createClergyHandler } = require('../src/clergy-publishing');
const { createContactsHandler } = require('../src/contacts');
const { createPhotoAlbumsHandler } = require('../src/photo-albums');

const binding = require('../src/admin-identities.json')[0];
const identity = { auth_typ: 'aad', claims: Object.entries({
  tid: binding.tenantId, oid: binding.objectId, sub: binding.subject, iss: binding.issuer
}).map(([typ, val]) => ({ typ, val })) };
const sha = value => createHash('sha1').update(value).digest('hex');
const uploadId = '12345678-1234-4234-8234-123456789012';
const image = () => sharp({ create: { width: 32, height: 32, channels: 3, background: '#465543' } }).jpeg().toBuffer();

function request(method, { body, query = {}, principal = identity } = {}) {
  const binary = Buffer.isBuffer(body);
  const headers = new Headers({ 'content-type': binary ? 'image/jpeg' : 'application/json' });
  if (principal) headers.set('x-ms-client-principal', Buffer.from(JSON.stringify(principal)).toString('base64'));
  return { method, headers, query: new URLSearchParams(query),
    ...(body === undefined ? {} : { body: new Blob([binary ? body : JSON.stringify(body)]).stream() }) };
}

// Installation client double with independent immutable blobs, trees and commits.
function repository(path, data, factory) {
  const initial = Buffer.from(JSON.stringify(data));
  const blobs = new Map([[sha(initial), initial]]);
  const trees = new Map([['1'.repeat(40), new Map([[path, sha(initial)]])]]);
  let head = '2'.repeat(40);
  const commits = new Map([[head, '1'.repeat(40)]]);
  const permissions = [];
  const result = data => ({ data });
  const lookup = (file, ref) => {
    const fileSha = trees.get(commits.get(ref))?.get(file);
    if (!fileSha) throw Object.assign(Error('fixture file unavailable'), { status: 404 });
    return fileSha;
  };
  const handler = factory({ env: { ADMIN_ACCESS_MODE: 'legacy' },
    readConfiguration: () => ({ privateKey: randomFixtureKey }),
    createClient: async (_, permission) => {
      permissions.push(permission);
      const write = operation => params => {
        assert.equal(permission, 'write');
        return operation(params);
      };
      return { rest: {
        repos: { getContent: ({ path, ref }) => {
          const id = lookup(path, ref);
          const bytes = blobs.get(id);
          return result({ type: 'file', path, sha: id, size: bytes.length, encoding: 'base64', content: bytes.toString('base64') });
        } },
        git: {
          getRef: ({ ref }) => { assert.equal(ref, 'heads/Dev'); return result({ object: { sha: head } }); },
          getCommit: ({ commit_sha }) => result({ tree: { sha: commits.get(commit_sha) } }),
          createBlob: write(({ content }) => {
            const bytes = Buffer.from(content, 'base64');
            const id = sha(bytes);
            blobs.set(id, bytes);
            return result({ sha: id });
          }),
          createTree: write(({ base_tree, tree }) => {
            const next = new Map(trees.get(base_tree));
            for (const file of tree) {
              if (file.sha === null) next.delete(file.path);
              else { assert.ok(blobs.has(file.sha)); next.set(file.path, file.sha); }
            }
            const id = sha(JSON.stringify([...next]));
            trees.set(id, next);
            return result({ sha: id });
          }),
          createCommit: write(({ tree, parents }) => {
            assert.deepEqual(parents, [head]);
            const id = sha(tree + head);
            commits.set(id, tree);
            return result({ sha: id });
          }),
          updateRef: write(({ ref, sha, force }) => {
            assert.equal(ref, 'heads/Dev');
            assert.equal(force, false);
            assert.ok(commits.has(sha));
            head = sha;
          })
        }
      } };
    }
  });
  return { handler, permissions, head: () => head };
}
const randomFixtureKey = randomBytes(32);

async function verifyPreview(repo, preview, mime) {
  const before = repo.permissions.length;
  assert.equal((await repo.handler(request('GET', { query: { preview }, principal: null }))).status, 401);
  const other = structuredClone(identity);
  other.claims.find(claim => claim.typ === 'sub').val += '-wrong';
  assert.equal((await repo.handler(request('GET', { query: { preview }, principal: other }))).status, 403);
  assert.equal(repo.permissions.length, before);
  const reply = await repo.handler(request('GET', { query: { preview } }));
  assert.equal(reply.status, 200);
  assert.equal(reply.headers['Content-Type'], mime);
  assert.equal(reply.headers['Cache-Control'], 'private, no-store');
  assert.equal((await sharp(reply.body).metadata()).format, mime.split('/')[1]);
  assert.equal(repo.permissions.at(-1), 'read');
}

test('Historical People prepares a pending upload, then saves and reads the private derivative', async () => {
  const source = structuredClone(require('../../_content/clergy.json'));
  const repo = repository('_content/clergy.json', source, createClergyHandler);
  const { jsonBody: initial } = await repo.handler(request('GET'));
  const uploaded = await repo.handler(request('POST', { body: await image(), query: { id: uploadId, fileName: 'synthetic.jpg' } }));
  assert.equal(uploaded.status, 200);
  assert.equal(repo.head(), initial.headSha);
  const record = initial.archive.records.find(record => record.published);
  record.primaryImage = { src: 'upload:' + uploadId, thumbnail: 'upload:' + uploadId, alt: 'Synthetic photograph',
    caption: '', date: null, source: '', credit: null, copyrightPermission: null, originalFilename: 'synthetic.jpg', derivativeCreated: true };
  const saved = await repo.handler(request('PUT', { body: { sha: initial.sha, headSha: initial.headSha,
    archive: initial.archive, uploads: [{ id: uploadId, receipt: uploaded.jsonBody.receipt }] } }));
  assert.equal(saved.status, 200);
  const { jsonBody: readBack } = await repo.handler(request('GET'));
  assert.equal(readBack.headSha, saved.jsonBody.commitSha);
  await verifyPreview(repo, readBack.archive.records.find(item => item.id === record.id).primaryImage.src, 'image/jpeg');
});

test('Contacts saves an uploaded portrait and reads the saved private preview', async () => {
  const { sections } = require('../../_content/contacts.json');
  const contacts = { sections, contacts: [{ id: 'fixture', name: 'Synthetic Contact', role: 'Editor', section: sections[0].id, status: 'published' }], pccMembers: [] };
  const repo = repository('_content/contacts.json', contacts, createContactsHandler);
  const { jsonBody: initial } = await repo.handler(request('GET'));
  const saved = await repo.handler(request('PUT', { body: { sha: initial.sha, headSha: initial.headSha, contacts,
    uploads: [{ contactId: 'fixture', fileName: 'synthetic.jpg', mimeType: 'image/jpeg', base64: (await image()).toString('base64'), position: 'center' }] } }));
  assert.equal(saved.status, 200);
  const { jsonBody: readBack } = await repo.handler(request('GET'));
  assert.equal(readBack.headSha, saved.jsonBody.commitSha);
  await verifyPreview(repo, readBack.contacts.contacts[0].photo.variants[0].src, 'image/webp');
});

test('Photo Albums publishes an upload and reads the saved private preview', async () => {
  const repo = repository('parish-albums.json', { albums: [] }, createPhotoAlbumsHandler);
  const { jsonBody: initial } = await repo.handler(request('GET'));
  const id = 'upload:' + uploadId;
  const saved = await repo.handler(request('POST', { body: { sha: initial.sha, headSha: initial.headSha, action: 'save', id: null,
    consentConfirmed: true, album: { title: 'Synthetic Album', context: '', status: 'published', cover: id, photos: [{ id, alt: 'Synthetic photograph', caption: '' }] },
    uploads: [{ id, fileName: 'synthetic.jpg', mimeType: 'image/jpeg', base64: (await image()).toString('base64') }] } }));
  assert.equal(saved.status, 200);
  const { jsonBody: readBack } = await repo.handler(request('GET'));
  assert.equal(readBack.headSha, saved.jsonBody.commitSha);
  await verifyPreview(repo, readBack.albums[0].photos[0].variants[0].src, 'image/webp');
});
