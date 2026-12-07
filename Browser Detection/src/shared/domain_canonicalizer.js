/**
 * Web Activity & Media Sentinel - Shared Domain Canonicalizer
 * Canonicalizes extension domain keys and coalesces domain telemetry maps.
 */

(function (global) {
  'use strict';

  const num = (v, d = 0) => Number(v) || d;
  const pickVal = (a, b, add) => (add ? num(a) + num(b) : Math.max(num(a), num(b)));

  function normalizeDomainLookupKey(domain) {
    return String(domain || '').trim().toLowerCase();
  }

  function getCanonicalExtensionLabel(domain) {
    const key = normalizeDomainLookupKey(domain);
    if (key === 'extension') return 'Extension';
    return null;
  }

  function canonicalizeTrackedDomainKey(domain) {
    const trimmed = String(domain || '').trim();
    if (!trimmed) return '';
    const key = normalizeDomainLookupKey(trimmed);
    if (key === 'dashboard') return 'dashboard';
    return getCanonicalExtensionLabel(trimmed) || trimmed;
  }

  function getFormatters() {
    if (global.SharedFormatters) return global.SharedFormatters;
    if (typeof require === 'function') {
      try { return require('./formatters.js'); } catch (_) { return null; }
    }
    return null;
  }

  function isInternalKey(dom) {
    const fmt = getFormatters();
    if (fmt?.isInternalDomain) return fmt.isInternalDomain(dom);
    const k = normalizeDomainLookupKey(dom);
    return k === 'dashboard' || k === 'extension' || k === 'newtab' ||
      k.startsWith('chrome://') || k.startsWith('edge://') || k.startsWith('about:');
  }

  function defaultFavicon(dom, getFav) {
    if (typeof getFav === 'function') return getFav(dom);
    const fmt = getFormatters();
    if (fmt?.getFaviconUrl) return fmt.getFaviconUrl(dom);
    return isInternalKey(dom)
      ? 'icons/icon32.png'
      : `https://www.google.com/s2/favicons?domain=${encodeURIComponent(dom)}&sz=32`;
  }

  function mergeHourlyBuckets(tBuckets, sBuckets, add) {
    const out = {};
    for (const [hr, b] of Object.entries(tBuckets || {})) {
      if (b && typeof b === 'object') out[hr] = { ...b };
    }
    for (const [hr, sb] of Object.entries(sBuckets || {})) {
      if (!sb || typeof sb !== 'object') continue;
      const tb = out[hr];
      if (!tb) { out[hr] = { ...sb }; continue; }
      const act = pickVal(tb.activeSeconds ?? tb.activeTime, sb.activeSeconds ?? sb.activeTime, add);
      const bg = pickVal(tb.backgroundMediaSeconds ?? tb.mediaTime, sb.backgroundMediaSeconds ?? sb.mediaTime, add);
      out[hr] = {
        ...tb, activeSeconds: act, activeTime: act,
        backgroundMediaSeconds: bg, mediaTime: bg,
        sessions: Math.max(num(tb.sessions), num(sb.sessions))
      };
    }
    return out;
  }

  function mergeDayEntry(td, sd, add) {
    if (!td) return { ...sd, ...(sd.hourlyBuckets ? { hourlyBuckets: mergeHourlyBuckets({}, sd.hourlyBuckets, false) } : {}) };
    if (!sd) return td;
    const tFg = td.foregroundSeconds !== undefined ? td.foregroundSeconds : td.seconds;
    const sFg = sd.foregroundSeconds !== undefined ? sd.foregroundSeconds : sd.seconds;
    const merged = {
      ...td,
      seconds: pickVal(td.seconds, sd.seconds, add),
      foregroundSeconds: pickVal(tFg, sFg, add),
      backgroundMediaSeconds: pickVal(td.backgroundMediaSeconds, sd.backgroundMediaSeconds, add),
      sessions: Math.max(num(td.sessions, 1), num(sd.sessions, 1))
    };
    if (td.hourlyBuckets || sd.hourlyBuckets) {
      merged.hourlyBuckets = mergeHourlyBuckets(td.hourlyBuckets, sd.hourlyBuckets, add);
    }
    return merged;
  }

  function mergeDays(tDays, sDays, add) {
    const out = {};
    for (const [k, d] of Object.entries(tDays || {})) {
      if (d && typeof d === 'object') out[k] = mergeDayEntry(null, d, false);
    }
    for (const [k, sd] of Object.entries(sDays || {})) {
      if (sd && typeof sd === 'object') out[k] = mergeDayEntry(out[k], sd, add);
    }
    return out;
  }

  function mergeDomainRecordShape(target, source, domainKey, options) {
    const opts = (options && typeof options === 'object')
      ? options
      : { isAdditive: Boolean(options), getFavicon: typeof arguments[4] === 'function' ? arguments[4] : null };
    if (!target && !source) return null;
    if (!source || typeof source !== 'object') return target;
    const add = Boolean(opts.isAdditive);
    const cat = isInternalKey(domainKey) ? 'internal' : (source.category || target?.category);
    const fav = source.favicon || target?.favicon || defaultFavicon(domainKey, opts.getFavicon);
    if (!target || typeof target !== 'object') {
      const cloned = { ...source, favicon: fav, days: mergeDays({}, source.days, false) };
      if (cat) cloned.category = cat;
      return cloned;
    }
    const tFg = target.foregroundSeconds !== undefined ? target.foregroundSeconds : target.totalSeconds;
    const sFg = source.foregroundSeconds !== undefined ? source.foregroundSeconds : source.totalSeconds;
    const merged = {
      ...target, favicon: fav,
      totalSeconds: pickVal(target.totalSeconds, source.totalSeconds, add),
      foregroundSeconds: pickVal(tFg, sFg, add),
      backgroundMediaSeconds: pickVal(target.backgroundMediaSeconds, source.backgroundMediaSeconds, add),
      sessionCount: Math.max(num(target.sessionCount, 1), num(source.sessionCount, 1)),
      lastActive: Math.max(num(target.lastActive), num(source.lastActive)),
      days: mergeDays(target.days, source.days, add)
    };
    if (cat) merged.category = cat;
    return merged;
  }

  function coalesceDomainMap(domainsObj, getFavicon) {
    const result = {};
    for (const [rawKey, rec] of Object.entries(domainsObj || {})) {
      const canon = canonicalizeTrackedDomainKey(rawKey);
      if (!canon || !rec || typeof rec !== 'object') continue;
      result[canon] = mergeDomainRecordShape(result[canon], rec, canon, { isAdditive: false, getFavicon });
    }
    return result;
  }

  function mergeStoredAndMemoryDomains(storedDomains, memoryDomains, mergePreloadFn) {
    const merged = coalesceDomainMap(storedDomains);
    if (!memoryDomains || typeof memoryDomains !== 'object') return merged;
    for (const [rawKey, memRec] of Object.entries(memoryDomains)) {
      const canon = canonicalizeTrackedDomainKey(rawKey);
      if (!canon || !memRec || typeof memRec !== 'object') continue;
      merged[canon] = (typeof mergePreloadFn === 'function')
        ? mergePreloadFn(merged[canon], memRec, canon)
        : mergeDomainRecordShape(merged[canon], memRec, canon, { isAdditive: true });
    }
    return merged;
  }

  function mergeDigestDomainTotal(prev, next) {
    if (!prev) return next;
    return {
      ...prev,
      activeTime: Math.max(num(prev.activeTime), num(next.activeTime)),
      sessions: Math.max(num(prev.sessions, 1), num(next.sessions, 1)),
      foregroundSeconds: Math.max(num(prev.foregroundSeconds), num(next.foregroundSeconds)),
      backgroundMediaSeconds: Math.max(num(prev.backgroundMediaSeconds), num(next.backgroundMediaSeconds)),
      favicon: prev.favicon || next.favicon || null,
      lastActive: next.lastActive ? Math.max(num(prev.lastActive), num(next.lastActive)) : prev.lastActive,
      isInternal: Boolean(prev.isInternal || next.isInternal),
      ratioPercent: prev.ratioPercent || next.ratioPercent || null
    };
  }

  const DomainCanonicalizer = Object.freeze({
    normalizeDomainLookupKey, getCanonicalExtensionLabel, canonicalizeTrackedDomainKey,
    mergeDomainRecordShape, coalesceDomainMap, mergeStoredAndMemoryDomains, mergeDigestDomainTotal
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = DomainCanonicalizer;
  global.DomainCanonicalizer = DomainCanonicalizer;
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this);
