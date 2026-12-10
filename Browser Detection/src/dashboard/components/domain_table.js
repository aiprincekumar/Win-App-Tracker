/**
 * Web Activity & Media Sentinel - Dashboard Domain Table Component
 * Sortable, searchable, paginated domain analytics data table.
 * Features 7 & 8: Starred/Pinned Domains, Inline Domain Annotations & Daily Time Budget Badges.
 * 100% W3C Trusted Types compliant (Zero innerHTML assignments).
 * 
 * Author: Atul Verma (aiprincekumar / aiprincekumar010100@gmail.com)
 */

(function (global) {
  'use strict';

  function filterAndPaginate(items, search = '', page = 1, pageSize = 15, options = {}) {
    if (!Array.isArray(items)) return { rows: [], totalRows: 0, totalPages: 1 };

    let filtered = items;
    const q = (search || '').toLowerCase().trim();
    if (q) {
      filtered = filtered.filter((it) => {
        if (!it || !it.domain) return false;
        if (it.domain.toLowerCase().includes(q)) return true;
        const note = (options.domainAnnotations && options.domainAnnotations[it.domain.toLowerCase()]) || it.note || '';
        if (note && note.toLowerCase().includes(q)) return true;
        return false;
      });
    }

    const totalRows = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
    const start = (page - 1) * pageSize;
    const rows = filtered.slice(start, start + pageSize);

    return { rows, totalRows, totalPages };
  }

  function clearElement(el) {
    if (!el) return;
    while (el.firstChild) {
      el.removeChild(el.firstChild);
    }
  }

  function hasActiveSelectionInNode(container, doc) {
    if (!container || !doc) return false;
    const win = doc.defaultView || (typeof window !== 'undefined' ? window : null);
    const sel = (win && typeof win.getSelection === 'function')
      ? win.getSelection()
      : (typeof global.getSelection === 'function' ? global.getSelection() : null);
    if (!sel || sel.isCollapsed || !sel.rangeCount || !String(sel).trim()) return false;
    const contains = (node) => Boolean(node && typeof container.contains === 'function' && container.contains(node));
    return contains(sel.anchorNode) || contains(sel.focusNode);
  }

  function buildCopyDomainButton(doc, displayDomain, options = {}) {
    const copyBtn = doc.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn-copy-domain';
    copyBtn.setAttribute('data-domain', displayDomain);
    copyBtn.setAttribute('aria-label', `Copy ${displayDomain}`);
    copyBtn.title = `Copy ${displayDomain}`;
    copyBtn.textContent = '📋';
    copyBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const nav = (doc.defaultView && doc.defaultView.navigator) || (typeof navigator !== 'undefined' ? navigator : null);
      const write = options.onCopyDomain || (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function'
        ? (txt) => nav.clipboard.writeText(txt)
        : null);
      Promise.resolve(write ? write(displayDomain) : null).then(() => {
        copyBtn.textContent = '✓';
        copyBtn.title = `Copied ${displayDomain}`;
        setTimeout(() => {
          copyBtn.textContent = '📋';
          copyBtn.title = `Copy ${displayDomain}`;
        }, 1200);
      }).catch(() => {});
    });
    return copyBtn;
  }

  function buildDomainTableRow(it, options = {}) {
    const doc = options.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return null;

    const formatDuration = typeof options.formatDuration === 'function' ? options.formatDuration : (s) => `${s}s`;
    const formatTimestamp = typeof options.formatTimestamp === 'function' ? options.formatTimestamp : (ts) => String(ts);
    const t = typeof options.t === 'function' ? options.t : (k, arg) => (arg !== undefined ? `${arg} sessions` : k);
    const isInternalDomain = typeof options.isInternalDomain === 'function' ? options.isInternalDomain : () => false;

    const domainLower = String(it.domain || '').toLowerCase();
    const displayDomain = domainLower === 'dashboard' ? 'dashboard' : (domainLower === 'extension' ? 'Extension' : (it.domain || ''));
    const isInternal = Boolean(it.isInternal || isInternalDomain(displayDomain));

    // Check Star / Pin State (Feature 7)
    const starredList = Array.isArray(options.starredDomains) ? options.starredDomains : [];
    const isStarred = Boolean(it.isStarred || starredList.includes(domainLower));

    // Check Domain Notes / Annotation (Feature 7)
    const notesMap = (options.domainAnnotations && typeof options.domainAnnotations === 'object') ? options.domainAnnotations : {};
    const noteText = notesMap[domainLower] || notesMap[displayDomain] || notesMap[it.domain] || it.note || '';
    const hasNote = Boolean(noteText && noteText.trim().length > 0);

    // Check Budget Status (Feature 8)
    const budgetStatus = it.budgetStatus || (options.getBudgetStatus && options.getBudgetStatus(displayDomain, it.computedSeconds)) || null;

    const tr = doc.createElement('tr');
    if (isStarred) {
      tr.classList.add('row-starred');
    }

    // 1. Column Domain
    const tdDomain = doc.createElement('td');
    tdDomain.className = 'col-domain';

    const cellDiv = doc.createElement('div');
    cellDiv.className = 'domain-cell';

    // Star / Pin Button (Feature 7)
    const starBtn = doc.createElement('button');
    starBtn.type = 'button';
    starBtn.className = 'btn-star-domain' + (isStarred ? ' starred' : '');
    starBtn.setAttribute('data-domain', displayDomain);
    starBtn.setAttribute('aria-label', isStarred ? 'Unstar ' + displayDomain : 'Star ' + displayDomain);
    starBtn.title = isStarred ? 'Pinned to top (Click to unpin)' : 'Click to pin to top';
    starBtn.textContent = '⭐';
    if (typeof options.onToggleStar === 'function') {
      starBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        options.onToggleStar(displayDomain);
      });
    }

    const favImg = doc.createElement('img');
    const rawFav = typeof it.favicon === 'string' && /^icons\/(icon\d+\.png)$/i.test(it.favicon.trim()) ? `../${it.favicon.trim()}` : it.favicon;
    favImg.src = isInternal ? '../icons/icon32.png' : (rawFav || '../icons/icon32.png');
    favImg.alt = '';
    favImg.className = 'domain-fav';
    favImg.addEventListener('error', () => {
      favImg.src = '../icons/icon32.png';
    }, { once: true });
    cellDiv.appendChild(favImg);

    const nameSpan = doc.createElement('span');
    nameSpan.className = 'domain-name-text';
    nameSpan.textContent = displayDomain;
    cellDiv.appendChild(nameSpan);

    // Note Action Button (Feature 7)
    const noteBtn = doc.createElement('button');
    noteBtn.type = 'button';
    noteBtn.className = 'btn-domain-note' + (hasNote ? ' has-note' : '');
    noteBtn.setAttribute('data-domain', displayDomain);
    noteBtn.setAttribute('aria-label', hasNote ? 'Edit note for ' + displayDomain : 'Add note for ' + displayDomain);
    noteBtn.title = hasNote ? `Note: ${noteText}` : 'Add project note';
    noteBtn.textContent = '📝';
    if (typeof options.onEditNote === 'function') {
      noteBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        options.onEditNote(displayDomain);
      });
    }

    // Restored: Sleek Hover Action Cluster for Star, Copy & Notes
    const quickActions = doc.createElement('div');
    quickActions.className = 'cell-quick-actions';
    quickActions.appendChild(starBtn);
    quickActions.appendChild(buildCopyDomainButton(doc, displayDomain, options));
    quickActions.appendChild(noteBtn);
    cellDiv.appendChild(quickActions);

    // Badges: Extension, Internal
    if (domainLower === 'extension') {
      const extBadge = doc.createElement('span');
      extBadge.className = 'badge-tag badge-extension';
      extBadge.title = 'Extension Page';
      extBadge.textContent = '🧩 Extension';
      cellDiv.appendChild(extBadge);
    } else if (isInternal) {
      const internalBadge = doc.createElement('span');
      internalBadge.className = 'badge-tag badge-internal';
      internalBadge.title = 'Internal Browser Scheme';
      internalBadge.textContent = '⚙️ Internal';
      cellDiv.appendChild(internalBadge);
    }

    // Daily Time Budget Status Badge (Feature 8)
    if (budgetStatus) {
      if (budgetStatus.reached) {
        const reachedBadge = doc.createElement('span');
        reachedBadge.className = 'badge-budget-reached';
        reachedBadge.title = `Daily limit reached (${budgetStatus.budgetMinutes}m)`;
        reachedBadge.textContent = '🛑 Limit Reached';
        cellDiv.appendChild(reachedBadge);
      } else if (budgetStatus.warning80) {
        const warnBadge = doc.createElement('span');
        warnBadge.className = 'badge-budget-warning';
        warnBadge.title = `80% of daily limit consumed (${budgetStatus.budgetMinutes}m)`;
        warnBadge.textContent = '⚠️ 80% Limit';
        cellDiv.appendChild(warnBadge);
      }
    }

    // Inline Note Preview (Feature 7)
    if (hasNote) {
      const notePreview = doc.createElement('span');
      notePreview.className = 'domain-note-preview';
      notePreview.title = noteText;
      notePreview.textContent = `📌 ${noteText}`;
      cellDiv.appendChild(notePreview);
    }

    tdDomain.appendChild(cellDiv);

    // 2. Column Category (Feature 2: Productivity Classifier)
    const tdCategory = doc.createElement('td');
    tdCategory.className = 'col-category';

    const catSelect = doc.createElement('select');
    catSelect.className = 'domain-cat-select styled-select badge-productivity';
    catSelect.setAttribute('data-domain', displayDomain);
    catSelect.setAttribute('aria-label', `Category for ${displayDomain}`);

    const getCategoryFn = typeof options.getDomainCategory === 'function'
      ? options.getDomainCategory
      : ((typeof globalThis !== 'undefined' && globalThis.TemporalProductivityFeature)
        ? globalThis.TemporalProductivityFeature.getDomainCategory
        : () => 'work');

    const assignedCat = it.category || getCategoryFn(displayDomain, options.domainCategoryOverrides);
    if (catSelect.classList && typeof catSelect.classList.add === 'function') {
      catSelect.classList.add(`badge-cat-${assignedCat || 'work'}`);
    } else {
      catSelect.className += ` badge-cat-${assignedCat || 'work'}`;
    }

    const catList = [
      { id: 'work', key: 'cat_work', label: '💼 Work & Dev' },
      { id: 'learning', key: 'cat_learning', label: '📚 Learning & Research' },
      { id: 'entertainment', key: 'cat_entertainment', label: '🎮 Entertainment & Media' },
      { id: 'social', key: 'cat_social', label: '💬 Social & Chat' },
      { id: 'utility', key: 'cat_utility', label: '⚙️ Utilities & Tools' }
    ];

    catList.forEach((c) => {
      const opt = doc.createElement('option');
      opt.value = c.id;
      opt.textContent = typeof t === 'function' ? t(c.key) : c.label;
      if (c.id === assignedCat) {
        opt.selected = true;
      }
      catSelect.appendChild(opt);
    });

    if (typeof options.onCategoryChange === 'function') {
      catSelect.addEventListener('change', (e) => {
        catSelect.className = `domain-cat-select styled-select badge-productivity badge-cat-${e.target.value}`;
        options.onCategoryChange(displayDomain, e.target.value);
      });
    } else if (typeof globalThis !== 'undefined' && typeof globalThis.handleCategoryOverride === 'function') {
      catSelect.addEventListener('change', (e) => {
        globalThis.handleCategoryOverride(displayDomain, e.target.value);
      });
    }

    tdCategory.appendChild(catSelect);

    // 3. Column Time
    const tdTime = doc.createElement('td');
    tdTime.className = 'col-time';

    const timeMain = doc.createElement('span');
    timeMain.className = 'time-cell-main';
    timeMain.textContent = formatDuration(it.computedSeconds || 0);

    const dualPills = doc.createElement('div');
    dualPills.className = 'time-dual-pills';

    const pillFg = doc.createElement('span');
    pillFg.className = 'pill-mini-fg';
    pillFg.title = 'Foreground Active Time';
    pillFg.textContent = `🖥️ ${formatDuration(it.foregroundSeconds || 0)}`;

    const pillBg = doc.createElement('span');
    pillBg.className = 'pill-mini-bg';
    pillBg.title = 'Background Media Playback Time';
    pillBg.textContent = `🎵 ${formatDuration(it.backgroundMediaSeconds || 0)}`;

    dualPills.appendChild(pillFg);
    dualPills.appendChild(pillBg);
    tdTime.appendChild(timeMain);
    tdTime.appendChild(dualPills);

    // 4. Column Ratio
    const tdRatio = doc.createElement('td');
    tdRatio.className = 'col-ratio';

    const ratioWrapper = doc.createElement('div');
    ratioWrapper.className = 'table-ratio-wrapper';

    const ratioTrack = doc.createElement('div');
    ratioTrack.className = 'table-ratio-track';

    const ratioFill = doc.createElement('div');
    ratioFill.className = 'table-ratio-fill';
    ratioFill.style.width = `${it.ratioPercent || 0}%`;
    ratioTrack.appendChild(ratioFill);

    const ratioPct = doc.createElement('span');
    ratioPct.className = 'table-ratio-pct';
    ratioPct.textContent = `${it.ratioPercent || 0}%`;

    ratioWrapper.appendChild(ratioTrack);
    ratioWrapper.appendChild(ratioPct);
    tdRatio.appendChild(ratioWrapper);

    // 5. Column Sessions
    const tdSessions = doc.createElement('td');
    tdSessions.className = 'col-sessions';

    const sessionsBadge = doc.createElement('span');
    sessionsBadge.className = 'badge-tag';
    sessionsBadge.textContent = t('session_unit', it.sessions || 1);
    tdSessions.appendChild(sessionsBadge);

    // 6. Column Last Active
    const tdLast = doc.createElement('td');
    tdLast.className = 'col-last';

    const lastSpan = doc.createElement('span');
    lastSpan.className = 'time-last-active';
    lastSpan.textContent = formatTimestamp(it.lastActive);
    tdLast.appendChild(lastSpan);

    tr.appendChild(tdDomain);
    tr.appendChild(tdCategory);
    tr.appendChild(tdTime);
    tr.appendChild(tdRatio);
    tr.appendChild(tdSessions);
    tr.appendChild(tdLast);

    return tr;
  }

  function renderDomainTable(tbody, countBadge, emptyBox, items, options = {}) {
    if (!tbody) return;
    const doc = options.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return;

    if (hasActiveSelectionInNode(tbody, doc)) {
      if (countBadge && Array.isArray(items)) countBadge.textContent = tFallback(options.t, items.length);
      return;
    }

    clearElement(tbody);

    const t = typeof options.t === 'function' ? options.t : (k, arg) => (arg !== undefined ? `${arg} domains` : k);
    const domainSearchQuery = options.searchQuery || '';
    const selectedTrackingMode = options.trackingMode || 'all';

    if (!Array.isArray(items) || items.length === 0) {
      if (countBadge) countBadge.textContent = t('domain_count_suffix', 0);
      if (emptyBox) {
        emptyBox.classList.remove('hidden');
        const emptyIconEl = emptyBox.querySelector('.empty-icon');
        const emptyTextEl = doc.getElementById ? doc.getElementById('txtDomainEmpty') : emptyBox.querySelector('.empty-text');
        if (domainSearchQuery) {
          if (emptyIconEl) emptyIconEl.textContent = '🔍';
          if (emptyTextEl) emptyTextEl.textContent = t('no_matching_domain');
        } else if (selectedTrackingMode === 'background_media') {
          if (emptyIconEl) emptyIconEl.textContent = '🎵';
          if (emptyTextEl) emptyTextEl.textContent = t('empty_bg_media');
        } else if (selectedTrackingMode === 'foreground') {
          if (emptyIconEl) emptyIconEl.textContent = '🖥️';
          if (emptyTextEl) emptyTextEl.textContent = t('empty_foreground');
        } else {
          if (emptyIconEl) emptyIconEl.textContent = '🌐';
          if (emptyTextEl) emptyTextEl.textContent = t('domain_empty');
        }
      }
      return;
    }

    if (emptyBox) emptyBox.classList.add('hidden');
    if (countBadge) countBadge.textContent = t('domain_count_suffix', items.length);

    // Apply Star / Pin ordering: Starred domains pinned to top (Feature 7)
    let displayList = items;
    if (Array.isArray(options.starredDomains) && options.starredDomains.length > 0) {
      const starred = [];
      const unstarred = [];
      displayList.forEach(it => {
        const domLower = String(it.domain || '').toLowerCase();
        if (options.starredDomains.includes(domLower)) {
          starred.push(it);
        } else {
          unstarred.push(it);
        }
      });
      displayList = starred.concat(unstarred);
    }

    displayList.forEach((it) => {
      const tr = buildDomainTableRow(it, options);
      if (tr) tbody.appendChild(tr);
    });
  }

  function tFallback(tFn, count) {
    return typeof tFn === 'function' ? tFn('domain_count_suffix', count) : `${count} domains`;
  }

  const DomainTable = {
    filterAndPaginate,
    buildDomainTableRow,
    renderDomainTable,
    hasActiveSelectionInNode
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = DomainTable;
  }
  global.DomainTable = DomainTable;
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this);
