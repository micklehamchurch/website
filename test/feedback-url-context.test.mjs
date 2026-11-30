import test from 'node:test';
import assert from 'node:assert/strict';
import { currentFeedbackPage } from '../feedback-ui.mjs';
import { attachFeedbackApi } from '../admin/feedback-api.mjs';

test('Feedback resolves public paths from the site script or document base at both targets', () => {
  const original = Object.fromEntries(['document', 'location'].map(key => [key, globalThis[key]]));
  try {
    for (const prefix of ['/website/', '/']) for (const script of [true, false]) {
      const origin = 'https://example.invalid';
      globalThis.location = { href: origin + prefix + 'news/story.html' };
      globalThis.document = { baseURI: origin + prefix, title: 'Fixture', querySelector: selector => selector.includes('site.js') ? (script ? { src: origin + prefix + 'site.js?v=fixture' } : null) : selector === 'main h1' ? { textContent: 'Fixture' } : null };
      assert.deepEqual(currentFeedbackPage(), { title: 'Fixture', path: prefix + 'news/story.html', canonicalPath: prefix + 'news/story.html' });
    }
  } finally { for (const [key, value] of Object.entries(original)) value === undefined ? delete globalThis[key] : globalThis[key] = value; }
});

test('Admin Feedback attaches without network at directory and index URLs for both target paths', () => {
  const previous = globalThis.window;
  try {
    for (const prefix of ['/website/', '/']) for (const suffix of ['admin/', 'admin/index.html?fixture=1#feedback']) {
      const events = [];
      globalThis.window = { location: { href: 'https://example.invalid' + prefix + suffix }, dispatchEvent: event => events.push(event.type) };
      attachFeedbackApi({}, () => null);
      assert.equal(typeof window.churchFeedbackAdmin.mount, 'function');
      assert.deepEqual(events, ['admin-feedback-ready']);
    }
  } finally { previous === undefined ? delete globalThis.window : globalThis.window = previous; }
});
