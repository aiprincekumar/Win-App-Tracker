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
    const getFav = (typeof getFaviconUrl === 'function' ? getFaviconUrl : g.getFaviconUrl) || (() => '../icons/icon32.png');
    const base = Array.isArray(hubList) ? hubList : [];
    const canon = (dom) => { const s = String(dom || '').trim(), l = s.toLowerCase(); return l === 'dashboard' ? 'dashboard' : (l === 'extension' ? 'Extension' : s); };
    const localByKey = {};
    if (localDomains && typeof localDomains === 'object') {
      for (const [rawDom, entry] of Object.entries(localDomains)) {
        const key = String(rawDom || '').trim().toLowerCase();
        if (!key || !entry || typeof entry !== 'object') continue;
        const src = isToday ? (entry.days && entry.days[todayStr]) : entry;
        const comb = src ? (isToday ? (src.seconds || 0) : (src.totalSeconds || 0)) : 0;
        const fg = src && typeof src.foregroundSeconds === 'number' ? src.foregroundSeconds : comb;
        const bg = src && typeof src.backgroundMediaSeconds === 'number' ? src.backgroundMediaSeconds : 0;
        const sess = (src && (isToday ? src.sessions : entry.sessionCount)) || 1;
        const p = localByKey[key];
        localByKey[key] = p ? { domain: p.domain, comb: Math.max(p.comb, comb), fg: Math.max(p.fg, fg), bg: Math.max(p.bg, bg), sessions: Math.max(p.sessions, sess), favicon: p.favicon || entry.favicon || '', lastActive: Math.max(p.lastActive, entry.lastActive || 0) }
          : { domain: canon(rawDom), comb, fg, bg, sessions: sess, favicon: entry.favicon || '', lastActive: entry.lastActive || 0 };
      }
    }
    const merged = [], byKey = {}, seen = new Set();
    for (let i = 0; i < base.length; i++) {
      const d = base[i], dom = d && d.domain, key = String(dom || '').trim().toLowerCase();
      if (!key) continue;
      const loc = localByKey[key];
      const fg = Math.max(typeof d.foreground_seconds === 'number' ? d.foreground_seconds : (d.foregroundSeconds || 0), loc ? loc.fg : 0);
      const bg = Math.max(typeof d.background_media_seconds === 'number' ? d.background_media_seconds : (d.backgroundMediaSeconds || 0), loc ? loc.bg : 0);
      const comb = Math.max(typeof d.combined_seconds === 'number' ? d.combined_seconds : (d.combinedSeconds || d.totalSeconds || d.seconds || 0), loc ? loc.comb : 0);
      if (!seen.has(key)) {
        seen.add(key);
        byKey[key] = { ...d, domain: canon(dom), foreground_seconds: fg, background_media_seconds: bg, combined_seconds: comb };
        merged.push(byKey[key]);
      } else {
        const ex = byKey[key];
        ex.foreground_seconds = Math.max(ex.foreground_seconds || 0, fg);
        ex.background_media_seconds = Math.max(ex.background_media_seconds || 0, bg);
        ex.combined_seconds = Math.max(ex.combined_seconds || 0, comb);
      }
    }
    for (const key of Object.keys(localByKey)) {
      const loc = localByKey[key];
      if (seen.has(key) || !loc || loc.comb <= 0) continue;
      seen.add(key);
      merged.push({ domain: loc.domain, foreground_seconds: loc.fg, background_media_seconds: loc.bg, combined_seconds: loc.comb, session_count: loc.sessions || 1, favicon_url: loc.favicon || getFav(loc.domain), last_active: loc.lastActive || Date.now() });
    }
    return merged;
  }

  function processDomainStats(data, tabType) {
    const ctx = getCtx();
    const isInternal = global.isInternalDomain || (() => false);
    const getFav = global.getFaviconUrl || (() => '../icons/icon32.png');
    const getToday = global.getTodayDateString || (() => new Date().toISOString().slice(0, 10));

    if (ctx.dataHubConnected && ctx.dataHubAnalytics && Array.isArray(ctx.dataHubAnalytics.domain_distribution)) {
      const historyDays = Math.max(1, ctx.dataHubAnalytics.total_tracked_days || 1);
      const todayStr = (data && data.todayStr) || getToday();
      const localDomains = (data && data.activityData && data.activityData.domains) || null;

      const todayRawList = mergeHubListWithLocalActivity(ctx.dataHubAnalytics.domain_distribution, localDomains, todayStr, true).filter(d => {
        const internal = isInternal(d.domain);
        if (ctx.selectedDomainCategory === 'web' && internal) return false;
        if (ctx.selectedDomainCategory === 'internal' && !internal) return false;
        return true;
      });

      const allTimeBase = (Array.isArray(ctx.dataHubAnalytics.all_time_domain_distribution) && ctx.dataHubAnalytics.all_time_domain_distribution.length > 0)
        ? ctx.dataHubAnalytics.all_time_domain_distribution
        : (ctx.dataHubAnalytics.domain_distribution || []);
      const allTimeRawList = mergeHubListWithLocalActivity(allTimeBase, localDomains, todayStr, false).filter(d => {
        const internal = isInternal(d.domain);
        if (ctx.selectedDomainCategory === 'web' && internal) return false;
        if (ctx.selectedDomainCategory === 'internal' && !internal) return false;
        return true;
      });

      const modeAllTimeSec = allTimeRawList.reduce((acc, curr) => acc + getDomainSecondsForMode(curr, ctx.selectedTrackingMode), 0);
      const modeDailyAvgSec = Math.round(modeAllTimeSec / historyDays);
      const rawItems = (tabType === 'today') ? todayRawList : allTimeRawList;

      let targetTotal = 0;
      const items = [];

      for (const d of rawItems) {
        const modeSec = getDomainSecondsForMode(d, ctx.selectedTrackingMode);
        let domainSec = modeSec;

        if (tabType === 'daily') {
          domainSec = (modeDailyAvgSec > 0 && modeAllTimeSec > 0)
            ? Math.round(modeDailyAvgSec * (modeSec / modeAllTimeSec))
            : Math.round(modeSec / historyDays);
        }

        if (ctx.selectedTrackingMode === 'background_media' && domainSec <= 0) {
          continue;
        }
        if (domainSec > 0 || (tabType === 'total' && (d.combined_seconds || d.seconds) > 0)) {
          targetTotal += domainSec;
          items.push({
            domain: d.domain,
            seconds: domainSec,
            foreground_seconds: (typeof d.foreground_seconds === 'number' ? d.foreground_seconds : (d.foregroundSeconds || d.seconds || 0)),
            background_media_seconds: (typeof d.background_media_seconds === 'number' ? d.background_media_seconds : (d.backgroundMediaSeconds || 0)),
            combined_seconds: (typeof d.combined_seconds === 'number' ? d.combined_seconds : (d.combinedSeconds || d.totalSeconds || d.seconds || 0)),
            sessions: d.session_count || d.sessionCount || 1,
            favicon: d.favicon_url || getFav(d.domain),
            lastActive: d.last_active ? (d.last_active > 1e11 ? d.last_active : d.last_active * 1000) : (d.lastActive || Date.now()),
            isInternal: isInternal(d.domain)
          });
        }
      }

      items.forEach(it => {
        const ratio = targetTotal > 0 ? (it.seconds / targetTotal) : 0;
        it.percent = ratio * 100;
      });

      if (tabType === 'today' && targetTotal === 0 && typeof ctx.dataHubAnalytics.today_seconds === 'number' && ctx.dataHubAnalytics.today_seconds > 0) {
        targetTotal = ctx.dataHubAnalytics.today_seconds;
      } else if (tabType === 'daily' && targetTotal === 0 && typeof ctx.dataHubAnalytics.daily_average_seconds === 'number' && ctx.dataHubAnalytics.daily_average_seconds > 0) {
        targetTotal = ctx.dataHubAnalytics.daily_average_seconds;
      }

      items.sort((a, b) => b.seconds - a.seconds);
      return { items, totalSeconds: targetTotal };
    }

    if (!data || !data.activityData || !data.activityData.domains) {
      return { items: [], totalSeconds: 0 };
    }

    const todayStr = (data && data.todayStr) || getToday();
    const historyDays = Math.max(1, data.activityData.historyDaysCount || 1);
    const domains = (global.DomainCanonicalizer && typeof global.DomainCanonicalizer.coalesceDomainMap === 'function')
      ? global.DomainCanonicalizer.coalesceDomainMap(data.activityData.domains, getFav)
      : data.activityData.domains;

    const items = [];
    let totalSec = 0;

    for (const [domain, entry] of Object.entries(domains)) {
      const internal = isInternal(domain);
      if (ctx.selectedDomainCategory === 'web' && internal) continue;
      if (ctx.selectedDomainCategory === 'internal' && !internal) continue;

      const combinedTotal = entry.totalSeconds || 0;
      const fgTotal = (typeof entry.foregroundSeconds === 'number') ? entry.foregroundSeconds : combinedTotal;
      const bgTotal = entry.backgroundMediaSeconds || 0;

      const todayObj = (entry.days && entry.days[todayStr]) || null;
      const combinedToday = todayObj ? (todayObj.seconds || 0) : 0;
      const fgToday = (todayObj && typeof todayObj.foregroundSeconds === 'number') ? todayObj.foregroundSeconds : combinedToday;
      const bgToday = (todayObj && typeof todayObj.backgroundMediaSeconds === 'number') ? todayObj.backgroundMediaSeconds : 0;

      let targetTotalSec = combinedTotal;
      let targetTodaySec = combinedToday;
      if (ctx.selectedTrackingMode === 'foreground') {
        targetTotalSec = fgTotal;
        targetTodaySec = fgToday;
      } else if (ctx.selectedTrackingMode === 'background_media') {
        targetTotalSec = bgTotal;
        targetTodaySec = bgToday;
      }

      let domainSec = 0;
      let sessions = entry.sessionCount || 1;

      if (tabType === 'today') {
        domainSec = targetTodaySec;
        sessions = todayObj ? (todayObj.sessions || 1) : 1;
      } else if (tabType === 'daily') {
        domainSec = Math.round(targetTotalSec / historyDays);
      } else {
        domainSec = targetTotalSec;
      }

      if (ctx.selectedTrackingMode === 'background_media' && domainSec <= 0) {
        continue;
      }

      if (domainSec > 0 || (ctx.selectedTrackingMode !== 'background_media' && tabType === 'total' && combinedTotal > 0)) {
        items.push({
          domain,
          seconds: domainSec,
          foreground_seconds: (tabType === 'today' ? fgToday : fgTotal),
          background_media_seconds: (tabType === 'today' ? bgToday : bgTotal),
          combined_seconds: (tabType === 'today' ? combinedToday : combinedTotal),
          sessions,
          favicon: entry.favicon || getFav(domain),
          lastActive: entry.lastActive,
          isInternal: internal
        });
        totalSec += domainSec;
      }
    }

    items.forEach(it => {
      it.percent = totalSec > 0 ? (it.seconds / totalSec) * 100 : 0;
    });

    items.sort((a, b) => b.seconds - a.seconds);
    return { items, totalSeconds: totalSec };
  }

  /**
   * Renders the pure SVG Donut chart slices
   */
  function renderDonutChart(items, totalSeconds) {
    const ctx = getCtx();
    const CIRCUMFERENCE = ctx.CIRCUMFERENCE || (2 * Math.PI * 76);
    const PALETTE = ctx.PALETTE || ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6', '#64748b'];
    const fmtCenter = global.formatCenterTime || ((s) => `${s}s`);

    const slicesGroup = document.getElementById('donutSlicesGroup');
    const centerTimeEl = document.getElementById('donutCenterTime');
    const centerLabelEl = document.getElementById('donutCenterLabel');
    if (!slicesGroup || !centerTimeEl || !centerLabelEl) return;

    slicesGroup.innerHTML = '';

    const getLabel = () => {
      return ctx.currentTemporalTab === 'today' ? tFn('center_today') : (ctx.currentTemporalTab === 'daily' ? tFn('center_daily') : tFn('center_total'));
    };

    if (totalSeconds <= 0 || items.length === 0) {
      centerTimeEl.textContent = '0h 00m';
      centerLabelEl.textContent = ctx.selectedTrackingMode === 'background_media' ? tFn('center_bg_media') : getLabel();
      return;
    }

    centerTimeEl.textContent = fmtCenter(totalSeconds);
    centerLabelEl.textContent = getLabel();

    const topItems = items.slice(0, 5);
    const otherItems = items.slice(5);

    const displaySlices = [...topItems];
    if (otherItems.length > 0) {
      const otherSec = otherItems.reduce((acc, curr) => acc + curr.seconds, 0);
      displaySlices.push({
        domain: tFn('others'),
        seconds: otherSec,
        isOther: true
      });
    }

    let accumulatedPercent = 0;

    displaySlices.forEach((slice, index) => {
      const slicePercent = slice.seconds / totalSeconds;
      const sliceLength = slicePercent * CIRCUMFERENCE;
      const offset = -(accumulatedPercent * CIRCUMFERENCE);

      const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      circle.setAttribute('cx', '100');
      circle.setAttribute('cy', '100');
      circle.setAttribute('r', '76');
      circle.setAttribute('class', 'donut-slice');
      circle.setAttribute('stroke', PALETTE[index % PALETTE.length]);
      circle.setAttribute('stroke-dasharray', `${sliceLength} ${CIRCUMFERENCE}`);
      circle.setAttribute('stroke-dashoffset', String(offset));

      circle.addEventListener('mouseenter', () => {
        centerTimeEl.textContent = fmtCenter(slice.seconds);
        centerLabelEl.textContent = `${slice.domain} (${Math.round(slicePercent * 100)}%)`;
      });

      circle.addEventListener('mouseleave', () => {
        centerTimeEl.textContent = fmtCenter(totalSeconds);
        centerLabelEl.textContent = getLabel();
      });

      slicesGroup.appendChild(circle);
      accumulatedPercent += slicePercent;
    });
  }

  function renderDomainList(items, totalSeconds) {
    const ctx = getCtx();
    const PALETTE = ctx.PALETTE || ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6', '#64748b'];
    const isInternal = global.isInternalDomain || (() => false);
    const esc = global.escapeHtml || ((s) => String(s || ''));
    const fmtDur = global.formatDuration || ((s) => `${s}s`);

    const container = document.getElementById('domainsListContainer');
    if (!container) return;
    container.innerHTML = '';

    if (typeof global.updateFocusRatio === 'function') {
      global.updateFocusRatio(items, totalSeconds);
    }

    const filtered = items.filter(it => {
      const internal = Boolean(it.isInternal || isInternal(it.domain));
      if (ctx.selectedDomainCategory === 'web' && internal) return false;
      if (ctx.selectedDomainCategory === 'internal' && !internal) return false;
      if (ctx.searchQuery && !it.domain.toLowerCase().includes(ctx.searchQuery.toLowerCase())) return false;
      return true;
    });

    if (filtered.length === 0) {
      let emptyMsg = ctx.searchQuery ? tFn('no_matching_domain') : tFn('no_activity');
      let emptyIcon = '🌐';
      if (!ctx.searchQuery) {
        if (ctx.selectedTrackingMode === 'background_media') {
          emptyMsg = tFn('empty_bg_media');
          emptyIcon = '🎵';
        } else if (ctx.selectedTrackingMode === 'foreground') {
          emptyMsg = tFn('empty_foreground');
          emptyIcon = '🖥️';
        }
      } else {
        emptyIcon = '🔍';
      }
      container.innerHTML = `
        <div class="empty-state">
          <span class="empty-icon" style="font-size: 24px; margin-bottom: 6px; display: block;">${emptyIcon}</span>
          <span>${emptyMsg}</span>
        </div>
      `;
      return;
    }

    filtered.forEach((item, idx) => {
      const pct = totalSeconds > 0 ? Math.round((item.seconds / totalSeconds) * 100) : 0;
      const color = PALETTE[idx % PALETTE.length];
      const internal = Boolean(item.isInternal || isInternal(item.domain));

      const domLower = String(item.domain || '').toLowerCase();
      const displayDomain = domLower === 'dashboard' ? 'dashboard' : (domLower === 'extension' ? 'Extension' : (item.domain || ''));
      const favUrl = internal ? '../icons/icon32.png' : (item.favicon || '../icons/icon32.png');

      let badgeHtml = '';
      if (domLower === 'extension') {
        badgeHtml = `<span class="badge-mini-ext">🧩 Ext</span>`;
      } else if (internal) {
        badgeHtml = `<span class="badge-mini-int">⚙️ Int</span>`;
      }

      const card = document.createElement('div');
      card.className = 'domain-item';
      card.innerHTML = `
        <div class="domain-item-top">
          <div class="domain-brand-group">
            <img src="${esc(favUrl)}" class="domain-favicon" alt="">
            <span class="domain-name" title="${esc(displayDomain)}">${esc(displayDomain)}</span>
            ${badgeHtml}
          </div>
          <div class="domain-time-group">
            <span class="domain-time">${fmtDur(item.seconds)}</span>
            <span class="domain-pct">${pct}%</span>
          </div>
        </div>
        <div class="domain-bar-bg">
          <div class="domain-bar-fill" style="width: ${pct}%; background-color: ${color};"></div>
        </div>
      `;

      const faviconImg = card.querySelector('.domain-favicon');
      if (faviconImg) {
        faviconImg.addEventListener('error', () => {
          faviconImg.src = '../icons/icon32.png';
        }, { once: true });
      }

      container.appendChild(card);
    });
  }

  function bindTrackingTabListeners() {
    const ctx = getCtx();
    const browserAPI = ctx.browserAPI;

    const temporalBtns = document.querySelectorAll('.subtab-btn');
    temporalBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        temporalBtns.forEach(b => {
          b.classList.remove('active');
          b.setAttribute('aria-selected', 'false');
        });
        btn.classList.add('active');
        btn.setAttribute('aria-selected', 'true');
        ctx.currentTemporalTab = btn.getAttribute('data-tab') || 'today';

        if (ctx.dashboardData) {
          const { items, totalSeconds } = processDomainStats(ctx.dashboardData, ctx.currentTemporalTab);
          renderDonutChart(items, totalSeconds);
          renderDomainList(items, totalSeconds);
        }
      });
    });

    [
      ['browserFilterSelect', 'selectedBrowser', 'selected_browser_filter'],
      ['trackingModeSelect', 'selectedTrackingMode', 'selected_tracking_mode'],
      ['domainCategorySelect', 'selectedDomainCategory', 'selected_domain_category']
    ].forEach(([elId, ctxKey, storageKey]) => {
      const el = document.getElementById(elId);
      if (!el) return;
      el.addEventListener('change', async (e) => {
        ctx[ctxKey] = e.target.value || 'all';
        try {
          if (browserAPI?.storage?.local) browserAPI.storage.local.set({ [storageKey]: ctx[ctxKey] });
        } catch (err) {
          console.warn('[MediaSentinel]', `persist ${storageKey}`, err);
        }
        if (typeof global.refreshDashboard === 'function') await global.refreshDashboard(true);
      });
    });

    const searchInput = document.getElementById('domainSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        ctx.searchQuery = e.target.value.trim();
        if (ctx.dashboardData) {
          const { items, totalSeconds } = processDomainStats(ctx.dashboardData, ctx.currentTemporalTab);
          renderDomainList(items, totalSeconds);
        }
      });
    }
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
