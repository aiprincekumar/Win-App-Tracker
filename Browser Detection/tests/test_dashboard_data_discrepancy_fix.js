/**
 * Regression Suite: Chrome Browser Dashboard Data Discrepancy Fix (5 Batteries)
 * Covers RC-1 (Filter normalization & error guards), RC-2 (Cold SW wakeup & query races),
 * RC-3 (Cross-browser isolation & range-mode parity), RC-4 (Dynamic browser offline check & ../icons/icon32.png),
 * and RC-5 (Rule 28 modularity & BOM/EOL compliance).
 * Author: Atul Verma (aiprincekumar / aiprincekumar010100@gmail.com)
 */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { rootDir, readUtf8, makeNode, createDashEnv, createBgEnv } = require('./helpers/discrepancy_test_env.js');

const BrowserFilter = require('../src/dashboard/filters/browser_filter.js');
const HubActivityReconciler = require('../src/shared/hub_activity_reconciler.js');
const PopupState = require('../src/popup/state/popup_state.js');
const TabTracking = require('../src/popup/tabs/tab_tracking.js');
const StatsPills = require('../src/popup/components/stats_pills.js');
const DomainCanonicalizer = require('../src/shared/domain_canonicalizer.js');
const SharedFormatters = require('../src/shared/formatters.js');

async function verifyDashCorruptedHydrationAndSync() {
  let dashFetchCount = 0;
  const env = createDashEnv({
    storageData: {
      selected_browser_filter: ' EDGE ', selected_tracking_mode: 'combined',
      selected_domain_category: 'INTERNAL', starred_domains: 'corrupt', media_sentinel_settings: 'corrupt'
    },
    onRuntimeMessage: (msg, cb) => {
      if (msg.type === 'GET_DASHBOARD_DATA') {
        dashFetchCount++;
        cb({ todayStr: '2026-12-09', dataHubConnected: false, detectedBrowser: 'chrome', activityData: { domains: {} } });
      } else cb(null);
    }
  });
  env.listeners.domContentLoaded.forEach((fn) => fn());
  await new Promise((r) => setTimeout(r, 20));
  assert.strictEqual(env.byId.browserFilterSelect.value, 'edge');
  assert.strictEqual(env.byId.trackingModeSelect.value, 'all');
  assert.strictEqual(env.byId.domainCategorySelect.value, 'internal');
  assert.ok(dashFetchCount >= 1, 'Corrupted storage fields must not abort refreshDashboard');

  env.listeners.storageChanged.forEach((fn) => fn({
    selected_browser_filter: { newValue: ' BRAVE ' }, selected_tracking_mode: { newValue: 'combined' }, selected_domain_category: { newValue: 'web' }
  }, 'local'));
  await new Promise((r) => setTimeout(r, 20));
  assert.strictEqual(env.exports.getSelectedBrowser(), 'brave');
  assert.strictEqual(env.exports.getSelectedTrackingMode(), 'all');
  assert.strictEqual(env.exports.getSelectedDomainCategory(), 'web');

  assert.doesNotThrow(() => {
    env.exports.setDataHubConnected(true);
    env.exports.setDataHubAnalytics({ domain_distribution: [{ get domain() { throw new Error('corrupt hub'); } }] });
    env.exports.renderTimeTrackingTab({ todayStr: '2026-12-09' });
  });
}

async function battery1NormalizationAndHydration() {
  console.log('Battery 1: Filter Normalization, Legacy Mode Mapping & Hydration Guards');
  assert.strictEqual(HubActivityReconciler.normalizeTrackingMode('combined'), 'all');
  assert.strictEqual(HubActivityReconciler.normalizeTrackingMode(' COMBINED '), 'all');
  assert.strictEqual(HubActivityReconciler.normalizeTrackingMode('foreground'), 'foreground');
  assert.strictEqual(HubActivityReconciler.normalizeTrackingMode('bad_mode'), 'all');
  assert.strictEqual(BrowserFilter.normalizeBrowserType(' Microsoft Edge '), 'edge');
  assert.strictEqual(BrowserFilter.normalizeBrowserType('???', 'all'), 'all');

  assert.strictEqual(PopupState.state.selectedTrackingMode, 'all');
  assert.strictEqual(PopupState.ctx.selectedTrackingMode, 'all');
  PopupState.hydrateFromStorage({ selected_browser_filter: ' EDGE ', selected_tracking_mode: 'combined', selected_domain_category: 'WEB', detectedBrowser: 'Edge' });
  assert.strictEqual(PopupState.state.selectedBrowser, 'edge');
  assert.strictEqual(PopupState.ctx.selectedBrowser, 'edge');
  assert.strictEqual(PopupState.state.selectedTrackingMode, 'all');
  assert.strictEqual(PopupState.ctx.selectedTrackingMode, 'all');
  assert.strictEqual(PopupState.ctx.selectedDomainCategory, 'web');
  assert.strictEqual(PopupState.ctx.detectedBrowser, 'edge');
  PopupState.update({ selectedBrowser: 'all', selectedTrackingMode: 'all', selectedCategory: 'all', detectedBrowser: 'chrome' });

  await verifyDashCorruptedHydrationAndSync();
  console.log('  ✅ Filter normalization, PopupState sync, corrupted hydration guard & live sync verified');
}

function createRaceBgEnv(state) {
  return createBgEnv({
    storageDelayMs: 15,
    userAgent: 'Mozilla/5.0 Chrome/130.0.0.0 Edg/130.0.0.0',
    fetchFn: async () => {
      state.probeHits++;
      if (!state.portIsLive) throw new TypeError('offline');
      return { ok: true, status: 200 };
    },
    onWsConstruct: (ws) => {
      if (ws.url.includes('65433') && state.portIsLive) setTimeout(() => ws.triggerOpen(), state.wsOpenDelay);
    },
    onWsSend: (ws, payload) => {
      if (payload.type !== 'QUERY_ANALYTICS') return;
      const analyticsPayload = {
        type: 'ANALYTICS_RESPONSE',
        requestId: payload.requestId,
        data: { today_seconds: 90, filter_browser: payload.browser, domain_distribution: [{ domain: 'github.com', combined_seconds: 90 }] }
      };
      setTimeout(() => ws.onmessage({ data: JSON.stringify(analyticsPayload) }), 10);
    }
  });
}

async function verifyColdSwWakeup(bg, state) {
  vm.runInContext('dataHubFailureCount = 3; dataHubReconnectPaused = true; dataHubConnected = false; lastDataHubAttemptTime = 0;', bg.sandbox);
  state.portIsLive = true;
  const probesBefore = state.probeHits;
  const wakeDash = await bg.dispatchMsg({ type: 'GET_DASHBOARD_DATA', forceRefresh: false });
  assert.strictEqual(wakeDash.detectedBrowser, 'edge', 'Cold SW wakeup must await initClientIdAndBrowser() -> edge');
  assert.ok(wakeDash.clientId && wakeDash.clientId.startsWith('client_edge_'), 'clientId must reflect Edge');
  assert.ok(state.probeHits > probesBefore, 'GET_DASHBOARD_DATA must await probePortLive before respondWithFreshData');
  assert.strictEqual(wakeDash.dataHubConnected, true, 'GET_DASHBOARD_DATA must recover from dataHubReconnectPaused');
}

async function verifyConnectingQueryWait(bg, state) {
  state.wsOpenDelay = 40;
  vm.runInContext('if (dataHubWs) { dataHubWs.onclose = null; dataHubWs.close(); } dataHubWs = null; dataHubConnected = false;', bg.sandbox);
  const connPromise = bg.sandbox.connectDataHub(true);
  await new Promise((r) => setTimeout(r, 10));
  const qRes = await bg.dispatchMsg({ type: 'QUERY_DATA_HUB', query: 'ANALYTICS', browser: ' EDGE ', tracking_mode: 'combined', date: '2026-12-09' });
  await connPromise;
  assert.strictEqual(qRes.success, true, 'QUERY_DATA_HUB must wait during CONNECTING and succeed');
  assert.strictEqual(qRes.filter_browser, 'edge');
  const activeWs = bg.MockWebSocket.instances[bg.MockWebSocket.instances.length - 1];
  assert.strictEqual(activeWs.sent.find((m) => m.type === 'QUERY_ANALYTICS').tracking_mode, 'all');
}

async function verifyRefreshRaceAndTimeout() {
  let replyMode = 'race';
  let slowCb = null;
  const dashEnv = createDashEnv({
    onRuntimeMessage: (msg, cb) => {
      if (msg.type === 'GET_DASHBOARD_DATA') {
        cb({ todayStr: '2026-12-09', dataHubConnected: true, detectedBrowser: 'chrome', activityData: { domains: {} }, mediaHistory: [] });
      } else if (msg.type === 'QUERY_DATA_HUB' && replyMode === 'race') {
        if (msg.browser === 'chrome') slowCb = cb;
        else if (msg.browser === 'edge') cb({ success: true, data: { today_seconds: 300, domain_distribution: [{ domain: 'learn.microsoft.com', combined_seconds: 300 }] } });
      }
    }
  });
  dashEnv.exports.setSelectedBrowser('chrome');
  const pChrome = dashEnv.exports.refreshDashboard(false);
  await new Promise((r) => setTimeout(r, 15));
  dashEnv.exports.setSelectedBrowser('edge');
  await dashEnv.exports.refreshDashboard(false);
  slowCb({ success: true, data: { today_seconds: 999, domain_distribution: [{ domain: 'youtube.com', combined_seconds: 999 }] } });
  await pChrome;
  assert.strictEqual(dashEnv.exports.getDataHubAnalytics().domain_distribution[0].domain, 'learn.microsoft.com', 'Stale Chrome reply must not overwrite newer Edge analytics');

  replyMode = 'timeout';
  await dashEnv.exports.refreshDashboard(false);
  assert.ok(dashEnv.exports.getDataHubAnalytics() !== null, 'Single transient 1500ms timeout must not wipe valid Edge analytics');
}

async function battery2ColdSwWakeupAndRaceGuards() {
  console.log('\nBattery 2: Cold SW Wakeup, Reconnect-Pause Recovery & Query Race Guards');
  const state = { portIsLive: false, probeHits: 0, wsOpenDelay: 15 };
  const bg = createRaceBgEnv(state);
  await verifyColdSwWakeup(bg, state);
  await verifyConnectingQueryWait(bg, state);
  await verifyRefreshRaceAndTimeout();
  console.log('  ✅ Cold SW wakeup, CONNECTING wait, sequence-ID guard & timeout preservation verified');
}

function buildIsolationFixtures(today, yesterday) {
  const days = {
    [today]: { seconds: 200, foregroundSeconds: 150, backgroundMediaSeconds: 50, sessions: 2, hourlyBuckets: { 10: { activeSeconds: 150, mediaSeconds: 50 } } },
    [yesterday]: { seconds: 300, foregroundSeconds: 250, backgroundMediaSeconds: 50, sessions: 2 }
  };
  const ytDomain = { totalSeconds: 500, foregroundSeconds: 400, backgroundMediaSeconds: 100, sessionCount: 4, favicon: 'icons/icon32.png', days };
  const chromeLocal = {
    todayStr: today,
    detectedBrowser: 'chrome',
    activityData: { historyDaysCount: 2, domains: { 'youtube.com': ytDomain } },
    mediaHistory: [{ id: 'chrome_m1', title: 'Chrome Local Video', domain: 'youtube.com', watchDuration: 120, timestamp: 1733700000000 }]
  };
  const edgeDist = [{ domain: 'github.com', foreground_seconds: 420, background_media_seconds: 0, combined_seconds: 420, session_count: 3, favicon_url: 'icons/icon32.png' }];
  const edgeHub = { today_seconds: 420, daily_average_seconds: 420, total_tracked_days: 1, domain_distribution: edgeDist, all_time_domain_distribution: edgeDist };
  return { chromeLocal, edgeHub };
}

function verifyPopupCrossBrowserParity(chromeLocal, edgeHub) {
  globalThis.HubActivityReconciler = HubActivityReconciler;
  globalThis.BrowserFilter = BrowserFilter;
  globalThis.DomainCanonicalizer = DomainCanonicalizer;
  globalThis.isInternalDomain = SharedFormatters.isInternalDomain;
  globalThis.getFaviconUrl = () => '../icons/icon32.png';

  globalThis._PopupCtx = { selectedBrowser: 'edge', detectedBrowser: 'chrome', selectedTrackingMode: 'all', selectedDomainCategory: 'all', dataHubConnected: true, dataHubAnalytics: edgeHub };
  const popEdgeOnline = TabTracking.processDomainStats(chromeLocal, 'today');
  assert.deepStrictEqual(popEdgeOnline.items.map((i) => i.domain), ['github.com']);
  assert.strictEqual(popEdgeOnline.totalSeconds, 420);

  globalThis._PopupCtx = { selectedBrowser: 'edge', detectedBrowser: 'chrome', selectedTrackingMode: 'all', selectedDomainCategory: 'all', dataHubConnected: false, dataHubAnalytics: null };
  assert.strictEqual(TabTracking.processDomainStats(chromeLocal, 'today').items.length, 0);

  const pillSess = makeNode('span', 'pillSessionsCount');
  const prevDoc = globalThis.document;
  const prevProc = globalThis.processDomainStats;
  globalThis.processDomainStats = TabTracking.processDomainStats;
  globalThis.document = { getElementById: (id) => (id === 'pillSessionsCount' ? pillSess : null) };
  StatsPills.renderStatsPills(chromeLocal);
  globalThis.document = prevDoc;
  globalThis.processDomainStats = prevProc;
  assert.strictEqual(pillSess.textContent, '0', 'Offline Edge StatsPills must show 0 sessions');
}

function verifyDashboardRangeAndHeatmap(chromeLocal, edgeHub) {
  const dash = createDashEnv();
  dash.exports.setDetectedBrowserType('chrome');
  dash.exports.setSelectedBrowser('edge');
  dash.exports.setDataHubConnected(true);
  dash.exports.setDataHubAnalytics(edgeHub);
  dash.exports.setTemporalSubtab('7d');
  dash.exports.renderTimeTrackingTab(chromeLocal);
  assert.deepStrictEqual(dash.exports.getActiveTrackingStats().items.map((i) => i.domain), ['github.com'], 'Range mode 7d on Edge must not read Chrome activityData');

  dash.exports.setSelectedBrowser('all');
  dash.exports.setDataHubAnalytics({ today_seconds: 620, total_tracked_days: 1, domain_distribution: edgeHub.domain_distribution, all_time_domain_distribution: edgeHub.all_time_domain_distribution });
  dash.exports.renderTimeTrackingTab(chromeLocal);
  const all7d = dash.exports.getActiveTrackingStats().items.map((i) => i.domain);
  assert.ok(all7d.includes('github.com') && all7d.includes('youtube.com'), 'All Browsers 7d must keep Hub Edge data alongside Chrome');

  dash.exports.setSelectedBrowser('edge');
  const flatActive = dash.exports.updateChronoHeatmap(chromeLocal).flat().reduce((a, c) => a + (c.activeSeconds || 0), 0);
  assert.strictEqual(flatActive, 0, 'Edge heatmap must not seed from Chrome activityData');

  dash.exports.setDataHubConnected(false);
  dash.exports.setDataHubAnalytics(null);
  dash.exports.renderTimeTrackingTab(chromeLocal);
  assert.strictEqual(dash.exports.getActiveTrackingStats().items.length, 0);
}

async function verifyMediaHistoryIsolation(today, chromeLocal) {
  const mediaEnv = createDashEnv({
    onRuntimeMessage: (msg, cb) => {
      if (msg.type === 'GET_DASHBOARD_DATA') {
        cb({ todayStr: today, dataHubConnected: true, detectedBrowser: 'chrome', activityData: { domains: {} }, mediaHistory: chromeLocal.mediaHistory });
      } else if (msg.type === 'QUERY_DATA_HUB') {
        const sessions = msg.browser === 'chrome'
          ? [{ session_id: 's1', title: 'YT', domain: 'youtube.com', watch_duration_seconds: 60, browser_type: 'chrome' }]
          : [];
        cb({ success: true, data: { today_seconds: 0, domain_distribution: [], recent_media_sessions: sessions } });
      }
    }
  });
  mediaEnv.exports.setSelectedBrowser('chrome');
  await mediaEnv.exports.refreshDashboard(false);
  assert.strictEqual(mediaEnv.exports.getMediaHistoryData().length, 2, 'Chrome view must unify local Chrome + Hub Chrome media sessions');
  mediaEnv.exports.setSelectedBrowser('edge');
  await mediaEnv.exports.refreshDashboard(false);
  assert.strictEqual(mediaEnv.exports.getMediaHistoryData().length, 0, 'Empty remote Hub media sessions must clear stale Chrome mediaHistoryData');
}

async function battery3CrossBrowserIsolationAndRangeParity() {
  console.log('\nBattery 3: Cross-Browser Isolation, Range-Mode & Heatmap/Media Parity');
  const today = '2026-12-09';
  const yesterday = '2026-12-08';
  const { chromeLocal, edgeHub } = buildIsolationFixtures(today, yesterday);
  verifyPopupCrossBrowserParity(chromeLocal, edgeHub);
  verifyDashboardRangeAndHeatmap(chromeLocal, edgeHub);
  await verifyMediaHistoryIsolation(today, chromeLocal);
  console.log('  ✅ Cross-browser isolation in tracking, range-mode, heatmap, pills & mediaHistory verified');
}

function battery4DynamicOfflineCheckAndIcons() {
  console.log('\nBattery 4: Dynamic detectedBrowser Offline Check & ../icons/icon32.png');
  const opts = [{ value: 'all', text: 'All Browsers' }, { value: 'chrome', text: 'Chrome' }, { value: 'edge', text: 'Edge' }, { value: 'brave', text: 'Brave' }];
  BrowserFilter.annotateBrowserOptionsForOffline({ options: opts }, false, 'edge');
  assert.strictEqual(opts[0].text, 'All Browsers');
  assert.strictEqual(opts[1].text, 'Chrome [Hub Offline]', 'Chrome must show Hub Offline when detectedBrowser is edge');
  assert.strictEqual(opts[2].text, 'Edge', 'Local Edge must NOT show Hub Offline when detectedBrowser is edge');
  assert.strictEqual(opts[3].text, 'Brave [Hub Offline]');

  assert.strictEqual(HubActivityReconciler.normalizeUiFaviconUrl('icons/icon32.png'), '../icons/icon32.png');
  const dash = createDashEnv();
  const proc = dash.exports.processTimeTrackingData({ historyDaysCount: 1, domains: { dashboard: { totalSeconds: 60, favicon: 'icons/icon32.png', days: { '2026-12-09': { seconds: 60 } } } } }, 'today', '2026-12-09');
  assert.strictEqual(proc.items[0].favicon, '../icons/icon32.png');
  assert.strictEqual(SharedFormatters.getFaviconUrl('dashboard'), 'icons/icon32.png');
  console.log('  ✅ Dynamic detectedBrowser offline check & ../icons/icon32.png path normalization verified');
}

function assertBomAndLineLimits(rel, maxLines, expectedEol, maxBytes = null) {
  const buf = fs.readFileSync(path.join(rootDir, rel));
  assert.strictEqual(buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF, true, `${rel} must have UTF-8 BOM`);
  assert.strictEqual(buf[3] === 0xEF && buf[4] === 0xBB && buf[5] === 0xBF, false, `${rel} must not have double BOM`);
  if (maxBytes) assert.ok(buf.length < maxBytes, `${rel} bytes=${buf.length} must be < ${maxBytes}`);
  const text = buf.toString('utf8');
  const lines = text.split(/\r?\n/).length;
  if (maxLines) assert.ok(lines < maxLines, `${rel} lines=${lines} must be < ${maxLines}`);
  if (expectedEol === 'LF') assert.strictEqual(/\r\n/.test(text), false, `${rel} must use LF`);
  if (expectedEol === 'CRLF') assert.strictEqual(/(?<!\r)\n/.test(text), false, `${rel} must use CRLF`);
}

function battery5Rule28AndBomCompliance() {
  console.log('\nBattery 5: Rule 28 Modularity, Script Wiring & UTF-8 BOM/EOL Compliance');
  assertBomAndLineLimits('src/shared/hub_activity_reconciler.js', 250, 'LF');
  assertBomAndLineLimits('src/dashboard/filters/browser_filter.js', 250, 'LF');
  assertBomAndLineLimits('src/popup/state/popup_state.js', 320, 'LF');
  assertBomAndLineLimits('src/popup/tabs/tab_tracking.js', 500, 'LF');
  if (fs.existsSync(path.join(rootDir, 'src/popup/services/popup_sync_service.js'))) {
    assertBomAndLineLimits('src/popup/services/popup_sync_service.js', 250, 'LF', 24576);
  }
  assertBomAndLineLimits('dashboard/dashboard.js', null, 'CRLF');
  assertBomAndLineLimits('background.js', null, 'CRLF');
  assertBomAndLineLimits('tests/helpers/discrepancy_test_env.js', 250, 'LF', 24576);
  assertBomAndLineLimits('tests/helpers/popup_source_loader.js', 100, 'LF', 24576);
  assertBomAndLineLimits('tests/test_dashboard_data_discrepancy_fix.js', 400, 'LF', 24576);
  assertBomAndLineLimits('tests/e2e_5min_continuous_parity.js', 500, 'LF', 24576);
  assertBomAndLineLimits('tests/e2e_stopwatch_parity.js', 500, 'LF', 24576);
  assertBomAndLineLimits('tests/e2e_deep_realworld_parity.js', 500, 'LF', 24576);

  const dashHtml = readUtf8('dashboard/dashboard.html');
  const popupHtml = readUtf8('popup/popup.html');
  assert.ok(dashHtml.includes('src="../src/shared/hub_activity_reconciler.js"') && dashHtml.includes('src="../src/dashboard/filters/browser_filter.js"'));
  assert.ok(popupHtml.includes('src="../src/shared/hub_activity_reconciler.js"') && popupHtml.includes('src="../src/dashboard/filters/browser_filter.js"'));
  console.log('  ✅ Rule 28 line caps, HTML script tags, UTF-8 BOM & EOL parity verified');
}

async function main() {
  console.log('🧪 Starting Dashboard Data Discrepancy Fix Regression Suite (5 Batteries)...\n');
  await battery1NormalizationAndHydration();
  await battery2ColdSwWakeupAndRaceGuards();
  await battery3CrossBrowserIsolationAndRangeParity();
  battery4DynamicOfflineCheckAndIcons();
  battery5Rule28AndBomCompliance();
  console.log('\n🎉 ALL 5 DISCREPANCY REGRESSION BATTERIES PASSED CLEANLY!');
}

main().catch((err) => { console.error('\n❌ TEST SUITE FAILED:', err); process.exit(1); });
