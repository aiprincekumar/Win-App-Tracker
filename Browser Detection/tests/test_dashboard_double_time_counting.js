/**
 * Regression Suite: Dashboard Double Time Counting & Canonicalization (6 Batteries)
 * Task ID: TASK-DASHBOARD-DOUBLE-TIME-COUNTING-001
 * Author: Atul Verma (aiprincekumar / aiprincekumar010100@gmail.com)
 */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = path.resolve(__dirname, '..');
const readUtf8 = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8').replace(/^\uFEFF/, '');

const DomainCanonicalizer = require('../src/shared/domain_canonicalizer.js');
const SharedFormatters = require('../src/shared/formatters.js');
const TabTracking = require('../src/popup/tabs/tab_tracking.js');
const BackupHubDigestFeature = require('../src/dashboard/features/backup_hub_digest_feature.js');
const OmniPalette = require('../src/dashboard/palette/omni_palette.js');
const DomainTable = require('../src/dashboard/components/domain_table.js');
const TimestampReconciliation = require('../src/background/telemetry/timestamp_reconciliation.js');
const TemporalDateFilter = require('../src/dashboard/filters/temporal_date_filter.js');

const bgCode = readUtf8('background.js');
const dashCode = readUtf8('dashboard/dashboard.js');
const tabTrackingCode = readUtf8('src/popup/tabs/tab_tracking.js');
const fmtCode = readUtf8('src/shared/formatters.js');
const canonCode = readUtf8('src/shared/domain_canonicalizer.js');
const guardCode = readUtf8('src/background/telemetry/foreground_tracking_guard.js');
const reconcileCode = readUtf8('src/background/telemetry/timestamp_reconciliation.js');

function extractBlock(source, token) {
  const start = source.indexOf(token);
  assert.notStrictEqual(start, -1, `Token not found: ${token}`);
  const braceStart = source.indexOf('{', start);
  let depth = 0;
  for (let i = braceStart; i < source.length; i++) {
    const ch = source[i];
    if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`Unclosed block for: ${token}`);
}

function makeStorage(initialData = {}, onSet = null) {
  const data = JSON.parse(JSON.stringify(initialData));
  return {
    data,
    get: async (keys) => {
      const out = {};
      for (const k of (Array.isArray(keys) ? keys : [keys])) {
        if (data[k] !== undefined) out[k] = data[k];
      }
      return out;
    },
    set: async (items) => {
      Object.assign(data, JSON.parse(JSON.stringify(items)));
      if (onSet) onSet(items);
    },
    remove: async (keys) => {
      for (const k of (Array.isArray(keys) ? keys : [keys])) delete data[k];
    }
  };
}

function makeMockNode(tag, byId) {
  const node = {
    tagName: String(tag || 'div').toUpperCase(),
    className: '', textContent: '', innerHTML: '', src: '', alt: '', title: '', value: '',
    style: {}, children: [], attrs: {},
    classList: { add: () => {}, remove: () => {}, contains: () => false },
    setAttribute(k, v) { this.attrs[k] = v; },
    getAttribute(k) { return this.attrs[k]; },
    addEventListener: () => {},
    querySelector: () => null,
    appendChild(child) { this.children.push(child); return child; },
    removeChild(child) { this.children = this.children.filter((c) => c !== child); },
    get firstChild() { return this.children[0] || null; }
  };
  if (byId) node._byId = byId;
  return node;
}

function makeMockDoc(ids = []) {
  const byId = {};
  ids.forEach((id) => { byId[id] = makeMockNode('div', byId); });
  return {
    byId,
    createElement: (tag) => makeMockNode(tag, byId),
    getElementById: (id) => byId[id] || null
  };
}

function collectNodeText(node) {
  if (!node) return '';
  const selfText = [node.textContent, node.innerHTML].filter(Boolean).join(' ');
  return [selfText, ...(node.children || []).map(collectNodeText)].join(' ');
}

function collectImgs(node, acc = []) {
  if (!node) return acc;
  if (node.tagName === 'IMG') acc.push(node.src);
  (node.children || []).forEach((c) => collectImgs(c, acc));
  return acc;
}

function createBgEnv(localData = {}, sessionData = {}) {
  const setCalls = [];
  const reg = () => ({ addListener: () => {}, removeListener: () => {}, hasListener: () => false });
  const local = makeStorage(localData, (items) => setCalls.push(items));
  const session = makeStorage(sessionData);
  const browserAPI = {
    action: { setBadgeText: () => {}, setBadgeBackgroundColor: () => {} },
    alarms: { onAlarm: reg(), clear: async () => {}, create: () => {}, get: async () => null },
    idle: { onStateChanged: reg(), setDetectionInterval: () => {}, queryState: (_, cb) => cb && cb('active') },
    notifications: { create: () => {} },
    runtime: { id: 'test_ext', lastError: null, onConnect: reg(), onMessage: reg(), onSuspend: reg(), onInstalled: reg(), connect: () => ({ onMessage: reg(), onDisconnect: reg(), postMessage: () => {}, disconnect: () => {} }), sendMessage: () => Promise.resolve(null), getManifest: () => ({ version: '2.5.0' }) },
    scripting: { executeScript: async () => [] },
    storage: { local, session, onChanged: reg() },
    tabs: { onActivated: reg(), onCreated: reg(), onRemoved: reg(), onUpdated: reg(), get: async () => null, query: async () => [], sendMessage: () => Promise.resolve(null), update: async () => null },
    windows: { onFocusChanged: reg(), getCurrent: async () => null, getLastFocused: async () => null, get: async () => null, update: async () => null, WINDOW_ID_NONE: -1 }
  };
  const silent = { log: () => {}, info: () => {}, debug: () => {}, warn: () => {}, error: () => {} };
  const sandbox = {
    URL, Math, Set, Map, WeakMap, Array, Object, String, Number, Boolean, Date, parseInt, isNaN,
    WebSocket: class {}, navigator: { userAgent: 'Chrome/130.0.0.0' }, console: silent,
    setInterval: () => ({ unref: () => {} }), clearInterval: () => {}, setTimeout: () => 1, clearTimeout: () => {},
    browserAPI, chrome: browserAPI, browser: browserAPI
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  [fmtCode, canonCode, guardCode, reconcileCode, bgCode].forEach((code) => vm.runInContext(code, sandbox));
  return { sandbox, local, session, setCalls };
}

function createDashVm(doc = null, extra = {}) {
  const sandbox = {
    URL, Math, Set, Map, Array, Object, String, Number, Boolean, Date, console,
    _DomainCanonicalizer: DomainCanonicalizer,
    _TemporalDateFilter: TemporalDateFilter,
    _DomainTable: null,
    isInternalDomain: SharedFormatters.isInternalDomain,
    selectedDomainCategory: 'all',
    selectedTrackingMode: 'all',
    customStartDate: null,
    customEndDate: null,
    domainSearchQuery: '',
    domainAnnotations: {},
    domainSortMode: 'time_desc',
    starredDomains: [],
    t: (k, arg) => (arg !== undefined ? `${arg}` : k),
    formatDuration: (s) => `${s}s`,
    formatTimestamp: (ts) => String(ts || '-'),
    getDomainCategory: () => 'utility',
    ...(doc ? { document: doc } : {}),
    ...extra
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  const slices = [
    extractBlock(dashCode, 'function mergeDomainHourlyBucket('),
    extractBlock(dashCode, 'function mergeDomainDayStats('),
    extractBlock(dashCode, 'function aggregateDomainsHistoryMap('),
    extractBlock(dashCode, 'function aggregateDomainRangeStatsFallback('),
    extractBlock(dashCode, 'function processDomainItem('),
    extractBlock(dashCode, 'function processTimeTrackingData('),
    extractBlock(dashCode, 'function getFaviconUrl('),
    extractBlock(dashCode, 'function renderDomainTable('),
    extractBlock(dashCode, 'class OmniCommandPaletteController')
  ].join('\n');
  vm.runInContext(slices, sandbox);
  return sandbox;
}

function battery1ExtractionAndCanonicalizer(today) {
  console.log('Battery 1: Extraction & Canonicalizer');
  const bgSandbox = { URL, console };
  vm.createContext(bgSandbox);
  vm.runInContext(extractBlock(bgCode, 'function extractDomain('), bgSandbox);

  const dashUrls = [
    'chrome-extension://id/dashboard/dashboard.html',
    'edge-extension://id/Dashboard/dashboard.html',
    'moz-extension://id/dashboard/index.html'
  ];
  for (const u of dashUrls) {
    assert.strictEqual(bgSandbox.extractDomain(u), 'dashboard', `background.js must return 'dashboard' for ${u}`);
    assert.strictEqual(SharedFormatters.extractDomain(u), 'dashboard', `SharedFormatters must return 'dashboard' for ${u}`);
  }
  assert.strictEqual(bgSandbox.extractDomain('chrome-extension://id/options.html'), 'Extension');
  assert.strictEqual(SharedFormatters.extractDomain('chrome-extension://id/options.html'), 'Extension');

  assert.strictEqual(DomainCanonicalizer.getCanonicalExtensionLabel('dashboard'), null);
  assert.strictEqual(DomainCanonicalizer.getCanonicalExtensionLabel('Dashboard'), null);
  assert.strictEqual(DomainCanonicalizer.getCanonicalExtensionLabel('extension'), 'Extension');

  const coalesced = DomainCanonicalizer.coalesceDomainMap({
    Dashboard: { totalSeconds: 120, days: { [today]: { seconds: 120 } } },
    dashboard: { totalSeconds: 120, days: { [today]: { seconds: 120 } } }
  });
  assert.deepStrictEqual(Object.keys(coalesced), ['dashboard']);
  assert.strictEqual(coalesced.Dashboard, undefined);
  assert.strictEqual(coalesced.dashboard.totalSeconds, 120);
  assert.strictEqual(coalesced.dashboard.days[today].seconds, 120);
  assert.strictEqual(coalesced.dashboard.category, 'internal');
  console.log('  ✅ Extraction, extension label removal & coalesceDomainMap verified');
}

async function battery2BackgroundStorageAndRecording(today) {
  console.log('\nBattery 2: Background Storage Hydration, Migration & Canonical Recording');
  const legacyDomains = {
    Dashboard: { totalSeconds: 80, days: { [today]: { seconds: 80 } } },
    dashboard: { totalSeconds: 120, days: { [today]: { seconds: 120 } } }
  };
  const envEmpty = createBgEnv();
  await envEmpty.sandbox.ensureStorageLoaded();
  const directMerged = envEmpty.sandbox.mergeStoredDomainsWithMemory(legacyDomains);
  assert.deepStrictEqual(Object.keys(directMerged), ['dashboard']);
  assert.strictEqual(directMerged.dashboard.totalSeconds, 120);

  const env = createBgEnv({ media_sentinel_activity_data: { domains: legacyDomains, historyDaysCount: 1 } });
  await env.sandbox.ensureStorageLoaded();
  const actAfterLoad = vm.runInContext('activityData', env.sandbox);
  assert.deepStrictEqual(Object.keys(actAfterLoad.domains), ['dashboard']);
  assert.strictEqual(actAfterLoad.domains.dashboard.totalSeconds, 120);
  assert.strictEqual(actAfterLoad.domains.Dashboard, undefined);
  assert.ok(env.setCalls.length >= 1, 'loadStorageData must persist cleaned storage via storage.local.set');
  assert.deepStrictEqual(Object.keys(env.local.data.media_sentinel_activity_data.domains), ['dashboard']);

  envEmpty.sandbox.activateTrackedDomainSession('Dashboard', true);
  envEmpty.sandbox.recordForegroundSeconds('Dashboard', 15, Date.now());
  const recData = vm.runInContext('activityData', envEmpty.sandbox);
  assert.strictEqual(recData.domains.Dashboard, undefined);
  assert.ok(recData.domains.dashboard, 'Must store under canonical dashboard key');
  assert.strictEqual(recData.domains.dashboard.category, 'internal');
  assert.strictEqual(recData.domains.dashboard.totalSeconds, 15);
  console.log('  ✅ mergeStoredDomainsWithMemory, loadStorageData migration & recording verified');
}

function assertMinimalMergeBehavior(mergeFn, label, today) {
  const res1 = mergeFn(
    [{ domain: 'dashboard', combined_seconds: 120, foreground_seconds: 120, background_media_seconds: 0 }],
    { Dashboard: { totalSeconds: 135, lastActive: 1700000000000, days: { [today]: { seconds: 135, foregroundSeconds: 135 } } } },
    today,
    true
  );
  assert.strictEqual(res1.length, 1, `${label}: hub+local must yield 1 item`);
  assert.strictEqual(res1[0].domain, 'dashboard', `${label}: canonical domain`);
  assert.strictEqual(res1[0].combined_seconds, 135, `${label}: Math.max combined_seconds === 135`);

  const res2 = mergeFn(
    [{ domain: 'dashboard', combined_seconds: 100 }, { domain: 'Dashboard', combined_seconds: 120 }],
    {
      dashboard: { totalSeconds: 90, lastActive: 1700000000000, days: { [today]: { seconds: 90 } } },
      Dashboard: { totalSeconds: 140, lastActive: 1700000000000, days: { [today]: { seconds: 140 } } }
    },
    today,
    false
  );
  assert.strictEqual(res2.length, 1, `${label}: duplicate casing in hub & local must coalesce`);
  assert.strictEqual(res2[0].domain, 'dashboard');
  assert.strictEqual(res2[0].combined_seconds, 140);

  const res3 = mergeFn(
    [],
    { Dashboard: { totalSeconds: 95, lastActive: 1700000000000, days: { [today]: { seconds: 95 } } } },
    today,
    true
  );
  assert.strictEqual(res3.length, 1, `${label}: local-only Dashboard must emit 1 item`);
  assert.strictEqual(res3[0].domain, 'dashboard', `${label}: local-only must emit lowercase dashboard`);
  assert.strictEqual(res3[0].combined_seconds, 95);
}

function battery3MinimalVmMergeDeduplication(today) {
  console.log('\nBattery 3: Hub + Local Merge Deduplication in Minimal VM');
  const dashMergeSrc = extractBlock(dashCode, 'function mergeHubListWithLocalActivity(');
  const popupMergeSrc = extractBlock(tabTrackingCode, 'function mergeHubListWithLocalActivity(');

  for (const [label, src] of [['dashboard.js', dashMergeSrc], ['tab_tracking.js', popupMergeSrc]]) {
    const strictCtx = vm.createContext({
      getFaviconUrl: () => '../icons/icon32.png',
      Math, Object, Array, Set, String
    });
    vm.runInContext(src, strictCtx);
    assertMinimalMergeBehavior(strictCtx.mergeHubListWithLocalActivity, label, today);
  }
  console.log('  ✅ Strict minimal VM mergeHubListWithLocalActivity verified for dashboard & popup');
}

function assertDigestAndOmniParity(colliding, today, dashVm) {
  const normMod = BackupHubDigestFeature.normalizeTelemetryDataset({ activityData: { domains: colliding } });
  assert.strictEqual(normMod.domainCount, 1);
  assert.strictEqual(normMod.sortedDomains[0].domain, 'dashboard');
  assert.strictEqual(normMod.sortedDomains[0].activeTime, 120);
  assert.strictEqual(normMod.totalActiveSeconds, 120);

  const normLeg = BackupHubDigestFeature.normalizeTelemetryDataset({
    tracking_history: { [today]: { totalActiveTime: 120, domains: { Dashboard: { activeTime: 120, sessions: 1 }, dashboard: { activeTime: 120, sessions: 1 } } } }
  });
  assert.strictEqual(normLeg.domainCount, 1);
  assert.strictEqual(normLeg.sortedDomains[0].domain, 'dashboard');
  assert.strictEqual(normLeg.sortedDomains[0].activeTime, 120);

  const modOmni = new OmniPalette.OmniCommandPaletteController({
    document: makeMockDoc([]),
    dashboardData: { activityData: { domains: { Dashboard: {} } } },
    dataHubAnalytics: { domain_distribution: [{ domain: 'dashboard' }] }
  });
  const modHits = modOmni.getMatchedDomains('dash');
  assert.strictEqual(modHits.length, 1);
  assert.strictEqual(modHits[0].id, 'domain-dashboard');

  const dashOmni = vm.runInContext("new OmniCommandPaletteController().getMatchedDomains('dash')", dashVm);
  assert.strictEqual(dashOmni.length, 1);
  assert.strictEqual(dashOmni[0].id, 'domain-dashboard');
}

function battery4OfflineHeatmapDigestAndOmni(today) {
  console.log('\nBattery 4: Offline Aggregation, Hourly Heatmap, Digest Export & Omni Palette');
  const colliding = {
    Dashboard: { totalSeconds: 120, foregroundSeconds: 120, days: { [today]: { seconds: 120, foregroundSeconds: 120, hourlyBuckets: { 10: { activeSeconds: 120, activeTime: 120, sessions: 1 } } } } },
    dashboard: { totalSeconds: 120, foregroundSeconds: 120, days: { [today]: { seconds: 120, foregroundSeconds: 120, hourlyBuckets: { 10: { activeSeconds: 120, activeTime: 120, sessions: 1 } } } } }
  };
  const dashVm = createDashVm(null, {
    dashboardData: { activityData: { domains: { Dashboard: colliding.Dashboard } } },
    dataHubAnalytics: { domain_distribution: [{ domain: 'dashboard', combined_seconds: 120 }] }
  });
  const dashStats = dashVm.processTimeTrackingData({ historyDaysCount: 1, domains: colliding }, 'today', today);
  assert.strictEqual(dashStats.items.length, 1);
  assert.strictEqual(dashStats.items[0].domain, 'dashboard');
  assert.strictEqual(dashStats.todaySec, 120);
  assert.strictEqual(dashStats.totalSec, 120);

  const hist = dashVm.aggregateDomainsHistoryMap(colliding);
  assert.deepStrictEqual(Object.keys(hist[today].domains), ['dashboard']);
  assert.strictEqual(hist[today].hourlyBuckets[10].activeTime, 120);

  globalThis.DomainCanonicalizer = DomainCanonicalizer;
  globalThis.isInternalDomain = SharedFormatters.isInternalDomain;
  globalThis.getFaviconUrl = () => '../icons/icon32.png';
  globalThis._PopupCtx = { dataHubConnected: false, selectedTrackingMode: 'all', selectedDomainCategory: 'all' };
  const popStats = TabTracking.processDomainStats({ todayStr: today, activityData: { historyDaysCount: 1, domains: colliding } }, 'today');
  assert.strictEqual(popStats.items.length, 1);
  assert.strictEqual(popStats.items[0].domain, 'dashboard');
  assert.strictEqual(popStats.totalSeconds, 120);

  assertDigestAndOmniParity(colliding, today, dashVm);
  console.log('  ✅ Offline aggregation, heatmap, digest & OmniPalette deduplication verified');
}

function assertDomRenderParity(text, imgs, expectedBadge, expectedName) {
  assert.ok(text.includes(expectedName), `Expected display name ${expectedName}`);
  assert.ok(text.includes(expectedBadge), `Expected badge ${expectedBadge}`);
  assert.ok(!text.includes('🧩 Dashboard'), 'Must never render 🧩 Dashboard');
  if (imgs) assert.ok(imgs.includes('../icons/icon32.png'), 'Must use ../icons/icon32.png');
}

function battery5BadgeAndFaviconParity() {
  console.log('\nBattery 5: Badge & Favicon Parity');
  const doc = makeMockDoc(['domainTableBody', 'tableDomainCountLabel', 'domainTableEmptyState', 'domainsListContainer']);
  const items = [
    { domain: 'dashboard', computedSeconds: 60, seconds: 60, sessions: 1, isInternal: true },
    { domain: 'Dashboard', computedSeconds: 60, seconds: 60, sessions: 1, isInternal: true },
    { domain: 'Extension', computedSeconds: 30, seconds: 30, sessions: 1, isInternal: true }
  ];

  items.forEach((it, idx) => {
    const row = DomainTable.buildDomainTableRow(it, { document: doc, isInternalDomain: SharedFormatters.isInternalDomain });
    const text = collectNodeText(row);
    const imgs = collectImgs(row);
    assertDomRenderParity(text, imgs, idx < 2 ? '⚙️ Internal' : '🧩 Extension', idx < 2 ? 'dashboard' : 'Extension');
  });

  const dashVm = createDashVm(doc);
  assert.strictEqual(dashVm.getFaviconUrl('dashboard'), '../icons/icon32.png');
  dashVm.renderDomainTable(items);
  const tbodyRows = doc.byId.domainTableBody.children;
  assert.strictEqual(tbodyRows.length, 3);
  assertDomRenderParity(collectNodeText(tbodyRows[0]), collectImgs(tbodyRows[0]), '⚙️ Internal', 'dashboard');
  assertDomRenderParity(collectNodeText(tbodyRows[1]), collectImgs(tbodyRows[1]), '⚙️ Internal', 'dashboard');
  assertDomRenderParity(collectNodeText(tbodyRows[2]), collectImgs(tbodyRows[2]), '🧩 Extension', 'Extension');

  const prevDoc = globalThis.document;
  globalThis.document = doc;
  globalThis._PopupCtx = { selectedDomainCategory: 'all', selectedTrackingMode: 'all' };
  TabTracking.renderDomainList(items, 150);
  globalThis.document = prevDoc;
  const popCards = doc.byId.domainsListContainer.children;
  assert.strictEqual(popCards.length, 3);
  assertDomRenderParity(collectNodeText(popCards[0]), null, '⚙️ Int', 'dashboard');
  assertDomRenderParity(collectNodeText(popCards[1]), null, '⚙️ Int', 'dashboard');
  assertDomRenderParity(collectNodeText(popCards[2]), null, '🧩 Ext', 'Extension');

  const cellDash = BackupHubDigestFeature.renderDomainRows([{ domain: 'dashboard', activeTime: 60, isInternal: true }], 60);
  const cellLegacy = BackupHubDigestFeature.renderDomainRows([{ domain: 'Dashboard', activeTime: 60, isInternal: true }], 60);
  const cellExt = BackupHubDigestFeature.renderDomainRows([{ domain: 'Extension', activeTime: 30, isInternal: true }], 30);
  assertDomRenderParity(cellDash, null, '⚙️ Internal', 'dashboard');
  assert.ok(cellDash.includes('../icons/icon32.png'));
  assertDomRenderParity(cellLegacy, null, '⚙️ Internal', 'dashboard');
  assert.ok(!cellLegacy.includes('>Dashboard<'));
  assertDomRenderParity(cellExt, null, '🧩 Extension', 'Extension');
  console.log('  ✅ Badge & favicon parity verified across DomainTable, dashboard, popup & digest');
}

function makeReconcileCtx(sessDom, activeDomain, anchorStart, onAnchor) {
  const t0 = 1732400000000;
  const sessStorage = makeStorage({
    sentinel_active_session: { domain: sessDom, lastCommittedTime: t0, lastHeartbeat: t0, startTime: t0 - 5000, isBrowserFocused: true, isUserActive: true }
  });
  return {
    t0,
    ctx: {
      browserAPI: { storage: { session: sessStorage, local: makeStorage() } },
      activityData: { domains: {} }, activeDomain, isBrowserFocused: true, isUserActive: true,
      getIntervalStartTime: () => anchorStart, setIntervalStartTime: onAnchor || (() => {}),
      getTodayDateString: () => '2026-12-07', getFaviconUrl: () => '../icons/icon32.png'
    }
  };
}

function assertRule28AndBomCompliance() {
  const checkMeta = (rel, maxLines, maxBytes) => {
    const buf = fs.readFileSync(path.join(rootDir, rel));
    assert.strictEqual(buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF, true, `${rel} must have UTF-8 BOM`);
    assert.strictEqual(buf[3] === 0xEF && buf[4] === 0xBB && buf[5] === 0xBF, false, `${rel} must not have double BOM`);
    const lines = buf.toString('utf8').split(/\r?\n/).length;
    if (maxLines) assert.ok(lines < maxLines, `${rel} lines=${lines} must be < ${maxLines}`);
    if (maxBytes) assert.ok(buf.length < maxBytes, `${rel} bytes=${buf.length} must be < ${maxBytes}`);
  };
  checkMeta('src/background/telemetry/timestamp_reconciliation.js', 500, 24576);
  checkMeta('src/popup/tabs/tab_tracking.js', 500, null);
  checkMeta('src/shared/domain_canonicalizer.js', 500, null);
  [
    'background.js', 'dashboard/dashboard.js', 'src/shared/formatters.js',
    'src/shared/domain_canonicalizer.js', 'src/popup/tabs/tab_tracking.js',
    'src/dashboard/features/backup_hub_digest_feature.js', 'src/dashboard/palette/omni_palette.js',
    'src/dashboard/components/domain_table.js', 'src/background/telemetry/timestamp_reconciliation.js',
    'src/background/telemetry/foreground_tracking_guard.js', 'tests/test_dashboard_double_time_counting.js'
  ].forEach((f) => checkMeta(f, null, null));
  assert.strictEqual(/\.innerHTML\s*=/.test(readUtf8('src/dashboard/components/domain_table.js')), false, 'domain_table.js must have zero .innerHTML =');
}

async function battery6ReconcileAnchorAndCompliance() {
  console.log('\nBattery 6: Monotonic Anchor + Rule 28 + UTF-8 BOM + Zero innerHTML');
  for (const sessDom of ['dashboard', 'Dashboard']) {
    const { t0, ctx } = makeReconcileCtx(sessDom, 'dashboard', 1732400010000);
    const resAnchored = await TimestampReconciliation.reconcileSessionDelta(ctx, t0 + 10000);
    assert.strictEqual(resAnchored.creditedSeconds, 0, `Anchored ${sessDom} must credit 0s`);
  }
  let anchorUpdated = 0;
  const cold = makeReconcileCtx('dashboard', null, 0, (v) => { anchorUpdated = v; });
  const resCold = await TimestampReconciliation.reconcileSessionDelta(cold.ctx, cold.t0 + 10000);
  assert.strictEqual(resCold.creditedSeconds, 10, 'Cold-start must recover 10 pre-wake seconds');
  assert.strictEqual(anchorUpdated, cold.t0 + 10000);
  assertRule28AndBomCompliance();
  console.log('  ✅ Monotonic anchor, cold-start recovery, Rule 28, BOM & zero innerHTML verified');
}

async function main() {
  console.log('🧪 Starting Dashboard Double Time Counting 6-Battery Regression Suite...\n');
  const today = SharedFormatters.getTodayDateString();
  battery1ExtractionAndCanonicalizer(today);
  await battery2BackgroundStorageAndRecording(today);
  battery3MinimalVmMergeDeduplication(today);
  battery4OfflineHeatmapDigestAndOmni(today);
  battery5BadgeAndFaviconParity();
  await battery6ReconcileAnchorAndCompliance();
  console.log('\n🎉 ALL 6 BATTERIES PASSED CLEANLY!');
}

main().catch((err) => {
  console.error('\n❌ TEST SUITE FAILED:', err);
  process.exit(1);
});
