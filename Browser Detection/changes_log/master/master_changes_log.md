 Browser Detection - Master Changes Log (Universal Rule 6)

> **Project:** Web Activity & Media Sentinel (`c:\Users\Atul Verma\Desktop\Win App Tracker\Browser Detection`)  
> **Maintainer:** Atul Verma (`aiprincekumar` / `aiprincekumar010100@gmail.com`)

---

## [2026-12-08 02:12:00 IST] `DASHDBL001` — `TASK-DASHBOARD-DOUBLE-TIME-COUNTING-001`
- **Authorization Token:** `AUTH-MGR-20261208-DASHDBL-QA1` / `AUTH-MGR-20261208-DASHDBL-SYNC1`
- **Type:** `fix(telemetry)` — Canonical `'dashboard'` Tracking, Legacy `'Dashboard'` Coalescing & Monotonic Polling Floor
- **Summary:**
  - Created `src/shared/domain_canonicalizer.js` (`178` L, `7,697` B, `BOM=True`) and updated `src/shared/formatters.js` (`145` L), `background.js` (`6,977` L), `dashboard/dashboard.html` (`2,776` L), `dashboard/dashboard.js` (`13,375` L), `popup/popup.html` (`1,387` L), `src/popup/tabs/tab_tracking.js` (`477` L `< 500`), `src/dashboard/components/domain_table.js` (`373` L, zero `innerHTML`), `src/dashboard/features/backup_hub_digest_feature.js` (`2,636` L), and `src/dashboard/palette/omni_palette.js` (`388` L) to track, store, merge, and render the extension dashboard strictly under lowercase `'dashboard'` (`⚙️ Internal` / `⚙️ Int`), removing separate `'Dashboard'` / `'🧩 Dashboard'` entries completely and coalescing legacy `'Dashboard'` keys into `'dashboard'` via `Math.max` (while keeping `'Extension'` / `🧩 Extension` for non-dashboard extension pages).
  - Added `applyMonotonicSessionAnchor` in `src/background/telemetry/foreground_tracking_guard.js` (`157` L) and enforced a `getIntervalStartTime()` monotonic floor in `src/background/telemetry/timestamp_reconciliation.js` (`480` L `< 500`, `24,562` B `< 24,576`) during rapid 1.5s Dashboard `GET_DASHBOARD_DATA` polling while keeping **0 diff lines** in `commitBackgroundMediaDelta`/`trackMediaSession`/`finalizeMediaSession`.
  - Authored 6-battery `tests/test_dashboard_double_time_counting.js` (`477` L, `24,348` B) and aligned `tests/test_timer_and_dual_media_tracking.js`, `tests/test_table_export_exact_parity.js`, and `tests/test_export_domain_category_parity.js`; certified `GRADE_A_PLUS` (**137/137 PASSED** in `node run_all_tests.js`, `463.03s`, `exit 0`; `6/6` in `test_dashboard_double_time_counting.js`, `exit 0`; `14/14` `node --check` PASS; `16/16` single UTF-8 BOM; `0` `'Dashboard'`/`'🧩 Dashboard'` occurrences in dashboard/popup JS; `0` `gitleaks` leaks across 346 commits & `--no-git`).
- **Entry Record:** [`entries/2026-12-08/change_DASHDBL001_2026-12-08_02-12-00.md`](../entries/2026-12-08/change_DASHDBL001_2026-12-08_02-12-00.md)

## [2026-11-26 03:46:00 IST] `BFCACHE001` — `TASK-BFCACHE-PORT-LASTERROR-FIX-001`
- **Authorization Token:** `AUTH-MGR-20261126-BFCACHE-LASTERROR-001` / `AUTH-MGR-20261126-BFCACHE-QA-001`
- **Type:** `fix(ipc)` — BFCache Port Disconnect `runtime.lastError` Consumption & Messaging Hardening
- **Summary:**
  - Added `consumeRuntimeLastError()` and drained `runtime.lastError` in `port.onDisconnect` across `src/background/telemetry/timestamp_reconciliation.js` (`479` lines, `24,396` B), `background.js` (`runtime.onConnect` fallback), and `content_media.js` (`consumeKeepaliveLastError()`).
  - Hardened `pagehide` / `pageshow` (`event.persisted`) BFCache keepalive lifecycle in `content_media.js` with `isPageInBfcache` freeze gating, pre-freeze final flush, and backoff reset on BFCache restore.
  - Hardened `sendMessage`, `tabs.sendMessage`, `sendNativeMessage`, and `tabs.query` callbacks + Promise rejections across `background.js`, `popup/popup.js`, `dashboard/dashboard.js`, `src/background/handlers/tab_listeners.js`, `src/content/bridge/runtime_client.js`, `src/core/safe-messaging.js`, `src/dashboard/audio/audio_lab_controller.js`, `src/dashboard/features/media_deck_visualizer_feature.js`, `src/popup/services/*`, and `src/popup/tabs/*` while keeping **0 diff lines** in `commitBackgroundMediaDelta` & background media accounting loops.
  - Added 5-battery regression suite (`tests/test_bfcache_port_lasterror_regression.js`, `321` lines) and aligned `tests/test_media_controls_and_fullscreen_fix.js`; certified **130/130 PASSED** (`node run_all_tests.js`, `37.29s`, Exit Code `0`), `node --check` PASS, BOM PASS, and `0` leaks in `gitleaks`.
- **Entry Record:** [`entries/2026-11-26/change_BFCACHE001_2026-11-26_03-46-00.md`](../entries/2026-11-26/change_BFCACHE001_2026-11-26_03-46-00.md)

## [2026-11-25 02:46:00 IST] `SVGCLASS001` — `TASK-SVG-CLASSNAME-FIX-001`
- **Authorization Token:** `AUTH-MGR-20261125-SVGCLASS-001`
- **Type:** `fix(dashboard)` — `SVGElement.className` Getter-Only `TypeError` in `renderProductivityGauge`
- **Summary:**
  - Replaced `circle.className = ...` with `circle.setAttribute('class', \`gauge-progress tier-${resolvedTier}\`);` on `#gaugeProgressCircle` (`SVGCircleElement`) in `dashboard/dashboard.js` (`L2690`) and `src/dashboard/features/temporal_productivity_feature.js` (`L788`) with 0 net line growth.
  - Audited 226 `.className =` sites across `dashboard/` and `src/dashboard/` confirming 0 other SVG targets.
  - Added 4-battery strict getter-only SVG mock regression suite (`tests/test_svg_classname_regression.js`, `205` lines); certified **129/129 PASSED** (`node run_all_tests.js`, `36.39s`, Exit Code `0`), `node --check` PASS, BOM PASS, and `0` leaks in `gitleaks`.
- **Entry Record:** [`entries/2026-11-25/change_SVGCLASS001_2026-11-25_02-46-00.md`](../entries/2026-11-25/change_SVGCLASS001_2026-11-25_02-46-00.md)

## [2026-11-25 02:30:00 IST] `FGTRACKING001` — `TASK-FOREGROUND-TRACKING-FIX-001`
- **Authorization Token:** `AUTH-MGR-20261125-FGTRACKING-001`
- **Type:** `fix(telemetry)` — Foreground & Active Tab Time Tracking Undercounting Overhaul (`RC-01` through `RC-09`)
- **Summary:**
  - Restored synchronous classic MV3 service worker module hydration via `importScripts` (`manifest.json`, `background.js`).
  - Raised default passive reading idle threshold from `60s` to `300s` (`background.js`, `dashboard/dashboard.html`, `foreground_tracking_guard.js`).
  - Added `active_session_resilience.js` and `foreground_tracking_guard.js` for serialized `idle.onStateChanged`, startup `QUERY_PAGE_MEDIA` hydration, `isFinalFlush` outgoing tab credit, and non-clobber DevTools/background window guards.
  - Added `tabFrameMediaMap` in `background.js` so idle/ad frames never clobber playing embedded video iframes, while preserving **0 diff lines** in `commitBackgroundMediaDelta` & background media accounting loops.
  - Hardened `content_media.js` keepalive reconnect cleanup & overdue catchup heartbeats, and unified 7 UTC date fallbacks in `dashboard/dashboard.js` to local `formatYMD(new Date())`.
  - Added standalone suites `tests/test_foreground_all_websites_tracking_fix.js` & `tests/test_foreground_tracking_undercounting.js`; certified **128/128 PASSED** (`node run_all_tests.js`, Exit Code `0`) and `0` leaks in `gitleaks`.
- **Entry Record:** [`entries/2026-11-25/change_FGTRACKING001_2026-11-25_02-30-00.md`](../entries/2026-11-25/change_FGTRACKING001_2026-11-25_02-30-00.md)
