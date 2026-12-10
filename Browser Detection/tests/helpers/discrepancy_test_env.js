/**
 * Shared VM sandbox & mock environment builders for the Dashboard Data Discrepancy Fix suite.
 * Author: Atul Verma (aiprincekumar / aiprincekumar010100@gmail.com)
 */

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const BrowserFilter = require('../../src/dashboard/filters/browser_filter.js');
const HubActivityReconciler = require('../../src/shared/hub_activity_reconciler.js');
const DomainCanonicalizer = require('../../src/shared/domain_canonicalizer.js');
const TemporalDateFilter = require('../../src/dashboard/filters/temporal_date_filter.js');
const TemporalProductivityFeature = require('../../src/dashboard/features/temporal_productivity_feature.js');
const DomainTable = require('../../src/dashboard/components/domain_table.js');

const rootDir = path.resolve(__dirname, '..', '..');
const readUtf8 = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8').replace(/^\uFEFF/, '');

const DASH_NODE_IDS = [
  'liveClockText', 'topBarsListContainer', 'domainTableBody', 'tableDomainCountLabel',
  'domainTableEmptyState', 'toastBanner', 'toastMsg', 'dataHubBadge', 'dataHubBadgeText',
  'cardChronoHeatmap', 'heatmapGridContainer', 'mediaTableBody', 'mediaTableEmptyState',
  'tableMediaCountLabel', 'trackMetricTodayTime', 'trackMetricDailyAvg',
  'trackMetricTotalTime', 'trackMetricTopDomain', 'trackMetricTopDomainTime'
];

const BG_SCRIPTS = [
  'src/shared/constants.js',
  'src/shared/contracts.js',
  'src/shared/formatters.js',
  'src/shared/domain_canonicalizer.js',
  'src/background/telemetry/foreground_tracking_guard.js',
  'src/background/telemetry/timestamp_reconciliation.js',
  'background.js'
];

function makeNode(tag, id = '') {
  const listeners = {};
  return {
    tagName: String(tag || 'DIV').toUpperCase(),
    id, value: '', textContent: '', innerHTML: '', className: '', title: '', src: '', checked: false,
    style: {}, dataset: {}, options: [], selectedIndex: 0, children: [], attrs: {},
    classList: { add: () => {}, remove: () => {}, toggle: () => {}, contains: () => false },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] || null; },
    removeAttribute(k) { delete this.attrs[k]; },
    addEventListener(evt, fn) { (listeners[evt] = listeners[evt] || []).push(fn); },
    dispatchEvent(evt) { (listeners[evt.type] || []).forEach((fn) => fn(evt)); },
    trigger(evtName, evObj = {}) { return Promise.all((listeners[evtName] || []).map((fn) => fn(evObj))); },
    appendChild(c) { this.children.push(c); return c; },
    removeChild(c) { this.children = this.children.filter((x) => x !== c); },
    querySelector: () => null,
    querySelectorAll: () => [],
    get firstChild() { return this.children[0] || null; },
    focus: () => {}
  };
}

function addSelectNode(byId, id, vals, def) {
  const el = makeNode('select', id);
  el.options = vals.map((v) => ({
    value: v,
    text: v === 'all' ? 'All Browsers' : v[0].toUpperCase() + v.slice(1)
  }));
  el.value = def;
  byId[id] = el;
}

function createMockDom(listeners) {
  const byId = {};
  addSelectNode(byId, 'browserFilterSelect', ['all', 'chrome', 'edge', 'brave', 'opera'], 'all');
  addSelectNode(byId, 'trackingModeSelect', ['all', 'foreground', 'background_media'], 'all');
  addSelectNode(byId, 'domainCategorySelect', ['all', 'web', 'internal'], 'all');
  DASH_NODE_IDS.forEach((id) => { byId[id] = makeNode('div', id); });

  const mockDoc = {
    visibilityState: 'visible',
    documentElement: makeNode('html'),
    body: makeNode('body'),
    getElementById: (id) => byId[id] || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: (tag) => makeNode(tag),
    createElementNS: (_ns, tag) => makeNode(tag),
    createDocumentFragment: () => makeNode('#fragment'),
    createTextNode: (txt) => ({ nodeType: 3, textContent: String(txt || '') }),
    addEventListener: (t, fn) => { if (t === 'DOMContentLoaded') listeners.domContentLoaded.push(fn); }
  };
  return { byId, mockDoc };
}

function createMockChromeStorage(storageData, listeners) {
  const getLocal = (keys, cb) => {
    const out = {};
    const keyList = Array.isArray(keys) ? keys : [keys];
    for (const k of keyList) if (storageData[k] !== undefined) out[k] = storageData[k];
    if (cb) cb(out);
    return Promise.resolve(out);
  };
  const setLocal = (items, cb) => {
    Object.assign(storageData, items);
    if (cb) cb();
    return Promise.resolve();
  };
  return {
    local: { get: getLocal, set: setLocal },
    onChanged: { addListener: (fn) => listeners.storageChanged.push(fn) }
  };
}

function createDashEnv(opts = {}) {
  const storageData = Object.assign({}, opts.storageData || {});
  const listeners = { domContentLoaded: [], storageChanged: [], runtimeMessage: [] };
  const { byId, mockDoc } = createMockDom(listeners);
  const sendMsg = (msg, cb) => (typeof opts.onRuntimeMessage === 'function'
    ? opts.onRuntimeMessage(msg, cb)
    : (cb && cb(null), Promise.resolve(null)));

  const chromeMock = {
    runtime: {
      lastError: null,
      sendMessage: sendMsg,
      onMessage: { addListener: (fn) => listeners.runtimeMessage.push(fn) }
    },
    storage: createMockChromeStorage(storageData, listeners)
  };

  const sandbox = {
    console: { log: () => {}, info: () => {}, warn: (...a) => opts.warns && opts.warns.push(a.join(' ')), error: () => {} },
    Date, Math, Array, Object, String, Number, Boolean, Set, Map, Promise, Error, JSON, URL, RegExp, parseInt, isNaN,
    setTimeout, clearTimeout, setInterval: () => 1, clearInterval: () => {},
    require, module: { exports: {} }, document: mockDoc,
    window: { addEventListener: () => {}, matchMedia: () => ({ matches: false }), document: mockDoc },
    navigator: { userAgent: 'Chrome/130.0.0.0' },
    location: { reload: () => {} },
    localStorage: { getItem: () => null, setItem: () => {} },
    BrowserFilter, HubActivityReconciler, DomainCanonicalizer, TemporalDateFilter, TemporalProductivityFeature, DomainTable,
    chrome: chromeMock, browser: chromeMock
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(readUtf8('dashboard/dashboard.js'), sandbox);
  return { sandbox, exports: sandbox.module.exports, byId, listeners, storageData };
}

function createMockWebSocketClass(opts = {}) {
  class MockWebSocket {
    constructor(url) {
      this.url = url;
      this.readyState = MockWebSocket.CONNECTING;
      this.sent = [];
      MockWebSocket.instances.push(this);
      if (typeof opts.onWsConstruct === 'function') opts.onWsConstruct(this);
    }
    send(payload) {
      const parsed = JSON.parse(payload);
      this.sent.push(parsed);
      if (typeof opts.onWsSend === 'function') opts.onWsSend(this, parsed);
    }
    close() { this.readyState = MockWebSocket.CLOSED; if (typeof this.onclose === 'function') this.onclose(); }
    triggerOpen() { this.readyState = MockWebSocket.OPEN; if (typeof this.onopen === 'function') this.onopen(); }
  }
  MockWebSocket.CONNECTING = 0; MockWebSocket.OPEN = 1; MockWebSocket.CLOSING = 2; MockWebSocket.CLOSED = 3;
  MockWebSocket.instances = [];
  return MockWebSocket;
}

async function readLocalStorageWithDelay(localData, keys, delayMs) {
  if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
  const out = {};
  const keyList = Array.isArray(keys) ? keys : [keys];
  for (const k of keyList) {
    if (localData[k] !== undefined) out[k] = localData[k];
  }
  return out;
}

function createMockBgBrowserApi(opts, listeners, localData) {
  const reg = (arr = []) => ({ addListener: (fn) => arr.push(fn), removeListener: () => {}, hasListener: () => false });
  return {
    action: { setBadgeText: () => {}, setBadgeBackgroundColor: () => {} },
    alarms: { onAlarm: reg(), clear: async () => {}, create: () => {}, get: async () => null },
    idle: { onStateChanged: reg(), setDetectionInterval: () => {}, queryState: (_, cb) => cb && cb('active') },
    notifications: { create: () => {} },
    runtime: {
      id: 'test_ext', lastError: null, onConnect: reg(), onMessage: reg(listeners.onMessage),
      onSuspend: reg(), onInstalled: reg(), sendMessage: () => Promise.resolve(null), getManifest: () => ({ version: '2.5.0' })
    },
    scripting: { executeScript: async () => [] },
    storage: {
      local: {
        get: (keys) => readLocalStorageWithDelay(localData, keys, opts.storageDelayMs),
        set: async (items) => { Object.assign(localData, items); }
      },
      session: { get: async () => ({}), set: async () => ({}), remove: async () => ({}) },
      onChanged: reg()
    },
    tabs: { onActivated: reg(), onCreated: reg(), onRemoved: reg(), onUpdated: reg(), get: async () => null, query: async () => [], sendMessage: () => Promise.resolve(null), update: async () => null },
    windows: { onFocusChanged: reg(), getCurrent: async () => null, getLastFocused: async () => null, get: async () => null, update: async () => null, WINDOW_ID_NONE: -1 }
  };
}

function createBgEnv(opts = {}) {
  const listeners = { onMessage: [] };
  const localData = Object.assign({}, opts.localData || {});
  const MockWebSocket = createMockWebSocketClass(opts);
  const browserAPI = createMockBgBrowserApi(opts, listeners, localData);

  const sandbox = {
    URL, Math, Set, Map, WeakMap, Array, Object, String, Number, Boolean, Date, parseInt, isNaN, Promise, AbortController,
    WebSocket: MockWebSocket,
    navigator: { userAgent: opts.userAgent || 'Mozilla/5.0 Chrome/130.0.0.0 Edg/130.0.0.0' },
    console: { log: () => {}, info: () => {}, debug: () => {}, warn: () => {}, error: () => {} },
    setInterval: () => ({ unref: () => {} }), clearInterval: () => {}, setTimeout, clearTimeout,
    fetch: opts.fetchFn, browserAPI, chrome: browserAPI, browser: browserAPI
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  BG_SCRIPTS.forEach((rel) => vm.runInContext(readUtf8(rel), sandbox));
  return {
    sandbox,
    MockWebSocket,
    dispatchMsg: (msg) => new Promise((resolve) => listeners.onMessage[listeners.onMessage.length - 1](msg, {}, resolve))
  };
}

module.exports = {
  rootDir,
  readUtf8,
  makeNode,
  createMockDom,
  createMockChromeStorage,
  createMockBgBrowserApi,
  createDashEnv,
  createBgEnv
};
