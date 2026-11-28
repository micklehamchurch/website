const { BlobServiceClient } = require('@azure/storage-blob');
const { ManagedIdentityCredential } = require('@azure/identity');
const { SOURCE } = require('./google-calendar-adapter');
const CONTAINER = 'church-calendar-sync';
const BLOB = 'stage2-state.json';
const MAX_STATE_BYTES = 1024 * 1024;
const storageCode = error => error.details?.errorCode || error.code;
const emptyState = () => ({ version: 2, source: SOURCE, observations: {}, lastAutomatic: null, lastSuccessfulAutomatic: null, lastCalendarUpdate: null, lastValidatedCount: null });
function validateState(value) {
  if (!value || value.version !== 2 || value.source !== SOURCE || !value.observations || typeof value.observations !== 'object' || Array.isArray(value.observations) || Object.keys(value.observations).length > 1000) throw Error('sync-state-invalid');
  for (const entry of Object.values(value.observations)) if (!entry || !Number.isSafeInteger(entry.count) || entry.count < 0 || entry.count > 3 || !Number.isSafeInteger(entry.slot)) throw Error('sync-state-invalid');
  return value;
}
function createBlobSyncStore({ env = process.env, service } = {}) {
  let container;
  function client() {
    if (!container) {
      if (!service) {
        // Existing host connection only. Credentials never leave the server.
        const options = {retryOptions:{maxTries:2,tryTimeoutInMs:10000}};
        if (env.AzureWebJobsStorage) service = BlobServiceClient.fromConnectionString(env.AzureWebJobsStorage, options);
        else {
          const endpoint = env.AzureWebJobsStorage__blobServiceUri || (env.AzureWebJobsStorage__accountName ? `https://${env.AzureWebJobsStorage__accountName}.blob.core.windows.net` : null);
          if (!endpoint || !/^https:\/\/[a-z0-9]+\.blob\.core\.windows\.net\/?$/.test(endpoint)) throw Error('sync-storage-unavailable');
          const id = env.AzureWebJobsStorage__clientId;
          const credential = id ? new ManagedIdentityCredential({ clientId: id }) : new ManagedIdentityCredential();
          service = new BlobServiceClient(endpoint, credential, options);
        }
      }
      container = service.getContainerClient(CONTAINER);
    }
    return container;
  }
  async function read(blob = client().getBlockBlobClient(BLOB), leaseId) {
    try {
      // Request one extra byte so an oversized blob cannot look like valid truncated JSON.
      const { contentLength, readableStreamBody } = await blob.download(0, MAX_STATE_BYTES + 1, {
        conditions: leaseId ? { leaseId } : undefined
      });
      if (!readableStreamBody) throw Error('sync-state-invalid');
      try {
        if (!Number.isSafeInteger(contentLength) || contentLength < 1 || contentLength > MAX_STATE_BYTES) throw Error('sync-state-invalid');
        const chunks = [];
        let length = 0;
        for await (const chunk of readableStreamBody) {
          length += chunk.length;
          if (length > contentLength) throw Error('sync-state-invalid');
          chunks.push(chunk);
        }
        if (length !== contentLength) throw Error('sync-state-invalid');
        return validateState(JSON.parse(Buffer.concat(chunks, length).toString('utf8')));
      } finally {
        readableStreamBody.destroy();
      }
    } catch (error) {
      if (!leaseId && error.statusCode === 404) return emptyState();
      throw error;
    }
  }
  async function locked(action) {
    const c = client();
    const blob = c.getBlockBlobClient(BLOB);
    const lease = blob.getBlobLeaseClient();
    try {
      try { await lease.acquireLease(60); }
      catch (error) {
        const code = storageCode(error);
        if (error.statusCode !== 404 || !['BlobNotFound', 'ContainerNotFound'].includes(code)) throw error;
        if (code === 'ContainerNotFound') await c.createIfNotExists(); // Private by default.
        const value = JSON.stringify(emptyState());
        try {
          await blob.upload(value, Buffer.byteLength(value), { conditions: { ifNoneMatch: '*' } });
        } catch (uploadError) {
          // Another cold start may have initialised and even leased the blob.
          if (!['BlobAlreadyExists', 'ConditionNotMet', 'LeaseIdMissing'].includes(storageCode(uploadError))) throw uploadError;
        }
        await lease.acquireLease(60);
      }
    } catch (error) {
      if (error.statusCode === 409 && ['LeaseAlreadyPresent', 'LeaseIsBreakingAndCannotBeAcquired'].includes(storageCode(error))) return { busy: true };
      throw error;
    }
    let lost = false;
    const renewal = setInterval(() => { void lease.renewLease().catch(() => { lost = true; }); }, 20000);
    renewal.unref?.();
    try {
      const state = await read(blob, lease.leaseId);
      const guard = async () => { if (lost) throw Error('sync-lock-lost'); await lease.renewLease(); };
      const save = async value => {
        await guard(); validateState(value);
        const content = JSON.stringify(value);
        if (Buffer.byteLength(content) > MAX_STATE_BYTES) throw Error('sync-state-invalid');
        await blob.upload(content, Buffer.byteLength(content), { conditions: { leaseId: lease.leaseId }, blobHTTPHeaders: { blobContentType: 'application/json', blobCacheControl: 'no-store' } });
      };
      return await action({ state, save, guard });
    } finally { clearInterval(renewal); await lease.releaseLease().catch(() => {}); }
  }
  return { read, locked };
}
module.exports = { createBlobSyncStore, emptyState, validateState, CONTAINER, BLOB };
