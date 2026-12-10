/**
 * Web Activity & Media Sentinel - Multi-Browser Filter Subsystem
 * Coordinates browser dropdown filtering across Chrome, Edge, Firefox, Brave, and Opera.
 * Handles domain search query filtering, category classification, and offline status annotations.
 * 
 * Author: Atul Verma (aiprincekumar / aiprincekumar010100@gmail.com)
 */

(function (global) {
  'use strict';

  const BROWSER_OPTIONS = Object.freeze([
    { value: 'all', label: 'All Browsers' },
    { value: 'chrome', label: 'Google Chrome' },
    { value: 'edge', label: 'Microsoft Edge' },
    { value: 'firefox', label: 'Mozilla Firefox' },
    { value: 'brave', label: 'Brave Browser' },
    { value: 'opera', label: 'Opera' }
  ]);

  function normalizeBrowserType(browser, fallback = 'all') {
    if (typeof browser !== 'string') return fallback;
    const raw = browser.trim().toLowerCase();
    if (!raw || raw === 'all browsers' || raw === 'all') return fallback;
    if (raw === 'google chrome' || raw === 'chrome') return 'chrome';
    if (raw === 'microsoft edge' || raw === 'edge' || raw === 'edg') return 'edge';
    if (raw === 'mozilla firefox' || raw === 'firefox') return 'firefox';
    if (raw === 'brave browser' || raw === 'brave') return 'brave';
    if (raw === 'opera' || raw === 'opr') return 'opera';
    return /^[a-z0-9_-]{2,32}$/.test(raw) ? raw : fallback;
  }

  function normalizeTrackingMode(mode) {
    if (typeof mode !== 'string') return 'all';
    const raw = mode.trim().toLowerCase();
    if (!raw || raw === 'all' || raw === 'combined') return 'all';
    if (raw === 'foreground' || raw === 'background_media') return raw;
    return 'all';
  }

  function normalizeDomainCategory(category) {
    if (typeof category !== 'string') return 'all';
    const raw = category.trim().toLowerCase();
    if (raw === 'web' || raw === 'internal' || raw === 'all') return raw;
    return 'all';
  }

  function shouldIncludeLocalBrowserData(selectedBrowser, detectedBrowser = 'chrome') {
    const sel = normalizeBrowserType(selectedBrowser, 'all');
    if (sel === 'all') return true;
    const det = normalizeBrowserType(detectedBrowser, 'chrome');
    return sel === det;
  }

  function getBrowserOptions() {
    return BROWSER_OPTIONS;
  }

  function filterRecordsByBrowser(records, browser) {
    if (!Array.isArray(records)) return [];
    const target = normalizeBrowserType(browser, 'all');
    if (!target || target === 'all') {
      return records;
    }
    return records.filter((r) => {
      if (!r || typeof r !== 'object') return false;
      const recBrowser = normalizeBrowserType(r.browser_type || r.browser, '');
      return recBrowser === target;
    });
  }

  function filterDomainsBySearch(items, query) {
    if (!Array.isArray(items)) return [];
    const q = (query || '').toLowerCase().trim();
    if (!q) return items;
    return items.filter((it) => it && it.domain && it.domain.toLowerCase().includes(q));
  }

  function filterByCategory(items, category, isInternalFn) {
    if (!Array.isArray(items) || !category || category === 'all') return items || [];
    const checkInternal = typeof isInternalFn === 'function' ? isInternalFn : () => false;
    return items.filter((it) => {
      const isInternal = Boolean(it.isInternal || checkInternal(it.domain));
      if (category === 'web') return !isInternal;
      if (category === 'internal') return isInternal;
      return true;
    });
  }

  function sortDomains(items, sortMode = 'time_desc') {
    if (!Array.isArray(items)) return [];
    const copy = items.slice();
    switch (sortMode) {
      case 'time_asc':
        copy.sort((a, b) => (a.computedSeconds || 0) - (b.computedSeconds || 0));
        break;
      case 'sessions_desc':
        copy.sort((a, b) => (b.sessions || 0) - (a.sessions || 0));
        break;
      case 'name_asc':
        copy.sort((a, b) => String(a.domain || '').localeCompare(String(b.domain || '')));
        break;
      case 'time_desc':
      default:
        copy.sort((a, b) => (b.computedSeconds || 0) - (a.computedSeconds || 0));
        break;
    }
    return copy;
  }

  function annotateBrowserOptionsForOffline(selectEl, isConnected, detectedBrowser = 'chrome') {
    if (!selectEl || !selectEl.options) return;
    const det = normalizeBrowserType(detectedBrowser, 'chrome');
    for (let i = 0; i < selectEl.options.length; i++) {
      const opt = selectEl.options[i];
      const cleanText = opt.text.replace(/\s*\[Hub Offline\]/g, '').trim();
      const optVal = normalizeBrowserType(opt.value, 'all');
      if (!isConnected) {
        if (optVal !== 'all' && optVal !== det) {
          opt.text = `${cleanText} [Hub Offline]`;
        } else {
          opt.text = cleanText;
        }
      } else {
        opt.text = cleanText;
      }
    }
  }

  const BrowserFilter = {
    BROWSER_OPTIONS,
    normalizeBrowserType,
    normalizeTrackingMode,
    normalizeDomainCategory,
    shouldIncludeLocalBrowserData,
    getBrowserOptions,
    filterRecordsByBrowser,
    filterDomainsBySearch,
    filterByCategory,
    sortDomains,
    annotateBrowserOptionsForOffline
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = BrowserFilter;
  }
  global.BrowserFilter = BrowserFilter;
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this);
