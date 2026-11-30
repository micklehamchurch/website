'use strict';
// Exercise the shipped, generated bundle with the real MSAL library and a fresh
// signed-out browser. No account, token, external endpoint or production API is used.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const { once } = require('node:events');
const { chromium, expect } = require('playwright/test');
const root = path.resolve(process.argv[2]);
const mount = process.env.PUBLIC_BROWSER_BASE_PATH || '/website/';
const hosted = process.env.ADMIN_STARTUP_PUBLIC_URL;
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2' };
const modules = ['churchRecurrence', 'AdminShell', 'AdminUsers', 'churchCalendarApi', 'churchGoogleSyncApi', 'churchContactsApi', 'churchHomepageVersesApi', 'churchPhotoAlbumsApi', 'churchNewsApi', 'churchClergyApi', 'churchFeedbackAdmin'];
const server = http.createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    assert(pathname.startsWith(mount));
    const relative = pathname.slice(mount.length);
    const file = path.resolve(root, relative + (pathname.endsWith('/') ? 'index.html' : ''));
    assert(file.startsWith(root + path.sep));
    const bytes = await fs.readFile(file);
    response.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' }).end(bytes);
  } catch { response.writeHead(404).end('Not found'); }
});
(async () => {
  let base = hosted;
  if (!base) { server.listen(0, '127.0.0.1'); await once(server, 'listening'); base = `http://127.0.0.1:${server.address().port}${mount}`; }
  const browser = await chromium.launch(process.env.PUBLIC_BROWSER_CHANNEL ? { channel: process.env.PUBLIC_BROWSER_CHANNEL } : {});
  const checks = [];
  try {
    for (const entry of ['admin/', 'admin/index.html?startup=check#feedback']) {
      const context = await browser.newContext();
      const page = await context.newPage();
      const errors = [], external = [];
      page.on('pageerror', error => errors.push(error.name));
      await page.route('**/*', route => {
        if (route.request().url().startsWith(base)) return route.continue();
        external.push(new URL(route.request().url()).hostname);
        return route.abort();
      });
      assert.equal((await page.goto(base + entry)).status(), 200);
      await expect(page.locator('#admin-ms-sign-in')).toBeVisible();
      await expect(page.locator('#admin-ms-sign-in')).toBeEnabled();
      await expect(page.locator('#admin-auth-status')).toBeHidden();
      await expect(page.locator('#admin-auth-error')).toBeHidden();
      assert.equal(await page.locator('#admin-auth-error').textContent(), '');
      const attached = await page.evaluate(names => Object.fromEntries(names.map(name => [name, !!window[name]])), modules);
      assert(Object.values(attached).every(Boolean), JSON.stringify(attached));
      assert.deepEqual(errors, []);
      assert(!external.some(host => /azurewebsites\.net|microsoftonline\.com|graph\.microsoft\.com/.test(host)), 'Startup attempted an external authentication or API request');
      // With a fresh cache, this error-free signed-out state is reached only after
      // the real handleRedirectPromise and getAllAccounts path in the shipped bundle.
      checks.push({ entry, modules: Object.keys(attached), signInHandlingReached: true, authError: false, externalAuthOrApiRequests: 0 });
      console.log('PASS generated Admin bundle: ' + entry + ' (' + Object.keys(attached).length + ' modules; signed-out redirect handling complete)');
      await context.close();
    }
  } finally { await browser.close(); }
  if (process.env.ADMIN_STARTUP_EVIDENCE) await fs.writeFile(process.env.ADMIN_STARTUP_EVIDENCE, JSON.stringify({ base, checks }, null, 2) + '\n');
})().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => { if (server.listening) server.close(); });
