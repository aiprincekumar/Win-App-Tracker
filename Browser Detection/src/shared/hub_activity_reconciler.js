/**
 * Web Activity & Media Sentinel - Shared Hub & Local Activity Reconciler
 * Pure browser-scoped reconciliation, filter normalization, and range aggregation.
 * Author: Atul Verma (aiprincekumar / aiprincekumar010100@gmail.com)
 */

(function (global) {
  'use strict';

  function _getBrowserFilter() {
    if (global.BrowserFilter) return global.BrowserFilter;
    if (typeof require === 'function') {
      try { return require('../dashboard/filters/browser_filter.js'); } catch (_) {}
    }
    return null;
  }

  function normalizeBrowserName(browser, fallback = 'all') {
    const bf = _getBrowserFilter();
    if (bf && typeof bf.normalizeBrowserType === 'function') return bf.normalizeBrowserType(browser, fallback);
    const raw = typeof browser === 'string' ? browser.trim().toLowerCase() : '';
    return (!raw || raw === 'all' || raw === 'all browsers') ? fallback : (/^[a-z0-9_-]{2,32}$/.test(raw) ? raw : fallback);
  }

  function normalizeTrackingMode(mode) {
    const bf = _getBrowserFilter();
    if (bf && typeof bf.normalizeTrackingMode === 'function') return bf.normalizeTrackingMode(mode);
    const raw = typeof mode === 'string' ? mode.trim().toLowerCase() : '';
    return (raw === 'foreground' || raw === 'background_media') ? raw : 'all';
  }

  function normalizeDomainCategory(category) {
    const bf = _getBrowserFilter();
    if (bf && typeof bf.normalizeDomainCategory === 'function') return bf.normalizeDomainCategory(category);
    const raw = typeof category === 'string' ? category.trim().toLowerCase() : '';
    return (raw === 'web' || raw === 'internal' || raw === 'all') ? raw : 'all';
  }

  function shouldIncludeLocalActivity(selectedBrowser, detectedBrowser = 'chrome') {
    const bf = _getBrowserFilter();
    if (bf && typeof bf.shouldIncludeLocalBrowserData === 'function') return bf.shouldIncludeLocalBrowserData(selectedBrowser, detectedBrowser);
    const sel = normalizeBrowserName(selectedBrowser, 'all');
    return sel === 'all' || sel === normalizeBrowserName(detectedBrowser, 'chrome');
  }

  function normalizeUiFaviconUrl(url, fallback = '../icons/icon32.png') {
    if (typeof url !== 'string' || !url.trim()) return fallback;
    const clean = url.trim();
    return /^icons\/(icon\d+\.png)$/i.test(clean) ? `../${clean}` : clean;
  }

  function canonicalizeDomain(dom) {
    const s = String(dom || '').trim();
    const low = s.toLowerCase();
    return low === 'dashboard' ? 'dashboard' : (low === 'extension' ? 'Extension' : s);
  }

  function indexLocalActivityByKey(localDomains, todayStr, isToday) {
    const map = {};
    if (!localDomains || typeof localDomains !== 'object') return map;
    for (const [rawDom, entry] of Object.entries(localDomains)) {
      const key = String(rawDom || '').trim().toLowerCase();
      if (!key || !entry || typeof entry !== 'object') continue;
      const src = isToday ? (entry.days && entry.days[todayStr]) : entry;
      const comb = src ? (isToday ? (src.seconds || 0) : (src.totalSeconds || 0)) : 0;
      const fg = src && typeof src.foregroundSeconds === 'number' ? src.foregroundSeconds : comb;
      const bg = src && typeof src.backgroundMediaSeconds === 'number' ? src.backgroundMediaSeconds : 0;
      const sessions = (src && (isToday ? src.sessions : entry.sessionCount)) || 1;
      const fav = entry.favicon ? normalizeUiFaviconUrl(entry.favicon, '') : '';
      const p = map[key];
      map[key] = p ? { domain: p.domain, comb: Math.max(p.comb, comb), fg: Math.max(p.fg, fg), bg: Math.max(p.bg, bg), sessions: Math.max(p.sessions, sessions), favicon: p.favicon || fav, lastActive: Math.max(p.lastActive, entry.lastActive || 0) }
        : { domain: canonicalizeDomain(rawDom), comb, fg, bg, sessions, favicon: fav, lastActive: entry.lastActive || 0 };
    }
    return map;
  }

  function upsertHubEntry(merged, byKey, d, loc) {
    const key = String(d && d.domain || '').trim().toLowerCase();
    if (!key) return;
    const fg = Math.max(typeof d.foreground_seconds === 'number' ? d.foreground_seconds : (d.foregroundSeconds || 0), loc ? loc.fg : 0);
    const bg = Math.max(typeof d.background_media_seconds === 'number' ? d.background_media_seconds : (d.backgroundMediaSeconds || 0), loc ? loc.bg : 0);
    const comb = Math.max(typeof d.combined_seconds === 'number' ? d.combined_seconds : (d.combinedSeconds || d.totalSeconds || d.seconds || 0), loc ? loc.comb : 0);
    if (!byKey[key]) {
      const fav = d.favicon_url ? normalizeUiFaviconUrl(d.favicon_url, '') : (loc && loc.favicon) || '';
      byKey[key] = Object.assign({}, d, { domain: canonicalizeDomain(d.domain), foreground_seconds: fg, background_media_seconds: bg, combined_seconds: comb, ...(fav ? { favicon_url: fav } : {}) });
      merged.push(byKey[key]);
      return;
    }
    byKey[key].foreground_seconds = Math.max(byKey[key].foreground_seconds || 0, fg);
    byKey[key].background_media_seconds = Math.max(byKey[key].background_media_seconds || 0, bg);
    byKey[key].combined_seconds = Math.max(byKey[key].combined_seconds || 0, comb);
  }

  function mergeHubListWithLocalActivity(hubList, localDomains, todayStr, options = {}) {
    const opts = (typeof options === 'boolean') ? { isToday: options } : (options && typeof options === 'object' ? options : {});
    const isToday = opts.isToday !== false;
    const getFav = (typeof opts.getFaviconUrl === 'function' ? opts.getFaviconUrl : global.getFaviconUrl) || (() => '../icons/icon32.png');
    const allowLocal = opts.selectedBrowser ? shouldIncludeLocalActivity(opts.selectedBrowser, opts.detectedBrowser || 'chrome') : true;
    const localByKey = allowLocal ? indexLocalActivityByKey(localDomains, todayStr, isToday) : {};
    const merged = [], byKey = {};
    for (const d of (Array.isArray(hubList) ? hubList : [])) {
      const key = String(d && d.domain || '').trim().toLowerCase();
      if (key) upsertHubEntry(merged, byKey, d, localByKey[key]);
    }
    for (const key of Object.keys(localByKey)) {
      const loc = localByKey[key];
      if (!byKey[key] && loc && loc.comb > 0) {
        merged.push({ domain: loc.domain, foreground_seconds: loc.fg, background_media_seconds: loc.bg, combined_seconds: loc.comb, session_count: loc.sessions || 1, favicon_url: loc.favicon || normalizeUiFaviconUrl(getFav(loc.domain)), last_active: loc.lastActive || Date.now() });
      }
    }
    return merged;
  }

  function reconcileScopedDomains(params = {}) {
    const includeLocal = shouldIncludeLocalActivity(params.selectedBrowser, params.detectedBrowser || 'chrome');
    return mergeHubListWithLocalActivity(params.hubList, includeLocal ? (params.localDomains || null) : null, params.todayStr, { isToday: params.isToday !== false, getFaviconUrl: params.getFaviconUrl });
  }

  function buildEmptyTrackingStats(firstTrackedDate, historyDays = 1) {
    return { items: [], totalSec: 0, todaySec: 0, dailyAvgSec: 0, historyDays: Math.max(1, historyDays || 1), firstTrackedDate: firstTrackedDate || '', activeTemporalSum: 0, topDomain: null };
  }

  function readSecondsForMode(d, mode) {
    if (!d) return 0;
    if (mode === 'foreground') return typeof d.foreground_seconds === 'number' ? d.foreground_seconds : (typeof d.foregroundSeconds === 'number' ? d.foregroundSeconds : (d.seconds || d.totalSeconds || 0));
    if (mode === 'background_media') return typeof d.background_media_seconds === 'number' ? d.background_media_seconds : (typeof d.backgroundMediaSeconds === 'number' ? d.backgroundMediaSeconds : 0);
    return typeof d.combined_seconds === 'number' ? d.combined_seconds : (typeof d.combinedSeconds === 'number' ? d.combinedSeconds : (typeof d.totalSeconds === 'number' ? d.totalSeconds : (d.seconds || 0)));
  }

  function aggregateHubHistoryDomains(historyMap, datesList) {
    if (!historyMap || typeof historyMap !== 'object' || !Array.isArray(datesList)) return null;
    const byKey = {};
    let hasDomains = false;
    for (const ds of datesList) {
      const day = historyMap[ds];
      if (!day || !day.domains || typeof day.domains !== 'object') continue;
      hasDomains = true;
      for (const [dom, rec] of Object.entries(day.domains)) {
        const key = String(dom || '').trim().toLowerCase();
        if (!key || !rec || typeof rec !== 'object') continue;
        const comb = Number(rec.combined_seconds ?? rec.seconds ?? rec.activeTime ?? 0);
        const fg = Number(rec.foreground_seconds ?? rec.foregroundSeconds ?? comb);
        const bg = Number(rec.background_media_seconds ?? rec.backgroundMediaSeconds ?? 0);
        const sess = Number(rec.session_count ?? rec.sessions ?? 1);
        if (!byKey[key]) byKey[key] = { domain: canonicalizeDomain(dom), foreground_seconds: fg, background_media_seconds: bg, combined_seconds: comb, session_count: sess };
        else { byKey[key].foreground_seconds += fg; byKey[key].background_media_seconds += bg; byKey[key].combined_seconds += comb; byKey[key].session_count += sess; }
      }
    }
    return hasDomains ? Object.values(byKey) : null;
  }

  function buildStatsFromDomainList(rawList, opts = {}) {
    const mode = normalizeTrackingMode(opts.mode);
    const cat = normalizeDomainCategory(opts.category);
    const isInternalFn = typeof opts.isInternalFn === 'function' ? opts.isInternalFn : (() => false);
    const getFavFn = typeof opts.getFaviconFn === 'function' ? opts.getFaviconFn : (() => '../icons/icon32.png');
    const historyDays = Math.max(1, opts.historyDays || 1);
    const items = [];
    let activeTemporalSum = 0;
    for (const d of (Array.isArray(rawList) ? rawList : [])) {
      if (!d || !d.domain) continue;
      const isInternal = isInternalFn(d.domain);
      if ((cat === 'web' && isInternal) || (cat === 'internal' && !isInternal)) continue;
      const modeSec = readSecondsForMode(d, mode);
      const combSec = typeof d.combined_seconds === 'number' ? d.combined_seconds : (d.combinedSeconds || d.totalSeconds || d.seconds || 0);
      if ((mode === 'background_media' && modeSec <= 0) || (modeSec <= 0 && !(opts.temporalMode === 'total' && combSec > 0))) continue;
      activeTemporalSum += modeSec;
      items.push({
        domain: d.domain, favicon: normalizeUiFaviconUrl(d.favicon_url || getFavFn(d.domain)),
        computedSeconds: modeSec, totalSeconds: modeSec,
        foregroundSeconds: typeof d.foreground_seconds === 'number' ? d.foreground_seconds : (d.foregroundSeconds || d.seconds || 0),
        backgroundMediaSeconds: typeof d.background_media_seconds === 'number' ? d.background_media_seconds : (d.backgroundMediaSeconds || 0),
        combinedSeconds: combSec, todaySeconds: opts.temporalMode === 'today' ? modeSec : 0, dailyAvgSeconds: Math.round(modeSec / historyDays),
        sessions: d.session_count || d.sessionCount || 1, lastActive: d.last_active ? (d.last_active > 1e11 ? d.last_active : d.last_active * 1000) : (d.lastActive || Date.now()), isInternal
      });
    }
    items.forEach((it) => { it.ratio = activeTemporalSum > 0 ? (it.computedSeconds / activeTemporalSum) : 0; it.ratioPercent = (it.ratio * 100).toFixed(1); });
    items.sort((a, b) => b.computedSeconds - a.computedSeconds);
    return { items, totalSec: opts.totalSecOverride !== undefined ? opts.totalSecOverride : activeTemporalSum, todaySec: opts.todaySecOverride !== undefined ? opts.todaySecOverride : 0, dailyAvgSec: Math.round(activeTemporalSum / historyDays), historyDays, firstTrackedDate: opts.firstTrackedDate || '', activeTemporalSum, topDomain: items.length > 0 && items[0].computedSeconds > 0 ? items[0] : null };
  }

  function resolveHubRangeStats(params = {}) {
    const hub = params.dataHubAnalytics || {};
    const selBrowser = normalizeBrowserName(params.selectedBrowser, 'all');
    const includeLocal = shouldIncludeLocalActivity(selBrowser, params.detectedBrowser || 'chrome');
    const dates = Array.isArray(params.datesList) ? params.datesList : [];
    const hubRange = (Array.isArray(hub.range_domain_distribution) && hub.range_domain_distribution.length > 0)
      ? hub.range_domain_distribution
      : aggregateHubHistoryDomains(hub.history, dates);
    if (hubRange) {
      return buildStatsFromDomainList(hubRange, { mode: params.selectedTrackingMode, category: params.selectedDomainCategory, temporalMode: params.temporalMode, historyDays: Math.max(1, dates.length || params.historyDays || 1), firstTrackedDate: params.firstTrackedDate, totalSecOverride: params.allTimeSec, todaySecOverride: params.todaySec, isInternalFn: params.isInternalFn, getFaviconFn: params.getFaviconFn });
    }
    if (includeLocal && selBrowser !== 'all' && params.localActivityData && params.localActivityData.domains && typeof params.processLocalRangeFn === 'function') {
      const localStats = params.processLocalRangeFn(params.localActivityData, params.temporalMode, params.todayStr);
      localStats.totalSec = params.allTimeSec || localStats.totalSec;
      localStats.todaySec = params.todaySec || localStats.todaySec;
      localStats.firstTrackedDate = params.firstTrackedDate || localStats.firstTrackedDate;
      return localStats;
    }
    const sourceList = (dates.length === 1 && dates[0] === params.todayStr) ? (params.rawTodayList || []) : (params.rawAllTimeList || []);
    const effDays = Math.max(1, Math.min(dates.length || params.historyDays || 1, params.historyDays || 1));
    return buildStatsFromDomainList(sourceList, { mode: params.selectedTrackingMode, category: params.selectedDomainCategory, temporalMode: params.temporalMode, historyDays: effDays, firstTrackedDate: params.firstTrackedDate, totalSecOverride: params.allTimeSec, todaySecOverride: params.todaySec, isInternalFn: params.isInternalFn, getFaviconFn: params.getFaviconFn });
  }

  const HubActivityReconciler = Object.freeze({
    normalizeBrowserName, normalizeTrackingMode, normalizeDomainCategory,
    shouldIncludeLocalActivity, normalizeUiFaviconUrl, canonicalizeDomain,
    indexLocalActivityByKey, mergeHubListWithLocalActivity, reconcileScopedDomains,
    buildEmptyTrackingStats, buildStatsFromDomainList, resolveHubRangeStats
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = HubActivityReconciler;
  global.HubActivityReconciler = HubActivityReconciler;
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this);
