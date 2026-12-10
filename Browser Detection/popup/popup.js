/**
 * Web Activity & Media Sentinel - Popup Bootstrap & Orchestrator
 * Coordinates modular src/popup/ subsystems (state, services, components, features, tabs).
 *
 * Author: Atul Verma (aiprincekumar / aiprincekumar010100@gmail.com)
 */

const browserAPI = (typeof browser !== 'undefined' && browser.runtime) ? browser : (typeof chrome !== 'undefined' ? chrome : null);

function _safeRequire(relPath1, relPath2) {
  if (typeof require !== 'function') return null;
  try {
    return require(relPath1);
  } catch (_) {
    try {
      return require(relPath2);
    } catch (_) {
      return null;
    }
  }
}

const _BrowserFilter = (typeof BrowserFilter !== 'undefined') ? BrowserFilter : _safeRequire('../src/dashboard/filters/browser_filter.js', './src/dashboard/filters/browser_filter.js');
const _HubActivityReconciler = (typeof HubActivityReconciler !== 'undefined') ? HubActivityReconciler : _safeRequire('../src/shared/hub_activity_reconciler.js', './src/shared/hub_activity_reconciler.js');
const _PopupState = (typeof PopupState !== 'undefined') ? PopupState : _safeRequire('../src/popup/state/popup_state.js', './src/popup/state/popup_state.js');
const _IPCService = (typeof IPCService !== 'undefined') ? IPCService : _safeRequire('../src/popup/services/ipc_service.js', './src/popup/services/ipc_service.js');
const _I18nDict = (typeof I18N_POPUP !== 'undefined') ? { I18N_POPUP, t } : _safeRequire('../src/popup/services/i18n_dictionary.js', './src/popup/services/i18n_dictionary.js');
const _I18nService = (typeof applyPopupLanguage !== 'undefined') ? { applyPopupLanguage } : _safeRequire('../src/popup/services/i18n_service.js', './src/popup/services/i18n_service.js');
const _DataHubService = (typeof DataHubService !== 'undefined') ? DataHubService : _safeRequire('../src/popup/services/data_hub_service.js', './src/popup/services/data_hub_service.js');
const _HeaderBadges = (typeof HeaderBadges !== 'undefined') ? HeaderBadges : _safeRequire('../src/popup/components/header_badges.js', './src/popup/components/header_badges.js');
const _StatsPills = (typeof StatsPills !== 'undefined') ? StatsPills : _safeRequire('../src/popup/components/stats_pills.js', './src/popup/components/stats_pills.js');
const _Tier1Nav = (typeof Tier1NavigationFeature !== 'undefined') ? Tier1NavigationFeature : _safeRequire('../src/popup/features/tier1_navigation_feature.js', './src/popup/features/tier1_navigation_feature.js');
const _FocusModeToggle = (typeof FocusModeToggle !== 'undefined') ? FocusModeToggle : _safeRequire('../src/popup/features/focus_mode_toggle.js', './src/popup/features/focus_mode_toggle.js');
const _PopupFeatureManager = (typeof PopupFeatureManager !== 'undefined') ? PopupFeatureManager : _safeRequire('../src/popup/features/popup_feature_manager.js', './src/popup/features/popup_feature_manager.js');
const _FeatureRegistry = (typeof FeatureRegistry !== 'undefined') ? FeatureRegistry : _safeRequire('../src/core/feature_registry.js', './src/core/feature_registry.js');
const _NavCtrl = (typeof NavigationController !== 'undefined') ? NavigationController : _safeRequire('../src/popup/features/navigation_controller.js', './src/popup/features/navigation_controller.js');
const _UiTheme = (typeof UiModeAndTheme !== 'undefined') ? UiModeAndTheme : _safeRequire('../src/popup/features/ui_mode_and_theme.js', './src/popup/features/ui_mode_and_theme.js');
const _TabTracking = (typeof TabTracking !== 'undefined') ? TabTracking : _safeRequire('../src/popup/tabs/tab_tracking.js', './src/popup/tabs/tab_tracking.js');
const _TabMedia = (typeof TabMedia !== 'undefined') ? TabMedia : _safeRequire('../src/popup/tabs/tab_media.js', './src/popup/tabs/tab_media.js');
const _TabMediaCtrl = (typeof TabMediaControls !== 'undefined') ? TabMediaControls : _safeRequire('../src/popup/tabs/tab_media_controls.js', './src/popup/tabs/tab_media_controls.js');
const _TabAudio = (typeof TabAudio !== 'undefined') ? TabAudio : _safeRequire('../src/popup/tabs/tab_audio.js', './src/popup/tabs/tab_audio.js');
const _TabAutomations = (typeof TabAutomations !== 'undefined') ? TabAutomations : _safeRequire('../src/popup/tabs/tab_automations.js', './src/popup/tabs/tab_automations.js');
const _TabStudio = (typeof TabStudio !== 'undefined') ? TabStudio : _safeRequire('../src/popup/tabs/tab_studio.js', './src/popup/tabs/tab_studio.js');
const _TabWellness = (typeof TabWellness !== 'undefined') ? TabWellness : _safeRequire('../src/popup/tabs/tab_wellness.js', './src/popup/tabs/tab_wellness.js');
const _TabFocus = (typeof TabFocus !== 'undefined') ? TabFocus : _safeRequire('../src/popup/tabs/tab_focus.js', './src/popup/tabs/tab_focus.js');
const _TabSettings = (typeof TabSettings !== 'undefined') ? TabSettings : _safeRequire('../src/popup/tabs/tab_settings.js', './src/popup/tabs/tab_settings.js');
const _TabQuick = (typeof TabQuick !== 'undefined') ? TabQuick : _safeRequire('../src/popup/tabs/tab_quick.js', './src/popup/tabs/tab_quick.js');
const _PopupSync = (typeof PopupSyncService !== 'undefined') ? PopupSyncService : _safeRequire('../src/popup/services/popup_sync_service.js', './src/popup/services/popup_sync_service.js');

const _ctx = (typeof globalThis !== 'undefined' && globalThis._PopupCtx)
  ? globalThis._PopupCtx
  : ((_PopupState && _PopupState.ctx) || {});

let _lastDashboardFingerprint = '';

function buildDashboardFingerprint(data, hubConnected, hubAnalytics) {
  try {
    return JSON.stringify({
      t: _ctx.currentTemporalTab,
      b: _ctx.selectedBrowser,
      m: _ctx.selectedTrackingMode,
      c: _ctx.selectedDomainCategory,
      hub: Boolean(hubConnected),
      hubData: hubAnalytics || null,
      paused: Boolean(data && data.isTrackingPaused),
      ws: Boolean(data && data.wsConnected),
      today: (data && data.todayStr) || '',
      media: (data && data.globalMediaState) || null,
      domains: (data && data.domains) || null,
      dailyTotals: (data && data.dailyTotals) || null,
      stats: (data && data.stats) || null
    });
  } catch (err) {
    console.warn('[MediaSentinel]', 'buildDashboardFingerprint', err);
    return '';
  }
}

async function refreshDashboard(forceRefresh = false) {
  const fetchFn = globalThis.fetchDashboardData || (_IPCService && _IPCService.fetchDashboardData);
  const freshData = typeof fetchFn === 'function' ? await fetchFn(forceRefresh) : null;
  if (freshData) {
    _ctx.dashboardData = freshData;
    if (freshData.detectedBrowser) {
      const det = _HubActivityReconciler ? _HubActivityReconciler.normalizeBrowserName(freshData.detectedBrowser, 'chrome') : String(freshData.detectedBrowser).trim().toLowerCase();
      _ctx.detectedBrowser = det;
      if (_PopupState && typeof _PopupState.set === 'function') _PopupState.set('detectedBrowser', det);
    }
  }
  if (!_ctx.dashboardData) return;
  _ctx.dataHubConnected = Boolean(_ctx.dashboardData.dataHubConnected);

  if (_PopupSync && typeof _PopupSync.queryPopupDataHubAnalytics === 'function') {
    await _PopupSync.queryPopupDataHubAnalytics(_ctx, browserAPI);
  }
  const nextFingerprint = buildDashboardFingerprint(_ctx.dashboardData, _ctx.dataHubConnected, _ctx.dataHubAnalytics);
  if (!forceRefresh && nextFingerprint && nextFingerprint === _lastDashboardFingerprint) return;
  _lastDashboardFingerprint = nextFingerprint;

  if (_PopupSync && typeof _PopupSync.applyPopupRefreshUi === 'function') _PopupSync.applyPopupRefreshUi(_ctx);
}

globalThis.refreshDashboard = refreshDashboard;

function setupEventListeners() {
  if (_ctx.popupListenersAttached) return;
  _ctx.popupListenersAttached = true;

  if (_NavCtrl && typeof _NavCtrl.bindNavigationListeners === 'function') _NavCtrl.bindNavigationListeners();
  if (_UiTheme && typeof _UiTheme.bindThemeAndUiModeListeners === 'function') _UiTheme.bindThemeAndUiModeListeners();
  if (_TabSettings && typeof _TabSettings.bindSettingsListeners === 'function') _TabSettings.bindSettingsListeners();
  if (_TabAutomations && typeof _TabAutomations.bindAutomationListeners === 'function') _TabAutomations.bindAutomationListeners();
  if (_TabAudio && typeof _TabAudio.bindAudioTabListeners === 'function') _TabAudio.bindAudioTabListeners();
  if (_TabStudio && typeof _TabStudio.bindStudioListeners === 'function') _TabStudio.bindStudioListeners();
  if (_TabFocus && typeof _TabFocus.bindFocusListeners === 'function') _TabFocus.bindFocusListeners();
  if (_TabTracking && typeof _TabTracking.bindTrackingTabListeners === 'function') _TabTracking.bindTrackingTabListeners();
  if (_TabWellness && typeof _TabWellness.bindWellnessListeners === 'function') _TabWellness.bindWellnessListeners();
  if (_TabMediaCtrl && typeof _TabMediaCtrl.bindMediaControlListeners === 'function') _TabMediaCtrl.bindMediaControlListeners();
  if (_TabMedia && typeof _TabMedia.bindMediaScrubListeners === 'function') _TabMedia.bindMediaScrubListeners();
}

function hydrateAudioLabUI(audioSettings) {
  if (_PopupSync && typeof _PopupSync.hydrateAudioLabUI === 'function') _PopupSync.hydrateAudioLabUI(audioSettings, _ctx);
}

function resolveInitialActiveTabId() {
  if (!browserAPI || !browserAPI.tabs || typeof browserAPI.tabs.query !== 'function' || typeof globalThis.safePopupTabsQuery !== 'function') return;
  globalThis.safePopupTabsQuery({ active: true, lastFocusedWindow: true }, (tabs) => {
    if (tabs && tabs[0] && tabs[0].id) { _ctx.activeTabId = tabs[0].id; return; }
    globalThis.safePopupTabsQuery({ active: true, currentWindow: true }, (tabs2) => {
      if (tabs2 && tabs2[0] && tabs2[0].id) _ctx.activeTabId = tabs2[0].id;
    });
  });
}

function handlePopupRuntimeMessage(message) {
  if (!message) return;
  const kind = message.type || message.action;
  if (kind === 'LIVE_MEDIA_UPDATE' && message.payload) {
    if (typeof globalThis.renderMediaCard === 'function') globalThis.renderMediaCard(message.payload);
    if (typeof globalThis.handleAutoTabSwitching === 'function') globalThis.handleAutoTabSwitching({ globalMediaState: message.payload });
  } else if (kind === 'DATA_HUB_STATUS_CHANGED') {
    if (typeof globalThis.renderDataHubBadge === 'function') globalThis.renderDataHubBadge(Boolean(message.connected));
    refreshDashboard(true);
  } else if (kind === 'SLEEP_TIMER_EXPIRED') {
    if (typeof globalThis.renderSleepTimerUI === 'function') globalThis.renderSleepTimerUI({ state: 'TRIGGERED' });
    if (typeof globalThis.showPopupToast === 'function') globalThis.showPopupToast('Sleep timer expired - all media paused', 'info');
    if (_ctx.quickSettings && _ctx.quickSettings.notification_sound && typeof globalThis.playNotificationChime === 'function') globalThis.playNotificationChime();
  } else if (message.type === 'ALERT_TRIGGERED' || message.type === 'DOOMSCROLL_ALERT') {
    if (typeof globalThis.showPopupToast === 'function') globalThis.showPopupToast(message.text || 'Alert triggered', 'danger');
    if (_ctx.quickSettings && _ctx.quickSettings.notification_sound && typeof globalThis.playNotificationChime === 'function') globalThis.playNotificationChime();
  } else if (kind === 'TRACKING_PAUSE_CHANGED') {
    _ctx.isTrackingPaused = Boolean(message.isTrackingPaused);
    if (typeof globalThis.updateTrackingPauseButtonUI === 'function') globalThis.updateTrackingPauseButtonUI(_ctx.isTrackingPaused);
  } else if (kind === 'FOCUS_TIMER_STATE_CHANGED' && message.state) {
    if (typeof globalThis.syncPopupFocusState === 'function') globalThis.syncPopupFocusState(message.state);
  } else if (kind === 'FOCUS_TIMER_COMPLETED' || kind === 'FOCUS_BREAK_COMPLETED') {
    if (typeof globalThis.showPopupToast === 'function') globalThis.showPopupToast(kind === 'FOCUS_TIMER_COMPLETED' ? '🧘 Focus cycle complete!' : '⚡ Break finished!');
    if (typeof globalThis.playNotificationChime === 'function') globalThis.playNotificationChime();
    if (message.state && typeof globalThis.syncPopupFocusState === 'function') globalThis.syncPopupFocusState(message.state);
  }
}

function bootstrapPopupStorageAndListeners() {
  const onHydrated = () => refreshDashboard(true);
  const syncDeps = { ctx: _ctx, reconciler: _HubActivityReconciler, popupState: _PopupState, onRefresh: refreshDashboard };
  if (browserAPI?.storage?.local) {
    browserAPI.storage.local.get([
      'activityData', 'media_sentinel_activity_data', 'language', 'media_sentinel_settings',
      'selected_browser_filter', 'selected_tracking_mode', 'selected_domain_category',
      'sentinel_tracking_paused', 'active_popup_tab', 'active_tier1_category',
      'smart_automations', 'audio_lab_settings', 'studio_notes', 'studio_screenshots',
      'studio_desk_items', 'studio_vault_links', 'studio_clips', 'studioLazyLoad', 'studioSqliteSync',
      'studio_last_playback', 'focus_settings', 'quick_settings', 'ui_theme', 'popupUiMode'
    ], (res) => {
      if (_PopupSync?.hydratePopupStorageData) _PopupSync.hydratePopupStorageData(res, { ...syncDeps, onComplete: onHydrated });
    });
  }
  if (typeof globalThis.startDashboardAutoSync === 'function') {
    globalThis.startDashboardAutoSync((_ctx.quickSettings && _ctx.quickSettings.sync_interval) || 2000);
  }
  if (browserAPI?.runtime?.onMessage) {
    browserAPI.runtime.onMessage.addListener(handlePopupRuntimeMessage);
  }
  if (browserAPI?.storage?.onChanged && _PopupSync) {
    browserAPI.storage.onChanged.addListener((changes, area) => _PopupSync.handlePopupStorageChanged(changes, area, syncDeps));
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
    if (typeof globalThis.syncSleepTimerState === 'function') globalThis.syncSleepTimerState();
    if (typeof globalThis.initPopupCollapsibleDrawers === 'function') globalThis.initPopupCollapsibleDrawers();
    try {
      if (_FocusModeToggle && typeof _FocusModeToggle.init === 'function') _FocusModeToggle.init();
      if (_PopupFeatureManager && typeof _PopupFeatureManager.initPopupFeatures === 'function') {
        _PopupFeatureManager.initPopupFeatures({ browserAPI, state: _PopupState });
      }
    } catch (err) {
      console.warn('[MediaSentinel]', 'initPopupFeatures', err);
    }
    resolveInitialActiveTabId();
    bootstrapPopupStorageAndListeners();
  });
}

if (typeof window !== 'undefined') {
  window.__SentinelPopupModules = window.__SentinelPopupModules || {
    PopupState: _PopupState,
    TabQuick: _TabQuick,
    TabMedia: _TabMedia,
    TabAutomations: _TabAutomations,
    TabWellness: _TabWellness,
    TabAudio: _TabAudio,
    TabSettings: _TabSettings,
    HeaderBadges: _HeaderBadges,
    DataHubService: _DataHubService,
    PopupSyncService: _PopupSync,
    FeatureRegistry: _FeatureRegistry,
    PopupFeatureManager: _PopupFeatureManager,
    FocusModeToggle: _FocusModeToggle,
    initCollapsibleDrawer: globalThis.initCollapsibleDrawer,
    initPopupCollapsibleDrawers: globalThis.initPopupCollapsibleDrawers,
    updateDoomscrollStatusUI: globalThis.updateDoomscrollStatusUI
  };
}
