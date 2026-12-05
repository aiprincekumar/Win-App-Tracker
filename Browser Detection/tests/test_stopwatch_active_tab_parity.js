/**
 * Verification Suite: Stopwatch Active Tab Parity & Telemetry Sync (6 Batteries)
 * Covers background.js, foreground_tracking_guard.js, timestamp_reconciliation.js,
 * content_media.js, popup/popup.js, and dashboard/dashboard.js fixes.
 */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..');
const bgPath = path.join(rootDir, 'background.js');
const guardPath = path.join(rootDir, 'src', 'background', 'telemetry', 'foreground_tracking_guard.js');
const reconcilePath = path.join(rootDir, 'src', 'background', 'telemetry', 'timestamp_reconciliation.js');
const contentPath = path.join(rootDir, 'content_media.js');
const popupPath = path.join(rootDir, 'popup', 'popup.js');
const dashboardPath = path.join(rootDir, 'dashboard', 'dashboard.js');

const bgCode = fs.readFileSync(bgPath, 'utf8');
const guardCode = fs.readFileSync(guardPath, 'utf8');
const reconcileCode = fs.readFileSync(reconcilePath, 'utf8');
const contentCode = fs.readFileSync(contentPath, 'utf8');
const popupCode = fs.readFileSync(popupPath, 'utf8');
const dashboardCode = fs.readFileSync(dashboardPath, 'utf8');

function extractFunctionSource(source, fnName) {
  const re = new RegExp(`(?:async\\s+)?function\\s+${fnName}\\s*\\(`);
  const match = re.exec(source);
  assert(match, `Missing function ${fnName}`);
  const start = match.index;
  let braceStart = source.indexOf('{', start);
  assert(braceStart !== -1, `Missing body for ${fnName}`);
  let depth = 0;
  for (let i = braceStart; i < source.length; i++) {
    const ch = source[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  throw new Error(`Unbalanced braces for ${fnName}`);
}

async function run() {
  let passed = 0;

  // Battery 1: saveStorageData() pendingStorageSave coalescing & commitActiveInterval() immediate flush
  {
    let setCalls = 0;
    let releaseFirstSet;
    const firstSetPromise = new Promise((resolve) => { releaseFirstSet = resolve; });
    const writtenSnapshots = [];

    const saveFnSrc = extractFunctionSource(bgCode, 'saveStorageData');
    const sandbox = {
      isStorageLoaded: true,
      isSaving: false,
      pendingStorageSave: false,
      mediaHistory: [],
      CONFIG: { STORAGE_KEY: 'activityData', MEDIA_HISTORY_STORAGE_KEY: 'mediaHistory', MAX_MEDIA_HISTORY: 500 },
      isInternalDomain: () => false,
      isInternalUrl: () => false,
      activityData: { domains: { 'example.com': { totalSeconds: 10 } }, lastUpdated: 0 },
      browserAPI: {
        storage: {
          local: {
            set: async (payload) => {
              setCalls++;
              writtenSnapshots.push(JSON.parse(JSON.stringify(payload.activityData)));
              if (setCalls === 1) await firstSetPromise;
            }
          }
        }
      },
      scheduleImmediateSync: () => {},
      scheduleStorageSaveCalls: [],
      scheduleStorageSave: (immediate) => {
        sandbox.scheduleStorageSaveCalls.push(Boolean(immediate));
        if (immediate) sandbox.saveStorageData();
      },
      Date,
      console: { error: () => {} }
    };
    vm.createContext(sandbox);
    vm.runInContext(saveFnSrc, sandbox);

    const p1 = sandbox.saveStorageData();
    assert.strictEqual(sandbox.isSaving, true, 'First save should mark isSaving=true');
    sandbox.activityData.domains['example.com'].totalSeconds = 25;
    await sandbox.saveStorageData();
    assert.strictEqual(sandbox.pendingStorageSave, true, 'Concurrent save should set pendingStorageSave=true');

    releaseFirstSet();
    await p1;
    await new Promise((r) => setTimeout(r, 10));

    assert.strictEqual(setCalls, 2, 'Coalesced pending save must trigger second storage.local.set');
    assert.strictEqual(writtenSnapshots[1].domains['example.com'].totalSeconds, 25, 'Second flush must persist updated seconds');
    assert(bgCode.includes('function commitActiveInterval()') && extractFunctionSource(bgCode, 'commitActiveInterval').includes('scheduleStorageSave(true)'),
      'commitActiveInterval must call scheduleStorageSave(true)');
    passed++;
    console.log('Battery 1 PASS: saveStorageData coalesces concurrent flushes and commitActiveInterval flushes immediately');
  }

  // Battery 2: resolveMonotonicLastCommitted & resolveHeartbeatCommit fallback to intervalStartTime when sameDomainSession is null
  {
    const now = 1732400100000;
    const guardSandbox = { window: undefined, self: {}, globalThis: {} };
    guardSandbox.self = guardSandbox;
    guardSandbox.globalThis = guardSandbox;
    vm.createContext(guardSandbox);
    vm.runInContext(guardCode, guardSandbox);

    const Guard = guardSandbox.ForegroundTrackingGuard;
    assert(Guard && typeof Guard.resolveMonotonicLastCommitted === 'function', 'ForegroundTrackingGuard should load');

    const anchor = Guard.resolveMonotonicLastCommitted(
      null,
      { activeDomain: 'github.com', getIntervalStartTime: () => now - 12000 },
      'github.com',
      now
    );
    assert.strictEqual(anchor, now - 12000, 'Must fall back to intervalStartTime instead of now when sameDomainSession is null');

    const recSandbox = {
      ForegroundTrackingGuard: Guard,
      self: {},
      globalThis: {},
      Date: class extends Date {
        constructor(...args) { super(...(args.length ? args : [now])); }
        static now() { return now; }
      },
      Math,
      console: { warn: () => {}, log: () => {} }
    };
    recSandbox.self = recSandbox;
    recSandbox.globalThis = recSandbox;
    vm.createContext(recSandbox);
    vm.runInContext(reconcileCode, recSandbox);

    const Rec = recSandbox.TimestampReconciliation;
    const activityData = { domains: { 'github.com': { totalSeconds: 0, foregroundSeconds: 0, backgroundMediaSeconds: 0, days: {} } } };
    let immediateFlushes = 0;
    const sessionStore = {};
    const mockBrowserAPI = {
      runtime: { lastError: null },
      storage: {
        session: {
          get: async () => ({ ...sessionStore }),
          set: async (items) => { Object.assign(sessionStore, items); },
          remove: async (k) => { delete sessionStore[k]; }
        }
      }
    };
    let currentIntervalStart = now - 12000;
    await Rec.processKeepaliveHeartbeat(
      { type: 'KEEPALIVE_HEARTBEAT', domain: 'github.com', timestamp: now, timeSinceLastActivity: 100 },
      {},
      101,
      {
        browserAPI: mockBrowserAPI,
        activeDomain: 'github.com',
        isBrowserFocused: true,
        isUserActive: true,
        isSystemLocked: false,
        getActiveTabId: () => 101,
        getIntervalStartTime: () => currentIntervalStart,
        setIntervalStartTime: (v) => { currentIntervalStart = v; },
        activityData,
        getTodayDateString: () => '2026-12-06',
        scheduleStorageSave: (immediate) => { if (immediate) immediateFlushes++; }
      }
    );
    assert.strictEqual(activityData.domains['github.com'].foregroundSeconds, 12, 'processKeepaliveHeartbeat must credit 12s using intervalStartTime fallback when session checkpoint is null');
    assert.strictEqual(immediateFlushes, 1, 'creditDomainTime must trigger immediate scheduleStorageSave(true)');
    passed++;
    console.log('Battery 2 PASS: resolveMonotonicLastCommitted & processKeepaliveHeartbeat preserve intervalStartTime when session is null');
  }

  // Battery 3: Sub-second remainder preservation in startup & focus restore
  {
    const activateSrc = extractFunctionSource(bgCode, 'activateTrackedDomainSession');
    assert(activateSrc.includes('pendingStartupAnchorMs'), 'activateTrackedDomainSession must consume pendingStartupAnchorMs');
    const startupSrc = extractFunctionSource(bgCode, 'initializeActiveTabOnStartup');
    assert(startupSrc.includes('pendingStartupAnchorMs') && startupSrc.includes('prevSession.lastCommittedTime'),
      'initializeActiveTabOnStartup must preserve prevSession.lastCommittedTime via pendingStartupAnchorMs');
    const focusSrc = extractFunctionSource(bgCode, 'handleWindowFocusRestore');
    assert(focusSrc.includes('wasBlurred || prevDomain !== domain'),
      'handleWindowFocusRestore must only reset intervalStartTime when wasBlurred || prevDomain !== domain');
    passed++;
    console.log('Battery 3 PASS: Startup and focus restore preserve sub-second remainders');
  }

  // Battery 4: content_media.js lowercase domain, visibility/focus activity refresh, and idle-wake throttle bypass
  {
    assert(contentCode.includes("String(window.location.hostname || '').toLowerCase()"),
      'KEEPALIVE_HEARTBEAT must normalize domain to lowercase');
    const visSrc = extractFunctionSource(contentCode, 'handleVisibilityKeepaliveSync');
    assert(visSrc.includes('lastActivityTimestamp = Date.now()'),
      'handleVisibilityKeepaliveSync must refresh lastActivityTimestamp on visible');
    const focusSrc = extractFunctionSource(contentCode, 'handleWindowFocusKeepaliveSync');
    assert(focusSrc.includes('lastActivityTimestamp = Date.now()'),
      'handleWindowFocusKeepaliveSync must refresh lastActivityTimestamp on focus');
    const interactSrc = extractFunctionSource(contentCode, 'recordUserInteractionActivity');
    assert(interactSrc.includes('prevActivityTs') && interactSrc.includes('now - prevActivityTs >= 15000'),
      'recordUserInteractionActivity must bypass 15s heartbeat throttle when waking from >=15s inactivity');
    passed++;
    console.log('Battery 4 PASS: content_media.js refreshes activity on return and wakes immediately from idle');
  }

  // Battery 5: popup.js & dashboard.js merge live local activityData over lagging Data Hub & formatCenterTime keeps seconds <1h
  {
    const formatCenterSrc = extractFunctionSource(popupCode, 'formatCenterTime');
    const popupMergeSrc = extractFunctionSource(popupCode, 'mergeHubListWithLocalActivity');
    const dashMergeSrc = extractFunctionSource(dashboardCode, 'mergeHubListWithLocalActivity');

    const popupVm = { getFaviconUrl: (d) => `https://icon/${d}`, Math, Object, Array, Set, String };
    vm.createContext(popupVm);
    vm.runInContext(`${formatCenterSrc}\n${popupMergeSrc}`, popupVm);

    assert.strictEqual(popupVm.formatCenterTime(115), '1m 55s', 'formatCenterTime(115) must preserve seconds');
    assert.strictEqual(popupVm.formatCenterTime(120), '2m', 'formatCenterTime(120) must omit 0s');

    const todayStr = '2026-12-06';
    const hubList = [{ domain: 'github.com', foreground_seconds: 10, background_media_seconds: 0, combined_seconds: 10 }];
    const localDomains = {
      'github.com': { days: { [todayStr]: { seconds: 42, foregroundSeconds: 42, backgroundMediaSeconds: 0, sessions: 1 } } },
      'docs.rs': { days: { [todayStr]: { seconds: 18, foregroundSeconds: 18, backgroundMediaSeconds: 0, sessions: 1 } } }
    };
    const mergedPopup = popupVm.mergeHubListWithLocalActivity(hubList, localDomains, todayStr, true);
    assert.strictEqual(mergedPopup.length, 2, 'Popup merge must include local-only domains');
    assert.strictEqual(mergedPopup[0].combined_seconds, 42, 'Popup merge must prefer higher live local seconds');
    assert.strictEqual(mergedPopup[1].domain, 'docs.rs', 'Popup merge must append local-only domain');

    const dashVm = { getFaviconUrl: (d) => `https://icon/${d}`, Math, Object, Array, Set, String };
    vm.createContext(dashVm);
    vm.runInContext(dashMergeSrc, dashVm);
    const mergedDash = dashVm.mergeHubListWithLocalActivity(hubList, localDomains, todayStr, true);
    assert.strictEqual(mergedDash.length, 2, 'Dashboard merge must include local-only domains');
    assert.strictEqual(mergedDash[0].foreground_seconds, 42, 'Dashboard merge must prefer higher live local foreground seconds');

    const pillsSrc = extractFunctionSource(popupCode, 'renderStatsPills');
    assert(pillsSrc.includes('Math.max(hubToday, todayStats.totalSeconds)'),
      'renderStatsPills must take Math.max(hubToday, todayStats.totalSeconds) for all-category view');
    passed++;
    console.log('Battery 5 PASS: popup.js & dashboard.js merge live local deltas and preserve <1h seconds');
  }

  // Battery 6: Background media zero-touch, timestamp_reconciliation.js < 500 lines, and UTF-8 BOM on modified JS files
  {
    const reconcileLines = reconcileCode.split(/\r?\n/).length;
    assert(reconcileLines < 500, `timestamp_reconciliation.js must be < 500 lines (got ${reconcileLines})`);

    const modifiedFiles = [bgPath, guardPath, reconcilePath, contentPath, popupPath, dashboardPath];
    for (const filePath of modifiedFiles) {
      const buf = fs.readFileSync(filePath);
      const hasBom = buf.length >= 3 && buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF;
      assert(hasBom, `UTF-8 BOM missing on ${path.relative(rootDir, filePath)}`);
    }

    const bgDiffZero = execSync('git diff -U0 -- background.js', { cwd: rootDir, encoding: 'utf8' });
    assert(!bgDiffZero.includes('commitBackgroundMediaDelta'), 'commitBackgroundMediaDelta must remain untouched');
    assert(!bgDiffZero.includes('trackMediaSession'), 'trackMediaSession must remain untouched');
    assert(!bgDiffZero.includes('finalizeMediaSession'), 'finalizeMediaSession must remain untouched');
    passed++;
    console.log(`Battery 6 PASS: Background media untouched, timestamp_reconciliation.js=${reconcileLines} lines (<500), 100% UTF-8 BOM`);
  }

  console.log(`\nALL ${passed}/6 STOPWATCH ACTIVE TAB PARITY BATTERIES PASSED!`);
}

run().catch((err) => {
  console.error('TEST FAILURE:', err);
  process.exit(1);
});
