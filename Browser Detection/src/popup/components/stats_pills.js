/**
 * Web Activity & Media Sentinel - Popup Stats Pills & Formatting Utilities
 * Author: Atul Verma (aiprincekumar / aiprincekumar010100@gmail.com)
 */

(function (global) {
  'use strict';

  function getCtx() {
    return global._PopupCtx || {};
  }

  function isInternalDomain(domain) {
    if (!domain) return false;
    let d = String(domain).toLowerCase().trim();
    if (d.startsWith('http://') || d.startsWith('https://')) {
      try {
        d = new URL(d).hostname.toLowerCase();
      } catch (_) {
        d = d.replace(/^https?:\/\//, '').split('/')[0];
      }
    }
    const hostWithoutPort = d.replace(/^\[([^\]]+)\](?::\d+)?$/, '$1').split(':')[0];
    return (
      d === 'chrome' ||
      d === 'edge' ||
      d === 'about' ||
      d === 'newtab' ||
      d === 'dashboard' ||
      d === 'extension' ||
      hostWithoutPort === '127.0.0.1' ||
      hostWithoutPort === 'localhost' ||
      hostWithoutPort === '0.0.0.0' ||
      hostWithoutPort === '::1' ||
      d.startsWith('127.0.0.1') ||
      d.startsWith('localhost') ||
      d.startsWith('0.0.0.0') ||
      d.startsWith('[::1]') ||
      d.startsWith('chrome://') ||
      d.startsWith('edge://') ||
      d.startsWith('about:') ||
      d.startsWith('chrome-extension://') ||
      d.startsWith('edge-extension://') ||
      d.startsWith('moz-extension://') ||
      d.startsWith('extension:')
    );
  }

  function getFaviconUrl(domain) {
    if (!domain || domain.includes(':')) return '../icons/icon32.png';
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=32`;
  }

  function updateBrowserFilterOptions(registeredBrowsers = []) {
    const ctx = getCtx();
    const sel = document.getElementById('browserFilterSelect');
    if (!sel) return;

    const existingValues = new Set(Array.from(sel.options).map(o => o.value));
    registeredBrowsers.forEach(b => {
      if (b && !existingValues.has(b)) {
        const opt = document.createElement('option');
        opt.value = b;
        opt.textContent = b.charAt(0).toUpperCase() + b.slice(1);
        sel.appendChild(opt);
      }
    });
    sel.value = ctx.selectedBrowser || 'all';
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function formatDuration(totalSeconds) {
    const sec = Math.max(0, Math.round(totalSeconds));
    if (sec === 0) return '0s';

    const hours = Math.floor(sec / 3600);
    const minutes = Math.floor((sec % 3600) / 60);
    const remainingSec = sec % 60;

    if (hours > 0) return `${hours}h ${minutes}m`;
    if (minutes > 0) return `${minutes}m ${remainingSec}s`;
    return `${remainingSec}s`;
  }

  function formatVideoTime(seconds) {
    const s = Math.max(0, Math.floor(seconds || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const remSec = s % 60;

    if (h > 0) {
      return `${h}:${String(m).padStart(2, '0')}:${String(remSec).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(remSec).padStart(2, '0')}`;
  }

  function formatTime(seconds) {
    return formatVideoTime(seconds);
  }

  function formatCenterTime(totalSeconds) {
    const sec = Math.max(0, Math.round(totalSeconds || 0));
    if (sec === 0) return '0h 00m';
    const hours = Math.floor(sec / 3600);
    const minutes = Math.floor((sec % 3600) / 60);

    if (hours > 0) {
      return `${hours}h ${String(minutes).padStart(2, '0')}m`;
    }
    if (minutes > 0) {
      const remSec = sec % 60;
      return remSec > 0 ? `${minutes}m ${remSec}s` : `${minutes}m`;
    }
    return `${sec}s`;
  }

  function getTodayDateString() {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function formatPlatformName(domain) {
    if (!domain) return 'WEB MEDIA';
    const d = domain.toLowerCase();
    if (d.includes('youtube')) return 'YOUTUBE';
    if (d.includes('netflix')) return 'NETFLIX';
    if (d.includes('twitch')) return 'TWITCH';
    if (d.includes('hotstar') || d.includes('disney')) return 'DISNEY+ HOTSTAR';
    if (d.includes('primevideo')) return 'PRIME VIDEO';
    if (d.includes('spotify')) return 'SPOTIFY';
    return domain.toUpperCase();
  }

  function sumDomainSessions(list) {
    if (!Array.isArray(list)) return 0;
    return list.reduce((acc, curr) => acc + (curr.session_count || curr.sessionCount || curr.sessions || 0), 0);
  }

  function resolveHubPillSessions(hubAnalytics) {
    const primary = sumDomainSessions(hubAnalytics.domain_distribution);
    if (primary > 0) return primary;
    const allTimeDist = (Array.isArray(hubAnalytics.all_time_domain_distribution) && hubAnalytics.all_time_domain_distribution.length > 0)
      ? hubAnalytics.all_time_domain_distribution
      : (hubAnalytics.domain_distribution || []);
    return sumDomainSessions(allTimeDist);
  }

  function resolveLocalPillSessions(data, ctx, todayStats) {
    let totalSessions = todayStats.items.reduce((acc, curr) => acc + (curr.sessions || 0), 0);
    if (totalSessions > 0 || !data || !data.activityData || !data.activityData.domains) return totalSessions;
    const det = data.detectedBrowser || ctx.detectedBrowser || 'chrome';
    const rec = global.HubActivityReconciler;
    const includeLocal = rec ? rec.shouldIncludeLocalActivity(ctx.selectedBrowser, det)
      : (String(ctx.selectedBrowser || 'all').trim().toLowerCase() === 'all' || String(ctx.selectedBrowser || '').trim().toLowerCase() === String(det).trim().toLowerCase());
    if (!includeLocal) return 0;
    for (const entry of Object.values(data.activityData.domains)) {
      totalSessions += (entry.sessionCount || 0);
    }
    return totalSessions;
  }

  function applyStatsPillDom(ctx, todaySeconds, dailyAvgSeconds, totalSessions) {
    const pToday = document.getElementById('pillTodayTime');
    const pDaily = document.getElementById('pillDailyAvg');
    const pSessions = document.getElementById('pillSessionsCount');
    const pTodayHeader = document.getElementById('todayHeaderTimeText');
    const timeBadge = document.getElementById('todayHeaderTimeBadge');
    const formattedToday = formatCenterTime(todaySeconds);

    if (pToday) pToday.textContent = formattedToday;
    if (pTodayHeader) pTodayHeader.textContent = formattedToday;
    if (timeBadge) {
      const timeTitle = (ctx.currentLang === 'hi')
        ? `आज का कुल सक्रिय समय: ${formattedToday} (ट्रैकिंग देखने के लिए क्लिक करें)`
        : `Total Active Time Today: ${formattedToday} (Click to view Tracking)`;
      timeBadge.title = timeTitle;
      timeBadge.setAttribute('aria-label', timeTitle);
    }
    if (pDaily) pDaily.textContent = formatCenterTime(dailyAvgSeconds);
    if (pSessions) pSessions.textContent = String(totalSessions);
  }

  function renderStatsPills(data) {
    const ctx = getCtx();
    const proc = global.processDomainStats;
    const todayStats = typeof proc === 'function' ? proc(data, 'today') : { items: [], totalSeconds: 0 };
    const dailyStats = typeof proc === 'function' ? proc(data, 'daily') : { items: [], totalSeconds: 0 };
    let todaySeconds = todayStats.totalSeconds;
    let dailyAvgSeconds = dailyStats.totalSeconds;
    let totalSessions = 0;

    if (ctx.dataHubConnected && ctx.dataHubAnalytics) {
      const hubToday = (typeof ctx.dataHubAnalytics.today_seconds === 'number') ? ctx.dataHubAnalytics.today_seconds : todayStats.totalSeconds;
      todaySeconds = (ctx.selectedDomainCategory === 'all') ? Math.max(hubToday, todayStats.totalSeconds) : todayStats.totalSeconds;
      dailyAvgSeconds = (typeof ctx.dataHubAnalytics.daily_average_seconds === 'number') ? ctx.dataHubAnalytics.daily_average_seconds : dailyStats.totalSeconds;
      totalSessions = resolveHubPillSessions(ctx.dataHubAnalytics);
    } else {
      totalSessions = resolveLocalPillSessions(data, ctx, todayStats);
    }
    applyStatsPillDom(ctx, todaySeconds, dailyAvgSeconds, totalSessions);
  }

  const StatsPills = {
    isInternalDomain,
    getFaviconUrl,
    updateBrowserFilterOptions,
    escapeHtml,
    formatDuration,
    formatVideoTime,
    formatTime,
    formatCenterTime,
    getTodayDateString,
    formatPlatformName,
    renderStatsPills
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = StatsPills;
  }
  global.StatsPills = StatsPills;
  global.isInternalDomain = isInternalDomain;
  global.getFaviconUrl = getFaviconUrl;
  global.updateBrowserFilterOptions = updateBrowserFilterOptions;
  global.escapeHtml = escapeHtml;
  global.formatDuration = formatDuration;
  global.formatVideoTime = formatVideoTime;
  global.formatTime = formatTime;
  global.formatCenterTime = formatCenterTime;
  global.getTodayDateString = getTodayDateString;
  global.formatPlatformName = formatPlatformName;
  global.renderStatsPills = renderStatsPills;
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this);
