const test = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { createBlobSyncStore, emptyState, CONTAINER, BLOB } = require('../src/google-sync-store');

const storageError = (statusCode, code) => Object.assign(Error(code), { statusCode, details: { errorCode: code } });
function fixture({ container = true, content = JSON.stringify(emptyState()), failure, downloadFailure, lost = false } = {}) {
  let holder;
  const calls = [];
  function newStore() {
    const blob = {
      async getProperties() {
        calls.push('properties');
        if (!container || content === null) throw storageError(404, 'BlobNotFound');
        return { contentLength: Buffer.byteLength(content) };
      },
      async downloadToBuffer() {
        calls.push('download');
        return Buffer.from(content);
      },
      async download(offset, count, { conditions }) {
        calls.push('download');
        assert.equal(offset, 0);
        assert.equal(count, 1024 * 1024 + 1);
        if (downloadFailure) throw downloadFailure;
        if (!container || content === null) throw storageError(404, 'BlobNotFound');
        if (conditions) assert.equal(conditions.leaseId, holder);
        const bytes = Buffer.from(content).subarray(offset, count);
        return { contentLength: bytes.length, readableStreamBody: Readable.from([bytes]) };
      },
      getBlobLeaseClient() {
        const leaseId = Symbol('lease');
        return {
          leaseId,
          async acquireLease(seconds) {
            calls.push('acquire');
            assert.equal(seconds, 60);
            if (failure) throw failure;
            if (!container) throw storageError(404, 'ContainerNotFound');
            if (content === null) throw storageError(404, 'BlobNotFound');
            if (holder) throw storageError(409, 'LeaseAlreadyPresent');
            holder = leaseId;
          },
          async renewLease() {
            calls.push('renew');
            assert.equal(holder, leaseId);
            if (lost) throw storageError(409, 'LeaseNotPresentWithLeaseOperation');
          },
          async releaseLease() {
            calls.push('release');
            assert.equal(holder, leaseId);
            holder = undefined;
          }
        };
      },
      async upload(value, size, options) {
        calls.push(options.conditions.ifNoneMatch ? 'initialise' : 'save');
        assert.equal(size, Buffer.byteLength(value));
        if (!container) throw storageError(404, 'ContainerNotFound');
        if (options.conditions.ifNoneMatch) {
          assert.equal(options.conditions.ifNoneMatch, '*');
          if (holder) throw storageError(412, 'LeaseIdMissing');
          if (content !== null) throw storageError(412, 'ConditionNotMet');
        } else {
          assert(holder);
          assert.equal(options.conditions.leaseId, holder);
          assert.equal(options.blobHTTPHeaders.blobCacheControl, 'no-store');
        }
        content = value;
      }
    };
    return createBlobSyncStore({ service: {
      getContainerClient(name) {
        assert.equal(name, CONTAINER);
        return {
          async createIfNotExists(...args) {
            calls.push('create');
            assert.equal(args.length, 0);
            container = true;
          },
          getBlockBlobClient(name) {
            assert.equal(name, BLOB);
            return blob;
          }
        };
      }
    } });
  }
  return { store: newStore(), newStore, calls };
}

const recordCheck = ({ state, save }) => save({ ...state, lastSuccessfulAutomatic: '2026-10-05T08:00:00Z' });

test('existing state uses one bounded read and five calls for an ordinary locked save', async () => {
  const { store, calls } = fixture();
  assert.deepEqual(await store.read(), emptyState());
  assert.deepEqual(calls.splice(0), ['download']);
  await store.locked(recordCheck);
  assert.deepEqual(calls.splice(0), ['acquire', 'download', 'renew', 'save', 'release']);
  assert.equal((await store.read()).lastSuccessfulAutomatic, '2026-10-05T08:00:00Z');
});

test('a new client uses the same steady-state path when state already exists', async () => {
  const { newStore, calls } = fixture();
  await newStore().locked(recordCheck);
  assert.deepEqual(calls, ['acquire', 'download', 'renew', 'save', 'release']);
});

for (const container of [false, true]) {
  test(`missing state, container initially ${container ? 'present' : 'absent'}`, async () => {
    const { store, calls } = fixture({ container, content: null });
    assert.deepEqual(await store.read(), emptyState());
    assert.deepEqual(calls.splice(0), ['download']);
    await store.locked(recordCheck);
    assert.deepEqual(calls, ['acquire', ...(container ? [] : ['create']), 'initialise', 'acquire', 'download', 'renew', 'save', 'release']);
  });
}

test('concurrent cold starts initialise conditionally and only one runs the locked action', async () => {
  const { store, newStore, calls } = fixture({ container: false, content: null });
  const run = () => recordCheck;
  const results = await Promise.all([store.locked(run()), newStore().locked(run())]);
  assert.equal(results.filter(result => result?.busy).length, 1);
  assert.equal(calls.filter(call => call === 'save').length, 1);
});

test('a second invocation cannot publish while the first holds the lease', async () => {
  const { store, newStore } = fixture();
  await store.locked(async ({ guard }) => {
    assert.deepEqual(await newStore().locked(() => assert.fail('second publisher entered')), { busy: true });
    await guard();
  });
});

test('manual Apply cannot publish while the automatic sync holds the calendar lease', async () => {
  const { fixture: calendarFixture, add, request } = require('../testing/google-sync-fixture.cjs');
  const { createGoogleSyncService } = require('../src/google-sync-service');
  const { createGoogleSyncHandler } = require('../src/google-calendar-sync');
  const { state, dependencies } = calendarFixture();
  add(state);
  const storage = fixture();
  const manual = createGoogleSyncHandler({ ...dependencies, store: storage.newStore() });
  const { jsonBody: check } = await manual(request());
  assert.equal(check.canApply, true);
  const entered = Promise.withResolvers();
  const resume = Promise.withResolvers();
  const automatic = createGoogleSyncService({
    ...dependencies,
    store: storage.newStore(),
    fetchFeed: async () => {
      entered.resolve();
      await resume.promise;
      return dependencies.fetchFeed();
    }
  }).automatic();
  try {
    await entered.promise;
    const { headSha, calendarSha, registrySha, reviewDigest } = check;
    const result = await manual(request('POST', { headSha, calendarSha, registrySha, reviewDigest, confirm: true }));
    assert.equal(result.status, 409);
    assert.equal(state.writes.length, 0);
  } finally {
    resume.resolve();
    await automatic;
  }
  assert.equal(state.writes.length, 1);
});

test('lease loss stops the publishing guard and the leased state write', async () => {
  const { store, calls } = fixture({ lost: true });
  await assert.rejects(store.locked(async ({ guard }) => {
    await guard();
    assert.fail('publication after lease loss');
  }), /LeaseNotPresent/);
  await assert.rejects(store.locked(recordCheck), /LeaseNotPresent/);
  assert(!calls.includes('save'));
  assert.equal(calls.filter(call => call === 'release').length, 2);
});

test('permission and unrelated storage errors never trigger initialisation', async () => {
  for (const failure of [storageError(403, 'AuthorizationPermissionMismatch'), storageError(409, 'ContainerBeingDeleted'), storageError(404, 'ResourceNotFound')]) {
    const { store, calls } = fixture({ failure });
    await assert.rejects(store.locked(() => assert.fail('action entered')), failure);
    assert.deepEqual(calls, ['acquire']);
  }
});

test('read permission errors propagate and a missing locked blob cannot become empty state', async () => {
  const forbidden = storageError(403, 'AuthorizationPermissionMismatch');
  await assert.rejects(fixture({ downloadFailure: forbidden }).store.read(), forbidden);
  for (const downloadFailure of [forbidden, storageError(404, 'BlobNotFound')]) {
    const { store, calls } = fixture({ downloadFailure });
    await assert.rejects(store.locked(() => assert.fail('action entered')), downloadFailure);
    assert.deepEqual(calls, ['acquire', 'download', 'release']);
  }
});
test('oversized and malformed state fail closed and release the lease', async () => {
  for (const content of ['invalid-json', JSON.stringify({ version: 2 }), ' '.repeat(1024 * 1024 + 1)]) {
    const { store, calls } = fixture({ content });
    await assert.rejects(store.locked(() => assert.fail('action entered')));
    assert.deepEqual(calls, ['acquire', 'download', 'release']);
  }
});

test('missing host storage does not fall back to volatile memory or arbitrary endpoints', async () => {
  for (const env of [{}, { AzureWebJobsStorage__blobServiceUri: 'http://example.org' }, { AzureWebJobsStorage__blobServiceUri: 'https://example.org' }]) {
    await assert.rejects(createBlobSyncStore({ env }).read());
  }
});
