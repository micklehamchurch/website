const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { setImmediate: settle } = require('node:timers/promises');

const source = file => fs.readFileSync(path.join(__dirname, '..', 'admin', file), 'utf8');
function section(code, first, last) {
  const start = code.indexOf(first);
  const end = code.indexOf(last, start);
  assert(start >= 0 && end > start);
  return code.slice(start, end);
}

test('Calendar polls only while visible every five minutes and refreshes on open, Check and Apply', async () => {
  const events = new Map();
  const document = { hidden: false };
  let view = 'summary', polls = 0, timer, interval;
  const code = source('admin.js');
  const context = vm.createContext({
    document,
    currentView: () => view,
    googleSync: {},
    sharedCalendar: {},
    render() {},
    meaningfulGoogleReport: () => false,
    loadSharedCalendar() {},
    window: {
      AdminShell: { owner: () => true },
      addEventListener: (name, listener) => events.set(name, listener),
      setInterval: (listener, delay) => { timer = listener; interval = delay; },
      confirm: () => true,
      churchGoogleSyncApi: {
        status: async () => { polls++; return { ok: true }; },
        check: async () => ({ ok: true, canApply: true, report: { unchanged: [] } }),
        apply: async () => ({ ok: true, unchanged: true })
      }
    }
  });
  vm.runInContext(section(code, 'async function loadGoogleSyncStatus()', 'const calendarCanEdit') +
    section(code, 'let previousView = currentView()', "window.addEventListener('admin-feedback-ready'"), context);
  assert.equal(interval, 300_000);
  timer();
  assert.equal(polls, 0);
  view = 'calendar';
  events.get('hashchange')();
  await settle();
  assert.equal(polls, 1);
  events.get('hashchange')();
  document.hidden = true;
  timer();
  assert.equal(polls, 1);
  document.hidden = false;
  timer();
  await settle();
  assert.equal(polls, 2);
  await vm.runInContext('googleSyncAction()', context);
  await settle();
  assert.equal(polls, 3);
  await vm.runInContext('googleSyncAction(true)', context);
  await settle();
  assert.equal(polls, 4);
  view = 'summary';
  events.get('hashchange')();
  view = 'calendar';
  events.get('hashchange')();
  assert.equal(polls, 5);
});

test('paired foreground events share a session read and explicit rechecks still enforce access changes', async () => {
  const events = new Map();
  const document = { hidden: false, addEventListener: (name, fn) => events.set(name, fn), querySelectorAll: () => [] };
  const shell = { session: { enforcement: 'capabilities', access: { role: 'owner' } }, setSession(next) { this.session = next; } };
  let now = 100, calls = 0, lost = 0, login = 0, delay;
  let next = { ok: true, ...shell.session };
  const event = name => events.get(name)();
  const context = vm.createContext({
    document, activeAdminApiAccount: {}, performance: { now: () => now },
    accessCall: async name => { assert.equal(name, 'session'); calls++; return next; },
    showLogin: () => { login++; },
    window: {
      AdminShell: shell,
      addEventListener: (name, fn) => events.set(name, fn),
      setInterval: (fn, ms) => { events.set('timer', fn); delay = ms; },
      dispatchEvent: () => { lost++; }
    },
    Event
  });
  vm.runInContext(section(source('msal-auth.js'), 'let refreshingAccess', 'async function restoreAccount'), context);
  assert.equal(delay, 60_000);
  event('focus');
  await settle();
  now += 15;
  event('visibilitychange');
  assert.equal(calls, 1);
  next = { ok: true, enforcement: 'capabilities', access: { role: 'editor' } };
  event('admin-access-recheck');
  await settle();
  assert.equal(shell.session.access.role, 'editor');
  assert.equal(calls, 2);
  now += 300;
  next = { ok: true, access: null };
  event('visibilitychange');
  assert.equal(calls, 3);
  await settle();
  assert.equal(shell.session, null);
  assert.equal(lost, 1);
  assert.equal(login, 1);
});
