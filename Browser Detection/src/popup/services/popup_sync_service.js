/**
 * Web Activity & Media Sentinel - Popup Sync, Storage Hydration & Reactive Listeners
 * Author: Atul Verma (aiprincekumar / aiprincekumar010100@gmail.com)
 */

(function (global) {
  'use strict';

  const setChecked = (id, val) => { const el = document.getElementById(id); if (el) el.checked = Boolean(val); };
  const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
  const runGlobal = (fn, ...args) => { if (typeof global[fn] === 'function') global[fn](...args); };

  const FILTER_SPECS = [
    ['selected_browser_filter', 'selectedBrowser', 'selectedBrowser', 'browserFilterSelect', (r, v) => (r ? r.normalizeBrowserName(v, 'all') : String(v).trim().toLowerCase())],
    ['selected_tracking_mode', 'selectedTrackingMode', 'selectedTrackingMode', 'trackingModeSelect', (r, v) => (r ? r.normalizeTrackingMode(v) : (v === 'combined' ? 'all' : v))],
    ['selected_domain_category', 'selectedDomainCategory', 'selectedCategory', 'domainCategorySelect', (r, v) => (r ? r.normalizeDomainCategory(v) : String(v).trim().toLowerCase())]
  ];

  function getValidPopupTabs(uiMode) {
    return uiMode === 'classic'
      ? ['media', 'audio', 'tools', 'studio', 'tracking', 'domains', 'sleep']
      : ['media', 'audio', 'tools', 'studio', 'studio-desk', 'studio-vault', 'studio-snap', 'studio-clips', 'tracking', 'domains', 'sleep', 'focus', 'quick-settings', 'settings', 'connections', 'extra-settings'];
  }

  function queryPopupDataHubAnalytics(ctx, browserAPI) {
    if (!ctx.dataHubConnected) {
      ctx.dataHubAnalytics = null;
      runGlobal('renderDataHubBadge', false);
      return Promise.resolve(null);
    }
    const getToday = global.getTodayDateString || (() => new Date().toISOString().slice(0, 10));
    return new Promise((res) => {
      try {
        const p = browserAPI.runtime.sendMessage({
          type: 'QUERY_DATA_HUB',
          query: 'ANALYTICS',
          browser: ctx.selectedBrowser || 'all',
          tracking_mode: ctx.selectedTrackingMode || 'all',
          date: (ctx.dashboardData && ctx.dashboardData.todayStr) || getToday()
        }, (hr) => res((browserAPI.runtime.lastError || !hr || !hr.success) ? null : (hr.data || null)));
        if (p && typeof p.catch === 'function') p.catch((e) => { console.warn('[MediaSentinel]', 'QUERY_DATA_HUB promise', e); res(null); });
      } catch (sendErr) {
        console.warn('[MediaSentinel]', 'QUERY_DATA_HUB send', sendErr);
        res(null);
      }
    }).then((hubRes) => {
      ctx.dataHubAnalytics = hubRes || null;
      runGlobal('renderDataHubBadge', Boolean(hubRes));
      if (hubRes && Array.isArray(hubRes.registered_browsers)) runGlobal('updateBrowserFilterOptions', hubRes.registered_browsers);
      return hubRes;
    });
  }

  function applyPopupRefreshUi(ctx) {
    runGlobal('handleAutoTabSwitching', ctx.dashboardData);
    if (typeof ctx.dashboardData.isTrackingPaused === 'boolean') {
      ctx.isTrackingPaused = ctx.dashboardData.isTrackingPaused;
      runGlobal('updateTrackingPauseButtonUI', ctx.isTrackingPaused);
    }
    runGlobal('renderWebSocketBadge', ctx.dashboardData.wsConnected);
    runGlobal('renderMediaCard', ctx.dashboardData.globalMediaState);
    runGlobal('renderStatsPills', ctx.dashboardData);
    if (typeof global.processDomainStats === 'function') {
      const { items, totalSeconds } = global.processDomainStats(ctx.dashboardData, ctx.currentTemporalTab);
      runGlobal('renderDonutChart', items, totalSeconds);
      runGlobal('renderDomainList', items, totalSeconds);
    }
  }

  function hydrateAudioLabUI(audioSettings, ctx) {
    const targetCtx = ctx || global._PopupCtx || {};
    const cfg = targetCtx.audioLabSettings = { ...targetCtx.audioLabSettings, ...audioSettings };
    const boost = cfg.master_boost || 100;
    setVal('audioMasterBoostSlider', boost);
    const bReadout = document.getElementById('audioBoostPercentText');
    if (bReadout) { bReadout.textContent = `${boost}%`; bReadout.classList.toggle('is-boosted', boost > 100); }
    setChecked('toggleAudioOnlyMode', cfg.audio_only);
    if (cfg.eq_preset) setVal('audioEqPresetSelect', cfg.eq_preset);
    if (cfg.eq_preset === 'custom') runGlobal('setEqBandsExpanded', true);
    if (cfg.eq_bands) {
      Object.entries(cfg.eq_bands).forEach(([b, val]) => {
        setVal(`eqBand${b}`, val);
        const valSpan = document.getElementById(`eqVal${b}`);
        if (valSpan) valSpan.textContent = `${val > 0 ? '+' : ''}${val}dB`;
      });
    }
    setChecked('toggleVocalClarity', cfg.vocal_clarity);
    setChecked('toggleNightShield', cfg.night_shield);
    runGlobal('syncEnhancementCardsUI');
  }

  function applyStoredFilters(sourceMap, deps, isStorageChanges) {
    const { ctx, reconciler, popupState, onRefresh } = deps;
    for (const [sKey, ctxKey, stateKey, elId, norm] of FILTER_SPECS) {
      const entry = sourceMap && sourceMap[sKey];
      const rawVal = isStorageChanges ? (entry && entry.newValue) : entry;
      if (!rawVal) continue;
      const next = norm(reconciler, rawVal);
      ctx[ctxKey] = next;
      if (isStorageChanges && popupState && typeof popupState.set === 'function') popupState.set(stateKey, next);
      setVal(elId, next);
      if (isStorageChanges && typeof onRefresh === 'function') onRefresh(false);
    }
  }

  function hydratePopupUiAndFilters(res, ctx, reconciler, popupState) {
    const normMode = global.normalizePopupUiMode || ((m) => (m === 'classic' ? 'classic' : 'modern'));
    const hydratedUiMode = normMode((res && res.popupUiMode) || ctx.currentPopupUiMode);
    try { if (typeof localStorage !== 'undefined') localStorage.setItem('popupUiMode', hydratedUiMode); } catch (_) {}
    runGlobal('applyPopupUiMode', hydratedUiMode);

    let storedTheme = (res && res.ui_theme) || 'dark';
    if (!(res && res.ui_theme)) {
      try { if (typeof localStorage !== 'undefined' && localStorage.getItem('ui_theme')) storedTheme = localStorage.getItem('ui_theme'); } catch (_) {}
    }
    runGlobal('applyTheme', storedTheme);
    if (res && typeof res.sentinel_tracking_paused === 'boolean') {
      ctx.isTrackingPaused = res.sentinel_tracking_paused;
      runGlobal('updateTrackingPauseButtonUI', ctx.isTrackingPaused);
    }
    if (popupState && typeof popupState.hydrateFromStorage === 'function') popupState.hydrateFromStorage(res || {});
    applyStoredFilters(res, { ctx, reconciler, popupState }, false);
  }

  function hydratePopupTabsAndCache(res, validTabs, ctx) {
    const validCategories = (ctx.currentPopupUiMode === 'classic')
      ? ['playback', 'studio', 'analytics', 'wellness']
      : ['playback', 'studio', 'analytics', 'wellness', 'settings'];
    if (res && res.active_tier1_category && validCategories.includes(res.active_tier1_category)) runGlobal('switchTier1Category', res.active_tier1_category, false);
    if (res && res.active_popup_tab && validTabs.includes(res.active_popup_tab)) runGlobal('switchTopTab', res.active_popup_tab, false);
    else if (res && res.quick_settings && res.quick_settings.default_tab && validTabs.includes(res.quick_settings.default_tab)) runGlobal('switchTopTab', res.quick_settings.default_tab, false);

    const cachedActivity = (res && res.activityData) || (res && res.media_sentinel_activity_data) || null;
    if (!cachedActivity || !cachedActivity.domains) return;
    const getToday = global.getTodayDateString || (() => new Date().toISOString().slice(0, 10));
    ctx.dashboardData = { activityData: cachedActivity, todayStr: getToday(), wsConnected: false, dataHubConnected: false, globalMediaState: null };
    runGlobal('renderStatsPills', ctx.dashboardData);
    if (typeof global.processDomainStats === 'function') {
      const { items, totalSeconds } = global.processDomainStats(ctx.dashboardData, ctx.currentTemporalTab);
      runGlobal('renderDonutChart', items, totalSeconds);
      runGlobal('renderDomainList', items, totalSeconds);
    }
  }

  function hydrateStudioCollections(res, ctx) {
    if (!ctx.studioLazyLoad || ctx.currentPopupUiMode === 'classic') {
      if (res && Array.isArray(res.studio_notes)) { ctx.studioNotes = res.studio_notes; runGlobal('renderStudioNotesList'); }
      if (res && Array.isArray(res.studio_screenshots)) { ctx.studioScreenshots = res.studio_screenshots; runGlobal('renderStudioScreenshots'); }
      if (res && Array.isArray(res.studio_desk_items)) ctx.studioDeskItems = res.studio_desk_items;
      if (res && Array.isArray(res.studio_vault_links)) ctx.studioVaultLinks = res.studio_vault_links;
      if (res && Array.isArray(res.studio_clips)) ctx.studioClips = res.studio_clips;
      ['TabDesk', 'TabVault', 'TabSnap', 'TabClips'].forEach((n) => { if (global[n] && typeof global[n].ensureLoaded === 'function') global[n].ensureLoaded(); });
      return;
    }
    const hooks = { studio: 'TabStudio', 'studio-desk': 'TabDesk', 'studio-vault': 'TabVault', 'studio-snap': 'TabSnap', 'studio-clips': 'TabClips' };
    const mod = hooks[ctx.activeTopTab] && global[hooks[ctx.activeTopTab]];
    if (mod && typeof mod.ensureLoaded === 'function') mod.ensureLoaded();
  }

  function hydratePopupStudioAndAutomations(res, ctx) {
    if (res && res.smart_automations) {
      ctx.smartAutomations = { ...ctx.smartAutomations, ...res.smart_automations };
      setChecked('toggleAutoPauseNewTab', ctx.smartAutomations.auto_pause_new_tab);
      setChecked('toggleAutoAdSilencer', ctx.smartAutomations.auto_ad_silencer);
      setChecked('toggleDomainSpeedMemory', ctx.smartAutomations.domain_speed_memory);
    }
    if (res && res.audio_lab_settings) hydrateAudioLabUI(res.audio_lab_settings, ctx);
    ctx.studioLazyLoad = (res && typeof res.studioLazyLoad === 'boolean') ? res.studioLazyLoad : true;
    ctx.studioSqliteSync = Boolean(res && res.studioSqliteSync);
    setChecked('toggleStudioLazyLoad', ctx.studioLazyLoad);
    setChecked('toggleStudioSqliteSync', ctx.studioSqliteSync);
    hydrateStudioCollections(res, ctx);
    if (res && res.studio_last_playback) {
      ctx.lastWatchedPlayback = res.studio_last_playback;
      runGlobal('updateResumePlaybackCard', ctx.lastWatchedPlayback);
    }
  }

  function hydratePopupFocusAndQuickSettings(res, validTabs, ctx) {
    if (res && res.focus_settings) {
      ctx.focusSettings = { ...ctx.focusSettings, ...res.focus_settings };
      setChecked('toggleDoomscrollBreaker', ctx.focusSettings.doomscroll_enabled);
      setVal('selectDoomscrollInterval', String(ctx.focusSettings.doomscroll_interval_minutes || 30));
      runGlobal('updateDoomscrollStatusUI', ctx.focusSettings.doomscroll_enabled);
    }
    if (res && res.quick_settings) {
      ctx.quickSettings = { ...ctx.quickSettings, ...res.quick_settings };
      const defTab = validTabs.includes(ctx.quickSettings.default_tab) ? ctx.quickSettings.default_tab : 'media';
      setVal('selectDefaultTab', defTab);
      if (defTab !== 'media') {
        if (typeof global.switchTopTab === 'function') global.switchTopTab(defTab, false);
      }
      setVal('selectSyncInterval', String(ctx.quickSettings.sync_interval || 2000));
      runGlobal('startDashboardAutoSync', ctx.quickSettings.sync_interval || 2000);
      setChecked('toggleNotificationSound', ctx.quickSettings.notification_sound);
      setChecked('toggleHighContrast', ctx.quickSettings.high_contrast);
      document.body.classList.toggle('high-contrast-mode', Boolean(ctx.quickSettings.high_contrast));
    }
  }

  function hydratePopupStorageData(res, deps) {
    const { ctx, reconciler, popupState, onComplete } = deps;
    const lang = (res && res.language) || (res && res.media_sentinel_settings && res.media_sentinel_settings.language) || 'en';
    hydratePopupUiAndFilters(res, ctx, reconciler, popupState);
    const validTabs = getValidPopupTabs(ctx.currentPopupUiMode);
    hydratePopupTabsAndCache(res, validTabs, ctx);
    hydratePopupStudioAndAutomations(res, ctx);
    hydratePopupFocusAndQuickSettings(res, validTabs, ctx);
    runGlobal('applyPopupLanguage', lang);
    if (typeof onComplete === 'function') onComplete();
  }

  function handlePopupStorageChanged(changes, areaName, deps) {
    if (areaName !== 'local') return;
    const { ctx } = deps;
    if (changes.sentinel_tracking_paused) {
      ctx.isTrackingPaused = Boolean(changes.sentinel_tracking_paused.newValue);
      runGlobal('updateTrackingPauseButtonUI', ctx.isTrackingPaused);
    }
    if (changes.sentinel_focus_timer && changes.sentinel_focus_timer.newValue && typeof global.syncPopupFocusState === 'function') {
      global.syncPopupFocusState(changes.sentinel_focus_timer.newValue);
    }
    if (changes.sentinel_sleep_timer) runGlobal('renderSleepTimerUI', changes.sentinel_sleep_timer.newValue);
    if (changes.sentinel_sleep_settings) runGlobal('syncSleepTimerState');
    const langVal = (changes.language && changes.language.newValue) || (changes.media_sentinel_settings && changes.media_sentinel_settings.newValue && changes.media_sentinel_settings.newValue.language);
    if (langVal) runGlobal('applyPopupLanguage', langVal);
    if (changes.ui_theme && changes.ui_theme.newValue) runGlobal('applyTheme', changes.ui_theme.newValue);
    applyStoredFilters(changes, deps, true);
  }

  const PopupSyncService = {
    queryPopupDataHubAnalytics,
    applyPopupRefreshUi,
    hydrateAudioLabUI,
    hydratePopupStorageData,
    handlePopupStorageChanged
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = PopupSyncService;
  global.PopupSyncService = PopupSyncService;
  global.hydrateAudioLabUI = (s) => hydrateAudioLabUI(s, global._PopupCtx);
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this);
