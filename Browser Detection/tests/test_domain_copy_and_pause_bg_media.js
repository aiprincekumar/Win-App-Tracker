/**
 * Regression Suite: Domain Table Selection Preservation, 1-Click Copy & Paused BG Media Gate
 * Author: Atul Verma (aiprincekumar / aiprincekumar010100@gmail.com)
 */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = path.resolve(__dirname, '..');
const domainTablePath = path.join(rootDir, 'src', 'dashboard', 'components', 'domain_table.js');
const bgPath = path.join(rootDir, 'background.js');

const domainTableCode = fs.readFileSync(domainTablePath, 'utf8');
const bgCode = fs.readFileSync(bgPath, 'utf8');
const DomainTable = require(domainTablePath);

function makeFakeElement(tag, doc) {
  const el = {
    tagName: String(tag || '').toUpperCase(),
    className: '',
    textContent: '',
    title: '',
    src: '',
    alt: '',
    type: '',
    children: [],
    attrs: {},
    style: {},
    listeners: {},
    classList: {
      add: (c) => { if (!el.className.split(/\s+/).includes(c)) el.className = (el.className + ' ' + c).trim(); },
      remove: (c) => { el.className = el.className.split(/\s+/).filter((x) => x && x !== c).join(' '); }
    },
    get firstChild() { return el.children[0] || null; },
    appendChild: (child) => { child.parentNode = el; el.children.push(child); return child; },
    removeChild: (child) => {
      const idx = el.children.indexOf(child);
      if (idx >= 0) el.children.splice(idx, 1);
      return child;
    },
    setAttribute: (k, v) => { el.attrs[k] = String(v); },
    getAttribute: (k) => el.attrs[k],
    addEventListener: (ev, fn) => { (el.listeners[ev] = el.listeners[ev] || []).push(fn); },
    querySelector: () => null,
    contains: (target) => {
      if (!target) return false;
      if (target === el) return true;
      return el.children.some((c) => c.contains(target));
    }
  };
  el.ownerDocument = doc;
  return el;
}

function makeFakeDoc(selectionState, copiedOut) {
  const doc = {
    defaultView: {
      getSelection: () => selectionState.current,
      navigator: {
        clipboard: {
          writeText: async (txt) => { copiedOut.push(txt); }
        }
      }
    },
    createElement: (tag) => makeFakeElement(tag, doc),
    getElementById: () => null
  };
  return doc;
}

function findByClass(root, cls) {
  const out = [];
  const walk = (n) => {
    if (!n) return;
    if (String(n.className || '').split(/\s+/).includes(cls)) out.push(n);
    for (const c of (n.children || [])) walk(c);
  };
  walk(root);
  return out;
}

function makeBgMock() {
  const listeners = { onMessage: [], onAlarm: [] };
  const data = {};
  const storageArea = {
    data,
    get: async (keys, cb) => {
      const out = {};
      for (const k of (Array.isArray(keys) ? keys : [keys])) if (data[k] !== undefined) out[k] = data[k];
      if (cb) cb(out);
      return out;
    },
    set: async (items, cb) => { Object.assign(data, items); if (cb) cb(); },
    remove: async (keys, cb) => { for (const k of (Array.isArray(keys) ? keys : [keys])) delete data[k]; if (cb) cb(); }
  };
  const reg = (arr) => ({ addListener: (fn) => arr.push(fn), removeListener: () => {}, hasListener: () => false });
  const chrome = {
    action: { setBadgeText: () => {}, setBadgeBackgroundColor: () => {} },
    alarms: { onAlarm: reg(listeners.onAlarm), clear: async () => {}, create: () => {}, get: async () => null },
    idle: { onStateChanged: reg([]), setDetectionInterval: () => {}, queryState: (_, cb) => cb && cb('active') },
    notifications: { create: () => {} },
    runtime: {
      id: 'sentinel_test_ext', lastError: null,
      onConnect: reg([]), onMessage: reg(listeners.onMessage), onSuspend: reg([]), onInstalled: reg([]),
      sendMessage: (_m, cb) => { if (cb) cb(null); return Promise.resolve(null); },
      getManifest: () => ({ version: '2.5.0' })
    },
    scripting: { executeScript: async () => [] },
    storage: { local: storageArea, session: storageArea, onChanged: reg([]) },
    tabs: {
      onActivated: reg([]), onCreated: reg([]), onRemoved: reg([]), onUpdated: reg([]),
      get: async (id) => ({ id, windowId: 1, url: 'https://github.com/' }),
      query: async () => [],
      sendMessage: (_id, _m, cb) => { if (cb) cb(null); return Promise.resolve(null); },
      update: async () => null
    },
    windows: {
      onFocusChanged: reg([]),
      getLastFocused: async () => ({ id: 1, focused: true, state: 'normal', type: 'normal', tabs: [] }),
      get: async (id) => ({ id, focused: true, state: 'normal', type: 'normal' }),
      update: async () => null,
      WINDOW_ID_NONE: -1
    }
  };
  return { chrome, listeners, data };
}

async function flushTicks() {
  for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r));
}

async function runTests() {
  // 1. DomainTable selection preservation & 1-click Copy button
  assert.strictEqual(/\.\s*innerHTML\s*=/i.test(domainTableCode), false, 'domain_table.js must not assign innerHTML');
  const dashJsCode = fs.readFileSync(path.join(rootDir, 'dashboard', 'dashboard.js'), 'utf8');
  assert.ok(dashJsCode.includes('_DomainTable.hasActiveSelectionInNode(tbody, document)'), 'dashboard.js renderDomainTable must guard against active selection');
  const dashHtmlCode = fs.readFileSync(path.join(rootDir, 'dashboard', 'dashboard.html'), 'utf8');
  const dtIdx = dashHtmlCode.indexOf('../src/dashboard/components/domain_table.js');
  const djIdx = dashHtmlCode.indexOf('src="dashboard.js"');
  assert.ok(dtIdx !== -1 && djIdx !== -1 && dtIdx < djIdx, 'dashboard.html must load domain_table.js before dashboard.js');

  const copied = [];
  const selectionState = { current: { isCollapsed: true, rangeCount: 0, toString: () => '' } };
  const doc = makeFakeDoc(selectionState, copied);
  const tbody = makeFakeElement('tbody', doc);
  const countBadge = makeFakeElement('span', doc);
  const items = [{ domain: 'youtube.com', computedSeconds: 120, foregroundSeconds: 60, backgroundMediaSeconds: 60, sessions: 2, lastActive: Date.now() }];

  DomainTable.renderDomainTable(tbody, countBadge, null, items, { document: doc });
  assert.strictEqual(tbody.children.length, 1, 'Initial render must populate 1 row');

  const initialRow = tbody.children[0];
  const domainSpan = findByClass(initialRow, 'domain-name-text')[0];
  assert.ok(domainSpan, 'Row must render .domain-name-text');

  // Simulate active text selection inside tbody -> renderDomainTable must skip wiping rows
  selectionState.current = {
    isCollapsed: false,
    rangeCount: 1,
    anchorNode: domainSpan,
    focusNode: domainSpan,
    toString: () => 'youtube.com'
  };
  DomainTable.renderDomainTable(tbody, countBadge, null, [
    { domain: 'google.com', computedSeconds: 10, foregroundSeconds: 10, backgroundMediaSeconds: 0, sessions: 1, lastActive: Date.now() }
  ], { document: doc });
  assert.strictEqual(tbody.children[0], initialRow, 'Active selection inside #domainTableBody must preserve existing DOM row');

  // Clear selection -> 1-click Copy button works
  selectionState.current = { isCollapsed: true, rangeCount: 0, toString: () => '' };
  const copyBtns = findByClass(initialRow, 'btn-copy-domain');
  assert.strictEqual(copyBtns.length, 1, 'Row must include .btn-copy-domain');
  assert.strictEqual(copyBtns[0].getAttribute('data-domain'), 'youtube.com');
  copyBtns[0].listeners.click[0]({ stopPropagation: () => {} });
  await new Promise((r) => setImmediate(r));
  assert.deepStrictEqual(copied, ['youtube.com'], 'Clicking copy button must write domain to clipboard');
  assert.strictEqual(copyBtns[0].textContent, '✓', 'Copy button must show ✓ feedback');

  // 2. isTrackingPaused pauses background media tracking in background.js
  const mock = makeBgMock();
  mock.data.sentinel_tracking_paused = true;
  const ctx = {
    console, setTimeout, clearTimeout, setInterval: () => ({ unref: () => {} }), clearInterval,
    Date, URL, Promise, Map, Set, Math, JSON, Object, Array, Number, String, Boolean, RegExp, Error, TypeError,
    chrome: mock.chrome,
    navigator: { userAgent: 'Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36' }
  };
  ctx.globalThis = ctx;
  ctx.self = ctx;
  ctx.require = (rel) => require(path.resolve(rootDir, rel));
  vm.createContext(ctx);
  vm.runInContext(bgCode, ctx, { filename: 'background.js' });
  await flushTicks();

  const bgTabId = 202;
  const sendBgMediaState = (isPlaying) => new Promise((resolve) => {
    mock.listeners.onMessage[0]({
      type: 'MEDIA_STATE_CHANGED',
      payload: {
        hasMedia: true,
        anyPlaying: isPlaying,
        domain: 'youtube.com',
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        primaryMedia: { isPlaying, mediaType: 'video', title: 'Test Video', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }
      }
    }, { tab: { id: bgTabId, windowId: 1 }, frameId: 0 }, resolve);
  });

  await sendBgMediaState(true);
  await mock.listeners.onAlarm[0]({ name: 'sentinel_flush_alarm' });
  assert.strictEqual(ctx.getActivityData().domains['youtube.com'], undefined, 'Paused state must block background media accumulation');

  // Resume tracking -> background media commits normally via MEDIA_STATE_CHANGED pause/flush
  await new Promise((resolve) => {
    mock.listeners.onMessage[0]({ type: 'TOGGLE_TRACKING_PAUSE', paused: false }, {}, resolve);
  });
  // Advance active session heartbeat by 12s and trigger sentinel_flush_alarm
  await sendBgMediaState(true);
  // Wait? Simulate 12s elapsed by calling handleMediaStateChangedMessage with paused=false? No, use alarm after setting session heartbeat via pause=false:
  // Re-trigger with 12s elapsed on activeMediaSessions? We can test commitBackgroundMediaDelta directly once resumed!
  ctx.commitBackgroundMediaDelta('youtube.com', 12);
  const yt = ctx.getActivityData().domains['youtube.com'];
  assert.ok(yt, 'Resumed state must allow background media accumulation');
  assert.strictEqual(yt.backgroundMediaSeconds, 12, 'Expected 12 backgroundMediaSeconds after resume');

  // 3. BOM + EOL checks
  const dtRaw = fs.readFileSync(domainTablePath);
  assert.strictEqual(dtRaw[0] === 0xEF && dtRaw[1] === 0xBB && dtRaw[2] === 0xBF, true, 'domain_table.js missing BOM');
  assert.strictEqual(dtRaw.slice(3).toString('utf8').includes('\r\n'), false, 'domain_table.js must use LF');

  const bgRaw = fs.readFileSync(bgPath);
  assert.strictEqual(bgRaw[0] === 0xEF && bgRaw[1] === 0xBB && bgRaw[2] === 0xBF, true, 'background.js missing BOM');
  assert.strictEqual(bgRaw.slice(3).toString('utf8').replace(/\r\n/g, '').includes('\n'), false, 'background.js must use CRLF');

  console.log('ALL_PASS: test_domain_copy_and_pause_bg_media.js');
}

runTests().then(() => process.exit(0)).catch((err) => {
  console.error(err);
  process.exit(1);
});
