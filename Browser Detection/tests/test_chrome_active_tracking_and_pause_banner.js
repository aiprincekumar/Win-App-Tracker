/**
 * Regression Suite: Chrome Active Tracking Focus Restore & Dashboard Pause Banner
 * Author: Atul Verma (aiprincekumar / aiprincekumar010100@gmail.com)
 */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = path.resolve(__dirname, '..');
const bgPath = path.join(rootDir, 'background.js');
const dashHtmlPath = path.join(rootDir, 'dashboard', 'dashboard.html');
const dashJsPath = path.join(rootDir, 'dashboard', 'dashboard.js');

const bgCode = fs.readFileSync(bgPath, 'utf8');
const dashHtml = fs.readFileSync(dashHtmlPath, 'utf8');
const dashJs = fs.readFileSync(dashJsPath, 'utf8');

function makeMockStorage() {
  const data = {};
  const pick = (keys) => {
    if (!keys) return { ...data };
    const out = {};
    for (const k of (Array.isArray(keys) ? keys : [keys])) {
      if (data[k] !== undefined) out[k] = data[k];
    }
    return out;
  };
  return {
    data,
    get: async (keys, cb) => {
      const res = pick(keys);
      if (cb) cb(res);
      return res;
    },
    set: async (items, cb) => {
      Object.assign(data, items);
      if (cb) cb();
    },
    remove: async (keys, cb) => {
      for (const k of (Array.isArray(keys) ? keys : [keys])) delete data[k];
      if (cb) cb();
    }
  };
}

function makeBrowserMock(initialWin = { id: 1, focused: true, state: 'normal', type: 'normal' }) {
  const listeners = { onActivated: [], onUpdated: [], onFocusChanged: [], onMessage: [], onChanged: [] };
  const [session, local] = [makeMockStorage(), makeMockStorage()];
  const reg = (arr) => ({ addListener: (fn) => arr.push(fn), removeListener: () => {}, hasListener: () => false });
  let currentWin = { ...initialWin };
  let currentTab = { id: 101, windowId: currentWin.id, url: 'https://example.com/page1', active: true };

  const chrome = {
    action: { setBadgeText: () => {}, setBadgeBackgroundColor: () => {} },
    alarms: { onAlarm: reg([]), clear: async () => {}, create: () => {}, get: async () => null },
    idle: { onStateChanged: reg([]), setDetectionInterval: () => {}, queryState: (_, cb) => cb && cb('active') },
    notifications: { create: () => {} },
    runtime: {
      id: 'sentinel_test_ext',
      lastError: null,
      onConnect: reg([]),
      onMessage: reg(listeners.onMessage),
      onSuspend: reg([]),
      onInstalled: reg([]),
      sendMessage: (_m, cb) => { if (cb) cb(null); return Promise.resolve(null); },
      getManifest: () => ({ version: '2.5.0' })
    },
    scripting: { executeScript: async () => [] },
    storage: { local, session, onChanged: reg(listeners.onChanged) },
    tabs: {
      onActivated: reg(listeners.onActivated),
      onCreated: reg([]),
      onRemoved: reg([]),
      onUpdated: reg(listeners.onUpdated),
      get: async (id) => ({ ...currentTab, id }),
      query: async () => [currentTab],
      sendMessage: (_id, _m, cb) => { if (cb) cb(null); return Promise.resolve(null); },
      update: async () => null
    },
    windows: {
      onFocusChanged: reg(listeners.onFocusChanged),
      getLastFocused: async () => ({ ...currentWin, tabs: [currentTab] }),
      get: async (id) => ({ ...currentWin, id }),
      update: async () => null,
      WINDOW_ID_NONE: -1
    }
  };

  return {
    chrome,
    listeners,
    local,
    session,
    setWin: (patch) => { currentWin = { ...currentWin, ...patch }; },
    setTab: (patch) => { currentTab = { ...currentTab, ...patch }; }
  };
}

async function flushTicks() {
  for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r));
}

function loadBackgroundInVm(mock) {
  const ctx = {
    console,
    setTimeout,
    clearTimeout,
    setInterval: () => ({ unref: () => {} }),
    clearInterval,
    Date,
    URL,
    Promise,
    Map,
    Set,
    Math,
    JSON,
    Object,
    Array,
    Number,
    String,
    Boolean,
    RegExp,
    Error,
    TypeError,
    chrome: mock.chrome,
    navigator: { userAgent: 'Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36' }
  };
  ctx.globalThis = ctx;
  ctx.self = ctx;
  ctx.require = (rel) => require(path.resolve(rootDir, rel));
  vm.createContext(ctx);
  vm.runInContext(bgCode, ctx, { filename: 'background.js' });
  return ctx;
}

async function runTests() {
  // (a) isBrowserFocused restores on tabs.onActivated & tabs.onUpdated in focused window
  {
    const mock = makeBrowserMock({ id: 1, focused: true, state: 'normal', type: 'normal' });
    const ctx = loadBackgroundInVm(mock);
    await flushTicks();

    // Blur window -> isBrowserFocused becomes false
    await mock.listeners.onFocusChanged[0](mock.chrome.windows.WINDOW_ID_NONE);
    await flushTicks();
    assert.strictEqual(ctx.getIsBrowserFocused(), false, 'Expected blur to set isBrowserFocused=false');

    // Minimized or unfocused window must NOT restore focus
    mock.setWin({ focused: false, state: 'normal' });
    mock.setTab({ id: 102, windowId: 1, url: 'https://unfocused.example.org/' });
    await mock.listeners.onActivated[0]({ tabId: 102, windowId: 1 });
    await flushTicks();
    assert.strictEqual(ctx.getIsBrowserFocused(), false, 'Unfocused window activation must not restore focus');

    // Focused non-minimized window tab activation MUST restore focus
    mock.setWin({ focused: true, state: 'normal' });
    mock.setTab({ id: 103, windowId: 1, url: 'https://chrome-active.example.com/' });
    await mock.listeners.onActivated[0]({ tabId: 103, windowId: 1 });
    await flushTicks();
    assert.strictEqual(ctx.getIsBrowserFocused(), true, 'Focused window tab activation must restore isBrowserFocused=true');

    // Blur again, then navigate via tabs.onUpdated in focused window -> must restore focus
    await mock.listeners.onFocusChanged[0](mock.chrome.windows.WINDOW_ID_NONE);
    await flushTicks();
    assert.strictEqual(ctx.getIsBrowserFocused(), false);

    mock.setWin({ focused: true, state: 'normal' });
    await mock.listeners.onUpdated[0](103, { url: 'https://chrome-nav.example.com/' }, { id: 103, windowId: 1, url: 'https://chrome-nav.example.com/' });
    await flushTicks();
    assert.strictEqual(ctx.getIsBrowserFocused(), true, 'Focused window tab URL update must restore isBrowserFocused=true');
  }

  // (b) GET_DASHBOARD_DATA exposes isTrackingPaused & TOGGLE_TRACKING_PAUSE paused:false is idempotent
  {
    const mock = makeBrowserMock();
    mock.local.data.sentinel_tracking_paused = true;
    const ctx = loadBackgroundInVm(mock);
    await flushTicks();

    const getDashRes = await new Promise((resolve) => {
      mock.listeners.onMessage[0]({ type: 'GET_DASHBOARD_DATA' }, {}, resolve);
    });
    assert.strictEqual(getDashRes.isTrackingPaused, true, 'GET_DASHBOARD_DATA must expose isTrackingPaused=true');

    const resumeRes = await new Promise((resolve) => {
      mock.listeners.onMessage[0]({ type: 'TOGGLE_TRACKING_PAUSE', paused: false }, {}, resolve);
    });
    assert.strictEqual(resumeRes.isTrackingPaused, false, 'TOGGLE_TRACKING_PAUSE paused:false must unpause');
    assert.strictEqual(mock.local.data.sentinel_tracking_paused, false);

    // Calling paused:false again must stay false (idempotent)
    const resumeAgainRes = await new Promise((resolve) => {
      mock.listeners.onMessage[0]({ type: 'TOGGLE_TRACKING_PAUSE', paused: false }, {}, resolve);
    });
    assert.strictEqual(resumeAgainRes.isTrackingPaused, false, 'TOGGLE_TRACKING_PAUSE paused:false must remain false');
    assert.strictEqual(ctx.getTrackingPauseState(), false);
  }

  // (c) Dashboard HTML & JS wiring for paused banner & Resume button
  assert.ok(dashHtml.includes('id="trackingPausedBanner"'), 'dashboard.html missing #trackingPausedBanner');
  assert.ok(dashHtml.includes('id="btnResumeTrackingBanner"'), 'dashboard.html missing #btnResumeTrackingBanner');
  assert.ok(dashJs.includes('function syncTrackingPausedBanner'), 'dashboard.js missing syncTrackingPausedBanner');
  assert.ok(dashJs.includes('function initTrackingPausedBannerControls'), 'dashboard.js missing initTrackingPausedBannerControls');
  assert.ok(dashJs.includes("type: 'TOGGLE_TRACKING_PAUSE', paused: false"), 'dashboard.js missing Resume IPC payload');
  assert.ok(dashJs.includes('response.isTrackingPaused'), 'dashboard.js missing GET_DASHBOARD_DATA isTrackingPaused sync');
  assert.ok(dashJs.includes('changes.sentinel_tracking_paused'), 'dashboard.js missing storage.onChanged pause sync');
  assert.ok(dashJs.includes("message.type === 'TRACKING_PAUSE_CHANGED'"), 'dashboard.js missing TRACKING_PAUSE_CHANGED listener');

  // (d) Single UTF-8 BOM + CRLF EOL compliance on modified files
  for (const [label, filePath] of [
    ['background.js', bgPath],
    ['dashboard/dashboard.html', dashHtmlPath],
    ['dashboard/dashboard.js', dashJsPath]
  ]) {
    const raw = fs.readFileSync(filePath);
    assert.strictEqual(raw[0], 0xEF, `${label} missing UTF-8 BOM[0]`);
    assert.strictEqual(raw[1], 0xBB, `${label} missing UTF-8 BOM[1]`);
    assert.strictEqual(raw[2], 0xBF, `${label} missing UTF-8 BOM[2]`);
    assert.ok(!(raw[3] === 0xEF && raw[4] === 0xBB && raw[5] === 0xBF), `${label} has duplicate UTF-8 BOM`);
    const text = raw.slice(3).toString('utf8');
    assert.ok(text.includes('\r\n'), `${label} expected CRLF line endings`);
    assert.strictEqual(text.replace(/\r\n/g, '').includes('\n'), false, `${label} contains lone LF line endings`);
  }

  console.log('ALL_PASS: test_chrome_active_tracking_and_pause_banner.js');
}

runTests().then(() => {
  process.exit(0);
}).catch((err) => {
  console.error(err);
  process.exit(1);
});
