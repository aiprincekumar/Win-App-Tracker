/**
 * Web Activity & Media Sentinel - Popup Tracking & Domains Tab Controller
 * Author: Atul Verma (aiprincekumar / aiprincekumar010100@gmail.com)
 */

(function (global) {
  'use strict';

  function getCtx() {
    return global._PopupCtx || {};
  }

  function tFn(key) {
    return typeof global.t === 'function' ? global.t(key) : key;
  }

  function getReconciler() {
    if (global.HubActivityReconciler) return global.HubActivityReconciler;
    if (typeof require === 'function') { try { return require('../../shared/hub_activity_reconciler.js'); } catch (_) {} }
    return null;
  }

  function isLocalBrowserIncluded(ctx, data) {
    const det = (data && data.detectedBrowser) || ctx.detectedBrowser || 'chrome';
    const rec = getReconciler();
    if (rec) return rec.shouldIncludeLocalActivity(ctx.selectedBrowser, det);
    if (global.BrowserFilter?.shouldIncludeLocalBrowserData) return global.BrowserFilter.shouldIncludeLocalBrowserData(ctx.selectedBrowser, det);
    const sel = String(ctx.selectedBrowser || 'all').trim().toLowerCase() || 'all';
    return sel === 'all' || sel === String(det).trim().toLowerCase();
  }

  function matchesCategoryFilter(domain, isInternalFn, cat) {
    if (cat !== 'web' && cat !== 'internal') return true;
    const internal = isInternalFn(domain);
    return cat === 'web' ? !internal : internal;
  }

  function normalizeUiIcon(url) {
    return typeof url === 'string' && /^icons\/(icon\d+\.png)$/i.test(url.trim()) ? `../${url.trim()}` : url;
  }

  function getDomainSecondsForMode(d, mode) {
    const ctx = getCtx();
    const targetMode = mode !== undefined ? mode : ctx.selectedTrackingMode;
    if (!d) return 0;
    if (targetMode === 'foreground') {
      if (typeof d.foreground_seconds === 'number') return d.foreground_seconds;
      if (typeof d.foregroundSeconds === 'number') return d.foregroundSeconds;
      return d.seconds || d.totalSeconds || 0;
    }
    if (targetMode === 'background_media') {
      if (typeof d.background_media_seconds === 'number') return d.background_media_seconds;
      if (typeof d.backgroundMediaSeconds === 'number') return d.backgroundMediaSeconds;
      return 0;
    }
    if (typeof d.combined_seconds === 'number') return d.combined_seconds;
    if (typeof d.combinedSeconds === 'number') return d.combinedSeconds;
    if (typeof d.totalSeconds === 'number') return d.totalSeconds;
    return d.seconds || 0;
  }

  function mergeHubListWithLocalActivity(hubList, localDomains, todayStr, isToday) {
    const g = typeof globalThis !== 'undefined' ? globalThis : (typeof global !== 'undefined' ? global : {});
    if (g.HubActivityReconciler && typeof g.HubActivityReconciler.mergeHubListWithLocalActivity === 'function') {
      return g.HubActivityReconciler.mergeHubListWithLocalActivity(hubList, localDomains, todayStr, { isToday, getFaviconUrl: typeof getFaviconUrl === 'function' ? getFaviconUrl : g.getFaviconUrl });
    }
    const getFav = (typeof getFaviconUrl === 'function' ? getFaviconUrl : g.getFaviconUrl) || (() => '../icons/icon32.png');
    const canon = (dom) => { const s = String(dom || '').trim(), l = s.toLowerCase(); return l === 'dashboard' ? 'dashboard' : (l === 'extension' ? 'Extension' : s); };
    const localByKey = {};
    for (const [rawDom, entry] of Object.entries(localDomains && typeof localDomains === 'object' ? localDomains : {})) {
      const key = String(rawDom || '').trim().toLowerCase();
      if (!key || !entry || typeof entry !== 'object') continue;
      const src = isToday ? (entry.days && entry.days[todayStr]) : entry;
      const comb = src ? (isToday ? (src.seconds || 0) : (src.totalSeconds || 0)) : 0;
      const fg = src && typeof src.foregroundSeconds === 'number' ? src.foregroundSeconds : comb;
      const bg = src && typeof src.backgroundMediaSeconds === 'number' ? src.backgroundMediaSeconds : 0;
      const sess = (src && (isToday ? src.sessions : entry.sessionCount)) || 1;
      const p = localByKey[key];
      localByKey[key] = p
        ? { domain: p.domain, comb: Math.max(p.comb, comb), fg: Math.max(p.fg, fg), bg: Math.max(p.bg, bg), sessions: Math.max(p.sessions, sess), favicon: p.favicon || entry.favicon || '', lastActive: Math.max(p.lastActive, entry.lastActive || 0) }
        : { domain: canon(rawDom), comb, fg, bg, sessions: sess, favicon: entry.favicon || '', lastActive: entry.lastActive || 0 };
    }
    const merged = [], byKey = {}, seen = new Set();
    for (const d of (Array.isArray(hubList) ? hubList : [])) {
      const key = String((d && d.domain) || '').trim().toLowerCase();
      if (!key) continue;
      const loc = localByKey[key];
      const fg = Math.max(typeof d.foreground_seconds === 'number' ? d.foreground_seconds : (d.foregroundSeconds || 0), loc ? loc.fg : 0);
      const bg = Math.max(typeof d.background_media_seconds === 'number' ? d.background_media_seconds : (d.backgroundMediaSeconds || 0), loc ? loc.bg : 0);
      const comb = Math.max(typeof d.combined_seconds === 'number' ? d.combined_seconds : (d.combinedSeconds || d.totalSeconds || d.seconds || 0), loc ? loc.comb : 0);
      if (!seen.has(key)) {
        seen.add(key);
        byKey[key] = { ...d, domain: canon(d.domain), foreground_seconds: fg, background_media_seconds: bg, combined_seconds: comb };
        merged.push(byKey[key]);
      } else {
        byKey[key].foreground_seconds = Math.max(byKey[key].foreground_seconds || 0, fg);
        byKey[key].background_media_seconds = Math.max(byKey[key].background_media_seconds || 0, bg);
        byKey[key].combined_seconds = Math.max(byKey[key].combined_seconds || 0, comb);
      }
    }
    for (const key of Object.keys(localByKey)) {
      const loc = localByKey[key];
      if (!seen.has(key) && loc && loc.comb > 0) merged.push({ domain: loc.domain, foreground_seconds: loc.fg, background_media_seconds: loc.bg, combined_seconds: loc.comb, session_count: loc.sessions || 1, favicon_url: loc.favicon || getFav(loc.domain), last_active: loc.lastActive || Date.now() });
    }
    return merged;
  }

  function finalizeDomainStatsItems(items, totalSeconds) {
    items.forEach((it) => { it.percent = totalSeconds > 0 ? (it.seconds / totalSeconds) * 100 : 0; });
    items.sort((a, b) => b.seconds - a.seconds);
    return { items, totalSeconds };
  }

  function buildHubDomainStatItem(d, domainSec, isInternal, getFav) {
    return {
      domain: d.domain,
      seconds: domainSec,
      foreground_seconds: (typeof d.foreground_seconds === 'number' ? d.foreground_seconds : (d.foregroundSeconds || d.seconds || 0)),
      background_media_seconds: (typeof d.background_media_seconds === 'number' ? d.background_media_seconds : (d.backgroundMediaSeconds || 0)),
      combined_seconds: (typeof d.combined_seconds === 'number' ? d.combined_seconds : (d.combinedSeconds || d.totalSeconds || d.seconds || 0)),
      sessions: d.session_count || d.sessionCount || 1,
      favicon: normalizeUiIcon(d.favicon_url || getFav(d.domain)),
      lastActive: d.last_active ? (d.last_active > 1e11 ? d.last_active : d.last_active * 1000) : (d.lastActive || Date.now()),
      isInternal: isInternal(d.domain)
    };
  }

  function processHubDomainStats(data, tabType, ctx, deps) {
    const hub = ctx.dataHubAnalytics;
    const historyDays = Math.max(1, hub.total_tracked_days || 1);
    const todayStr = (data && data.todayStr) || deps.getToday();
    const localDomains = deps.includeLocal ? ((data && data.activityData && data.activityData.domains) || null) : null;
    const byCat = (d) => matchesCategoryFilter(d.domain, deps.isInternal, ctx.selectedDomainCategory);
    const todayRawList = mergeHubListWithLocalActivity(hub.domain_distribution, localDomains, todayStr, true).filter(byCat);
    const allTimeBase = (Array.isArray(hub.all_time_domain_distribution) && hub.all_time_domain_distribution.length > 0) ? hub.all_time_domain_distribution : (hub.domain_distribution || []);
    const allTimeRawList = mergeHubListWithLocalActivity(allTimeBase, localDomains, todayStr, false).filter(byCat);
    const modeAllTimeSec = allTimeRawList.reduce((acc, curr) => acc + getDomainSecondsForMode(curr, ctx.selectedTrackingMode), 0);
    const modeDailyAvgSec = Math.round(modeAllTimeSec / historyDays);
    const rawItems = (tabType === 'today') ? todayRawList : allTimeRawList;
    let targetTotal = 0;
    const items = [];
    for (const d of rawItems) {
      const modeSec = getDomainSecondsForMode(d, ctx.selectedTrackingMode);
      const domainSec = (tabType === 'daily') ? ((modeDailyAvgSec > 0 && modeAllTimeSec > 0) ? Math.round(modeDailyAvgSec * (modeSec / modeAllTimeSec)) : Math.round(modeSec / historyDays)) : modeSec;
      if (ctx.selectedTrackingMode === 'background_media' && domainSec <= 0) continue;
      if (domainSec > 0 || (tabType === 'total' && (d.combined_seconds || d.seconds) > 0)) {
        targetTotal += domainSec;
        items.push(buildHubDomainStatItem(d, domainSec, deps.isInternal, deps.getFav));
      }
    }
    if (tabType === 'today' && targetTotal === 0 && typeof hub.today_seconds === 'number' && hub.today_seconds > 0) targetTotal = hub.today_seconds;
    else if (tabType === 'daily' && targetTotal === 0 && typeof hub.daily_average_seconds === 'number' && hub.daily_average_seconds > 0) targetTotal = hub.daily_average_seconds;
    return finalizeDomainStatsItems(items, targetTotal);
  }

  function buildLocalDomainStatItem(domain, entry, opts) {
    const { tabType, todayStr, historyDays, mode, isInternal, getFav } = opts;
    const combTotal = entry.totalSeconds || 0, fgTotal = (typeof entry.foregroundSeconds === 'number') ? entry.foregroundSeconds : combTotal, bgTotal = entry.backgroundMediaSeconds || 0;
    const todayObj = (entry.days && entry.days[todayStr]) || null;
    const combToday = todayObj ? (todayObj.seconds || 0) : 0, fgToday = (todayObj && typeof todayObj.foregroundSeconds === 'number') ? todayObj.foregroundSeconds : combToday, bgToday = (todayObj && typeof todayObj.backgroundMediaSeconds === 'number') ? todayObj.backgroundMediaSeconds : 0;
    const targetTotal = mode === 'foreground' ? fgTotal : (mode === 'background_media' ? bgTotal : combTotal);
    const targetToday = mode === 'foreground' ? fgToday : (mode === 'background_media' ? bgToday : combToday);
    const domainSec = tabType === 'today' ? targetToday : (tabType === 'daily' ? Math.round(targetTotal / historyDays) : targetTotal);
    if (mode === 'background_media' && domainSec <= 0) return null;
    if (!(domainSec > 0 || (mode !== 'background_media' && tabType === 'total' && combTotal > 0))) return null;
    return {
      domain, seconds: domainSec,
      foreground_seconds: (tabType === 'today' ? fgToday : fgTotal),
      background_media_seconds: (tabType === 'today' ? bgToday : bgTotal),
      combined_seconds: (tabType === 'today' ? combToday : combTotal),
      sessions: tabType === 'today' ? (todayObj ? (todayObj.sessions || 1) : 1) : (entry.sessionCount || 1),
      favicon: normalizeUiIcon(entry.favicon || getFav(domain)),
      lastActive: entry.lastActive,
      isInternal: isInternal(domain)
    };
  }

  function processLocalDomainStats(data, tabType, ctx, deps) {
    if (!deps.includeLocal || !data || !data.activityData || !data.activityData.domains) return { items: [], totalSeconds: 0 };
    const todayStr = (data && data.todayStr) || deps.getToday();
    const historyDays = Math.max(1, data.activityData.historyDaysCount || 1);
    const canon = global.DomainCanonicalizer;
    const domains = (canon && typeof canon.coalesceDomainMap === 'function') ? canon.coalesceDomainMap(data.activityData.domains, deps.getFav) : data.activityData.domains;
    const items = [];
    let totalSec = 0;
    for (const [domain, entry] of Object.entries(domains)) {
      if (!matchesCategoryFilter(domain, deps.isInternal, ctx.selectedDomainCategory)) continue;
      const item = buildLocalDomainStatItem(domain, entry, { tabType, todayStr, historyDays, mode: ctx.selectedTrackingMode, isInternal: deps.isInternal, getFav: deps.getFav });
      if (!item) continue;
      items.push(item);
      totalSec += item.seconds;
    }
    return finalizeDomainStatsItems(items, totalSec);
  }

  function processDomainStats(data, tabType) {
    const ctx = getCtx();
    const deps = {
      isInternal: global.isInternalDomain || (() => false),
      getFav: global.getFaviconUrl || (() => '../icons/icon32.png'),
      getToday: global.getTodayDateString || (() => new Date().toISOString().slice(0, 10)),
      includeLocal: isLocalBrowserIncluded(ctx, data)
    };
    if (ctx.dataHubConnected && ctx.dataHubAnalytics && Array.isArray(ctx.dataHubAnalytics.domain_distribution)) {
      return processHubDomainStats(data, tabType, ctx, deps);
    }
    return processLocalDomainStats(data, tabType, ctx, deps);
  }

  /**
   * Renders the pure SVG Donut chart slices
   */
  function renderDonutChart(items, totalSeconds) {
    const ctx = getCtx();
    const fmtCenter = global.formatCenterTime || ((s) => `${s}s`);
    const slicesGroup = document.getElementById('donutSlicesGroup');
    const centerTimeEl = document.getElementById('donutCenterTime');
    const centerLabelEl = document.getElementById('donutCenterLabel');
    if (!slicesGroup || !centerTimeEl || !centerLabelEl) return;

    slicesGroup.innerHTML = '';
    const getLabel = () => (ctx.currentTemporalTab === 'today' ? tFn('center_today') : (ctx.currentTemporalTab === 'daily' ? tFn('center_daily') : tFn('center_total')));
    if (totalSeconds <= 0 || items.length === 0) {
      centerTimeEl.textContent = '0h 00m';
      centerLabelEl.textContent = ctx.selectedTrackingMode === 'background_media' ? tFn('center_bg_media') : getLabel();
      return;
    }

    centerTimeEl.textContent = fmtCenter(totalSeconds);
    centerLabelEl.textContent = getLabel();
    const displaySlices = buildDonutDisplaySlices(items);
    let accumulatedPercent = 0;
    displaySlices.forEach((slice, index) => {
      const slicePercent = slice.seconds / totalSeconds;
      appendDonutSliceCircle({ slicesGroup, slice, index, slicePercent, accumulatedPercent, totalSeconds, ctx, centerTimeEl, centerLabelEl, getLabel, fmtCenter });
      accumulatedPercent += slicePercent;
    });
  }

  function buildDonutDisplaySlices(items) {
    const topItems = items.slice(0, 5);
    const otherItems = items.slice(5);
    if (otherItems.length === 0) return [...topItems];
    const otherSec = otherItems.reduce((acc, curr) => acc + curr.seconds, 0);
    return [...topItems, { domain: tFn('others'), seconds: otherSec, isOther: true }];
  }

  function appendDonutSliceCircle(cfg) {
    const CIRCUMFERENCE = cfg.ctx.CIRCUMFERENCE || (2 * Math.PI * 76);
    const PALETTE = cfg.ctx.PALETTE || ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6', '#64748b'];
    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', '100');
    circle.setAttribute('cy', '100');
    circle.setAttribute('r', '76');
    circle.setAttribute('class', 'donut-slice');
    circle.setAttribute('stroke', PALETTE[cfg.index % PALETTE.length]);
    circle.setAttribute('stroke-dasharray', `${cfg.slicePercent * CIRCUMFERENCE} ${CIRCUMFERENCE}`);
    circle.setAttribute('stroke-dashoffset', String(-(cfg.accumulatedPercent * CIRCUMFERENCE)));
    circle.addEventListener('mouseenter', () => {
      cfg.centerTimeEl.textContent = cfg.fmtCenter(cfg.slice.seconds);
      cfg.centerLabelEl.textContent = `${cfg.slice.domain} (${Math.round(cfg.slicePercent * 100)}%)`;
    });
    circle.addEventListener('mouseleave', () => {
      cfg.centerTimeEl.textContent = cfg.fmtCenter(cfg.totalSeconds);
      cfg.centerLabelEl.textContent = cfg.getLabel();
    });
    cfg.slicesGroup.appendChild(circle);
  }

  function renderEmptyDomainState(container, ctx) {
    let emptyMsg = ctx.searchQuery ? tFn('no_matching_domain') : tFn('no_activity');
    let emptyIcon = ctx.searchQuery ? '🔍' : '🌐';
    if (!ctx.searchQuery && ctx.selectedTrackingMode === 'background_media') { emptyMsg = tFn('empty_bg_media'); emptyIcon = '🎵'; }
    else if (!ctx.searchQuery && ctx.selectedTrackingMode === 'foreground') { emptyMsg = tFn('empty_foreground'); emptyIcon = '🖥️'; }
    container.innerHTML = `<div class="empty-state"><span class="empty-icon" style="font-size: 24px; margin-bottom: 6px; display: block;">${emptyIcon}</span><span>${emptyMsg}</span></div>`;
  }

  function createDomainItemCard(item, idx, totalSeconds, deps) {
    const pct = totalSeconds > 0 ? Math.round((item.seconds / totalSeconds) * 100) : 0;
    const color = deps.palette[idx % deps.palette.length];
    const internal = Boolean(item.isInternal || deps.isInternal(item.domain));
    const domLower = String(item.domain || '').toLowerCase();
    const displayDomain = domLower === 'dashboard' ? 'dashboard' : (domLower === 'extension' ? 'Extension' : (item.domain || ''));
    const favUrl = internal ? '../icons/icon32.png' : (normalizeUiIcon(item.favicon) || '../icons/icon32.png');
    const badgeHtml = domLower === 'extension' ? '<span class="badge-mini-ext">🧩 Ext</span>' : (internal ? '<span class="badge-mini-int">⚙️ Int</span>' : '');
    const card = document.createElement('div');
    card.className = 'domain-item';
    card.innerHTML = `<div class="domain-item-top"><div class="domain-brand-group"><img src="${deps.esc(favUrl)}" class="domain-favicon" alt=""><span class="domain-name" title="${deps.esc(displayDomain)}">${deps.esc(displayDomain)}</span>${badgeHtml}</div><div class="domain-time-group"><span class="domain-time">${deps.fmtDur(item.seconds)}</span><span class="domain-pct">${pct}%</span></div></div><div class="domain-bar-bg"><div class="domain-bar-fill" style="width: ${pct}%; background-color: ${color};"></div></div>`;
    const faviconImg = card.querySelector('.domain-favicon');
    if (faviconImg) faviconImg.addEventListener('error', () => { faviconImg.src = '../icons/icon32.png'; }, { once: true });
    return card;
  }

  function renderDomainList(items, totalSeconds) {
    const ctx = getCtx();
    const container = document.getElementById('domainsListContainer');
    if (!container) return;
    container.innerHTML = '';
    if (typeof global.updateFocusRatio === 'function') global.updateFocusRatio(items, totalSeconds);
    const isInternal = global.isInternalDomain || (() => false);
    const filtered = items.filter((it) => {
      const internal = Boolean(it.isInternal || isInternal(it.domain));
      if (!matchesCategoryFilter(it.domain, () => internal, ctx.selectedDomainCategory)) return false;
      return !ctx.searchQuery || it.domain.toLowerCase().includes(ctx.searchQuery.toLowerCase());
    });
    if (filtered.length === 0) return renderEmptyDomainState(container, ctx);
    const deps = {
      palette: ctx.PALETTE || ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6', '#64748b'],
      isInternal,
      esc: global.escapeHtml || ((s) => String(s || '')),
      fmtDur: global.formatDuration || ((s) => `${s}s`)
    };
    filtered.forEach((item, idx) => container.appendChild(createDomainItemCard(item, idx, totalSeconds, deps)));
  }

  function bindTrackingSelectFilter(elId, ctxKey, storageKey) {
    const el = document.getElementById(elId);
    if (!el) return;
    el.addEventListener('change', async (e) => {
      const ctx = getCtx();
      const rec = getReconciler();
      let nextVal = e.target.value || 'all';
      if (rec && ctxKey === 'selectedBrowser') nextVal = rec.normalizeBrowserName(nextVal, 'all');
      else if (rec && ctxKey === 'selectedTrackingMode') nextVal = rec.normalizeTrackingMode(nextVal);
      else if (rec && ctxKey === 'selectedDomainCategory') nextVal = rec.normalizeDomainCategory(nextVal);
      ctx[ctxKey] = nextVal;
      if (global.PopupState && typeof global.PopupState.set === 'function') global.PopupState.set(ctxKey, nextVal);
      try { if (ctx.browserAPI?.storage?.local) ctx.browserAPI.storage.local.set({ [storageKey]: ctx[ctxKey] }); }
      catch (err) { console.warn('[MediaSentinel]', `persist ${storageKey}`, err); }
      if (typeof global.refreshDashboard === 'function') await global.refreshDashboard(true);
    });
  }

  function bindTrackingTabListeners() {
    const ctx = getCtx();
    const temporalBtns = document.querySelectorAll('.subtab-btn');
    temporalBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        temporalBtns.forEach((b) => { b.classList.remove('active'); b.setAttribute('aria-selected', 'false'); });
        btn.classList.add('active');
        btn.setAttribute('aria-selected', 'true');
        ctx.currentTemporalTab = btn.getAttribute('data-tab') || 'today';
        if (!ctx.dashboardData) return;
        const { items, totalSeconds } = processDomainStats(ctx.dashboardData, ctx.currentTemporalTab);
        renderDonutChart(items, totalSeconds);
        renderDomainList(items, totalSeconds);
      });
    });
    [['browserFilterSelect', 'selectedBrowser', 'selected_browser_filter'], ['trackingModeSelect', 'selectedTrackingMode', 'selected_tracking_mode'], ['domainCategorySelect', 'selectedDomainCategory', 'selected_domain_category']]
      .forEach(([id, key, sKey]) => bindTrackingSelectFilter(id, key, sKey));
    const searchInput = document.getElementById('domainSearchInput');
    if (!searchInput) return;
    searchInput.addEventListener('input', (e) => {
      ctx.searchQuery = e.target.value.trim();
      if (!ctx.dashboardData) return;
      const { items, totalSeconds } = processDomainStats(ctx.dashboardData, ctx.currentTemporalTab);
      renderDomainList(items, totalSeconds);
    });
  }

  const TabTracking = {
    getDomainSecondsForMode,
    mergeHubListWithLocalActivity,
    processDomainStats,
    renderDonutChart,
    renderDomainList,
    bindTrackingTabListeners
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = TabTracking;
  }
  global.TabTracking = TabTracking;
  global.getDomainSecondsForMode = getDomainSecondsForMode;
  global.mergeHubListWithLocalActivity = mergeHubListWithLocalActivity;
  global.processDomainStats = processDomainStats;
  global.renderDonutChart = renderDonutChart;
  global.renderDomainList = renderDomainList;
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this);
