/**
 * Web Activity & Media Sentinel - Popup State Store
 * Reactive state store for active tab, media playback, tracking filters, and Data Hub.
 * 
 * Author: Atul Verma (aiprincekumar / aiprincekumar010100@gmail.com)
 */

(function (global) {
  'use strict';

  const state = {
    currentTopTab: 'media',
    currentTemporalTab: 'today',
    selectedBrowser: 'all',
    selectedTrackingMode: 'all',
    selectedCategory: 'all',
    detectedBrowser: 'chrome',
    language: 'en',
    currentTheme: 'dark',
    wsConnected: false,
    dataHubConnected: false,
    dataHubAnalytics: null,
    dashboardData: null,
    mediaState: null,
    activeTabId: null,
    activeWindowId: null,
    quickSettings: {
      default_tab: 'media',
      sync_interval: 2000,
      notification_sound: true,
      high_contrast: false
    },
    smartAutomations: {
      auto_pause_new_tab: false,
      auto_ad_silencer: false,
      domain_speed_memory: false
    },
    focusSettings: {
      doomscroll_enabled: false,
      doomscroll_interval_minutes: 30
    },
    audioLabSettings: {
      master_boost: 100,
      audio_only: false,
      eq_preset: 'flat',
      eq_bands: { '60': 0, '250': 0, '1000': 0, '4000': 0, '16000': 0 },
      vocal_clarity: false,
      night_shield: false
    }
  };

  const _subscribers = new Set();

  function getState() {
    return state;
  }

  function get(key) {
    return state[key];
  }

  function normBrowser(val, fb = 'all') {
    if (global.BrowserFilter && typeof global.BrowserFilter.normalizeBrowserType === 'function') {
      return global.BrowserFilter.normalizeBrowserType(val, fb);
    }
    if (global.HubActivityReconciler && typeof global.HubActivityReconciler.normalizeBrowserName === 'function') {
      return global.HubActivityReconciler.normalizeBrowserName(val, fb);
    }
    const s = typeof val === 'string' ? val.trim().toLowerCase() : '';
    return s || fb;
  }

  function normTrackingMode(val) {
    if (global.HubActivityReconciler && typeof global.HubActivityReconciler.normalizeTrackingMode === 'function') {
      return global.HubActivityReconciler.normalizeTrackingMode(val);
    }
    const s = typeof val === 'string' ? val.trim().toLowerCase() : '';
    if (!s || s === 'combined' || s === 'all') return 'all';
    return (s === 'foreground' || s === 'background_media') ? s : 'all';
  }

  function normCategory(val) {
    if (global.HubActivityReconciler && typeof global.HubActivityReconciler.normalizeDomainCategory === 'function') {
      return global.HubActivityReconciler.normalizeDomainCategory(val);
    }
    const s = typeof val === 'string' ? val.trim().toLowerCase() : '';
    return (s === 'web' || s === 'internal' || s === 'all') ? s : 'all';
  }

  function syncKeyToCtx(key, val) {
    if (key === 'selectedBrowser') _PopupCtx.selectedBrowser = val;
    else if (key === 'selectedTrackingMode') _PopupCtx.selectedTrackingMode = val;
    else if (key === 'selectedCategory' || key === 'selectedDomainCategory') _PopupCtx.selectedDomainCategory = val;
    else if (key === 'detectedBrowser') _PopupCtx.detectedBrowser = val;
    else if (key === 'currentTheme') _PopupCtx.currentTheme = val;
    else if (key === 'language') _PopupCtx.currentLang = val;
    else if (key in _PopupCtx) _PopupCtx[key] = val;
  }

  function set(key, val) {
    let next = val;
    if (key === 'selectedBrowser') next = normBrowser(val, 'all');
    else if (key === 'selectedTrackingMode') next = normTrackingMode(val);
    else if (key === 'selectedCategory' || key === 'selectedDomainCategory') next = normCategory(val);
    else if (key === 'detectedBrowser') next = normBrowser(val, 'chrome');
    state[key] = next;
    if (key === 'selectedDomainCategory') state.selectedCategory = next;
    syncKeyToCtx(key, next);
    notifySubscribers(key, next);
  }

  function update(patch) {
    if (patch && typeof patch === 'object') {
      Object.keys(patch).forEach(key => set(key, patch[key]));
    }
  }

  function subscribe(fn) {
    if (typeof fn === 'function') {
      _subscribers.add(fn);
      return () => _subscribers.delete(fn);
    }
    return () => {};
  }

  function notifySubscribers(key, val) {
    _subscribers.forEach(fn => {
      try { fn(key, val, state); } catch (_) {}
    });
  }

  function hydrateFromStorage(storageRes = {}) {
    if (!storageRes || typeof storageRes !== 'object') return state;
    try {
      if (storageRes.ui_theme) set('currentTheme', storageRes.ui_theme);
      if (storageRes.ui_lang || storageRes.language) set('language', storageRes.ui_lang || storageRes.language);
      if (storageRes.selected_browser_filter !== undefined) set('selectedBrowser', storageRes.selected_browser_filter);
      if (storageRes.selected_tracking_mode !== undefined) set('selectedTrackingMode', storageRes.selected_tracking_mode);
      if (storageRes.selected_domain_category !== undefined) set('selectedCategory', storageRes.selected_domain_category);
      if (storageRes.detectedBrowser !== undefined) set('detectedBrowser', storageRes.detectedBrowser);
      if (storageRes.quick_settings && typeof storageRes.quick_settings === 'object') {
        Object.assign(state.quickSettings, storageRes.quick_settings);
        Object.assign(_PopupCtx.quickSettings, storageRes.quick_settings);
      }
      if (storageRes.smart_automations && typeof storageRes.smart_automations === 'object') {
        Object.assign(state.smartAutomations, storageRes.smart_automations);
        Object.assign(_PopupCtx.smartAutomations, storageRes.smart_automations);
      }
      if (storageRes.focus_settings && typeof storageRes.focus_settings === 'object') {
        Object.assign(state.focusSettings, storageRes.focus_settings);
        Object.assign(_PopupCtx.focusSettings, storageRes.focus_settings);
      }
      if (storageRes.audio_lab_settings && typeof storageRes.audio_lab_settings === 'object') {
        Object.assign(state.audioLabSettings, storageRes.audio_lab_settings);
      }
    } catch (err) {
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('[MediaSentinel]', 'hydrateFromStorage fallback', err);
      }
    }
    return state;
  }

  const browserAPI = (typeof browser !== 'undefined' && browser.runtime) ? browser : (typeof chrome !== 'undefined' ? chrome : null);

  let earlyTheme = 'dark';
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
      const savedTheme = localStorage.getItem('ui_theme');
      if (savedTheme === 'light' || savedTheme === 'dark') earlyTheme = savedTheme;
    }
  } catch (err) {
    console.warn('[MediaSentinel]', 'early ui_theme read', err);
  }
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.setAttribute('data-theme', earlyTheme);
  }

  let earlyUiMode = 'modern';
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
      const savedMode = localStorage.getItem('popupUiMode');
      if (savedMode === 'classic' || savedMode === 'modern') earlyUiMode = savedMode;
    }
  } catch (err) {
    console.warn('[MediaSentinel]', 'early popupUiMode read', err);
  }
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.setAttribute('data-ui-mode', earlyUiMode);
  }

  const _PopupCtx = {
    browserAPI,
    currentLang: 'en',
    currentTheme: earlyTheme,
    currentPopupUiMode: earlyUiMode,
    activeTopTab: 'media',
    activeTier1Category: 'playback',
    TIER1_GROUP_TABS: {
      playback: ['media', 'audio', 'tools'],
      studio: ['studio', 'studio-desk', 'studio-vault', 'studio-snap', 'studio-clips'],
      analytics: ['tracking', 'domains'],
      wellness: ['sleep', 'focus'],
      settings: ['quick-settings', 'settings', 'connections', 'extra-settings']
    },
    userManualOverride: false,
    isInitialLoad: true,
    lastMediaPlaying: false,
    isDraggingVolume: false,
    lastVolumeDragTime: 0,
    isDraggingProgress: false,
    lastProgressDragTime: 0,
    isTrackingPaused: false,
    lastPlayToggleTime: 0,
    lastMuteToggleTime: 0,
    lastSpeedChangeTime: 0,
    lastControlsRowActiveTime: 0,
    currentTemporalTab: 'today',
    dashboardData: null,
    searchQuery: '',
    activeMediaCached: null,
    activeTabId: null,
    dataHubConnected: false,
    dataHubAnalytics: null,
    selectedBrowser: 'all',
    selectedTrackingMode: 'all',
    selectedDomainCategory: 'all',
    detectedBrowser: 'chrome',
    smartAutomations: {
      auto_pause_new_tab: false,
      auto_ad_silencer: false,
      domain_speed_memory: true
    },
    audioLabSettings: state.audioLabSettings,
    EQ_PRESETS: {
      flat: [0, 0, 0, 0, 0],
      bass_boost: [6, 4, 1, 0, -1],
      vocal_clarify: [-3, 1, 4, 5, 2],
      rock: [5, 3, -1, 3, 5],
      night: [-4, -2, 2, 1, -3]
    },
    studioNotes: [],
    studioScreenshots: [],
    studioDeskItems: [],
    studioVaultLinks: [],
    studioClips: [],
    studioLazyLoad: true,
    studioSqliteSync: false,
    lastWatchedPlayback: null,
    focusSettings: {
      doomscroll_enabled: false,
      doomscroll_interval_minutes: 30
    },
    quickSettings: {
      default_tab: 'media',
      sync_interval: 2000,
      notification_sound: true,
      high_contrast: false
    },
    dashboardSyncIntervalId: null,
    currentSleepTimer: null,
    sleepTimerInterval: null,
    popupListenersAttached: false,
    PALETTE: ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6', '#64748b'],
    CIRCUMFERENCE: 2 * Math.PI * 76,
    SLEEP_DIAL_CIRCUMFERENCE: 339.292
  };

  const PopupState = {
    state,
    getState,
    get,
    set,
    update,
    subscribe,
    hydrateFromStorage,
    ctx: _PopupCtx
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PopupState;
  }
  global.PopupState = PopupState;
  global._PopupCtx = _PopupCtx;
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this);
