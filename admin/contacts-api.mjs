import { ADMIN_API_HEALTH_URL } from './auth-config.mjs';
import { acquireAdminApiToken } from './auth-tokens.mjs';
import { createImagePreview } from './image-preview-api.mjs';

export const CONTACTS_URL = new URL('contacts', ADMIN_API_HEALTH_URL).href;
export const contactsMessages = Object.freeze({
  'authentication-required': 'Connect to the website, then reload Contacts.',
  'administrator-required': 'This Microsoft account does not have access to this section.',
  'invalid-contacts': 'Contacts validation failed. Check names, roles, contact details and categories before publishing.',
  'contacts-too-large': 'The directory is too large to publish. Reduce the content and try again.',
  'contacts-version-conflict': 'The shared Contacts changed. Reload it before editing and publishing again; your staged changes have not been published.',
  'contacts-repository-unavailable': 'The shared Contacts could not be loaded. Try reloading.',
  'contacts-publish-unavailable': 'The website could not save the Contacts. Reload to check the shared version before trying again.',
  'contacts-publish-permission-denied': 'The website connection denied permission to publish the Contacts. No change was confirmed; contact the website administrator.',
  'contacts-publish-result-unavailable': 'The publish result could not be confirmed. Reload Contacts to check the shared version.',
  'network-failure': 'The request could not be completed. Reload Contacts to check the shared version before trying again.',
  'album-unsupported-format': 'Choose a JPEG, PNG or static WebP photograph. For HEIC/HEIF, export as JPEG first.',
  'album-invalid-image': 'This photograph cannot be decoded safely. Export a fresh JPEG and try again.',
  'album-too-large': 'Each photograph must be at most 10 MB; upload at most six and 20 MB in total per publication.',
  busy: 'A Contacts request is already in progress.',
  success: 'Contacts saved — website updating.',
  unchanged: 'The shared Contacts is already up to date.'
});
export function contactsMessage(category) { return contactsMessages[category] || 'The Contacts request failed. Reload and try again.'; }

export function createContactsApi({ getToken, fetchImpl = fetch }) {
  let busy = false;
  async function request(method, payload) {
    if (busy) return { ok: false, category: 'busy' };
    busy = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 120000);
    try {
      let token;
      try { token = await getToken(); } catch { return { ok: false, category: 'authentication-required' }; }
      if (!token) return { ok: false, category: 'authentication-required' };
      const result = await fetchImpl(CONTACTS_URL, { method, cache: 'no-store', credentials: 'omit', signal: controller.signal,
        headers: { Authorization: `Bearer ${token}`, ...(method === 'PUT' ? { 'Content-Type': 'application/json' } : {}) },
        ...(method === 'PUT' ? { body: JSON.stringify({ sha: payload.sha, contacts: payload.contacts, ...(payload.headSha ? {headSha:payload.headSha,uploads:payload.uploads || []} : {}) }) } : {}) });
      if (!result.ok) {
        let category = ({ 401: 'authentication-required', 403: 'administrator-required', 400: 'invalid-contacts', 409: 'contacts-version-conflict', 413: 'contacts-too-large' })[result.status] || (method === 'GET' ? 'contacts-repository-unavailable' : 'contacts-publish-unavailable');
        if (method === 'PUT') {
          try { const safe = await result.json(); if (['contacts-publish-permission-denied', 'contacts-publish-result-unavailable','album-unsupported-format','album-invalid-image','album-too-large'].includes(safe?.error)) category = safe.error; } catch { /* Ignore all upstream body text. */ }
        }
        return { ok: false, category };
      }
      const data = await result.json();
      const sha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
      if (data.ok !== true || !sha(data.sha) || (data.headSha !== undefined && !sha(data.headSha))) throw new Error('invalid-response');
      if (method === 'GET') {
        if (!data.contacts || !['sections', 'contacts', 'pccMembers'].every(key => Array.isArray(data.contacts[key]))) throw new Error('invalid-response');
        return { ok: true, sha: data.sha, ...(data.headSha ? {headSha:data.headSha}:{}), contacts: data.contacts };
      }
      if (data.unchanged !== true && !sha(data.commitSha)) return { ok: false, category: 'contacts-publish-result-unavailable' };
      return { ok: true, sha: data.sha, ...(data.headSha ? {headSha:data.headSha}:{}), ...(data.contacts ? {contacts:data.contacts}:{}), commitSha: data.commitSha, unchanged: data.unchanged === true };
    } catch { return { ok: false, category: 'network-failure' }; }
    finally { clearTimeout(timeout); busy = false; }
  }
  return Object.freeze({ load: () => request('GET'), publish: payload => request('PUT', payload), preview: createImagePreview({url:CONTACTS_URL,getToken,fetchImpl}), message: contactsMessage });
}
export function attachContactsApi(msal, getAccount, fetchImpl = fetch) {
  // Only scoped operations are exposed to the classic editor; tokens stay in
  // the MSAL module closure and never become properties of the window.
  window.churchContactsApi = createContactsApi({ fetchImpl, getToken: async () => {
    const account = getAccount();
    if (!account) throw new Error('account-required');
    return acquireAdminApiToken(msal, account);
  } });
  if (getAccount()) window.dispatchEvent(new Event('admin-contacts-ready'));
}
