/**
 * Browser Detection / popup/popup.js
 * Multi-Tab Interactive Glassmorphic Dashboard, Dynamic Status Sentinel & Live Media Controller
 * Features:
 *   - 2 Multi-Tabs System (Tab 1: Live Media Player, Tab 2: Time Tracking)
 *   - "Switch to Media Tab" 1-click focus action (JUMP_TO_MEDIA_TAB)
 *   - Pure English by Default & Centralized Language System (EN / HI sync via chrome.storage.local)
 *   - Single dynamic status button (Playing / Paused / Buffering / Muted / Stopped / Idle)
 *   - Full video title display (multi-line, no cutting/ellipsis)
 *   - Video progress bar with exact numerical time and percentage + click-to-seek
 *   - Interactive Volume Progress Bar with click & drag scrubbing + mute indicator
 *   - Full media telemetry badges and quick controls
 *   - Circular Donut chart and domain breakdown
 * Author: Atul Verma (aiprincekumar / aiprincekumar010100@gmail.com)
 */

'use strict';

const browserAPI = typeof globalThis.browser !== 'undefined' && globalThis.browser.runtime 
  ? globalThis.browser 
  : globalThis.chrome;

// Suppress benign connection errors when service worker wakes/sleeps
if (typeof globalThis !== 'undefined' && typeof globalThis.addEventListener === 'function') {
  globalThis.addEventListener('unhandledrejection', (event) => {
    const msg = (event && event.reason && (event.reason.message || String(event.reason))) || '';
    if (
      msg.includes('Could not establish connection') ||
      msg.includes('Receiving end does not exist') ||
      msg.includes('message port closed') ||
      msg.includes('Extension context invalidated')
    ) {
      if (typeof event.preventDefault === 'function') event.preventDefault();
    }
  });
}

function safePopupRuntimeSendMessage(message, callback) {
  try {
    if (browserAPI && browserAPI.runtime && typeof browserAPI.runtime.sendMessage === 'function') {
      const p = browserAPI.runtime.sendMessage(message, (res) => {
        let err = null;
        try { err = browserAPI.runtime ? browserAPI.runtime.lastError : null; } catch (_) {}
        if (typeof callback === 'function') {
          try { callback(res, err); } catch (_) {}
        }
      });
      if (p && typeof p.catch === 'function') p.catch(() => {});
      return p;
    }
  } catch (_) {}
  return null;
}

function safePopupTabSendMessage(tabId, message, callback) {
  try {
    if (tabId && browserAPI && browserAPI.tabs && typeof browserAPI.tabs.sendMessage === 'function') {
      const p = browserAPI.tabs.sendMessage(tabId, message, (res) => {
        let err = null;
        try { err = browserAPI.runtime ? browserAPI.runtime.lastError : null; } catch (_) {}
        if (typeof callback === 'function') {
          try { callback(res, err); } catch (_) {}
        }
      });
      if (p && typeof p.catch === 'function') p.catch(() => {});
      return p;
    }
  } catch (_) {}
  return null;
}

function safePopupTabsQuery(queryInfo, callback) {
  try {
    if (browserAPI && browserAPI.tabs && typeof browserAPI.tabs.query === 'function') {
      const p = browserAPI.tabs.query(queryInfo, (tabs) => {
        let err = null;
        try { err = browserAPI.runtime ? browserAPI.runtime.lastError : null; } catch (_) {}
        if (typeof callback === 'function') {
          try { callback(err ? [] : (tabs || []), err); } catch (_) {}
        }
      });
      if (p && typeof p.catch === 'function') p.catch(() => {});
      return p;
    }
  } catch (_) {}
  return null;
}

// =============================================================================
// Modular Popup Subsystems (src/popup/)
// =============================================================================
function _safeRequire(relPath1, relPath2) {
  if (typeof require !== 'function') return null;
  try {
    return require(relPath1);
  } catch (_) {
    try {
      return require(relPath2);
    } catch (__) {
      return null;
    }
  }
}

const _PopupState = (typeof globalThis !== 'undefined' && globalThis.PopupState) ? globalThis.PopupState : _safeRequire('./src/popup/state/popup_state.js', '../src/popup/state/popup_state.js');
const _TabQuick = (typeof globalThis !== 'undefined' && globalThis.TabQuick) ? globalThis.TabQuick : _safeRequire('./src/popup/tabs/tab_quick.js', '../src/popup/tabs/tab_quick.js');
const _TabMedia = (typeof globalThis !== 'undefined' && globalThis.TabMedia) ? globalThis.TabMedia : _safeRequire('./src/popup/tabs/tab_media.js', '../src/popup/tabs/tab_media.js');
const _TabAutomations = (typeof globalThis !== 'undefined' && globalThis.TabAutomations) ? globalThis.TabAutomations : _safeRequire('./src/popup/tabs/tab_automations.js', '../src/popup/tabs/tab_automations.js');
const _TabWellness = (typeof globalThis !== 'undefined' && globalThis.TabWellness) ? globalThis.TabWellness : _safeRequire('./src/popup/tabs/tab_wellness.js', '../src/popup/tabs/tab_wellness.js');
const _TabAudio = (typeof globalThis !== 'undefined' && globalThis.TabAudio) ? globalThis.TabAudio : _safeRequire('./src/popup/tabs/tab_audio.js', '../src/popup/tabs/tab_audio.js');
const _TabSettings = (typeof globalThis !== 'undefined' && globalThis.TabSettings) ? globalThis.TabSettings : _safeRequire('./src/popup/tabs/tab_settings.js', '../src/popup/tabs/tab_settings.js');
const _HeaderBadges = (typeof globalThis !== 'undefined' && globalThis.HeaderBadges) ? globalThis.HeaderBadges : _safeRequire('./src/popup/components/header_badges.js', '../src/popup/components/header_badges.js');
const _DataHubService = (typeof globalThis !== 'undefined' && globalThis.DataHubService) ? globalThis.DataHubService : _safeRequire('./src/popup/services/data_hub_service.js', '../src/popup/services/data_hub_service.js');
const _FeatureRegistry = (typeof globalThis !== 'undefined' && globalThis.SentinelFeatureRegistry) ? globalThis.SentinelFeatureRegistry : _safeRequire('./src/core/feature_registry.js', '../src/core/feature_registry.js');
const _PopupFeatureManager = (typeof globalThis !== 'undefined' && globalThis.PopupFeatureManager) ? globalThis.PopupFeatureManager : _safeRequire('./src/popup/features/popup_feature_manager.js', '../src/popup/features/popup_feature_manager.js');
const _FocusModeToggle = (typeof globalThis !== 'undefined' && globalThis.FocusModeToggle) ? globalThis.FocusModeToggle : _safeRequire('./src/popup/features/focus_mode_toggle.js', '../src/popup/features/focus_mode_toggle.js');

if (typeof window !== 'undefined') {
  window.__SentinelPopupModules = {
    PopupState: _PopupState,
    TabQuick: _TabQuick,
    TabMedia: _TabMedia,
    TabAutomations: _TabAutomations,
    TabWellness: _TabWellness,
    TabAudio: _TabAudio,
    TabSettings: _TabSettings,
    HeaderBadges: _HeaderBadges,
    DataHubService: _DataHubService,
    FeatureRegistry: _FeatureRegistry,
    PopupFeatureManager: _PopupFeatureManager,
    FocusModeToggle: _FocusModeToggle
  };
}

// Color palette for donut slices and domain bars
const PALETTE = [
  '#10b981', // Emerald
  '#06b6d4', // Cyan
  '#8b5cf6', // Violet
  '#f59e0b', // Amber
  '#f43f5e', // Rose
  '#3b82f6', // Blue
  '#64748b'  // Muted Slate (Others)
];

const CIRCUMFERENCE = 2 * Math.PI * 76; // r = 76 -> ~477.52

// Strict 0.25x speed stepping ladder (0.25x min, 2.0x max per user specification)
const SPEED_LADDER = [0.25, 0.50, 0.75, 1.0, 1.25, 1.50, 1.75, 2.0];

function calculateNextLadderSpeed(currentSpeed, direction) {
  const cur = (typeof currentSpeed === 'number' && !isNaN(currentSpeed) && currentSpeed > 0)
    ? Math.round(currentSpeed * 100) / 100
    : 1.0;

  let closestIdx = 3; // default 1.0
  let minDiff = Infinity;
  for (let i = 0; i < SPEED_LADDER.length; i++) {
    const diff = Math.abs(SPEED_LADDER[i] - cur);
    if (diff < minDiff) {
      minDiff = diff;
      closestIdx = i;
    }
  }

  let nextIdx;
  if (direction === 'down' || direction === -1) {
    nextIdx = Math.max(0, closestIdx - 1);
  } else {
    nextIdx = Math.min(SPEED_LADDER.length - 1, closestIdx + 1);
  }
  return SPEED_LADDER[nextIdx];
}

// =============================================================================
// Centralized Language System (Pure English by default, Clean Hindi on switch)
// =============================================================================

const I18N_POPUP = {
  en: {
    brand_subtitle: 'Activity & Media Telemetry',
    hud_offline: 'HUD Offline',
    hud_connected: 'HUD Connected',
    hud_starting: 'Starting HUD...',
    hud_link_title: 'Video Detector HUD Link',
    
    // Tabs
    tab_media: 'Media',
    tab_audio: 'Audio',
    tab_tools: 'Tools',
    tab_studio: 'Studio',
    tab_tracking: 'Tracking',
    tab_domains: 'Domains',
    tab_sleep: 'Sleep',
    top_tab_focus: 'Focus',
    focus_placeholder_title: 'Focus & Productivity',
    focus_placeholder_desc: 'Deep work timer and digital wellness integration coming soon. Use the Sleep tab for bedtime routines.',
    focus_status_ready: 'Focus Mode Ready',
    tab_media_active_title: 'Media Active',

    // Tier 1 Navigation Categories
    tier1_playback: 'Playback',
    tier1_studio: 'Studio',
    tier1_analytics: 'Analytics',
    tier1_wellness: 'Wellness',
    
    // Headings
    heading_video: 'LIVE VIDEO SENTINEL',
    heading_audio: 'LIVE AUDIO SENTINEL',
    heading_paused: 'MEDIA PAUSED',
    heading_buffering: 'BUFFERING STREAM',
    heading_idle: 'LIVE MEDIA SENTINEL',
    
    // Dynamic Status Button
    status_buffering: '⏳ Buffering',
    status_buffering_title: 'Media is buffering',
    status_muted_playing: '🔇 Muted Playing',
    status_muted_title: 'Media is muted - Click to toggle mute/play',
    status_playing: '🟢 Playing',
    status_playing_title: 'Media is actively playing - Click to pause',
    status_paused: '⏸️ Paused',
    status_paused_title: 'Media is paused - Click to play',
    status_stopped: '⏹️ Stopped',
    status_stopped_title: 'Media is stopped',
    status_ready: '⚪ Ready',
    status_ready_title: 'Media is ready',
    status_idle: '⚪ Idle - No Media',
    status_idle_title: 'No active media playing',
    
    // Progress & Volume Labels
    watched: 'Watched:',
    total: 'Total:',
    volume: 'Volume:',
    normal_vol: '🔊 Normal',
    muted_vol: '🔇 Muted',
    muted_percent: 'Muted (0%)',
    seek_title: 'Click to seek',
    vol_slider_title: 'Click or drag to adjust volume',
    vol_toggle_mute_title: 'Toggle Mute',
    
    // Quick Controls
    btn_rewind: '⏪ -10s',
    btn_rewind_title: 'Rewind 10 seconds',
    btn_play: '▶️ Play',
    btn_pause: '⏸️ Pause',
    btn_play_title: 'Play / Pause',
    btn_forward: '⏩ +10s',
    btn_forward_title: 'Forward 10 seconds',
    btn_mute: '🔇 Mute',
    btn_unmute: '🔊 Unmute',
    btn_mute_title: 'Toggle Mute',
    speed_down_title: 'Decrease speed (-0.25x)',
    speed_up_title: 'Increase speed (+0.25x)',
    speed_container_title: 'Adjust playback speed (-0.25x / +0.25x)',
    
    // Advanced Modes
    btn_fullscreen: 'Fullscreen',
    btn_fullscreen_title: 'Toggle Fullscreen',
    btn_pip: 'Pop-up PiP',
    btn_pip_title: 'Toggle Picture-in-Picture',
    btn_theater: 'Theater',
    btn_theater_title: 'Toggle Theater Mode',
    quality_down_title: 'Decrease quality',
    quality_up_title: 'Increase quality',
    quality_container_title: 'Change video quality',
    
    // Empty state & guidance
    empty_prompt: 'Play YouTube, Netflix or any media in any browser tab. Live player and controls will appear here.',
    btn_go_tracking: '⏱️ View Time Tracking',
    no_media_detected: 'No Active Media Stream Detected',
    
    // Temporal tabs & stats
    tab_today: 'Today',
    tab_daily: 'Daily Avg',
    tab_total: 'Total Time',
    center_today: "Today's Time",
    center_daily: 'Daily Avg',
    center_total: 'Total Time',
    sessions_label: 'Sessions',
    domain_breakdown: '📊 Domain Breakdown',
    search_domain_placeholder: 'Search domain...',
    no_activity: 'No browsing activity recorded yet. Browse any website to start tracking!',
    empty_bg_media: 'No background media playback recorded yet. Play audio/video in a background tab (e.g. YouTube, Spotify) to see playback time here!',
    empty_foreground: 'No active foreground browsing recorded yet. Browse any website to start tracking!',
    center_bg_media: 'No BG Media',
    no_matching_domain: 'No matching domains found.',
    others: 'Others',
    
    // Footer buttons
    btn_refresh: 'Refresh',
    btn_tracking_pause: 'Tracking',
    btn_tracking_pause_title: 'Pause Time Tracking',
    btn_tracking_resume_title: 'Resume Time Tracking',
    btn_connect_hud: 'HUD',
    btn_connect_hud_title: 'Launch & Connect Video Detector HUD',
    btn_switch_tab: 'Switch Tab',
    btn_switch_tab_title: 'Switch to active media tab',
    btn_dashboard: '📊 Dashboard',
    btn_dashboard_title: 'Open Full Dashboard',
    
    // Toasts
    toast_refreshed: 'Telemetry refreshed',
    toast_tracking_paused: 'Time tracking paused',
    toast_tracking_resumed: 'Time tracking resumed',
    toast_hud_already: 'HUD is already connected',
    toast_hud_launching: 'Launching Video Detector HUD...',
    toast_hud_connected: 'HUD connected successfully',
    toast_hud_failed: 'Could not connect to HUD',
    toast_switched_tab: 'Focused media tab',
    toast_no_media_tab: 'No active media tab found',
    
    // Legacy / 4-Pillar Tabs
    tab_focus: 'Focus',
    
    // Player Micro-Actions
    btn_card_screenshot: 'Snap',
    btn_card_screenshot_title: 'Capture Video Frame',
    btn_card_cinema: 'Cinema',
    btn_card_cinema_title: 'Cinema Focus Dimmer',
    btn_card_loop: 'Loop',
    btn_card_loop_title: 'Loop Current Media',
    btn_card_next: 'Next',
    btn_card_next_title: 'Next Track / Video',
    btn_card_copy_link: 'Copy Link',
    btn_card_copy_link_title: 'Copy Link with Timestamp',
    
    // Additional Toasts
    toast_screenshot_captured: 'Video frame captured',
    toast_link_copied: 'Timestamp link copied to clipboard',
    toast_loop_enabled: 'Looping enabled',
    toast_loop_disabled: 'Looping disabled',
    toast_cinema_toggled: 'Cinema dimmer toggled',
    toast_note_pinned: 'Timestamp note pinned',
    theme_toggle_light: 'Switch to Light Mode',
    theme_toggle_dark: 'Switch to Dark Mode',
    theme_active_dark: 'Dark mode activated',
    theme_active_light: 'Light mode activated',
    
    // Focus Parity Enhancements
    focus_no_timer: 'No active timer',
    focus_finish_at: 'Finish at',
    focus_finishing_soon: 'Finishing soon...',
    focus_duration_presets: 'DURATION PRESETS',
    focus_custom_duration: 'Custom Duration:',
    btn_focus_set: 'Set',
    btn_focus_reduce_5m_title: 'Subtract 5 Minutes',
    btn_focus_extend_5m_title: 'Add 5 Minutes',
    btn_focus_extend_15m_title: 'Add 15 Minutes',
    btn_focus_reset_title: 'Reset Timer',
    btn_focus_start_title: 'Start Focus',
    btn_focus_pause_title: 'Pause Focus',
    btn_focus_resume_title: 'Resume Focus',
    toast_focus_adjusted: 'Focus time adjusted:',
    toast_focus_started: 'Focus started:',
    toast_focus_set: 'Focus set:',
    toast_focus_paused: 'Focus timer paused',
    toast_focus_resumed: 'Focus timer resumed',
    toast_focus_reset: 'Focus timer reset',
    toast_focus_valid_duration: 'Enter valid duration (1-720 min)',
    
    // Focus Ratio & Doomscroll Breaker Elevation
    focus_ratio_title: 'Focus Ratio',
    focus_ratio_work: 'Work:',
    focus_ratio_media: 'Media:',
    doomscroll_title: 'Doomscroll Breaker',
    doomscroll_sub: 'Gentle pause nudge every',
    doomscroll_status_active: 'Active',
    doomscroll_status_standby: 'Standby',

    // Collapsible Settings Drawers
    sleep_drawer_title: 'Presets & Automations',
    focus_drawer_title: 'Presets & Wellness Tools',
    drawer_expand_tooltip: 'Expand Settings',
    drawer_collapse_tooltip: 'Collapse Settings'
  },
  hi: {
    brand_subtitle: 'गतिविधि व मीडिया टेलीमेट्री',
    hud_offline: 'HUD ऑफलाइन',
    hud_connected: 'HUD कनेक्टेड',
    hud_starting: 'HUD शुरू हो रहा है...',
    hud_link_title: 'Video Detector HUD लिंक',
    
    // Tabs
    tab_media: 'मीडिया',
    tab_audio: 'ऑडियो',
    tab_tools: 'टूल्स',
    tab_studio: 'स्टूडियो',
    tab_tracking: 'ट्रैकिंग',
    tab_domains: 'डोमेन',
    tab_sleep: 'स्लीप',
    top_tab_focus: 'फ़ोकस',
    focus_placeholder_title: 'फ़ोकस और उत्पादकता',
    focus_placeholder_desc: 'गहन कार्य टाइमर और डिजिटल वेलनेस एकीकरण जल्द आ रहा है। सोने की दिनचर्या के लिए स्लीप टैब का उपयोग करें।',
    focus_status_ready: 'फ़ोकस मोड तैयार',
    tab_media_active_title: 'मीडिया सक्रिय है',

    // Tier 1 Navigation Categories (Hindi Localization)
    tier1_playback: 'प्लेबैक',
    tier1_studio: 'स्टूडियो',
    tier1_analytics: 'एनालिटिक्स',
    tier1_wellness: 'वेलनेस',
    
    // Headings
    heading_video: 'लाइव वीडियो सेंटिनल',
    heading_audio: 'लाइव ऑडियो सेंटिनल',
    heading_paused: 'मीडिया रुका हुआ',
    heading_buffering: 'बफरिंग स्ट्रीम',
    heading_idle: 'लाइव मीडिया सेंटिनल',
    
    // Dynamic Status Button
    status_buffering: '⏳ बफरिंग',
    status_buffering_title: 'मीडिया बफर हो रहा है',
    status_muted_playing: '🔇 म्यूट पर चल रहा है',
    status_muted_title: 'मीडिया म्यूट है - म्यूट या प्ले टॉगल करें',
    status_playing: '🟢 चल रहा है',
    status_playing_title: 'मीडिया सक्रिय रूप से चल रहा है - पॉज़ करने के लिए क्लिक करें',
    status_paused: '⏸️ रुका हुआ',
    status_paused_title: 'मीडिया रुका हुआ है - प्ले करने के लिए क्लिक करें',
    status_stopped: '⏹️ बंद',
    status_stopped_title: 'मीडिया बंद है',
    status_ready: '⚪ तैयार',
    status_ready_title: 'मीडिया तैयार है',
    status_idle: '⚪ स्टैंडबाय - कोई मीडिया नहीं',
    status_idle_title: 'कोई सक्रिय मीडिया नहीं चल रहा',
    
    // Progress & Volume Labels
    watched: 'देखा गया:',
    total: 'कुल:',
    volume: 'वॉल्यूम:',
    normal_vol: '🔊 सामान्य',
    muted_vol: '🔇 म्यूट',
    muted_percent: 'म्यूट (0%)',
    seek_title: 'सीक करने के लिए क्लिक करें',
    vol_slider_title: 'वॉल्यूम बदलने के लिए क्लिक या ड्रैग करें',
    vol_toggle_mute_title: 'म्यूट या अनम्यूट टॉगल करें',
    
    // Quick Controls
    btn_rewind: '⏪ -10s',
    btn_rewind_title: '10 सेकंड पीछे',
    btn_play: '▶️ प्ले',
    btn_pause: '⏸️ पॉज़',
    btn_play_title: 'प्ले या पॉज़ करें',
    btn_forward: '⏩ +10s',
    btn_forward_title: '10 सेकंड आगे',
    btn_mute: '🔇 म्यूट',
    btn_unmute: '🔊 अनम्यूट',
    btn_mute_title: 'म्यूट या अनम्यूट करें',
    speed_down_title: 'स्पीड कम करें (-0.25x)',
    speed_up_title: 'स्पीड बढ़ाएं (+0.25x)',
    speed_container_title: 'प्लेबैक गति नियंत्रित करें (-0.25x / +0.25x)',
    
    // Advanced Modes
    btn_fullscreen: 'फुल स्क्रीन',
    btn_fullscreen_title: 'फुल स्क्रीन टॉगल करें',
    btn_pip: 'पॉप-अप PiP',
    btn_pip_title: 'पॉप-अप पिक्चर-इन-पिक्चर टॉगल करें',
    btn_theater: 'थिएटर',
    btn_theater_title: 'थिएटर मोड टॉगल करें',
    quality_down_title: 'क्वालिटी कम करें',
    quality_up_title: 'क्वालिटी बढ़ाएं',
    quality_container_title: 'वीडियो क्वालिटी बदलें',
    
    // Empty state & guidance
    empty_prompt: 'ब्राउज़र में YouTube, Netflix या कोई मीडिया चलाएं। लाइव प्लेयर और कंट्रोल्स यहाँ दिखाई देंगे।',
    btn_go_tracking: '⏱️ टाइम ट्रैकिंग देखें',
    no_media_detected: 'कोई सक्रिय मीडिया स्ट्रीम नहीं मिली',
    
    // Temporal tabs & stats
    tab_today: 'आज',
    tab_daily: 'दैनिक औसत',
    tab_total: 'कुल समय',
    center_today: 'आज का समय',
    center_daily: 'दैनिक औसत',
    center_total: 'कुल समय',
    sessions_label: 'सत्र संख्या',
    domain_breakdown: '📊 डोमेन विवरण',
    search_domain_placeholder: 'डोमेन खोजें...',
    no_activity: 'कोई ब्राउज़िंग गतिविधि दर्ज नहीं है। ट्रैकिंग शुरू करने के लिए कोई वेबसाइट खोलें!',
    empty_bg_media: 'कोई पृष्ठभूमि मीडिया (Background Media) प्लेबैक अभी तक रिकॉर्ड नहीं हुआ है। समय देखने के लिए बैकग्राउंड टैब में मीडिया चलाएं!',
    empty_foreground: 'कोई सक्रिय फ़ोरग्राउंड ब्राउज़िंग गतिविधि दर्ज नहीं है। ट्रैकिंग शुरू करने के लिए कोई वेबसाइट खोलें!',
    center_bg_media: 'कोई BG मीडिया नहीं',
    no_matching_domain: 'कोई मेल खाता डोमेन नहीं मिला।',
    others: 'अन्य',
    
    // Footer buttons
    btn_refresh: 'रीफ्रेश',
    btn_tracking_pause: 'ट्रैकिंग',
    btn_tracking_pause_title: 'टाइम ट्रैकिंग रोकें',
    btn_tracking_resume_title: 'ट्रैकिंग फिर से शुरू करें',
    btn_connect_hud: 'HUD',
    btn_connect_hud_title: 'Video Detector HUD लॉन्च व कनेक्ट करें',
    btn_switch_tab: 'टैब स्विच',
    btn_switch_tab_title: 'सक्रिय मीडिया टैब पर जाएं',
    btn_dashboard: '📊 डैशबोर्ड',
    btn_dashboard_title: 'पूर्ण डैशबोर्ड खोलें',
    
    // Toasts
    toast_refreshed: 'डेटा रीफ्रेश हो गया',
    toast_tracking_paused: 'टाइम ट्रैकिंग रोक दी गई है',
    toast_tracking_resumed: 'टाइम ट्रैकिंग फिर से शुरू हो गई है',
    toast_hud_already: 'HUD पहले से कनेक्टेड है',
    toast_hud_launching: 'Video Detector HUD शुरू हो रहा है...',
    toast_hud_connected: 'HUD सफलतापूर्वक कनेक्ट हो गया',
    toast_hud_failed: 'HUD से कनेक्ट नहीं हो सका',
    toast_switched_tab: 'मीडिया टैब पर स्विच किया गया',
    toast_no_media_tab: 'कोई सक्रिय मीडिया टैब नहीं मिला',
    
    // Legacy / 4-Pillar Tabs
    tab_focus: 'फोकस',
    
    // Player Micro-Actions
    btn_card_screenshot: 'स्नैप',
    btn_card_screenshot_title: 'वीडियो फ्रेम कैप्चर करें',
    btn_card_cinema: 'सिनेमा',
    btn_card_cinema_title: 'सिनेमा फोकस डिमर',
    btn_card_loop: 'लूप',
    btn_card_loop_title: 'मौजूदा मीडिया को लूप करें',
    btn_card_next: 'अगला',
    btn_card_next_title: 'अगला ट्रैक या वीडियो',
    btn_card_copy_link: 'लिंक कॉपी',
    btn_card_copy_link_title: 'टाइमस्टैम्प के साथ लिंक कॉपी करें',
    
    // Additional Toasts
    toast_screenshot_captured: 'वीडियो फ्रेम कैप्चर किया गया',
    toast_link_copied: 'टाइमस्टैम्प लिंक क्लिपबोर्ड पर कॉपी किया गया',
    toast_loop_enabled: 'लूपिंग चालू की गई',
    toast_loop_disabled: 'लूपिंग बंद की गई',
    toast_cinema_toggled: 'सिनेमा डिमर टॉगल किया गया',
    toast_note_pinned: 'टाइमस्टैम्प नोट पिन किया गया',
    theme_toggle_light: 'लाइट मोड पर स्विच करें',
    theme_toggle_dark: 'डार्क मोड पर स्विच करें',
    theme_active_dark: 'डार्क मोड सक्रिय',
    theme_active_light: 'लाइट मोड सक्रिय',
    
    // Focus Parity Enhancements
    focus_no_timer: 'कोई सक्रिय टाइमर नहीं',
    focus_finish_at: 'समाप्त होगा',
    focus_finishing_soon: 'जल्द समाप्त हो रहा है...',
    focus_duration_presets: 'अवधि प्रीसेट',
    focus_custom_duration: 'कस्टम अवधि:',
    btn_focus_set: 'सेट करें',
    btn_focus_reduce_5m_title: '5 मिनट घटाएं',
    btn_focus_extend_5m_title: '5 मिनट जोड़ें',
    btn_focus_extend_15m_title: '15 मिनट जोड़ें',
    btn_focus_reset_title: 'टाइमर रीसेट करें',
    btn_focus_start_title: 'फ़ोकस शुरू करें',
    btn_focus_pause_title: 'फ़ोकस रोकें',
    btn_focus_resume_title: 'फ़ोकस फिर से शुरू करें',
    toast_focus_adjusted: 'फ़ोकस समय समायोजित किया गया:',
    toast_focus_started: 'फ़ोकस शुरू किया गया:',
    toast_focus_set: 'फ़ोकस सेट किया गया:',
    toast_focus_paused: 'फ़ोकस टाइमर रोका गया',
    toast_focus_resumed: 'फ़ोकस टाइमर फिर से शुरू हुआ',
    toast_focus_reset: 'फ़ोकस टाइमर रीसेट हुआ',
    toast_focus_valid_duration: 'मान्य अवधि दर्ज करें (1-720 मिनट)',
    
    // Focus Ratio & Doomscroll Breaker Elevation
    focus_ratio_title: 'फ़ोकस अनुपात',
    focus_ratio_work: 'कार्य:',
    focus_ratio_media: 'मीडिया:',
    doomscroll_title: 'डूमस्क्रॉल ब्रेकर',
    doomscroll_sub: 'प्रत्येक अंतराल पर विराम चेतावनी',
    doomscroll_status_active: 'सक्रिय',
    doomscroll_status_standby: 'स्टैंडबाय',

    // Collapsible Settings Drawers
    sleep_drawer_title: 'प्रीसेट और ऑटोमेशन',
    focus_drawer_title: 'प्रीसेट और वेलनेस टूल्स',
    drawer_expand_tooltip: 'सेटिंग्स खोलें',
    drawer_collapse_tooltip: 'सेटिंग्स बंद करें'
  }
};

let currentLang = 'en';

function t(key) {
  const dict = I18N_POPUP[currentLang] || I18N_POPUP.en;
  return dict[key] || I18N_POPUP.en[key] || key;
}

// =============================================================================
// Theme Mode Architecture (Dark Mode Default, Light Mode Foundation)
// =============================================================================
let currentTheme = 'dark';

// Early theme restore to prevent theme flash
try {
  if (typeof localStorage !== 'undefined') {
    const savedEarlyTheme = localStorage.getItem('ui_theme');
    if (savedEarlyTheme === 'light' || savedEarlyTheme === 'dark') {
      currentTheme = savedEarlyTheme;
    }
  }
} catch (_) {}
if (typeof document !== 'undefined' && document.documentElement) {
  document.documentElement.setAttribute('data-theme', currentTheme);
}

function applyTheme(theme) {
  currentTheme = (theme === 'light') ? 'light' : 'dark';
  if (typeof document !== 'undefined') {
    if (document.documentElement) {
      document.documentElement.setAttribute('data-theme', currentTheme);
    }
    if (document.body) {
      document.body.setAttribute('data-theme', currentTheme);
    }
  }
  updateThemeToggleUI(currentTheme);
}

function updateThemeToggleUI(theme) {
  if (typeof document === 'undefined') return;
  const btn = document.getElementById('btnThemeToggle');
  if (!btn) return;

  const isLight = (theme === 'light');
  const label = isLight ? t('theme_toggle_dark') : t('theme_toggle_light');
  btn.title = label;
  btn.setAttribute('aria-label', label);

  const svg = btn.querySelector('.theme-toggle-icon');
  if (!svg) return;

  // W3C Trusted Types safe DOM node replacement (zero innerHTML)
  while (svg.firstChild) {
    svg.removeChild(svg.firstChild);
  }

  const svgNS = 'http://www.w3.org/2000/svg';
  if (isLight) {
    // Sun icon: circle center + 8 rays
    if (typeof document.createElementNS === 'function') {
      const circle = document.createElementNS(svgNS, 'circle');
      circle.setAttribute('cx', '12');
      circle.setAttribute('cy', '12');
      circle.setAttribute('r', '5');
      svg.appendChild(circle);

      const rays = [
        ['12', '1', '12', '3'],
        ['12', '21', '12', '23'],
        ['4.22', '4.22', '5.64', '5.64'],
        ['18.36', '18.36', '19.78', '19.78'],
        ['1', '12', '3', '12'],
        ['21', '12', '23', '12'],
        ['4.22', '19.78', '5.64', '18.36'],
        ['18.36', '5.64', '19.78', '4.22']
      ];
      rays.forEach(([x1, y1, x2, y2]) => {
        const line = document.createElementNS(svgNS, 'line');
        line.setAttribute('x1', x1);
        line.setAttribute('y1', y1);
        line.setAttribute('x2', x2);
        line.setAttribute('y2', y2);
        svg.appendChild(line);
      });
    }
  } else {
    // Moon icon: crescent path
    if (typeof document.createElementNS === 'function') {
      const path = document.createElementNS(svgNS, 'path');
      path.setAttribute('d', 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z');
      svg.appendChild(path);
    }
  }
}

async function toggleThemeMode() {
  const nextTheme = (currentTheme === 'light') ? 'dark' : 'light';
  applyTheme(nextTheme);

  showPopupToast(
    (nextTheme === 'light') ? t('theme_active_light') : t('theme_active_dark'),
    'info'
  );

  // Persist to chrome.storage.local with fallback to localStorage
  try {
    if (browserAPI && browserAPI.storage && browserAPI.storage.local) {
      await browserAPI.storage.local.set({ ui_theme: nextTheme });
    }
  } catch (_) {}

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('ui_theme', nextTheme);
    }
  } catch (_) {}
}

function applyPopupLanguage(lang) {
  currentLang = (lang === 'hi') ? 'hi' : 'en';

  const setTxt = (id, key) => {
    const el = document.getElementById(id);
    if (el) el.textContent = t(key);
  };
  const setTitle = (id, key) => {
    const el = document.getElementById(id);
    if (el) el.title = t(key);
  };

  setTxt('brandSubtitle', 'brand_subtitle');
  setTxt('topTabMediaText', 'tab_media');
  setTxt('topTabAudioText', 'tab_audio');
  setTxt('topTabToolsText', 'tab_tools');
  setTxt('topTabStudioText', 'tab_studio');
  setTxt('topTabTrackingText', 'tab_tracking');
  setTxt('topTabDomainsText', 'tab_domains');
  setTxt('topTabSleepText', 'tab_sleep');
  setTxt('topTabFocusText', 'top_tab_focus');
  setTitle('tabMediaLiveDot', 'tab_media_active_title');

  // Tier 1 Segmented Category Navigation
  setTxt('tier1PlaybackText', 'tier1_playback');
  setTxt('tier1StudioText', 'tier1_studio');
  setTxt('tier1AnalyticsText', 'tier1_analytics');
  setTxt('tier1WellnessText', 'tier1_wellness');
  setTitle('tier1BtnPlayback', 'tier1_playback');
  setTitle('tier1BtnStudio', 'tier1_studio');
  setTitle('tier1BtnAnalytics', 'tier1_analytics');
  setTitle('tier1BtnWellness', 'tier1_wellness');

  setTxt('lblTimeElapsed', 'watched');
  setTxt('lblTimeDuration', 'total');
  setTxt('lblVolume', 'volume');
  setTitle('btnQuickMute', 'vol_toggle_mute_title');
  setTitle('progressBarContainer', 'seek_title');
  setTitle('volumeBarContainer', 'vol_slider_title');

  setTitle('btnCtrlRewind', 'btn_rewind_title');
  setTitle('btnCtrlForward', 'btn_forward_title');
  setTitle('btnCtrlSpeedDown', 'speed_down_title');
  setTitle('btnCtrlSpeedUp', 'speed_up_title');

  setTxt('ctrlFullscreenText', 'btn_fullscreen');
  setTitle('btnCtrlFullscreen', 'btn_fullscreen_title');
  setTxt('ctrlPipText', 'btn_pip');
  setTitle('btnCtrlPip', 'btn_pip_title');
  setTxt('ctrlTheaterText', 'btn_theater');
  setTitle('btnCtrlTheater', 'btn_theater_title');
  setTitle('btnCtrlQualityDown', 'quality_down_title');
  setTitle('btnCtrlQualityUp', 'quality_up_title');

  setTxt('emptyMediaText', 'empty_prompt');
  setTxt('btnGoToTracking', 'btn_go_tracking');

  setTxt('subtabTodayText', 'tab_today');
  setTxt('subtabDailyText', 'tab_daily');
  setTxt('subtabTotalText', 'tab_total');
  setTxt('pillTodayLabel', 'tab_today');
  setTxt('pillDailyLabel', 'tab_daily');
  setTxt('pillSessionsLabel', 'sessions_label');
  setTxt('sectionDomainTitle', 'domain_breakdown');

  const searchInput = document.getElementById('domainSearchInput');
  if (searchInput) searchInput.placeholder = t('search_domain_placeholder');

  const emptyDomainText = document.getElementById('emptyDomainStateText');
  if (emptyDomainText) {
    if (selectedTrackingMode === 'background_media') {
      emptyDomainText.textContent = t('empty_bg_media');
    } else if (selectedTrackingMode === 'foreground') {
      emptyDomainText.textContent = t('empty_foreground');
    } else {
      emptyDomainText.textContent = t('no_activity');
    }
  }

  setTxt('btnRefreshText', 'btn_refresh');
  setTxt('btnToggleTrackingPauseText', 'btn_tracking_pause');
  updateTrackingPauseButtonUI(isTrackingPaused);
  setTxt('btnReconnectWsText', 'btn_connect_hud');
  setTitle('btnReconnectWs', 'btn_connect_hud_title');
  setTxt('btnSwitchMediaTabText', 'btn_switch_tab');
  setTitle('btnSwitchMediaTab', 'btn_switch_tab_title');
  setTxt('btnOpenDashboardText', 'btn_dashboard');
  setTitle('btnOpenDashboard', 'btn_dashboard_title');

  const btnSettings = document.getElementById('btnQuickSettings');
  if (btnSettings) {
    const sTitle = (currentLang === 'hi') ? 'त्वरित सेटिंग्स' : 'Quick Settings';
    btnSettings.title = sTitle;
    btnSettings.setAttribute('aria-label', sTitle);
  }

  const focusCustomLabel = document.querySelector('.focus-custom-label');
  if (focusCustomLabel) focusCustomLabel.textContent = t('focus_custom_duration');
  const focusPresetsHeader = document.querySelector('#cardFocusPresetsAndCustom .micro-heading');
  if (focusPresetsHeader) focusPresetsHeader.textContent = t('focus_duration_presets');
  const btnSetCustom = document.getElementById('btnSetFocusCustom') || document.getElementById('btnSetPopupFocusCustom');
  if (btnSetCustom) btnSetCustom.textContent = t('btn_focus_set');
  setTitle('btnPopupFocusReduce5m', 'btn_focus_reduce_5m_title');
  setTitle('btnPopupFocusExtend5m', 'btn_focus_extend_5m_title');
  setTitle('btnPopupFocusReset', 'btn_focus_reset_title');

  // Focus Ratio & Doomscroll Breaker Localization
  setTxt('lblFocusRatioTitle', 'focus_ratio_title');
  setTxt('lblRatioWork', 'focus_ratio_work');
  setTxt('lblRatioMedia', 'focus_ratio_media');
  setTxt('lblDoomscrollTitle', 'doomscroll_title');
  setTxt('lblDoomscrollSub', 'doomscroll_sub');
  updateDoomscrollStatusUI(Boolean(focusSettings && focusSettings.doomscroll_enabled));

  // Collapsible Settings Drawers Localization
  setTxt('lblSleepDrawerTitle', 'sleep_drawer_title');
  setTxt('lblFocusDrawerTitle', 'focus_drawer_title');

  updateThemeToggleUI(currentTheme);

  // Re-render dynamic components with localized strings
  if (dashboardData) {
    renderWebSocketBadge(dashboardData.wsConnected);
    renderMediaCard(dashboardData.globalMediaState);
    renderStatsPills(dashboardData);
    const { items, totalSeconds } = processDomainStats(dashboardData, currentTemporalTab);
    renderDonutChart(items, totalSeconds);
    renderDomainList(items, totalSeconds);
  }
}

let popupToastTimer = null;
function showPopupToast(message, type = 'success') {
  const toast = document.getElementById('popupToastNotification');
  const msgEl = document.getElementById('popupToastMessage');
  const iconEl = document.getElementById('popupToastIcon');
  if (!toast || !msgEl) return;

  if (popupToastTimer) clearTimeout(popupToastTimer);

  msgEl.textContent = message;
  iconEl.textContent = type === 'danger' ? '⚠️' : (type === 'starting' ? '⏳' : '✅');
  toast.className = `toast-banner ${type}`;
  toast.classList.remove('hidden');

  if ((type === 'danger' || type === 'alert') && quickSettings && quickSettings.notification_sound) {
    playNotificationChime();
  }

  popupToastTimer = setTimeout(() => {
    toast.classList.add('hidden');
  }, 3500);
}

// Application State
let activeTopTab = 'media'; // 'media' | 'tracking'
let userManualOverride = false;
let isInitialLoad = true;
let lastMediaPlaying = false;
let isDraggingVolume = false;
let lastVolumeDragTime = 0;
let isDraggingProgress = false;
let lastProgressDragTime = 0;
let isTrackingPaused = false;
let lastPlayToggleTime = 0;
let lastMuteToggleTime = 0;
let lastSpeedChangeTime = 0;
let lastControlsRowActiveTime = 0;

/**
 * Updates the Tracking Pause / Resume button UI in popup footer
 * W3C Trusted Types compliant (zero innerHTML)
 */
function updateTrackingPauseButtonUI(isPaused) {
  const btn = document.getElementById('btnToggleTrackingPause');
  const svg = document.getElementById('svgTrackingPauseIcon');
  if (!btn || !svg) return;

  const isHi = (currentLang === 'hi');

  if (isPaused) {
    btn.classList.add('is-paused');
    const resumeTitle = isHi ? t('btn_tracking_resume_title') : 'Resume Time Tracking';
    btn.title = resumeTitle;
    btn.setAttribute('aria-label', resumeTitle);

    // Switch SVG to play polygon without innerHTML
    while (svg.firstChild) {
      svg.removeChild(svg.firstChild);
    }
    const polygon = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    polygon.setAttribute('points', '5 3 19 12 5 21 5 3');
    polygon.setAttribute('fill', 'currentColor');
    svg.appendChild(polygon);
  } else {
    btn.classList.remove('is-paused');
    const pauseTitle = isHi ? t('btn_tracking_pause_title') : 'Pause Time Tracking';
    btn.title = pauseTitle;
    btn.setAttribute('aria-label', pauseTitle);

    // Switch SVG to two vertical pause bars without innerHTML
    while (svg.firstChild) {
      svg.removeChild(svg.firstChild);
    }
    const rect1 = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect1.setAttribute('x', '6');
    rect1.setAttribute('y', '4');
    rect1.setAttribute('width', '4');
    rect1.setAttribute('height', '16');
    rect1.setAttribute('rx', '1');
    rect1.setAttribute('fill', 'currentColor');

    const rect2 = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect2.setAttribute('x', '14');
    rect2.setAttribute('y', '4');
    rect2.setAttribute('width', '4');
    rect2.setAttribute('height', '16');
    rect2.setAttribute('rx', '1');
    rect2.setAttribute('fill', 'currentColor');

    svg.appendChild(rect1);
    svg.appendChild(rect2);
  }

  const timeBadge = document.getElementById('todayHeaderTimeBadge');
  if (timeBadge) {
    timeBadge.classList.toggle('paused', Boolean(isPaused));
  }
}

let currentTemporalTab = 'today'; // 'today' | 'daily' | 'total'
let dashboardData = null;
let searchQuery = '';
let activeMediaCached = null;
let activeTabId = null;

// Standalone SQLite Data Hub state & Multi-Browser Filter
let dataHubConnected = false;
let dataHubAnalytics = null;
let selectedBrowser = 'all';
let selectedTrackingMode = 'all'; // 'all' (Combined) | 'foreground' (Active Only) | 'background_media' (Media Only)
let selectedDomainCategory = 'all'; // 'all' | 'web' | 'internal'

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

/**
 * Returns favicon URL with Google S2 service fallback
 */
function getFaviconUrl(domain) {
  if (!domain || domain.includes(':')) return '../icons/icon32.png';
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=32`;
}

/**
 * Updates dynamic options in browser filter dropdown when Data Hub reports new clients
 */
function updateBrowserFilterOptions(registeredBrowsers = []) {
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
  sel.value = selectedBrowser;
}

/**
 * Escapes HTML entities for safe DOM injection (OWASP / MV3 CSP compliant)
 */
function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Formats seconds into human-readable browsing duration
 */
function formatDuration(totalSeconds) {
  const sec = Math.max(0, Math.round(totalSeconds));
  if (sec === 0) return '0s';

  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const remainingSec = sec % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  if (minutes > 0) {
    return `${minutes}m ${remainingSec}s`;
  }
  return `${remainingSec}s`;
}

/**
 * Formats seconds into digital video time format (mm:ss or hh:mm:ss)
 */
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

/**
 * Formats seconds into digital video time format (alias for formatVideoTime)
 */
function formatTime(seconds) {
  return formatVideoTime(seconds);
}

/**
 * Formats seconds for center readout (compact)
 */
function formatCenterTime(totalSeconds) {
  const sec = Math.max(0, Math.round(totalSeconds || 0));
  if (sec === 0) {
    return '0h 00m';
  }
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

/**
 * Returns today's date formatted as YYYY-MM-DD in local time
 */
function getTodayDateString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// =============================================================================
// 2-Tier Segmented Control & Navigation Feature Integration
// =============================================================================
let activeTier1Category = 'playback';

const TIER1_GROUP_TABS = {
  playback: ['media', 'audio'],
  studio: ['tools', 'studio'],
  analytics: ['tracking', 'domains'],
  wellness: ['sleep', 'focus']
};

/**
 * Returns the Tier 1 group category for a given tab identifier
 * @param {string} tabKey
 * @returns {string}
 */
function getTier1GroupForTab(tabKey) {
  if (typeof Tier1NavigationFeature !== 'undefined' && typeof Tier1NavigationFeature.getGroupForTab === 'function') {
    return Tier1NavigationFeature.getGroupForTab(tabKey);
  }
  for (const [group, tabs] of Object.entries(TIER1_GROUP_TABS)) {
    if (tabs.includes(tabKey)) return group;
  }
  return 'playback';
}

/**
 * Returns primary default tab for a given group
 * @param {string} groupKey
 * @returns {string}
 */
function getTier1PrimaryTab(groupKey) {
  if (typeof Tier1NavigationFeature !== 'undefined' && typeof Tier1NavigationFeature.getPrimaryTabForGroup === 'function') {
    return Tier1NavigationFeature.getPrimaryTabForGroup(groupKey);
  }
  const defaults = { playback: 'media', studio: 'tools', analytics: 'tracking', wellness: 'sleep' };
  return defaults[groupKey] || 'media';
}

/**
 * Updates UI of Tier 1 category buttons
 * @param {string} category
 */
function renderTier1ButtonsUI(category) {
  const btnMap = {
    playback: 'tier1BtnPlayback',
    studio: 'tier1BtnStudio',
    analytics: 'tier1BtnAnalytics',
    wellness: 'tier1BtnWellness'
  };
  Object.entries(btnMap).forEach(([catKey, btnId]) => {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    const isActive = (catKey === category);
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
  });
}

/**
 * Filters Tier 2 child tabs based on the active Tier 1 category
 * @param {string} category
 */
function filterChildTabsByCategory(category) {
  const childTabs = document.querySelectorAll('.top-nav-tabs .top-tab-btn');
  childTabs.forEach(btn => {
    const group = btn.getAttribute('data-group') || getTier1GroupForTab(btn.getAttribute('data-view'));
    const isVisible = (group === category);
    btn.classList.toggle('tab-hidden', !isVisible);
  });
}

/**
 * Switches the Tier 1 Category (playback, studio, analytics, wellness)
 * and dynamically filters Tier 2 child tabs.
 * @param {string} category
 * @param {boolean} isManual
 */
function switchTier1Category(category, isManual = false) {
  const valid = ['playback', 'studio', 'analytics', 'wellness'];
  if (!valid.includes(category)) return;

  if (isManual) {
    userManualOverride = true;
  }
  activeTier1Category = category;

  renderTier1ButtonsUI(category);
  filterChildTabsByCategory(category);

  const allowedTabs = TIER1_GROUP_TABS[category] || [];
  if (!allowedTabs.includes(activeTopTab)) {
    const targetTab = getTier1PrimaryTab(category);
    switchTopTab(targetTab, isManual);
  }

  try {
    browserAPI.storage.local.set({ active_tier1_category: category });
  } catch (_) {}
}

/**
 * Switches the top-level tab (Media, Audio, Tools, Studio, Tracking, Domains, Sleep)
 * and guarantees parent Tier 1 category synchronization.
 */
function switchTopTab(tabName, isManual = false) {
  if (isManual) {
    userManualOverride = true;
  }
  const normalized = tabName;
  activeTopTab = normalized;

  // Synchronize parent Tier 1 category if needed
  const parentCategory = getTier1GroupForTab(normalized);
  if (parentCategory !== activeTier1Category) {
    activeTier1Category = parentCategory;
    renderTier1ButtonsUI(parentCategory);
    filterChildTabsByCategory(parentCategory);
    try {
      browserAPI.storage.local.set({ active_tier1_category: parentCategory });
    } catch (_) {}
  }

  const tabs = [
    { id: 'mainTabMedia', paneId: 'viewMediaPane', key: 'media' },
    { id: 'mainTabAudio', paneId: 'viewAudioPane', key: 'audio' },
    { id: 'mainTabTools', paneId: 'viewToolsPane', key: 'tools' },
    { id: 'mainTabStudio', paneId: 'viewStudioPane', key: 'studio' },
    { id: 'mainTabTracking', paneId: 'viewTrackingPane', key: 'tracking' },
    { id: 'mainTabDomains', paneId: 'viewDomainsPane', key: 'domains' },
    { id: 'mainTabSleep', paneId: 'viewSleepPane', key: 'sleep' },
    { id: 'mainTabFocus', paneId: 'viewFocusPane', key: 'focus' }
  ];

  tabs.forEach(t => {
    const btn = document.getElementById(t.id);
    const pane = document.getElementById(t.paneId);
    if (!btn || !pane) return;
    const isTarget = (t.key === normalized);
    btn.classList.toggle('active', isTarget);
    btn.setAttribute('aria-selected', isTarget ? 'true' : 'false');
    pane.classList.toggle('active', isTarget);
  });

  try {
    browserAPI.storage.local.set({ active_popup_tab: normalized });
  } catch (_) {}
}

/**
 * Fetches latest dashboard state from background service worker
 */
async function fetchDashboardData(forceRefresh = false) {
  return new Promise((resolve) => {
    try {
      const p = browserAPI.runtime.sendMessage({
        type: 'GET_DASHBOARD_DATA',
        forceRefresh: Boolean(forceRefresh)
      }, (response) => {
        if (browserAPI.runtime.lastError || !response) {
          resolve(null);
        } else {
          resolve(response);
        }
      });
      if (p && typeof p.catch === 'function') {
        p.catch(() => resolve(null));
      }
    } catch (_) {
      resolve(null);
    }
  });
}

let lastControlActionKey = '';
let lastControlActionTime = 0;

/**
 * Sends interactive media control action to background service worker with click debounce.
 */
function sendMediaControl(action, data = {}, tabId = null) {
  const now = Date.now();
  const actionKey = `${action}_${JSON.stringify(data)}`;

  if (actionKey === lastControlActionKey && (now - lastControlActionTime) < 280) {
    return;
  }
  if (action !== 'set_volume' && action !== 'seek_percent' && (now - lastControlActionTime) < 180) {
    return;
  }
  lastControlActionKey = actionKey;
  lastControlActionTime = now;

  let resolvedTabId = tabId || getActiveMediaTabId();

  const dispatch = (finalTabId) => {
    safePopupRuntimeSendMessage({
      type: 'CONTROL_MEDIA',
      action,
      data,
      tabId: finalTabId
    }, () => {
      if (!isDraggingVolume && !isDraggingProgress) {
        setTimeout(refreshDashboard, 120);
      }
    });
  };

  if (!resolvedTabId && browserAPI.tabs && typeof browserAPI.tabs.query === 'function') {
    safePopupTabsQuery({ active: true, lastFocusedWindow: true }, (tabs) => {
      if (tabs && tabs[0] && tabs[0].id) {
        resolvedTabId = tabs[0].id;
        activeTabId = resolvedTabId;
        dispatch(resolvedTabId);
      } else {
        safePopupTabsQuery({ active: true, currentWindow: true }, (tabs2) => {
          if (tabs2 && tabs2[0] && tabs2[0].id) {
            resolvedTabId = tabs2[0].id;
            activeTabId = resolvedTabId;
            dispatch(resolvedTabId);
          } else {
            safePopupTabsQuery({ audible: true }, (tabs3) => {
              if (tabs3 && tabs3[0] && tabs3[0].id) {
                resolvedTabId = tabs3[0].id;
                activeTabId = resolvedTabId;
              }
              dispatch(resolvedTabId);
            });
          }
        });
      }
    });
    return;
  }

  dispatch(resolvedTabId);
}

/**
 * Safely extracts mode-specific seconds for a domain item.
 * Supports both SQLite Data Hub schema and local chrome.storage schema.
 * - all: d.combined_seconds || d.combinedSeconds || d.totalSeconds || d.seconds || 0
 * - foreground: d.foreground_seconds != null ? d.foreground_seconds : (d.foregroundSeconds != null ? d.foregroundSeconds : (d.seconds || 0))
 * - background_media: d.background_media_seconds != null ? d.background_media_seconds : (d.backgroundMediaSeconds != null ? d.backgroundMediaSeconds : 0)
 */
function getDomainSecondsForMode(d, mode = selectedTrackingMode) {
  if (!d) return 0;
  if (mode === 'foreground') {
    if (typeof d.foreground_seconds === 'number') return d.foreground_seconds;
    if (typeof d.foregroundSeconds === 'number') return d.foregroundSeconds;
    return d.seconds || d.totalSeconds || 0;
  }
  if (mode === 'background_media') {
    if (typeof d.background_media_seconds === 'number') return d.background_media_seconds;
    if (typeof d.backgroundMediaSeconds === 'number') return d.backgroundMediaSeconds;
    return 0;
  }
  // 'all' / Combined Total
  if (typeof d.combined_seconds === 'number') return d.combined_seconds;
  if (typeof d.combinedSeconds === 'number') return d.combinedSeconds;
  if (typeof d.totalSeconds === 'number') return d.totalSeconds;
  return d.seconds || 0;
}

/**
 * Merges SQLite Data Hub domain rows with live local activityData so active
 * session seconds flushed by background.js are never hidden by Data Hub lag.
 */
function mergeHubListWithLocalActivity(hubList, localDomains, todayStr, isToday) {
  const base = Array.isArray(hubList) ? hubList : [];
  if (!localDomains || typeof localDomains !== 'object') return base;
  const seen = new Set();
  const merged = base.map((d) => {
    const dom = d && d.domain;
    if (!dom) return d;
    seen.add(dom);
    const entry = localDomains[dom];
    if (!entry) return d;
    const src = isToday ? (entry.days && entry.days[todayStr]) : entry;
    if (!src) return d;
    const localComb = isToday ? (src.seconds || 0) : (src.totalSeconds || 0);
    const localFg = typeof src.foregroundSeconds === 'number' ? src.foregroundSeconds : localComb;
    const localBg = typeof src.backgroundMediaSeconds === 'number' ? src.backgroundMediaSeconds : 0;
    return {
      ...d,
      foreground_seconds: Math.max(typeof d.foreground_seconds === 'number' ? d.foreground_seconds : (d.foregroundSeconds || 0), localFg),
      background_media_seconds: Math.max(typeof d.background_media_seconds === 'number' ? d.background_media_seconds : (d.backgroundMediaSeconds || 0), localBg),
      combined_seconds: Math.max(typeof d.combined_seconds === 'number' ? d.combined_seconds : (d.combinedSeconds || d.totalSeconds || d.seconds || 0), localComb)
    };
  });
  for (const [dom, entry] of Object.entries(localDomains)) {
    if (seen.has(dom) || !entry) continue;
    const src = isToday ? (entry.days && entry.days[todayStr]) : entry;
    const localComb = src ? (isToday ? (src.seconds || 0) : (src.totalSeconds || 0)) : 0;
    if (localComb <= 0) continue;
    const localFg = typeof src.foregroundSeconds === 'number' ? src.foregroundSeconds : localComb;
    const localBg = typeof src.backgroundMediaSeconds === 'number' ? src.backgroundMediaSeconds : 0;
    merged.push({
      domain: dom,
      foreground_seconds: localFg,
      background_media_seconds: localBg,
      combined_seconds: localComb,
      session_count: (isToday ? src.sessions : entry.sessionCount) || 1,
      favicon_url: entry.favicon || getFaviconUrl(dom),
      last_active: entry.lastActive || Date.now()
    });
  }
  return merged;
}

/**
 * Extracts list of domains with duration and session stats based on active temporal tab
 */
function processDomainStats(data, tabType) {
  // 1. Standalone SQLite Data Hub Mode (Source of Truth when Connected, merged with live local deltas)
  if (dataHubConnected && dataHubAnalytics && Array.isArray(dataHubAnalytics.domain_distribution)) {
    const historyDays = Math.max(1, dataHubAnalytics.total_tracked_days || 1);
    const todayStr = (data && data.todayStr) || getTodayDateString();
    const localDomains = (data && data.activityData && data.activityData.domains) || null;

    const todayRawList = mergeHubListWithLocalActivity(dataHubAnalytics.domain_distribution, localDomains, todayStr, true).filter(d => {
      const isInternal = isInternalDomain(d.domain);
      if (selectedDomainCategory === 'web' && isInternal) return false;
      if (selectedDomainCategory === 'internal' && !isInternal) return false;
      return true;
    });

    const allTimeBase = (Array.isArray(dataHubAnalytics.all_time_domain_distribution) && dataHubAnalytics.all_time_domain_distribution.length > 0)
      ? dataHubAnalytics.all_time_domain_distribution
      : (dataHubAnalytics.domain_distribution || []);
    const allTimeRawList = mergeHubListWithLocalActivity(allTimeBase, localDomains, todayStr, false).filter(d => {
      const isInternal = isInternalDomain(d.domain);
      if (selectedDomainCategory === 'web' && isInternal) return false;
      if (selectedDomainCategory === 'internal' && !isInternal) return false;
      return true;
    });

    const modeTodaySec = todayRawList.reduce((acc, curr) => acc + getDomainSecondsForMode(curr, selectedTrackingMode), 0);
    const modeAllTimeSec = allTimeRawList.reduce((acc, curr) => acc + getDomainSecondsForMode(curr, selectedTrackingMode), 0);
    const modeDailyAvgSec = Math.round(modeAllTimeSec / historyDays);

    const rawItems = (tabType === 'today') ? todayRawList : allTimeRawList;

    let targetTotal = 0;
    const items = [];

    for (const d of rawItems) {
      const modeSec = getDomainSecondsForMode(d, selectedTrackingMode);
      let domainSec = modeSec;

      if (tabType === 'daily') {
        domainSec = (modeDailyAvgSec > 0 && modeAllTimeSec > 0)
          ? Math.round(modeDailyAvgSec * (modeSec / modeAllTimeSec))
          : Math.round(modeSec / historyDays);
      } else if (tabType === 'total') {
        domainSec = modeSec;
      } else { // 'today'
        domainSec = modeSec;
      }

      if (selectedTrackingMode === 'background_media' && domainSec <= 0) {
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
          favicon: d.favicon_url || getFaviconUrl(d.domain),
          lastActive: d.last_active ? (d.last_active > 1e11 ? d.last_active : d.last_active * 1000) : (d.lastActive || Date.now()),
          isInternal: isInternalDomain(d.domain)
        });
      }
    }

    items.forEach(it => {
      const ratio = targetTotal > 0 ? (it.seconds / targetTotal) : 0;
      it.percent = ratio * 100;
    });

    if (tabType === 'today' && targetTotal === 0 && typeof dataHubAnalytics.today_seconds === 'number' && dataHubAnalytics.today_seconds > 0) {
      targetTotal = dataHubAnalytics.today_seconds;
    } else if (tabType === 'daily' && targetTotal === 0 && typeof dataHubAnalytics.daily_average_seconds === 'number' && dataHubAnalytics.daily_average_seconds > 0) {
      targetTotal = dataHubAnalytics.daily_average_seconds;
    }

    items.sort((a, b) => b.seconds - a.seconds);
    return { items, totalSeconds: targetTotal };
  }

  // 2. Graceful Local Fallback Mode (chrome.storage.local activityData)
  if (!data || !data.activityData || !data.activityData.domains) {
    return { items: [], totalSeconds: 0 };
  }

  const todayStr = (data && data.todayStr) || getTodayDateString();
  const historyDays = Math.max(1, data.activityData.historyDaysCount || 1);
  const domains = data.activityData.domains;

  const items = [];
  let totalSec = 0;

  for (const [domain, entry] of Object.entries(domains)) {
    const isInternal = isInternalDomain(domain);
    if (selectedDomainCategory === 'web' && isInternal) continue;
    if (selectedDomainCategory === 'internal' && !isInternal) continue;

    const combinedTotal = entry.totalSeconds || 0;
    const fgTotal = (typeof entry.foregroundSeconds === 'number') ? entry.foregroundSeconds : combinedTotal;
    const bgTotal = entry.backgroundMediaSeconds || 0;

    const todayObj = (entry.days && entry.days[todayStr]) || null;
    const combinedToday = todayObj ? (todayObj.seconds || 0) : 0;
    const fgToday = (todayObj && typeof todayObj.foregroundSeconds === 'number') ? todayObj.foregroundSeconds : combinedToday;
    const bgToday = (todayObj && typeof todayObj.backgroundMediaSeconds === 'number') ? todayObj.backgroundMediaSeconds : 0;

    let targetTotalSec = combinedTotal;
    let targetTodaySec = combinedToday;
    if (selectedTrackingMode === 'foreground') {
      targetTotalSec = fgTotal;
      targetTodaySec = fgToday;
    } else if (selectedTrackingMode === 'background_media') {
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

    if (selectedTrackingMode === 'background_media' && domainSec <= 0) {
      continue;
    }

    if (domainSec > 0 || (selectedTrackingMode !== 'background_media' && tabType === 'total' && combinedTotal > 0)) {
      items.push({
        domain,
        seconds: domainSec,
        foreground_seconds: (tabType === 'today' ? fgToday : fgTotal),
        background_media_seconds: (tabType === 'today' ? bgToday : bgTotal),
        combined_seconds: (tabType === 'today' ? combinedToday : combinedTotal),
        sessions,
        favicon: entry.favicon || getFaviconUrl(domain),
        lastActive: entry.lastActive,
        isInternal: isInternal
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
  const slicesGroup = document.getElementById('donutSlicesGroup');
  const centerTimeEl = document.getElementById('donutCenterTime');
  const centerLabelEl = document.getElementById('donutCenterLabel');
  if (!slicesGroup || !centerTimeEl || !centerLabelEl) return;

  slicesGroup.innerHTML = '';

  const getLabel = () => {
    return currentTemporalTab === 'today' ? t('center_today') : (currentTemporalTab === 'daily' ? t('center_daily') : t('center_total'));
  };

  if (totalSeconds <= 0 || items.length === 0) {
    centerTimeEl.textContent = '0h 00m';
    centerLabelEl.textContent = selectedTrackingMode === 'background_media' ? t('center_bg_media') : getLabel();
    return;
  }

  centerTimeEl.textContent = formatCenterTime(totalSeconds);
  centerLabelEl.textContent = getLabel();

  const topItems = items.slice(0, 5);
  const otherItems = items.slice(5);

  const displaySlices = [...topItems];
  if (otherItems.length > 0) {
    const otherSec = otherItems.reduce((acc, curr) => acc + curr.seconds, 0);
    displaySlices.push({
      domain: t('others'),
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
      centerTimeEl.textContent = formatCenterTime(slice.seconds);
      centerLabelEl.textContent = `${slice.domain} (${Math.round(slicePercent * 100)}%)`;
    });

    circle.addEventListener('mouseleave', () => {
      centerTimeEl.textContent = formatCenterTime(totalSeconds);
      centerLabelEl.textContent = getLabel();
    });

    slicesGroup.appendChild(circle);
    accumulatedPercent += slicePercent;
  });
}

/**
 * Renders domain breakdown list
 */
function renderDomainList(items, totalSeconds) {
  const container = document.getElementById('domainsListContainer');
  if (!container) return;
  container.innerHTML = '';

  updateFocusRatio(items, totalSeconds);

  const filtered = items.filter(it => {
    const isInternal = Boolean(it.isInternal || isInternalDomain(it.domain));
    if (selectedDomainCategory === 'web' && isInternal) return false;
    if (selectedDomainCategory === 'internal' && !isInternal) return false;
    if (searchQuery && !it.domain.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  if (filtered.length === 0) {
    let emptyMsg = searchQuery ? t('no_matching_domain') : t('no_activity');
    let emptyIcon = '🌐';
    if (!searchQuery) {
      if (selectedTrackingMode === 'background_media') {
        emptyMsg = t('empty_bg_media');
        emptyIcon = '🎵';
      } else if (selectedTrackingMode === 'foreground') {
        emptyMsg = t('empty_foreground');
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
    const isInternal = Boolean(item.isInternal || isInternalDomain(item.domain));

    let badgeHtml = '';
    if (item.domain === 'Dashboard' || item.domain === 'Extension') {
      badgeHtml = `<span class="badge-mini-ext">🧩 Ext</span>`;
    } else if (isInternal) {
      badgeHtml = `<span class="badge-mini-int">⚙️ Int</span>`;
    }

    const card = document.createElement('div');
    card.className = 'domain-item';
    card.innerHTML = `
      <div class="domain-item-top">
        <div class="domain-brand-group">
          <img src="${escapeHtml(item.favicon || '../icons/icon32.png')}" class="domain-favicon" alt="">
          <span class="domain-name" title="${escapeHtml(item.domain)}">${escapeHtml(item.domain)}</span>
          ${badgeHtml}
        </div>
        <div class="domain-time-group">
          <span class="domain-time">${formatDuration(item.seconds)}</span>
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

/**
 * Renders quick stats pills
 */
function renderStatsPills(data) {
  let todaySeconds = 0;
  let dailyAvgSeconds = 0;
  let totalSessions = 0;

  const todayStats = processDomainStats(data, 'today');
  const dailyStats = processDomainStats(data, 'daily');

  if (dataHubConnected && dataHubAnalytics) {
    const hubToday = (typeof dataHubAnalytics.today_seconds === 'number')
      ? dataHubAnalytics.today_seconds
      : todayStats.totalSeconds;
    todaySeconds = (selectedDomainCategory === 'all')
      ? Math.max(hubToday, todayStats.totalSeconds)
      : todayStats.totalSeconds;

    dailyAvgSeconds = (typeof dataHubAnalytics.daily_average_seconds === 'number')
      ? dataHubAnalytics.daily_average_seconds
      : dailyStats.totalSeconds;

    // Total sessions: sum from domain distribution
    if (Array.isArray(dataHubAnalytics.domain_distribution)) {
      totalSessions = dataHubAnalytics.domain_distribution.reduce((acc, curr) => {
        return acc + (curr.session_count || curr.sessionCount || curr.sessions || 0);
      }, 0);
    }

    // If today's sessions sum to 0, count all-time sessions so Sessions card shows the real session count
    if (totalSessions === 0) {
      const allTimeDist = (Array.isArray(dataHubAnalytics.all_time_domain_distribution) && dataHubAnalytics.all_time_domain_distribution.length > 0)
        ? dataHubAnalytics.all_time_domain_distribution
        : (dataHubAnalytics.domain_distribution || []);
      totalSessions = allTimeDist.reduce((acc, curr) => {
        return acc + (curr.session_count || curr.sessionCount || curr.sessions || 0);
      }, 0);
    }
  } else {
    todaySeconds = todayStats.totalSeconds;
    dailyAvgSeconds = dailyStats.totalSeconds;

    totalSessions = todayStats.items.reduce((acc, curr) => acc + (curr.sessions || 0), 0);

    // If today's sessions sum to 0, sum entry.sessionCount across all domains
    if (totalSessions === 0 && data && data.activityData && data.activityData.domains) {
      for (const entry of Object.values(data.activityData.domains)) {
        totalSessions += (entry.sessionCount || 0);
      }
    }
  }

  const pToday = document.getElementById('pillTodayTime');
  const pDaily = document.getElementById('pillDailyAvg');
  const pSessions = document.getElementById('pillSessionsCount');

  if (pToday) pToday.textContent = formatCenterTime(todaySeconds);
  const pTodayHeader = document.getElementById('todayHeaderTimeText');
  const formattedToday = formatCenterTime(todaySeconds);
  if (pTodayHeader) pTodayHeader.textContent = formattedToday;
  const timeBadge = document.getElementById('todayHeaderTimeBadge');
  if (timeBadge) {
    const timeTitle = (currentLang === 'hi')
      ? `आज का कुल सक्रिय समय: ${formattedToday} (ट्रैकिंग देखने के लिए क्लिक करें)`
      : `Total Active Time Today: ${formattedToday} (Click to view Tracking)`;
    timeBadge.title = timeTitle;
    timeBadge.setAttribute('aria-label', timeTitle);
  }
  if (pDaily) pDaily.textContent = formatCenterTime(dailyAvgSeconds);
  if (pSessions) pSessions.textContent = String(totalSessions);
}

/**
 * Formats platform tag name cleanly (e.g. YouTube, Netflix, Twitch)
 */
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

/**
 * Renders the Live Media Telemetry Card, Status Button, and Volume Progress Bar
 */
function renderMediaCard(globalMediaState) {
  const card = document.getElementById('mediaSentinelCard');
  const heading = document.getElementById('mediaStatusHeading');
  const dynamicStatusBtn = document.getElementById('dynamicStatusBtn');
  const dynamicStatusText = document.getElementById('dynamicStatusText');
  const platformTag = document.getElementById('mediaPlatformTag');
  const qualityBadge = document.getElementById('mediaQualityBadge');
  const titleText = document.getElementById('mediaTitleText');
  const progressSection = document.getElementById('mediaProgressSection');
  const progressBarFill = document.getElementById('progressBarFill');
  const timeElapsed = document.getElementById('timeElapsed');
  const timeDuration = document.getElementById('timeDuration');
  const timeProgressPercent = document.getElementById('timeProgressPercent');
  const metaRow = document.getElementById('mediaMetaRow');
  const domainBadge = document.getElementById('mediaDomainBadge');
  const resolutionBadge = document.getElementById('mediaResolutionBadge');
  const speedBadge = document.getElementById('mediaSpeedBadge');
  const volumeBadge = document.getElementById('mediaVolumeBadge');
  const controlsRow = document.getElementById('mediaControlsRow');
  const btnCtrlTogglePlay = document.getElementById('btnCtrlTogglePlay');
  const btnCtrlToggleMute = document.getElementById('btnCtrlToggleMute');
  const mediaEmptyPrompt = document.getElementById('mediaEmptyPrompt');

  // Volume UI elements
  const volumeSection = document.getElementById('mediaVolumeSection');
  const volumeIcon = document.getElementById('volumeIcon');
  const volumePercentReadout = document.getElementById('volumePercentReadout');
  const btnQuickMute = document.getElementById('btnQuickMute');
  const quickMuteText = document.getElementById('quickMuteText');
  const volumeBarFill = document.getElementById('volumeBarFill');
  const volumeBarContainer = document.getElementById('volumeBarContainer');

  if (!card || !heading || !dynamicStatusBtn || !dynamicStatusText) return;

  const pm = globalMediaState && globalMediaState.primaryMedia;

  if (pm) {
    lastControlsRowActiveTime = Date.now();

    // Optimistic Cooldown Lock: Suppress stale telemetry bounce-back during rapid state transitions
    if ((Date.now() - lastPlayToggleTime < 800) && activeMediaCached) {
      pm.isPlaying = activeMediaCached.isPlaying;
      pm.state = activeMediaCached.isPlaying ? 'playing' : 'paused';
    }
    if ((Date.now() - lastMuteToggleTime < 800) && activeMediaCached) {
      pm.isMuted = activeMediaCached.isMuted;
    }
    if ((Date.now() - lastSpeedChangeTime < 800) && activeMediaCached) {
      pm.playbackRate = activeMediaCached.playbackRate;
    }
    activeMediaCached = pm;

    const isVideo = (pm.mediaType === 'video');
    const state = pm.state || (pm.isPlaying ? 'playing' : (pm.isBuffering ? 'buffering' : 'paused'));
    const isPlaying = Boolean(pm.isPlaying);
    const isBuffering = (state === 'buffering' || pm.isBuffering);
    const rawVolume = (typeof pm.volume === 'number') ? pm.volume : 1.0;
    const volPercent = (typeof pm.volumePercent === 'number') ? pm.volumePercent : Math.round(rawVolume * 100);
    const isMuted = Boolean(pm.isMuted || rawVolume <= 0.001);

    // Hide empty guidance prompt
    if (mediaEmptyPrompt) mediaEmptyPrompt.classList.add('hidden');

    // 1. Dynamic Status Button Styling & Localized Text
    dynamicStatusBtn.className = 'dynamic-status-btn';

    if (isBuffering) {
      dynamicStatusBtn.classList.add('buffering');
      dynamicStatusText.textContent = t('status_buffering');
      dynamicStatusBtn.title = t('status_buffering_title');
    } else if (isPlaying) {
      if (isMuted) {
        dynamicStatusBtn.classList.add('muted');
        dynamicStatusText.textContent = t('status_muted_playing');
        dynamicStatusBtn.title = t('status_muted_title');
      } else {
        dynamicStatusBtn.classList.add('playing');
        dynamicStatusText.textContent = t('status_playing');
        dynamicStatusBtn.title = t('status_playing_title');
      }
    } else if (state === 'paused') {
      dynamicStatusBtn.classList.add('paused');
      dynamicStatusText.textContent = t('status_paused');
      dynamicStatusBtn.title = t('status_paused_title');
    } else if (state === 'stopped') {
      dynamicStatusBtn.classList.add('stopped');
      dynamicStatusText.textContent = t('status_stopped');
      dynamicStatusBtn.title = t('status_stopped_title');
    } else {
      dynamicStatusBtn.classList.add('idle');
      dynamicStatusText.textContent = t('status_ready');
      dynamicStatusBtn.title = t('status_ready_title');
    }

    // 2. Card Background & Header
    card.className = 'media-card';
    if (isPlaying) {
      card.classList.add(isVideo ? 'playing' : 'audio');
      heading.textContent = isVideo ? t('heading_video') : t('heading_audio');
    } else if (state === 'paused') {
      card.classList.add('paused');
      heading.textContent = t('heading_paused');
    } else if (isBuffering) {
      card.classList.add('buffering');
      heading.textContent = t('heading_buffering');
    } else {
      card.classList.add('idle');
      heading.textContent = t('heading_idle');
    }

    // 3. Platform & Quality Badges
    if (platformTag) platformTag.textContent = formatPlatformName(pm.domain);
    const displayResolution = (pm.resolutionLabel && pm.resolutionLabel !== 'Audio / Unknown' && pm.resolutionLabel !== 'Unknown')
      ? pm.resolutionLabel
      : (isVideo ? 'Video (Auto)' : 'Audio Stream');
    if (qualityBadge) {
      qualityBadge.textContent = displayResolution;
      qualityBadge.className = isVideo ? 'badge badge-quality' : 'badge badge-dim';
    }

    // 4. Full Video Title (prominently displayed multi-line without truncation)
    if (titleText) {
      titleText.textContent = pm.title || pm.domain || 'Active Media Stream';
      titleText.title = pm.title || 'Video Title';
    }

    // 5. Progress Bar & Numerical Readouts
    const duration = Number(pm.duration) || 0;
    const current = Number(pm.currentTime) || 0;
    const isLive = Boolean(pm.isLive && duration <= 0);
    const pct = (duration > 0)
      ? Math.min(100, Math.max(0, (current / duration) * 100))
      : (isLive ? 100 : (Number(pm.progressPercent) || 0));

    if (progressSection) progressSection.classList.remove('hidden');
    if (!isDraggingProgress && (Date.now() - lastProgressDragTime > 600)) {
      if (progressBarFill) progressBarFill.style.width = `${pct.toFixed(1)}%`;
      if (timeElapsed) timeElapsed.textContent = formatVideoTime(current);
      if (timeDuration) timeDuration.textContent = isLive ? '🔴 LIVE' : (duration > 0 ? formatVideoTime(duration) : '--:--');
      if (timeProgressPercent) timeProgressPercent.textContent = isLive ? 'LIVE' : `${pct.toFixed(1)}%`;
      const progContainer = document.getElementById('progressBarContainer');
      if (progContainer) progContainer.setAttribute('aria-valuenow', String(Math.round(pct)));
    }

    // 6. Volume Progress Bar & Control Section
    if (volumeSection) volumeSection.classList.remove('hidden');
    if (!isDraggingVolume && (Date.now() - lastVolumeDragTime > 600)) {
      const displayVol = isMuted ? 0 : volPercent;
      if (volumeBarFill) volumeBarFill.style.width = `${displayVol}%`;
      if (volumePercentReadout) volumePercentReadout.textContent = isMuted ? t('muted_percent') : `${volPercent}%`;
      if (volumeIcon) volumeIcon.textContent = isMuted ? '🔇' : (volPercent < 40 ? '🔉' : '🔊');
      if (volumeBarContainer) volumeBarContainer.setAttribute('aria-valuenow', String(displayVol));

      if (btnQuickMute) btnQuickMute.className = isMuted ? 'btn-quick-mute is-muted' : 'btn-quick-mute';
      if (quickMuteText) quickMuteText.textContent = isMuted ? t('muted_vol') : t('normal_vol');
    }

    // 7. Metrics Row (Resolution, Speed, Volume, Domain)
    if (metaRow) metaRow.classList.remove('hidden');
    if (domainBadge) domainBadge.textContent = pm.domain || 'web';
    if (resolutionBadge) resolutionBadge.textContent = displayResolution;
    if (speedBadge) speedBadge.textContent = `⚡ ${(pm.playbackRate || 1.0).toFixed(2).replace(/\.00$/, '')}x`;
    if (volumeBadge) volumeBadge.textContent = isMuted ? t('muted_vol') : `🔊 ${volPercent}%`;

    // 8. Quick Interactive Controls Row & Speed Stepper
    if (controlsRow) controlsRow.classList.remove('hidden');
    if (btnCtrlTogglePlay) {
      btnCtrlTogglePlay.textContent = isPlaying ? t('btn_pause') : t('btn_play');
      btnCtrlTogglePlay.className = isPlaying ? 'ctrl-btn primary' : 'ctrl-btn';
    }
    if (btnCtrlToggleMute) {
      btnCtrlToggleMute.textContent = isMuted ? t('btn_unmute') : t('btn_mute');
    }

    const speedDisplay = document.getElementById('ctrlSpeedDisplay');
    if (speedDisplay) {
      speedDisplay.textContent = `⚡ ${(pm.playbackRate || 1.0).toFixed(2).replace(/\.00$/, '')}x`;
    }

    // 9. Advanced Controls Row
    const advancedRow = document.getElementById('mediaAdvancedRow');
    if (advancedRow) advancedRow.classList.remove('hidden');

    const qualityDisplay = document.getElementById('ctrlQualityDisplay');
    if (qualityDisplay) {
      const qMap = {
        'tiny': '144P',
        'small': '240P',
        'medium': '360P',
        'large': '480P',
        'hd720': '720P',
        'hd1080': '1080P',
        'hd1440': '1440P',
        'hd2160': '4K',
        'hd2880': '5K',
        'highres': '8K'
      };
      let qText = 'Quality';
      if (pm.playbackQuality && qMap[pm.playbackQuality]) {
        qText = qMap[pm.playbackQuality];
      } else if (pm.playbackQuality) {
        qText = pm.playbackQuality.replace(/^hd/, '') + (pm.playbackQuality.startsWith('hd') ? 'p' : '');
      } else if (pm.resolutionLabel && pm.resolutionLabel !== 'Video (Auto)') {
        qText = pm.resolutionLabel.split(' ')[0];
      }
      qualityDisplay.textContent = qText.toUpperCase();
    }

    const microActionsRow = document.getElementById('playerMicroActionsRow');
    if (microActionsRow) microActionsRow.classList.remove('hidden');

    const studioBadge = document.getElementById('studioActiveTimestampBadge');
    if (studioBadge && timeElapsed) {
      studioBadge.textContent = timeElapsed.textContent || '00:00';
    }
    updateResumePlaybackCard(pm);
  } else {
    // Idle / No Media State
    card.className = 'media-card idle';
    heading.textContent = t('heading_idle');

    dynamicStatusBtn.className = 'dynamic-status-btn idle';
    dynamicStatusText.textContent = t('status_idle');
    dynamicStatusBtn.title = t('status_idle_title');

    if (platformTag) platformTag.textContent = 'NO MEDIA';
    if (qualityBadge) {
      qualityBadge.textContent = 'Idle';
      qualityBadge.className = 'badge badge-dim';
    }

    if (titleText) {
      titleText.textContent = t('no_media_detected');
      titleText.title = t('empty_prompt');
    }

    if (progressSection) progressSection.classList.add('hidden');
    if (volumeSection) volumeSection.classList.add('hidden');
    if (metaRow) metaRow.classList.add('hidden');
    if (controlsRow) {
      if ((Date.now() - lastControlsRowActiveTime < 1000) && activeMediaCached) {
        // Suppress adding .hidden to controlsRow to prevent transient flicker during media switching/reloading
      } else {
        controlsRow.classList.add('hidden');
      }
    }

    const advancedRow = document.getElementById('mediaAdvancedRow');
    if (advancedRow) advancedRow.classList.add('hidden');

    const microActionsRow = document.getElementById('playerMicroActionsRow');
    if (microActionsRow) microActionsRow.classList.add('hidden');

    if (mediaEmptyPrompt) mediaEmptyPrompt.classList.remove('hidden');

    if (Date.now() - lastControlsRowActiveTime >= 1000) {
      activeMediaCached = null;
    }
  }
}

/**
 * Updates WebSocket connection status badge
 */
function renderWebSocketBadge(isConnected) {
  const badge = document.getElementById('wsStatusBadge');
  const text = document.getElementById('wsStatusText');
  if (badge && text) {
    if (isConnected) {
      badge.className = 'ws-badge connected';
      text.textContent = t('hud_connected');
      const connTitle = `${t('hud_connected')} (ws://127.0.0.1:65432)`;
      badge.title = connTitle;
      badge.setAttribute('aria-label', connTitle);
    } else {
      badge.className = 'ws-badge disconnected';
      text.textContent = t('hud_offline');
      const offTitle = (currentLang === 'hi')
        ? `${t('hud_offline')} (Port 65432 - कनेक्ट करने के लिए क्लिक करें)`
        : `${t('hud_offline')} (Port 65432 - Click to Connect/Launch)`;
      badge.title = offTitle;
      badge.setAttribute('aria-label', offTitle);
    }
  }

  if (dashboardData) {
    renderDataHubBadge(Boolean(dataHubConnected && dataHubAnalytics !== null));
  }
}

/**
 * Updates Standalone SQLite Data Hub badge in popup header
 */
function renderDataHubBadge(isConnected) {
  const badge = document.getElementById('hubStatusBadge');
  const text = document.getElementById('hubStatusText');
  if (!badge || !text) return;

  if (isConnected) {
    badge.className = 'ws-badge connected';
    text.textContent = (currentLang === 'hi') ? 'डेटा हब सक्रिय' : 'Hub Active';
    const connTitle = (currentLang === 'hi')
      ? 'SQLite डेटा हब: सक्रिय (ws://127.0.0.1:65433)'
      : 'SQLite Data Hub: Active (ws://127.0.0.1:65433)';
    badge.title = connTitle;
    badge.setAttribute('aria-label', connTitle);
  } else {
    badge.className = 'ws-badge disconnected';
    text.textContent = (currentLang === 'hi') ? 'डेटा हब ऑफलाइन' : 'Hub Offline';
    const offTitle = (currentLang === 'hi')
      ? 'SQLite डेटा हब: ऑफलाइन (Port 65433 - कनेक्ट करने के लिए क्लिक करें)'
      : 'SQLite Data Hub: Offline (Port 65433 - Click to Connect)';
    badge.title = offTitle;
    badge.setAttribute('aria-label', offTitle);
  }
}

/**
 * Handles Dynamic Auto-Switching between Tier 1 Categories & Tabs (Media & Tracking)
 */
function handleAutoTabSwitching(data) {
  const pm = data && data.globalMediaState && data.globalMediaState.primaryMedia;
  const hasActiveMedia = Boolean(pm && (pm.isPlaying || pm.state === 'playing' || pm.state === 'paused' || pm.state === 'buffering'));
  const isPlayingNow = Boolean(pm && pm.isPlaying);

  // Live pulsating dot on Tab 1
  const liveDot = document.getElementById('tabMediaLiveDot');
  if (liveDot) {
    liveDot.classList.toggle('hidden', !isPlayingNow);
  }

  // 1. Initial Load: Automatically choose the right category and tab
  if (isInitialLoad) {
    isInitialLoad = false;
    if (hasActiveMedia) {
      switchTier1Category('playback', false);
      switchTopTab('media', false);
    } else {
      switchTier1Category('analytics', false);
      switchTopTab('tracking', false);
    }
  }

  // 2. Playback just started while popup is open -> Auto-switch to Playback / Media
  if (isPlayingNow && !lastMediaPlaying) {
    if (!userManualOverride) {
      switchTier1Category('playback', false);
      switchTopTab('media', false);
    }
  }

  // 3. If no media and user hasn't explicitly chosen tabs -> Auto-switch to Analytics / Tracking
  if (!userManualOverride && !hasActiveMedia && activeTier1Category === 'playback' && activeTopTab === 'media') {
    switchTier1Category('analytics', false);
    switchTopTab('tracking', false);
  }

  lastMediaPlaying = isPlayingNow;
}

/**
 * Full dashboard refresh
 */
async function refreshDashboard(forceRefresh = false) {
  const freshData = await fetchDashboardData(forceRefresh);
  if (freshData) {
    dashboardData = freshData;
  }
  if (!dashboardData) return;

  dataHubConnected = Boolean(dashboardData.dataHubConnected);

  // If Standalone SQLite Data Hub is connected, query analytics matching dashboard.js pattern
  if (dataHubConnected) {
    try {
      const hubRes = await new Promise((res) => {
        try {
          const p = browserAPI.runtime.sendMessage({
            type: 'QUERY_DATA_HUB',
            query: 'ANALYTICS',
            browser: selectedBrowser || 'all',
            tracking_mode: selectedTrackingMode || 'all',
            date: (dashboardData && dashboardData.todayStr) || getTodayDateString()
          }, (hr) => {
            if (browserAPI.runtime.lastError || !hr || !hr.success) {
              res(null);
            } else {
              res(hr.data || null);
            }
          });
          if (p && typeof p.catch === 'function') p.catch(() => res(null));
        } catch (_) {
          res(null);
        }
      });

      if (hubRes) {
        dataHubAnalytics = hubRes;
        renderDataHubBadge(true);
        if (Array.isArray(hubRes.registered_browsers)) {
          updateBrowserFilterOptions(hubRes.registered_browsers);
        }
      } else {
        dataHubAnalytics = null;
        renderDataHubBadge(false);
      }
    } catch (_) {
      dataHubAnalytics = null;
      renderDataHubBadge(false);
    }
  } else {
    dataHubAnalytics = null;
    renderDataHubBadge(false);
  }

  handleAutoTabSwitching(dashboardData);
  if (typeof dashboardData.isTrackingPaused === 'boolean') {
    isTrackingPaused = dashboardData.isTrackingPaused;
    updateTrackingPauseButtonUI(isTrackingPaused);
  }
  renderWebSocketBadge(dashboardData.wsConnected);
  renderMediaCard(dashboardData.globalMediaState);
  renderStatsPills(dashboardData);

  const { items, totalSeconds } = processDomainStats(dashboardData, currentTemporalTab);
  renderDonutChart(items, totalSeconds);
  renderDomainList(items, totalSeconds);
}

/**
 * Calculates volume percent from pointer coordinate and updates UI + sends command
 */
function updateVolumeFromEvent(e) {
  const container = document.getElementById('volumeBarContainer');
  const fill = document.getElementById('volumeBarFill');
  const readout = document.getElementById('volumePercentReadout');
  const icon = document.getElementById('volumeIcon');
  if (!container || !fill || !readout || !icon) return;

  const rect = container.getBoundingClientRect();
  const clientX = e.clientX !== undefined ? e.clientX : (e.touches && e.touches[0] ? e.touches[0].clientX : 0);
  const clickX = Math.max(0, Math.min(rect.width, clientX - rect.left));
  const percent = rect.width > 0 ? Math.round((clickX / rect.width) * 100) : 100;

  fill.style.width = `${percent}%`;
  readout.textContent = `${percent}%`;
  icon.textContent = percent === 0 ? '🔇' : (percent < 40 ? '🔉' : '🔊');
  container.setAttribute('aria-valuenow', String(percent));

  const targetTabId = getActiveMediaTabId();

  // Direct fast MAIN world scripting execution for YouTube & HTML5 video (0ms volume response)
  if (browserAPI.scripting && typeof browserAPI.scripting.executeScript === 'function' && targetTabId) {
    browserAPI.scripting.executeScript({
      target: { tabId: targetTabId },
      world: 'MAIN',
      func: (volPercent) => {
        const moviePlayer = document.getElementById('movie_player') || window.movie_player;
        const video = Array.from(document.querySelectorAll('video')).find(v => !v.paused) || document.querySelector('video');
        if (moviePlayer && typeof moviePlayer.setVolume === 'function') {
          try {
            moviePlayer.setVolume(volPercent);
            if (volPercent === 0 && typeof moviePlayer.mute === 'function') {
              moviePlayer.mute();
            } else if (volPercent > 0 && typeof moviePlayer.unMute === 'function') {
              moviePlayer.unMute();
            }
          } catch (_) {}
        }
        if (video) {
          try {
            video.volume = volPercent / 100;
            video.muted = (volPercent === 0);
          } catch (_) {}
        }
      },
      args: [percent]
    }).catch(() => {});
  }

  sendMediaControl('set_volume', { percent, volume: percent / 100 }, targetTabId);
}

/**
 * Calculates timeline seek percent from pointer coordinate and updates UI + sends command
 */
function updateProgressFromEvent(e) {
  const container = document.getElementById('progressBarContainer');
  const fill = document.getElementById('progressBarFill');
  const timeElapsed = document.getElementById('timeElapsed');
  const timeProgressPercent = document.getElementById('timeProgressPercent');
  if (!container || !fill) return;

  const rect = container.getBoundingClientRect();
  const clientX = e.clientX !== undefined ? e.clientX : (e.touches && e.touches[0] ? e.touches[0].clientX : 0);
  const clickX = Math.max(0, Math.min(rect.width, clientX - rect.left));
  const pct = rect.width > 0 ? Math.max(0, Math.min(100, (clickX / rect.width) * 100)) : 0;

  fill.style.width = `${pct.toFixed(1)}%`;
  if (timeProgressPercent) timeProgressPercent.textContent = `${pct.toFixed(1)}%`;
  container.setAttribute('aria-valuenow', String(Math.round(pct)));

  const pm = (activeMediaCached && activeMediaCached.tabId) ? activeMediaCached : (dashboardData && dashboardData.globalMediaState && dashboardData.globalMediaState.primaryMedia);
  const dur = (pm && Number.isFinite(pm.duration) && pm.duration > 0) ? pm.duration : (activeMediaCached && activeMediaCached.duration ? activeMediaCached.duration : 0);
  const targetSeconds = dur > 0 ? (pct / 100) * dur : 0;
  if (dur > 0 && timeElapsed) {
    timeElapsed.textContent = formatVideoTime(targetSeconds);
  }

  const targetTabId = (pm && pm.tabId) || getActiveMediaTabId();

  // Direct fast MAIN world scripting execution for YouTube & HTML5 video (0ms timeline seek)
  if (browserAPI.scripting && typeof browserAPI.scripting.executeScript === 'function' && targetTabId) {
    browserAPI.scripting.executeScript({
      target: { tabId: targetTabId },
      world: 'MAIN',
      func: (seekPercent, seekSeconds) => {
        const moviePlayer = document.getElementById('movie_player') || window.movie_player;
        const video = Array.from(document.querySelectorAll('video')).find(v => !v.paused) || document.querySelector('video');
        let dur = 0;
        if (moviePlayer && typeof moviePlayer.getDuration === 'function') {
          try { dur = moviePlayer.getDuration() || 0; } catch (_) {}
        }
        if ((!dur || dur <= 0) && video) {
          dur = video.duration || 0;
        }
        const target = seekSeconds > 0 ? seekSeconds : (dur > 0 ? (seekPercent / 100) * dur : 0);
        if (moviePlayer && typeof moviePlayer.seekTo === 'function') {
          try { moviePlayer.seekTo(target, true); } catch (_) {}
        }
        if (video) {
          try { video.currentTime = target; } catch (_) {}
        }
      },
      args: [pct, targetSeconds]
    }).catch(() => {});
  }

  sendMediaControl('seek_percent', { percent: pct, positionSeconds: targetSeconds }, targetTabId);
}

// =============================================================================
// 4-Pillar Hub Architecture: State & Helper Functions
// =============================================================================

let smartAutomations = {
  auto_pause_new_tab: false,
  auto_ad_silencer: false,
  domain_speed_memory: true
};

let audioLabSettings = {
  master_boost: 100,
  audio_only: false,
  eq_preset: 'flat',
  eq_bands: {
    '60': 0,
    '250': 0,
    '1000': 0,
    '4000': 0,
    '16000': 0
  },
  vocal_clarity: false,
  night_shield: false
};

const EQ_PRESETS = {
  flat: [0, 0, 0, 0, 0],
  bass_boost: [6, 4, 1, 0, -1],
  vocal_clarify: [-3, 1, 4, 5, 2],
  rock: [5, 3, -1, 3, 5],
  night: [-4, -2, 2, 1, -3]
};

let studioNotes = [];
let studioScreenshots = [];
let lastWatchedPlayback = null;

let focusSettings = {
  doomscroll_enabled: false,
  doomscroll_interval_minutes: 30
};

let quickSettings = {
  default_tab: 'media',
  sync_interval: 2000,
  notification_sound: true,
  high_contrast: false
};

let dashboardSyncIntervalId = null;

function startDashboardAutoSync(intervalMs) {
  if (dashboardSyncIntervalId) {
    clearInterval(dashboardSyncIntervalId);
    dashboardSyncIntervalId = null;
  }
  const parsed = parseInt(intervalMs, 10);
  const fallback = !isNaN(parsed) ? parsed : 2000;
  const safeInterval = Math.max(500, Math.min(10000, fallback));
  dashboardSyncIntervalId = setInterval(refreshDashboard, safeInterval);
}

function playNotificationChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    const now = ctx.currentTime;
    // D5 (587.33Hz) ramping to A5 (880Hz) over 350ms duration
    osc.frequency.setValueAtTime(587.33, now);
    osc.frequency.exponentialRampToValueAtTime(880.0, now + 0.35);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.2, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.36);

    osc.onended = () => {
      try {
        ctx.close().catch(() => {});
      } catch (_) {}
    };
  } catch (err) {
    console.warn('[Popup] Notification chime suppressed:', err);
  }
}

function getActiveMediaTabId() {
  return (activeMediaCached && activeMediaCached.tabId) ||
    (dashboardData && dashboardData.globalMediaState && dashboardData.globalMediaState.primaryMedia && dashboardData.globalMediaState.primaryMedia.tabId) ||
    activeTabId ||
    null;
}

function persistAudioSettings() {
  try {
    browserAPI.storage.local.set({ audio_lab_settings: audioLabSettings });
    const targetTabId = getActiveMediaTabId();
    if (targetTabId && browserAPI.tabs && typeof browserAPI.tabs.sendMessage === 'function') {
      safePopupTabSendMessage(targetTabId, {
        type: 'APPLY_AUDIO_LAB_SETTINGS',
        settings: audioLabSettings
      });
    }
    // Also dispatch to background service worker for reliable relay
    safePopupRuntimeSendMessage({
      type: 'APPLY_AUDIO_LAB_SETTINGS',
      settings: audioLabSettings,
      tabId: targetTabId
    });
  } catch (_) {}
}

function saveScreenshot(snap) {
  if (!snap) return;
  studioScreenshots.unshift(snap);
  if (studioScreenshots.length > 12) studioScreenshots.pop();
  try {
    browserAPI.storage.local.set({ studio_screenshots: studioScreenshots });
  } catch (_) {}
  renderStudioScreenshots();
}

function renderStudioNotesList() {
  const container = document.getElementById('studioNotesListContainer') || document.getElementById('studioBookmarksList');
  if (!container) return;
  while (container.firstChild) {
    container.removeChild(container.firstChild);
  }
  if (!studioNotes || studioNotes.length === 0) {
    const emptyDiv = document.createElement('div');
    emptyDiv.className = 'empty-state-sm';
    const span = document.createElement('span');
    span.textContent = 'No bookmarked timestamps yet. Click 📌 Pin above!';
    emptyDiv.appendChild(span);
    container.appendChild(emptyDiv);
    return;
  }
  studioNotes.forEach(note => {
    const item = document.createElement('div');
    item.className = 'studio-clip-item';

    const timeBtn = document.createElement('button');
    timeBtn.className = 'clip-time-btn';
    timeBtn.textContent = note.timestampFormatted || '00:00';
    timeBtn.title = 'Jump to timestamp';
    timeBtn.addEventListener('click', () => {
      sendMediaControl('seek_position', { position: note.timestamp });
      showPopupToast(`Jumped to ${note.timestampFormatted}`);
    });

    const contentDiv = document.createElement('div');
    contentDiv.className = 'clip-content';

    const textSpan = document.createElement('span');
    textSpan.className = 'clip-text';
    textSpan.textContent = note.text || 'Note';

    const sourceSpan = document.createElement('span');
    sourceSpan.className = 'clip-source';
    sourceSpan.textContent = note.title || 'Media';

    contentDiv.appendChild(textSpan);
    contentDiv.appendChild(sourceSpan);

    const delBtn = document.createElement('button');
    delBtn.className = 'btn-delete-clip';
    delBtn.textContent = '✕';
    delBtn.title = 'Delete note';
    delBtn.addEventListener('click', () => {
      studioNotes = studioNotes.filter(n => n.id !== note.id);
      browserAPI.storage.local.set({ studio_notes: studioNotes });
      renderStudioNotesList();
    });

    item.appendChild(timeBtn);
    item.appendChild(contentDiv);
    item.appendChild(delBtn);
    container.appendChild(item);
  });
}

function renderStudioScreenshots() {
  const container = document.getElementById('studioScreenshotsContainer') || document.getElementById('studioScreenshotsGrid');
  if (!container) return;
  while (container.firstChild) {
    container.removeChild(container.firstChild);
  }
  if (!studioScreenshots || studioScreenshots.length === 0) {
    const emptyDiv = document.createElement('div');
    emptyDiv.className = 'empty-state-sm';
    const span = document.createElement('span');
    span.textContent = 'Click 📸 Snap in Player to capture frames.';
    emptyDiv.appendChild(span);
    container.appendChild(emptyDiv);
    return;
  }
  studioScreenshots.slice(0, 6).forEach(snap => {
    const wrap = document.createElement('div');
    wrap.className = 'screenshot-thumb-wrap';

    const img = document.createElement('img');
    img.className = 'screenshot-thumb-img';
    img.src = snap.dataUrl;
    img.alt = snap.title || 'Snapshot';

    const overlay = document.createElement('div');
    overlay.className = 'screenshot-thumb-overlay';

    const copyBtn = document.createElement('button');
    copyBtn.className = 'btn-text-sm';
    copyBtn.textContent = '📋';
    copyBtn.title = 'Copy Image';
    copyBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      showPopupToast('Snapshot ready');
    });

    const delBtn = document.createElement('button');
    delBtn.className = 'btn-delete-clip';
    delBtn.textContent = '✕';
    delBtn.title = 'Delete';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      studioScreenshots = studioScreenshots.filter(s => s.id !== snap.id);
      browserAPI.storage.local.set({ studio_screenshots: studioScreenshots });
      renderStudioScreenshots();
    });

    overlay.appendChild(copyBtn);
    overlay.appendChild(delBtn);
    wrap.appendChild(img);
    wrap.appendChild(overlay);
    container.appendChild(wrap);
  });
}

function updateResumePlaybackCard(pm) {
  if (pm && pm.title && pm.currentTime > 5) {
    let domainStr = pm.domain || '';
    if (!domainStr && pm.url) {
      try { domainStr = new URL(pm.url).hostname; } catch (_) {}
    }
    lastWatchedPlayback = {
      title: pm.title,
      domain: domainStr,
      currentTime: pm.currentTime,
      timestampFormatted: formatTime(pm.currentTime),
      url: pm.url
    };
    try {
      browserAPI.storage.local.set({ studio_last_playback: lastWatchedPlayback });
    } catch (_) {}
  }
  const resumeCard = document.getElementById('studioResumePlaybackCard') || document.getElementById('studioResumeCard');
  const titleEl = document.getElementById('resumeVideoTitle');
  const metaEl = document.getElementById('resumeVideoMeta');
  if (resumeCard && lastWatchedPlayback) {
    resumeCard.classList.remove('hidden');
    if (titleEl) titleEl.textContent = lastWatchedPlayback.title || 'Last Watched Video';
    if (metaEl) metaEl.textContent = `${lastWatchedPlayback.domain || 'web'} • Paused at ${lastWatchedPlayback.timestampFormatted || '00:00'}`;
  }
}

function updateFocusRatio(items, totalSeconds) {
  const entertainmentDomains = new Set([
    'youtube.com', 'netflix.com', 'spotify.com', 'twitch.tv',
    'twitter.com', 'x.com', 'reddit.com', 'tiktok.com',
    'instagram.com', 'facebook.com', 'vimeo.com', 'soundcloud.com',
    'hulu.com', 'disneyplus.com', 'primevideo.com'
  ]);
  let entSeconds = 0;
  if (Array.isArray(items)) {
    for (const item of items) {
      const d = (item.domain || '').toLowerCase().replace(/^www\./, '');
      if (entertainmentDomains.has(d) || Array.from(entertainmentDomains).some(ed => d.endsWith('.' + ed))) {
        entSeconds += (item.seconds || 0);
      }
    }
  }
  const total = Math.max(0, totalSeconds || 0);
  let prodPercent = 75;
  let entPercent = 25;
  if (total > 0) {
    const prodSeconds = Math.max(0, total - entSeconds);
    prodPercent = Math.min(100, Math.max(0, Math.round((prodSeconds / total) * 100)));
    entPercent = 100 - prodPercent;
  }
  const prodBar = document.getElementById('focusRatioProductiveFill') || document.getElementById('focusRatioProductiveBar');
  const entBar = document.getElementById('focusRatioEntertainmentBar');
  const ratioText = document.getElementById('focusRatioPercentText') || document.getElementById('focusRatioText');
  if (prodBar) prodBar.style.width = prodPercent + '%';
  if (entBar) entBar.style.width = entPercent + '%';
  if (ratioText) {
    ratioText.textContent = `${prodPercent}% Productive`;
    ratioText.classList.toggle('ratio-optimal', prodPercent >= 50);
    ratioText.classList.toggle('ratio-warning', prodPercent < 50);
  }
  const prodPctEl = document.getElementById('focusRatioProdPct');
  const entPctEl = document.getElementById('focusRatioEntPct');
  if (prodPctEl) prodPctEl.textContent = `${prodPercent}%`;
  if (entPctEl) entPctEl.textContent = `${entPercent}%`;
  const track = document.querySelector('.ratio-progress-track');
  if (track) track.setAttribute('aria-valuenow', String(prodPercent));
}

function updateDoomscrollStatusUI(isEnabled) {
  const badge = document.getElementById('doomscrollStatusBadge');
  const text = document.getElementById('doomscrollStatusText');
  const card = document.getElementById('doomscrollBreakerCard');
  const active = Boolean(isEnabled);
  if (badge) {
    badge.classList.toggle('active', active);
    badge.classList.toggle('standby', !active);
  }
  if (text) {
    text.textContent = active ? t('doomscroll_status_active') : t('doomscroll_status_standby');
  }
  if (card) {
    card.classList.toggle('active-nudge', active);
  }
}
// Focus & Digital Wellness

if (typeof window !== 'undefined') {
  window.__SentinelFocusTestHooks = {
    updateFocusRatio,
    updateDoomscrollStatusUI
  };
}

let popupListenersAttached = false;

/**
 * UI Event Listeners Setup
 */
// =============================================================================
// Sleep Timer & Bedtime Automation Core (Tab 7 & Popover Unified Engine)
// =============================================================================
const SLEEP_DIAL_CIRCUMFERENCE = 339.292; // 2 * Math.PI * 54
let currentSleepTimer = null;
let sleepTimerInterval = null;

function updateRadialSleepDial(remainingMs, totalDurationMs, isRunning, isPaused, isFading) {
  const progressCircle = document.getElementById('sleepDialProgress');
  if (!progressCircle) return;

  if (totalDurationMs <= 0 || remainingMs <= 0) {
    progressCircle.style.strokeDashoffset = String(SLEEP_DIAL_CIRCUMFERENCE);
    return;
  }

  const ratio = Math.max(0, Math.min(1, remainingMs / totalDurationMs));
  const offset = SLEEP_DIAL_CIRCUMFERENCE * (1 - ratio);
  progressCircle.style.strokeDashoffset = String(offset.toFixed(2));
}

function renderSleepTabState(timer) {
  currentSleepTimer = timer || { state: 'IDLE' };
  const countdownEl = document.getElementById('sleepDialCountdown');
  const countdownTimeEl = document.getElementById('sleepDialCountdownTime');
  const targetTimeEl = document.getElementById('sleepDialTargetTime');
  const targetFinishEl = document.getElementById('sleepDialFinishTime');
  const badgeEl = document.getElementById('sleepDialStatusBadge');
  const toggleBtnText = document.getElementById('btnSleepToggleRunText');
  const toggleBtnIcon = document.getElementById('btnSleepToggleRunIcon');
  const activeDot = document.getElementById('tabSleepActiveDot');
  const footerDot = document.getElementById('sleepTimerActiveDot');

  const isIdle = !timer || timer.state === 'IDLE' || timer.state === 'CANCELLED' || !timer.targetTime;

  if (isIdle) {
    if (countdownTimeEl) countdownTimeEl.textContent = '00:00';
    else if (countdownEl) countdownEl.textContent = '00:00';
    if (targetFinishEl) targetFinishEl.textContent = 'No active timer';
    else if (targetTimeEl) targetTimeEl.textContent = 'No active timer';

    if (badgeEl) {
      badgeEl.textContent = 'IDLE';
      badgeEl.className = 'sleep-status-badge idle';
    }
    if (toggleBtnText) toggleBtnText.textContent = 'Start';
    if (toggleBtnIcon) toggleBtnIcon.textContent = '▶';
    if (activeDot) activeDot.classList.add('hidden');
    if (footerDot) footerDot.classList.add('hidden');
    updateRadialSleepDial(0, 1, false, false, false);

    document.querySelectorAll('.sleep-tab-preset-btn').forEach(b => b.classList.remove('active'));
    return;
  }

  const now = Date.now();
  const isPaused = timer.state === 'PAUSED';
  const remainingMs = isPaused 
    ? (timer.remainingMs || Math.max(0, timer.targetTime - (timer.pausedAt || now)))
    : Math.max(0, timer.targetTime - now);
  const totalMs = timer.durationMs || (timer.durationMinutes * 60 * 1000) || 1;

  const totalSecs = Math.max(0, Math.ceil(remainingMs / 1000));
  const hrs = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  const timeStr = hrs > 0
    ? `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
    : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  if (countdownTimeEl) countdownTimeEl.textContent = timeStr;
  else if (countdownEl) countdownEl.textContent = timeStr;

  if (targetFinishEl || targetTimeEl) {
    const projectedTarget = isPaused ? (now + remainingMs) : timer.targetTime;
    const d = new Date(projectedTarget);
    let h = d.getHours();
    const m = String(d.getMinutes()).padStart(2, '0');
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    const finishStr = `Sleep at ${h}:${m} ${ampm}`;
    if (targetFinishEl) targetFinishEl.textContent = finishStr;
    else if (targetTimeEl) targetTimeEl.textContent = finishStr;
  }

  const isRunning = timer.state === 'RUNNING';
  const isFading = timer.state === 'FADING';
  if (badgeEl) {
    badgeEl.textContent = timer.state;
    badgeEl.className = `sleep-status-badge ${timer.state.toLowerCase()}`;
  }

  if (toggleBtnText && toggleBtnIcon) {
    if (isRunning) {
      toggleBtnText.textContent = 'Pause';
      toggleBtnIcon.textContent = '⏸';
    } else if (isPaused) {
      toggleBtnText.textContent = 'Resume';
      toggleBtnIcon.textContent = '▶';
    } else {
      toggleBtnText.textContent = 'Start';
      toggleBtnIcon.textContent = '▶';
    }
  }

  if (activeDot) activeDot.classList.toggle('hidden', isIdle);
  if (footerDot) footerDot.classList.toggle('hidden', isIdle);

  document.querySelectorAll('.sleep-tab-preset-btn').forEach(btn => {
    const minsPreset = parseInt(btn.getAttribute('data-minutes'), 10);
    btn.classList.toggle('active', minsPreset === timer.durationMinutes);
  });

  updateRadialSleepDial(remainingMs, totalMs, isRunning, isPaused, isFading);
}

function renderSleepTimerUI(timer) {
  renderSleepTabState(timer);

  const container = document.getElementById('activeCountdownContainer');
  const presetsContainer = document.getElementById('sleepPresetsContainer');
  const timeRemainingEl = document.getElementById('countdownTimeRemaining');
  const badgeEl = document.getElementById('countdownStatusBadge');
  const progressFill = document.getElementById('countdownProgressFill');
  const activeDot = document.getElementById('sleepTimerActiveDot');

  if (!timer || timer.state === 'IDLE' || timer.state === 'CANCELLED' || !timer.targetTime) {
    if (container) container.classList.add('hidden');
    if (presetsContainer) presetsContainer.classList.remove('hidden');
    if (activeDot) activeDot.classList.add('hidden');
    return;
  }

  const now = Date.now();
  const isPaused = timer.state === 'PAUSED';
  const remainingMs = isPaused
    ? (timer.remainingMs || Math.max(0, timer.targetTime - (timer.pausedAt || now)))
    : Math.max(0, timer.targetTime - now);
  const totalMs = timer.durationMs || (timer.durationMinutes * 60 * 1000) || 1;
  const ratio = Math.max(0, Math.min(1, remainingMs / totalMs));

  const totalSecs = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  if (container) container.classList.remove('hidden');
  if (presetsContainer) presetsContainer.classList.add('hidden');
  if (timeRemainingEl) timeRemainingEl.textContent = timeStr;
  if (badgeEl) badgeEl.textContent = timer.state;
  if (progressFill) progressFill.style.width = `${(ratio * 100).toFixed(1)}%`;
  if (activeDot) activeDot.classList.remove('hidden');
}

function syncSleepTimerState() {
  try {
    browserAPI.storage.local.get(['sentinel_sleep_timer', 'sentinel_sleep_settings'], (res) => {
      const timer = res && res.sentinel_sleep_timer;
      renderSleepTimerUI(timer);

      const settings = (res && res.sentinel_sleep_settings) || {};
      const toggleEndOfVideo = document.getElementById('toggleSleepEndOfVideo');
      if (toggleEndOfVideo && typeof settings.endOfVideo === 'boolean') {
        toggleEndOfVideo.checked = settings.endOfVideo;
      }
      const toggleFade = document.getElementById('toggleSleepFadeCurve');
      if (toggleFade && typeof settings.enableAudioFadeOut === 'boolean') {
        toggleFade.checked = settings.enableAudioFadeOut;
      }
      const selectFade = document.getElementById('selectSleepFadeCurve');
      if (selectFade && settings.fadeDurationSeconds) {
        selectFade.value = String(settings.fadeDurationSeconds);
      }
      const toggleInactivity = document.getElementById('toggleSleepInactivitySentinel');
      if (toggleInactivity && typeof settings.enableInactivityAutoSleep === 'boolean') {
        toggleInactivity.checked = settings.enableInactivityAutoSleep;
      }
      const selectAction = document.getElementById('selectSleepTimeoutAction');
      if (selectAction && settings.timeoutAction) {
        selectAction.value = settings.timeoutAction;
      }
    });
  } catch (_) {}
}

function extendSleepTimerMinutes(minsToAdd) {
  const extraMs = minsToAdd * 60 * 1000;
  browserAPI.storage.local.get(['sentinel_sleep_timer', 'sentinel_sleep_settings'], (res) => {
    let timer = res.sentinel_sleep_timer;
    const now = Date.now();
    if (timer && (timer.state === 'RUNNING' || timer.state === 'FADING') && timer.targetTime > now) {
      timer.durationMinutes = (timer.durationMinutes || 0) + minsToAdd;
      timer.durationMs = (timer.durationMs || 0) + extraMs;
      timer.targetTime += extraMs;
      timer.lastUpdated = now;
      if (timer.state === 'FADING') {
        timer.state = 'RUNNING';
      }
    } else if (timer && timer.state === 'PAUSED') {
      timer.durationMinutes = (timer.durationMinutes || 0) + minsToAdd;
      timer.durationMs = (timer.durationMs || 0) + extraMs;
      timer.remainingMs = (timer.remainingMs || 0) + extraMs;
      timer.lastUpdated = now;
    } else {
      const fadeCurveEl = document.getElementById('toggleSleepFadeCurve');
      const fadeSelectEl = document.getElementById('selectSleepFadeCurve');
      const endVideoEl = document.getElementById('toggleSleepEndOfVideo');
      timer = {
        state: 'RUNNING',
        durationMinutes: minsToAdd,
        durationMs: extraMs,
        startTime: now,
        targetTime: now + extraMs,
        pauseMedia: true,
        pauseTracking: true,
        enableFadeOut: fadeCurveEl ? fadeCurveEl.checked : true,
        fadeDurationSeconds: fadeSelectEl ? (parseInt(fadeSelectEl.value, 10) || 30) : 30,
        lastUpdated: now,
        endOfVideo: endVideoEl ? endVideoEl.checked : false
      };
    }

    browserAPI.storage.local.set({ sentinel_sleep_timer: timer }, () => {
      safePopupRuntimeSendMessage({ action: 'EXTEND_SLEEP_TIMER', extraMinutes: minsToAdd });
      renderSleepTimerUI(timer);
      showPopupToast(`Added +${minsToAdd}m to sleep timer`, 'success');
    });
  });
}

function startSleepTimerWithMinutes(minutes) {
  const mins = Math.max(1, Math.min(1440, parseInt(minutes, 10) || 30));
  const fadeCurveEl = document.getElementById('toggleSleepFadeCurve');
  const enableFade = fadeCurveEl ? fadeCurveEl.checked : true;
  const fadeSelectEl = document.getElementById('selectSleepFadeCurve');
  const fadeSec = fadeSelectEl ? (parseInt(fadeSelectEl.value, 10) || 30) : 30;
  const endVideoEl = document.getElementById('toggleSleepEndOfVideo');
  const endVideo = endVideoEl ? endVideoEl.checked : false;

  const now = Date.now();
  const durationMs = mins * 60 * 1000;
  const timer = {
    state: 'RUNNING',
    durationMinutes: mins,
    durationMs: durationMs,
    startTime: now,
    targetTime: now + durationMs,
    pauseMedia: true,
    pauseTracking: true,
    enableFadeOut: enableFade,
    fadeDurationSeconds: fadeSec,
    lastUpdated: now,
    endOfVideo: endVideo
  };

  const sent = safePopupRuntimeSendMessage({
    type: 'SET_SLEEP_TIMER',
    durationMinutes: mins,
    enableFade: enableFade
  }, (res) => {
    const stateToRender = (res && res.success && res.state) ? res.state : timer;
    renderSleepTimerUI(stateToRender);
    showPopupToast(`Sleep timer set for ${mins}m`, 'success');
  });
  if (!sent) {
    renderSleepTimerUI(timer);
  }

  try {
    browserAPI.storage.local.set({ sentinel_sleep_timer: timer });
  } catch (_) {}
}

function setupEventListeners() {
  if (popupListenersAttached) return;
  popupListenersAttached = true;

  // Tier 1 Segmented Category Navigation Click Listeners
  const tier1Buttons = [
    { id: 'tier1BtnPlayback', category: 'playback' },
    { id: 'tier1BtnStudio', category: 'studio' },
    { id: 'tier1BtnAnalytics', category: 'analytics' },
    { id: 'tier1BtnWellness', category: 'wellness' }
  ];
  tier1Buttons.forEach(({ id, category }) => {
    const btn = document.getElementById(id);
    if (btn) {
      btn.addEventListener('click', () => {
        switchTier1Category(category, true);
      });
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          switchTier1Category(category, true);
        }
      });
    }
  });

  // Top Primary Multi-Tabs Navigation (6-Tab Single-Word Architecture)
  const tabMediaBtn = document.getElementById('mainTabMedia');
  const tabAudioBtn = document.getElementById('mainTabAudio');
  const tabToolsBtn = document.getElementById('mainTabTools');
  const tabStudioBtn = document.getElementById('mainTabStudio');
  const tabTrackingBtn = document.getElementById('mainTabTracking');
  const tabDomainsBtn = document.getElementById('mainTabDomains');
  const btnGoToTracking = document.getElementById('btnGoToTracking');

  if (tabMediaBtn) {
    tabMediaBtn.addEventListener('click', () => {
      switchTopTab('media', true);
    });
  }

  if (tabAudioBtn) {
    tabAudioBtn.addEventListener('click', () => {
      switchTopTab('audio', true);
    });
  }

  if (tabToolsBtn) {
    tabToolsBtn.addEventListener('click', () => {
      switchTopTab('tools', true);
    });
  }

  if (tabStudioBtn) {
    tabStudioBtn.addEventListener('click', () => {
      switchTopTab('studio', true);
    });
  }

  if (tabTrackingBtn) {
    tabTrackingBtn.addEventListener('click', () => {
      switchTopTab('tracking', true);
    });
  }

  if (tabDomainsBtn) {
    tabDomainsBtn.addEventListener('click', () => {
      switchTopTab('domains', true);
    });
  }

  const mainTabSleep = document.getElementById('mainTabSleep');
  if (mainTabSleep) {
    mainTabSleep.addEventListener('click', () => {
      switchTopTab('sleep', true);
    });
  }

  const mainTabFocus = document.getElementById('mainTabFocus');
  if (mainTabFocus) {
    mainTabFocus.addEventListener('click', () => {
      switchTopTab('focus', true);
    });
  }

  if (btnGoToTracking) {
    btnGoToTracking.addEventListener('click', () => {
      switchTopTab('tracking', true);
    });
  }

  // Theme Toggle Button (Light/Dark Mode Shift)
  const btnThemeToggle = document.getElementById('btnThemeToggle');
  if (btnThemeToggle) {
    btnThemeToggle.addEventListener('click', () => {
      toggleThemeMode();
    });
    btnThemeToggle.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleThemeMode();
      }
    });
  }

  // Quick Settings Popover
  const btnQuickSettings = document.getElementById('btnQuickSettings');
  const quickSettingsPopover = document.getElementById('quickSettingsPopover');
  const btnCloseQuickSettings = document.getElementById('btnCloseQuickSettings');
  const selectDefaultTab = document.getElementById('selectDefaultTab');
  const selectSyncInterval = document.getElementById('selectSyncInterval');
  const toggleNotificationSound = document.getElementById('toggleNotificationSound');
  const toggleHighContrast = document.getElementById('toggleHighContrast');

  if (btnQuickSettings && quickSettingsPopover) {
    btnQuickSettings.addEventListener('click', (e) => {
      e.stopPropagation();
      quickSettingsPopover.classList.toggle('hidden');
      btnQuickSettings.setAttribute('aria-expanded', String(!quickSettingsPopover.classList.contains('hidden')));
    });
  }
  if (btnCloseQuickSettings && quickSettingsPopover) {
    btnCloseQuickSettings.addEventListener('click', () => {
      quickSettingsPopover.classList.add('hidden');
      if (btnQuickSettings) btnQuickSettings.setAttribute('aria-expanded', 'false');
    });
  }
  document.addEventListener('click', (e) => {
    if (quickSettingsPopover && !quickSettingsPopover.classList.contains('hidden')) {
      if (!quickSettingsPopover.contains(e.target) && !btnQuickSettings.contains(e.target)) {
        quickSettingsPopover.classList.add('hidden');
        if (btnQuickSettings) btnQuickSettings.setAttribute('aria-expanded', 'false');
      }
    }
  });

  if (selectDefaultTab) {
    selectDefaultTab.addEventListener('change', () => {
      // Legacy 6-tab check: ['media', 'audio', 'tools', 'studio', 'tracking', 'domains']
      const validTabs = ['media', 'audio', 'tools', 'studio', 'tracking', 'domains', 'sleep', 'focus'];
      const chosen = selectDefaultTab.value;
      quickSettings.default_tab = validTabs.includes(chosen) ? chosen : 'media';
      browserAPI.storage.local.set({ quick_settings: quickSettings });
    });
  }
  if (selectSyncInterval) {
    selectSyncInterval.addEventListener('change', () => {
      quickSettings.sync_interval = parseInt(selectSyncInterval.value, 10);
      browserAPI.storage.local.set({ quick_settings: quickSettings });
      startDashboardAutoSync(quickSettings.sync_interval);
    });
  }
  if (toggleNotificationSound) {
    toggleNotificationSound.addEventListener('change', () => {
      quickSettings.notification_sound = toggleNotificationSound.checked;
      browserAPI.storage.local.set({ quick_settings: quickSettings });
      if (quickSettings.notification_sound) {
        playNotificationChime();
      }
    });
  }
  if (toggleHighContrast) {
    toggleHighContrast.addEventListener('change', () => {
      quickSettings.high_contrast = toggleHighContrast.checked;
      document.body.classList.toggle('high-contrast-mode', quickSettings.high_contrast);
      browserAPI.storage.local.set({ quick_settings: quickSettings });
    });
  }

  // Player Micro-Actions
  const btnCardScreenshot = document.getElementById('btnCardScreenshot');
  const btnCardCinemaDim = document.getElementById('btnCardCinemaDim');
  const btnCardLoopMedia = document.getElementById('btnCardLoopMedia');
  const btnCardNextTrack = document.getElementById('btnCardNextTrack');
  const btnCardCopyTimestamp = document.getElementById('btnCardCopyTimestamp');

  // Precision Video Frame Screenshot Extraction (Defect 10)
  async function capturePrecisionScreenshot() {
    const targetTabId = getActiveMediaTabId();
    if (!targetTabId) {
      showPopupToast('No active media tab found', 'warning');
      return false;
    }

    const currentTime = (activeMediaCached && activeMediaCached.currentTime) || 0;
    const title = (activeMediaCached && activeMediaCached.title) || 'Captured Frame';
    const formattedTime = formatTime(currentTime);

    const doFallbackTabCapture = () => {
      return new Promise((resolve) => {
        try {
          if (browserAPI.tabs && typeof browserAPI.tabs.captureVisibleTab === 'function') {
            browserAPI.tabs.captureVisibleTab(null, { format: 'png' }, (fallbackUrl) => {
              if (browserAPI.runtime && browserAPI.runtime.lastError) {
                showPopupToast('Screenshot capture failed', 'warning');
                resolve(false);
                return;
              }
              if (fallbackUrl) {
                saveScreenshot({
                  id: 'snap_' + Date.now(),
                  dataUrl: fallbackUrl,
                  timestamp: currentTime,
                  timestampFormatted: formattedTime,
                  title: title,
                  createdAt: Date.now()
                });
                showPopupToast(t('toast_screenshot_captured') || 'Screenshot captured!', 'success');
                resolve(true);
              } else {
                showPopupToast('Screenshot capture failed', 'warning');
                resolve(false);
              }
            });
          } else {
            showPopupToast('Screenshot capture failed', 'warning');
            resolve(false);
          }
        } catch (_) {
          showPopupToast('Screenshot capture failed', 'warning');
          resolve(false);
        }
      });
    };

    try {
      let frameDataUrl = null;

      // Tier 1: In-page precision video frame extraction via browserAPI.scripting.executeScript
      if (browserAPI.scripting && typeof browserAPI.scripting.executeScript === 'function') {
        try {
          const results = await browserAPI.scripting.executeScript({
            target: { tabId: targetTabId, allFrames: true },
            func: () => {
              try {
                const video = Array.from(document.querySelectorAll('video')).find(v => !v.paused) || document.querySelector('video');
                if (!video || !video.videoWidth || !video.videoHeight) return null;

                const canvas = document.createElement('canvas');
                canvas.width = video.videoWidth;
                canvas.height = video.videoHeight;
                const ctx = canvas.getContext('2d');
                if (!ctx) return null;
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                return canvas.toDataURL('image/png');
              } catch (_) {
                return null;
              }
            }
          });

          if (results && Array.isArray(results)) {
            const match = results.find(r => r && r.result);
            if (match && match.result) {
              frameDataUrl = match.result;
            }
          }
        } catch (_) {
          frameDataUrl = null;
        }
      }

      // Tier 1b: Dual-tier IPC fallback to content_media.js if executeScript didn't produce a frame
      if (!frameDataUrl && browserAPI.tabs && typeof browserAPI.tabs.sendMessage === 'function') {
        try {
          const ipcRes = await new Promise((resolve) => {
            safePopupTabSendMessage(targetTabId, { action: 'CAPTURE_VIDEO_FRAME' }, (res, err) => {
              resolve(err ? null : res);
            });
          });
          if (ipcRes && ipcRes.success && ipcRes.dataUrl) {
            frameDataUrl = ipcRes.dataUrl;
          }
        } catch (_) {}
      }

      if (frameDataUrl) {
        saveScreenshot({
          id: 'snap_' + Date.now(),
          dataUrl: frameDataUrl,
          timestamp: currentTime,
          timestampFormatted: formattedTime,
          title: title,
          createdAt: Date.now()
        });
        showPopupToast(t('toast_screenshot_captured') || 'Screenshot captured!', 'success');
        return true;
      } else {
        // Graceful fallback to captureVisibleTab (e.g. CORS tainted canvas or no video frame returned)
        return await doFallbackTabCapture();
      }
    } catch (_) {
      return await doFallbackTabCapture();
    }
  }

  if (btnCardScreenshot) {
    btnCardScreenshot.addEventListener('click', async () => {
      await capturePrecisionScreenshot();
    });
  }

  let cinemaDimActive = false;
  if (btnCardCinemaDim) {
    btnCardCinemaDim.addEventListener('click', async () => {
      cinemaDimActive = !cinemaDimActive;
      btnCardCinemaDim.classList.toggle('active', cinemaDimActive);
      const targetTabId = getActiveMediaTabId();
      if (targetTabId && browserAPI.scripting && typeof browserAPI.scripting.executeScript === 'function') {
        try {
          await browserAPI.scripting.executeScript({
            target: { tabId: targetTabId },
            func: (dim) => {
              const id = 'sentinel-cinema-dimmer';
              let el = document.getElementById(id);
              if (!dim) {
                if (el) el.remove();
              } else {
                if (!el) {
                  el = document.createElement('div');
                  el.id = id;
                  el.style.cssText = 'position:fixed;top:0;left:0;width:100vw;height:100vh;background:rgba(0,0,0,0.85);z-index:999990;pointer-events:none;transition:opacity 0.25s ease;';
                  document.body.appendChild(el);
                }
              }
            },
            args: [cinemaDimActive]
          });
        } catch (_) {}
      }
      showPopupToast(t('toast_cinema_toggled'), 'success');
    });
  }

  let mediaLoopActive = false;
  if (btnCardLoopMedia) {
    btnCardLoopMedia.addEventListener('click', async () => {
      mediaLoopActive = !mediaLoopActive;
      btnCardLoopMedia.classList.toggle('active', mediaLoopActive);
      const targetTabId = getActiveMediaTabId();
      if (targetTabId && browserAPI.scripting && typeof browserAPI.scripting.executeScript === 'function') {
        try {
          await browserAPI.scripting.executeScript({
            target: { tabId: targetTabId },
            func: (loop) => {
              const v = document.querySelector('video') || document.querySelector('audio');
              if (v) v.loop = loop;
            },
            args: [mediaLoopActive]
          });
        } catch (_) {}
      }
      showPopupToast(mediaLoopActive ? t('toast_loop_enabled') : t('toast_loop_disabled'), 'success');
    });
  }

  if (btnCardNextTrack) {
    btnCardNextTrack.addEventListener('click', async () => {
      const targetTabId = getActiveMediaTabId();
      if (targetTabId && browserAPI.scripting && typeof browserAPI.scripting.executeScript === 'function') {
        try {
          await browserAPI.scripting.executeScript({
            target: { tabId: targetTabId },
            world: 'MAIN',
            func: () => {
              const nextBtn = document.querySelector('.ytp-next-button');
              if (nextBtn) nextBtn.click();
            }
          });
        } catch (_) {}
      }
      sendMediaControl('next_track');
      showPopupToast('Next track triggered', 'success');
    });
  }

  if (btnCardCopyTimestamp) {
    btnCardCopyTimestamp.addEventListener('click', async () => {
      let url = (activeMediaCached && (activeMediaCached.url || activeMediaCached.tabUrl)) || '';
      const curSec = Math.floor((activeMediaCached && activeMediaCached.currentTime) || 0);
      if (!url) {
        const targetTabId = getActiveMediaTabId();
        if (targetTabId && browserAPI.tabs && browserAPI.tabs.get) {
          try {
            const tab = await browserAPI.tabs.get(targetTabId);
            if (tab && tab.url) url = tab.url;
          } catch (_) {}
        }
      }
      if (url) {
        try {
          const u = new URL(url);
          u.searchParams.set('t', curSec);
          url = u.toString();
        } catch (_) {
          url += (url.includes('?') ? '&' : '?') + 't=' + curSec;
        }
      } else {
        url = `https://youtube.com?t=${curSec}`;
      }
      try {
        await navigator.clipboard.writeText(url);
        showPopupToast(t('toast_link_copied'), 'success');
      } catch (_) {
        showPopupToast('Link: ' + url, 'success');
      }
    });
  }

  // Smart Automations toggles
  const toggleAutoPause = document.getElementById('toggleAutoPauseNewTab');
  const toggleAdSilencer = document.getElementById('toggleAutoAdSilencer') || document.getElementById('toggleAutoAdSilence');
  const toggleSpeedMem = document.getElementById('toggleDomainSpeedMemory');

  if (toggleAutoPause) {
    toggleAutoPause.addEventListener('change', () => {
      smartAutomations.auto_pause_new_tab = toggleAutoPause.checked;
      browserAPI.storage.local.set({ smart_automations: smartAutomations });
    });
  }
  if (toggleAdSilencer) {
    toggleAdSilencer.addEventListener('change', () => {
      smartAutomations.auto_ad_silencer = toggleAdSilencer.checked;
      browserAPI.storage.local.set({ smart_automations: smartAutomations });
    });
  }
  if (toggleSpeedMem) {
    toggleSpeedMem.addEventListener('change', () => {
      smartAutomations.domain_speed_memory = toggleSpeedMem.checked;
      browserAPI.storage.local.set({ smart_automations: smartAutomations });
    });
  }

  // Audio Lab Master Boost Slider
  const boostSlider = document.getElementById('audioMasterBoostSlider') || document.getElementById('masterBoostSlider');
  if (boostSlider) {
    boostSlider.addEventListener('input', () => {
      const val = Number(boostSlider.value);
      audioLabSettings.master_boost = val;
      const readout = document.getElementById('audioBoostPercentText') || document.getElementById('masterBoostReadout');
      if (readout) {
        readout.textContent = `${val}%`;
        readout.classList.toggle('is-boosted', val > 100);
      }
      const altReadout = document.getElementById('masterBoostReadout');
      if (altReadout) altReadout.textContent = `${val}%`;
      persistAudioSettings();
    });
  }

  const toggleAudioOnly = document.getElementById('toggleAudioOnlyMode');
  if (toggleAudioOnly) {
    toggleAudioOnly.addEventListener('change', () => {
      audioLabSettings.audio_only = toggleAudioOnly.checked;
      persistAudioSettings();
      showPopupToast(audioLabSettings.audio_only ? 'Audio-only battery saver on' : 'Audio-only battery saver off');
    });
  }

  const eqPresetSelect = document.getElementById('audioEqPresetSelect');
  if (eqPresetSelect) {
    eqPresetSelect.addEventListener('change', () => {
      const presetKey = eqPresetSelect.value;
      if (EQ_PRESETS[presetKey]) {
        const curve = EQ_PRESETS[presetKey];
        const bands = ['60', '250', '1000', '4000', '16000'];
        bands.forEach((b, idx) => {
          const val = curve[idx];
          audioLabSettings.eq_bands[b] = val;
          const slider = document.getElementById(`eqBand${b}`);
          if (slider) slider.value = val;
          const valSpan = document.getElementById(`eqVal${b}`) || document.getElementById(`eqReadout${b}`);
          if (valSpan) valSpan.textContent = `${val > 0 ? '+' : ''}${val}dB`;
          const altSpan = document.getElementById(`eqReadout${b}`);
          if (altSpan) altSpan.textContent = `${val > 0 ? '+' : ''}${val}dB`;
        });
        audioLabSettings.eq_preset = presetKey;
        persistAudioSettings();
      }
    });
  }

  const eqBandKeys = ['60', '250', '1000', '4000', '16000'];
  eqBandKeys.forEach(b => {
    const slider = document.getElementById(`eqBand${b}`);
    if (slider) {
      slider.addEventListener('input', () => {
        const val = Number(slider.value);
        audioLabSettings.eq_bands[b] = val;
        const valSpan = document.getElementById(`eqVal${b}`) || document.getElementById(`eqReadout${b}`);
        if (valSpan) valSpan.textContent = `${val > 0 ? '+' : ''}${val}dB`;
        const altSpan = document.getElementById(`eqReadout${b}`);
        if (altSpan) altSpan.textContent = `${val > 0 ? '+' : ''}${val}dB`;
        if (eqPresetSelect) eqPresetSelect.value = 'custom';
        audioLabSettings.eq_preset = 'custom';
        persistAudioSettings();
      });
    }
  });

  const toggleVocal = document.getElementById('toggleVocalClarity');
  if (toggleVocal) {
    toggleVocal.addEventListener('change', () => {
      audioLabSettings.vocal_clarity = toggleVocal.checked;
      persistAudioSettings();
    });
  }
  const toggleNight = document.getElementById('toggleNightShield');
  if (toggleNight) {
    toggleNight.addEventListener('change', () => {
      audioLabSettings.night_shield = toggleNight.checked;
      persistAudioSettings();
    });
  }

  // Studio Vault
  const btnPinNote = document.getElementById('btnStudioPinNote');
  const studioInput = document.getElementById('studioNoteInput');
  if (btnPinNote && studioInput) {
    const handlePin = () => {
      const text = studioInput.value.trim();
      if (!text) {
        studioInput.focus();
        return;
      }
      const curSec = (activeMediaCached && activeMediaCached.currentTime) || 0;
      const newNote = {
        id: 'note_' + Date.now(),
        timestamp: curSec,
        timestampFormatted: formatTime(curSec),
        title: (activeMediaCached && activeMediaCached.title) || 'Web Media',
        url: (activeMediaCached && (activeMediaCached.url || activeMediaCached.tabUrl)) || '',
        text: text,
        createdAt: Date.now()
      };
      studioNotes.unshift(newNote);
      browserAPI.storage.local.set({ studio_notes: studioNotes });
      studioInput.value = '';
      renderStudioNotesList();
      showPopupToast(t('toast_note_pinned'), 'success');
    };
    btnPinNote.addEventListener('click', handlePin);
    studioInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handlePin();
    });
  }

  const btnClearBookmarks = document.getElementById('btnClearStudioBookmarks');
  if (btnClearBookmarks) {
    btnClearBookmarks.addEventListener('click', () => {
      studioNotes = [];
      browserAPI.storage.local.set({ studio_notes: [] });
      renderStudioNotesList();
      showPopupToast('Bookmarks cleared');
    });
  }

  // Closed Tab Media Session Revival (Defect 11)
  function resumeLastMediaPlayback() {
    if (!lastWatchedPlayback || !lastWatchedPlayback.url) {
      showPopupToast('No previous playback found', 'warning');
      return false;
    }

    const targetTabId = getActiveMediaTabId();
    if (targetTabId) {
      // Branch A (Tab Still Open): Send seek_position to lastWatchedPlayback.currentTime and toggle_play
      sendMediaControl('seek_position', { position: lastWatchedPlayback.currentTime || 0 });
      sendMediaControl('toggle_play');
      showPopupToast(`Resumed: ${lastWatchedPlayback.title || 'Playback'}`);
      return { branch: 'open_tab', tabId: targetTabId };
    } else {
      // Branch B (Tab Closed): Reopen tab with timestamp parameter
      let resumeUrl = lastWatchedPlayback.url;
      const sec = Math.floor(lastWatchedPlayback.currentTime || 0);

      // Validate URL scheme is strictly http: or https:
      try {
        const parsed = new URL(resumeUrl);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          showPopupToast('Invalid or unsupported media URL scheme', 'warning');
          return false;
        }
        parsed.searchParams.set('t', sec);
        resumeUrl = parsed.toString();
      } catch (_) {
        if (!resumeUrl.startsWith('http://') && !resumeUrl.startsWith('https://')) {
          showPopupToast('Invalid or unsupported media URL scheme', 'warning');
          return false;
        }
        resumeUrl += (resumeUrl.includes('?') ? '&' : '?') + 't=' + sec;
      }

      if (browserAPI.tabs && typeof browserAPI.tabs.create === 'function') {
        browserAPI.tabs.create({ url: resumeUrl, active: true });
      }
      showPopupToast(`Reopening: ${lastWatchedPlayback.title || 'Playback'}`);
      return { branch: 'closed_tab', url: resumeUrl };
    }
  }

  const btnResumeMedia = document.getElementById('btnStudioResumePlayback') || document.getElementById('btnStudioResumeLastMedia');
  if (btnResumeMedia) {
    btnResumeMedia.addEventListener('click', () => {
      resumeLastMediaPlayback();
    });
  }

  // Expose Sentinel Studio Vault hooks for testing and inspection
  if (typeof window !== 'undefined') {
    window.__SentinelStudioVault = {
      capturePrecisionScreenshot,
      resumeLastMediaPlayback,
      saveScreenshot,
      getActiveMediaTabId,
      getLastWatchedPlayback: () => lastWatchedPlayback,
      setLastWatchedPlayback: (v) => { lastWatchedPlayback = v; },
      getActiveMediaCached: () => activeMediaCached,
      setActiveMediaCached: (v) => { activeMediaCached = v; }
    };
  }

  // Focus & Digital Wellness
  const toggleDoomscroll = document.getElementById('toggleDoomscrollBreaker');
  const selectDoomscroll = document.getElementById('selectDoomscrollInterval') || document.getElementById('doomscrollIntervalSelect');
  if (toggleDoomscroll) {
    toggleDoomscroll.addEventListener('change', () => {
      focusSettings.doomscroll_enabled = toggleDoomscroll.checked;
      updateDoomscrollStatusUI(focusSettings.doomscroll_enabled);
      browserAPI.storage.local.set({ focus_settings: focusSettings });
      showPopupToast(focusSettings.doomscroll_enabled ? 'Doomscroll breaker enabled' : 'Doomscroll breaker disabled');
    });
  }
  if (selectDoomscroll) {
    selectDoomscroll.addEventListener('change', () => {
      focusSettings.doomscroll_interval_minutes = parseInt(selectDoomscroll.value, 10);
      browserAPI.storage.local.set({ focus_settings: focusSettings });
      showPopupToast(`Doomscroll interval set to ${focusSettings.doomscroll_interval_minutes}m`);
    });
  }

  // Popup Focus Time Mini-Controller (#cardPopupFocusTimer)
  const btnPopupFocusToggle = document.getElementById('btnPopupFocusToggle');
  const btnPopupFocusToggleIcon = document.getElementById('btnPopupFocusToggleIcon');
  const btnPopupFocusToggleText = document.getElementById('btnPopupFocusToggleText');
  const btnPopupFocusReduce5m = document.getElementById('btnPopupFocusReduce5m');
  const btnPopupFocusExtend5m = document.getElementById('btnPopupFocusExtend5m');
  const btnPopupFocusReset = document.getElementById('btnPopupFocusReset');
  const popupFocusClock = document.getElementById('popupFocusClock');
  const popupFocusBadge = document.getElementById('popupFocusBadge');
  const popupActiveGoalChip = document.getElementById('popupActiveGoalChip');
  const txtPopupActiveGoal = document.getElementById('txtPopupActiveGoal');
  const popupFocusDialProgress = document.getElementById('popupFocusDialProgress');
  const popupFocusDialState = document.getElementById('popupFocusDialState');
  const popupFocusDialFinishTime = document.getElementById('popupFocusDialFinishTime');
  const popupFocusTargetTime = document.getElementById('popupFocusTargetTime');
  const POPUP_FOCUS_CIRCUMFERENCE = 339.292; // 2 * Math.PI * 54 for r=54

  // Load any active focus goal from storage
  try {
    if (typeof browserAPI !== 'undefined' && browserAPI.storage && browserAPI.storage.local) {
      browserAPI.storage.local.get(['active_focus_goal'], (res) => {
        if (res && res.active_focus_goal && txtPopupActiveGoal && popupActiveGoalChip) {
          txtPopupActiveGoal.textContent = res.active_focus_goal;
          popupActiveGoalChip.classList.remove('hidden');
        }
      });
    }
  } catch (_) {}

  let popupFocusBackendState = {
    state: 'IDLE',
    mode: 'focus',
    durationMinutes: 25,
    remainingSeconds: 25 * 60,
    targetTime: null
  };
  let popupFocusTicker = null;

  function formatPopupFocusClock(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }

  function formatPopupFocusFinishTime(targetTime, isRunning, isPaused) {
    const finishEl = popupFocusDialFinishTime || popupFocusTargetTime;
    if (!finishEl) return;
    if (!isRunning && !isPaused) {
      finishEl.textContent = 'No active timer';
      return;
    }
    const projectedTarget = isPaused
      ? (Date.now() + ((popupFocusBackendState.remainingSeconds || 0) * 1000))
      : targetTime;
    if (!projectedTarget || projectedTarget <= Date.now()) {
      finishEl.textContent = 'Finishing soon...';
      return;
    }
    const d = new Date(projectedTarget);
    let hours = d.getHours();
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    finishEl.textContent = `Finish at ${hours}:${minutes} ${ampm}`;
  }

  function updatePopupFocusDial(remainingSec, totalSec, mode) {
    if (!popupFocusDialProgress) return;
    const total = Math.max(1, totalSec || (popupFocusBackendState.durationMinutes || 25) * 60);
    const rem = Math.max(0, Math.min(total, remainingSec));
    const ratio = rem / total;
    const offset = Math.max(0, Math.min(POPUP_FOCUS_CIRCUMFERENCE, +(POPUP_FOCUS_CIRCUMFERENCE * (1 - ratio)).toFixed(3)));
    popupFocusDialProgress.style.strokeDashoffset = String(offset);

    const activeMode = mode || (popupFocusBackendState && popupFocusBackendState.mode);
    if (activeMode === 'break') {
      popupFocusDialProgress.setAttribute('stroke', 'url(#breakGlowGradient)');
    } else {
      popupFocusDialProgress.setAttribute('stroke', 'url(#focusGlowGradient)');
    }
  }
  const updatePopupFocusDialProgress = updatePopupFocusDial;

  function updatePopupFocusDialStateText(isRunning, isPaused, mode) {
    if (!popupFocusDialState) return;
    if (isRunning) {
      popupFocusDialState.textContent = mode === 'break' ? 'Break Time' : 'Deep Focus';
    } else if (isPaused) {
      popupFocusDialState.textContent = 'Paused';
    } else {
      popupFocusDialState.textContent = 'Ready';
    }
  }

  function updateFocusPresetHighlights(currentMinutes) {
    const mins = currentMinutes || popupFocusBackendState.durationMinutes || 25;
    document.querySelectorAll('.focus-tab-preset-btn').forEach(btn => {
      const btnMins = parseInt(btn.getAttribute('data-minutes'), 10);
      btn.classList.toggle('active', btnMins === mins);
    });
  }

  function updatePopupFocusBadgesAndButtons(status, isRunning, isPaused, mode, mins) {
    if (popupFocusBadge) {
      popupFocusBadge.className = 'popup-focus-badge ' + status;
      if (isRunning) {
        popupFocusBadge.textContent = mode === 'break' ? 'Break' : 'Active';
      } else if (isPaused) {
        popupFocusBadge.textContent = 'Paused';
      } else {
        popupFocusBadge.textContent = `${mins || 25}m`;
      }
    }

    if (btnPopupFocusToggle) {
      if (btnPopupFocusToggleIcon && btnPopupFocusToggleText) {
        if (isRunning) {
          btnPopupFocusToggleIcon.textContent = '⏸';
          btnPopupFocusToggleText.textContent = 'Pause';
          btnPopupFocusToggle.title = 'Pause Focus';
        } else if (isPaused) {
          btnPopupFocusToggleIcon.textContent = '▶';
          btnPopupFocusToggleText.textContent = 'Resume';
          btnPopupFocusToggle.title = 'Resume Focus';
        } else {
          btnPopupFocusToggleIcon.textContent = '▶';
          btnPopupFocusToggleText.textContent = 'Start';
          btnPopupFocusToggle.title = 'Start Focus';
        }
      } else {
        btnPopupFocusToggle.textContent = isRunning ? '⏸️' : '▶️';
        btnPopupFocusToggle.title = isRunning ? 'Pause Focus' : (isPaused ? 'Resume Focus' : 'Start Focus');
      }
    }
  }

  function adjustPopupFocusMinutes(deltaMinutes) {
    if (!browserAPI?.runtime?.sendMessage) return;
    const req = { action: 'EXTEND_FOCUS_TIMER', extraMinutes: deltaMinutes };
    safePopupRuntimeSendMessage(req, (res) => {
      if (!res?.state) return;
      syncPopupFocusState(res.state);
      const sign = deltaMinutes > 0 ? `+${deltaMinutes}` : `${deltaMinutes}`;
      showPopupToast(`Focus time adjusted: ${sign}m`);
    });
  }

  function handleSetFocusCustom() {
    const inputEl = document.getElementById('inputFocusCustomMinutes') || document.getElementById('inputPopupFocusCustomMinutes');
    if (!inputEl) return;
    const rawVal = parseInt(inputEl.value, 10);
    if (isNaN(rawVal) || rawVal < 1) {
      showPopupToast('Enter valid duration (1-720 min)', 'danger');
      return;
    }
    const mins = Math.min(1440, rawVal);
    if (!browserAPI?.runtime?.sendMessage) return;
    const req = { action: 'START_FOCUS_TIMER', durationMinutes: mins, mode: 'focus' };
    safePopupRuntimeSendMessage(req, (res) => {
      if (!res?.state) return;
      syncPopupFocusState(res.state);
      showPopupToast(`Focus set: ${mins}m`);
    });
  }

  function renderPopupFocusTick() {
    let remaining = popupFocusBackendState.remainingSeconds;
    const isRunning = (popupFocusBackendState.state === 'RUNNING_FOCUS' || popupFocusBackendState.state === 'RUNNING_BREAK');
    if (isRunning && popupFocusBackendState.targetTime) {
      remaining = Math.max(0, Math.round((popupFocusBackendState.targetTime - Date.now()) / 1000));
    }
    if (popupFocusClock) {
      popupFocusClock.textContent = formatPopupFocusClock(remaining);
    }
    const duration = (popupFocusBackendState.durationMinutes || 25) * 60;
    updatePopupFocusDial(remaining, duration, popupFocusBackendState.mode);
    formatPopupFocusFinishTime(popupFocusBackendState.targetTime, isRunning, false);
  }

  function syncPopupFocusState(bgState) {
    if (!bgState) return;
    popupFocusBackendState = { ...popupFocusBackendState, ...bgState };
    const isRunning = (popupFocusBackendState.state === 'RUNNING_FOCUS' || popupFocusBackendState.state === 'RUNNING_BREAK');
    const isPaused = (popupFocusBackendState.state === 'PAUSED_FOCUS' || popupFocusBackendState.state === 'PAUSED_BREAK');
    const status = isRunning ? 'running' : (isPaused ? 'paused' : 'idle');

    let remaining = popupFocusBackendState.remainingSeconds;
    if (isRunning && popupFocusBackendState.targetTime) {
      remaining = Math.max(0, Math.round((popupFocusBackendState.targetTime - Date.now()) / 1000));
    } else if (remaining === undefined || remaining === null) {
      remaining = (popupFocusBackendState.durationMinutes || 25) * 60;
    }

    if (popupFocusClock) {
      popupFocusClock.textContent = formatPopupFocusClock(remaining);
    }

    const duration = (popupFocusBackendState.durationMinutes || 25) * 60;
    updatePopupFocusDial(remaining, duration, popupFocusBackendState.mode);
    updatePopupFocusDialStateText(isRunning, isPaused, popupFocusBackendState.mode);
    formatPopupFocusFinishTime(popupFocusBackendState.targetTime, isRunning, isPaused);
    updateFocusPresetHighlights(popupFocusBackendState.durationMinutes);
    updatePopupFocusBadgesAndButtons(status, isRunning, isPaused, popupFocusBackendState.mode, popupFocusBackendState.durationMinutes);

    if (isRunning) {
      if (!popupFocusTicker) {
        popupFocusTicker = setInterval(renderPopupFocusTick, 1000);
      }
    } else if (popupFocusTicker) {
      clearInterval(popupFocusTicker);
      popupFocusTicker = null;
    }
  }

  if (typeof window !== 'undefined') {
    window.syncPopupFocusState = syncPopupFocusState;
  }

  if (btnPopupFocusToggle) {
    btnPopupFocusToggle.addEventListener('click', () => {
      const isRunning = (popupFocusBackendState.state === 'RUNNING_FOCUS' || popupFocusBackendState.state === 'RUNNING_BREAK');
      const isPaused = (popupFocusBackendState.state === 'PAUSED_FOCUS' || popupFocusBackendState.state === 'PAUSED_BREAK');

      if (isRunning) {
        safePopupRuntimeSendMessage({ action: 'PAUSE_FOCUS_TIMER' }, (res) => {
          if (res && res.state) syncPopupFocusState(res.state);
        });
        showPopupToast('Focus timer paused');
      } else if (isPaused) {
        safePopupRuntimeSendMessage({ action: 'RESUME_FOCUS_TIMER' }, (res) => {
          if (res && res.state) syncPopupFocusState(res.state);
        });
        showPopupToast('Focus timer resumed');
      } else {
        const targetMins = popupFocusBackendState.durationMinutes || 25;
        safePopupRuntimeSendMessage({ action: 'START_FOCUS_TIMER', durationMinutes: targetMins, mode: 'focus' }, (res) => {
          if (res && res.state) syncPopupFocusState(res.state);
        });
        showPopupToast(`Focus timer started (${targetMins}m)`);
      }
    });
  }

  if (btnPopupFocusReduce5m) {
    btnPopupFocusReduce5m.addEventListener('click', () => adjustPopupFocusMinutes(-5));
  }
  if (btnPopupFocusExtend5m) {
    btnPopupFocusExtend5m.addEventListener('click', () => adjustPopupFocusMinutes(5));
  }

  if (btnPopupFocusReset) {
    btnPopupFocusReset.addEventListener('click', () => {
      safePopupRuntimeSendMessage({ action: 'RESET_FOCUS_TIMER' }, (res) => {
        if (res && res.state) syncPopupFocusState(res.state);
      });
      showPopupToast('Focus timer reset');
    });
  }

  document.querySelectorAll('.focus-tab-preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const mins = parseInt(btn.getAttribute('data-minutes'), 10);
      if (!mins) return;
      safePopupRuntimeSendMessage({
        action: 'START_FOCUS_TIMER',
        durationMinutes: mins,
        mode: 'focus'
      }, (res) => {
        if (res && res.state) {
          syncPopupFocusState(res.state);
          showPopupToast(`Focus started: ${mins}m`);
        }
      });
    });
  });

  const btnFocusSetCustom = document.getElementById('btnSetFocusCustom') || document.getElementById('btnSetPopupFocusCustom');
  if (btnFocusSetCustom) {
    btnFocusSetCustom.addEventListener('click', handleSetFocusCustom);
  }
  const inputFocusCustom = document.getElementById('inputFocusCustomMinutes') || document.getElementById('inputPopupFocusCustomMinutes');
  if (inputFocusCustom) {
    inputFocusCustom.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleSetFocusCustom();
    });
  }

  safePopupRuntimeSendMessage({ action: 'GET_FOCUS_TIMER_STATE' }, (res) => {
    if (res && res.success && res.state) {
      syncPopupFocusState(res.state);
    }
  });

  if (btnGoToTracking) {
    btnGoToTracking.addEventListener('click', () => {
      switchTopTab('tracking', true);
    });
  }

  // Temporal Sub-Tabs Navigation (Today | Daily Avg | Total Time)
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentTemporalTab = btn.getAttribute('data-tab');

      if (dashboardData) {
        const { items, totalSeconds } = processDomainStats(dashboardData, currentTemporalTab);
        renderDonutChart(items, totalSeconds);
        renderDomainList(items, totalSeconds);
        renderStatsPills(dashboardData);
      }
    });
  });

  // Multi-Browser Dropdown Filter
  const browserFilterSelect = document.getElementById('browserFilterSelect');
  if (browserFilterSelect) {
    browserFilterSelect.value = selectedBrowser;
    browserFilterSelect.addEventListener('change', async (e) => {
      selectedBrowser = e.target.value;
      await browserAPI.storage.local.set({ selected_browser_filter: selectedBrowser });
      await refreshDashboard(false);
      const selectedText = e.target.options[e.target.selectedIndex].text;
      showPopupToast(`Filter: ${selectedText}`, 'info');
    });
  }

  // Tracking Mode Selector
  const trackingModeSelect = document.getElementById('trackingModeSelect');
  if (trackingModeSelect) {
    trackingModeSelect.value = selectedTrackingMode;
    trackingModeSelect.addEventListener('change', async (e) => {
      selectedTrackingMode = e.target.value;
      await browserAPI.storage.local.set({ selected_tracking_mode: selectedTrackingMode });
      await refreshDashboard(false);
      const selectedText = e.target.options[e.target.selectedIndex].text;
      showPopupToast(`Tracking: ${selectedText}`, 'info');
    });
  }

  // Domain Category Scheme Filter
  const domainCategorySelect = document.getElementById('domainCategorySelect');
  if (domainCategorySelect) {
    domainCategorySelect.value = selectedDomainCategory;
    domainCategorySelect.addEventListener('change', async (e) => {
      selectedDomainCategory = e.target.value;
      await browserAPI.storage.local.set({ selected_domain_category: selectedDomainCategory });
      await refreshDashboard(false);
      const selectedText = e.target.options[e.target.selectedIndex].text;
      showPopupToast(`Category: ${selectedText}`, 'info');
    });
  }

  // Domain search filter
  const searchInput = document.getElementById('domainSearchInput');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value.trim();
      if (dashboardData) {
        const { items, totalSeconds } = processDomainStats(dashboardData, currentTemporalTab);
        renderDomainList(items, totalSeconds);
      }
    });
  }

  // Action Buttons: 1. Refresh Telemetry
  const btnRefresh = document.getElementById('btnRefresh');
  let isRefreshing = false;
  if (btnRefresh) {
    btnRefresh.addEventListener('click', async () => {
      if (isRefreshing) return;
      isRefreshing = true;
      btnRefresh.classList.add('spinning');
      btnRefresh.disabled = true;

      try {
        await refreshDashboard(true);
        showPopupToast(t('toast_refreshed'), 'success');
      } catch (_) {
        showPopupToast(t('toast_refreshed'), 'success');
      } finally {
        setTimeout(() => {
          btnRefresh.classList.remove('spinning');
          btnRefresh.disabled = false;
          isRefreshing = false;
        }, 650);
      }
    });
  }

  // 2. Connect HUD / Auto-Launch Desktop Overlay
  let hudLaunchInProgress = false;

  function handleConnectOrLaunchHUD() {
    if (dashboardData && dashboardData.wsConnected) {
      showPopupToast(t('toast_hud_already'), 'success');
      return;
    }

    if (hudLaunchInProgress) return;
    hudLaunchInProgress = true;

    const badge = document.getElementById('wsStatusBadge');
    const text = document.getElementById('wsStatusText');
    const btnText = document.getElementById('btnReconnectWsText');

    if (badge) {
      badge.className = 'ws-badge starting';
      const startingTitle = (currentLang === 'hi') ? `${t('hud_starting')} (ws://127.0.0.1:65432)` : `${t('hud_starting')} (ws://127.0.0.1:65432)`;
      badge.title = startingTitle;
      badge.setAttribute('aria-label', startingTitle);
    }
    if (text) text.textContent = t('hud_starting');
    if (btnText) btnText.textContent = t('hud_starting');

    showPopupToast(t('toast_hud_launching'), 'starting');

    // 1. Dispatch Native Messaging Host request
    safePopupRuntimeSendMessage({ type: 'LAUNCH_DESKTOP_HUD' }, (res) => {
      if (res && res.fallbackRequired) {
        try {
          let iframe = document.getElementById('__hud_launcher_frame__');
          if (!iframe) {
            iframe = document.createElement('iframe');
            iframe.id = '__hud_launcher_frame__';
            iframe.style.display = 'none';
            document.body.appendChild(iframe);
          }
          iframe.src = 'videohud://launch';
        } catch (_) {}
      }
    });

    safePopupRuntimeSendMessage({ type: 'TRIGGER_WS_RECONNECT' });

    let attempts = 0;
    const pollInterval = setInterval(async () => {
      attempts++;
      const data = await fetchDashboardData(true);
      if (data && data.wsConnected) {
        clearInterval(pollInterval);
        hudLaunchInProgress = false;
        renderWebSocketBadge(true);
        if (btnText) btnText.textContent = t('btn_connect_hud');
        showPopupToast(t('toast_hud_connected'), 'success');
        refreshDashboard(true);
      } else if (attempts >= 7) {
        clearInterval(pollInterval);
        hudLaunchInProgress = false;
        if (btnText) btnText.textContent = t('btn_connect_hud');
        if (!data || !data.wsConnected) {
          renderWebSocketBadge(false);
          showPopupToast(t('toast_hud_failed'), 'danger');
        }
      }
    }, 1100);
  }

  const wsBadge = document.getElementById('wsStatusBadge');
  if (wsBadge) {
    wsBadge.addEventListener('click', handleConnectOrLaunchHUD);
    wsBadge.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleConnectOrLaunchHUD();
      }
    });
  }

  const hubBadge = document.getElementById('hubStatusBadge');
  if (hubBadge) {
    let popupHubConnecting = false;
    const triggerHubConnect = () => {
      if (popupHubConnecting) return;
      popupHubConnecting = true;
      const hubText = document.getElementById('hubStatusText');
      if (hubText) hubText.textContent = (currentLang === 'hi') ? 'लॉन्च हो रहा है...' : 'Launching...';
      hubBadge.className = 'ws-badge starting';
      const startingTitle = (currentLang === 'hi') ? 'SQLite डेटा हब: लॉन्च हो रहा है...' : 'SQLite Data Hub: Launching...';
      hubBadge.title = startingTitle;
      hubBadge.setAttribute('aria-label', startingTitle);

      showPopupToast((currentLang === 'hi') ? 'SQLite Data Hub लॉन्च किया जा रहा है...' : 'Launching SQLite Data Hub (port 65433)...', 'starting');

      // If Data Hub is offline, invoke datahub://launch hidden iframe URI trigger (mirroring videohud://launch)
      if (!dataHubConnected) {
        try {
          let iframe = document.getElementById('__datahub_launcher_frame__');
          if (!iframe) {
            iframe = document.createElement('iframe');
            iframe.id = '__datahub_launcher_frame__';
            iframe.style.display = 'none';
            document.body.appendChild(iframe);
          }
          iframe.src = 'datahub://launch';
        } catch (_) {}
      }

      safePopupRuntimeSendMessage({ type: 'LAUNCH_DATA_HUB' });

      let attempts = 0;
      const pollInterval = setInterval(async () => {
        attempts++;
        const res = await fetchDashboardData(true);
        if (res && res.dataHubConnected) {
          clearInterval(pollInterval);
          popupHubConnecting = false;
          renderDataHubBadge(true);
          showPopupToast((currentLang === 'hi') ? 'SQLite Data Hub सफलतापूर्वक कनेक्ट हो गया!' : 'SQLite Data Hub connected successfully!', 'success');
          refreshDashboard(true);
        } else if (attempts >= 10) {
          clearInterval(pollInterval);
          popupHubConnecting = false;
          if (!res || !res.dataHubConnected) {
            renderDataHubBadge(false);
            showPopupToast((currentLang === 'hi') ? 'SQLite Data Hub से कनेक्ट नहीं हो सका' : 'Could not connect to SQLite Data Hub', 'danger');
          }
        }
      }, 500);
    };

    hubBadge.addEventListener('click', triggerHubConnect);
    hubBadge.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        triggerHubConnect();
      }
    });

    if (typeof window !== 'undefined') {
      window.__SentinelAudioLabPopup = {
        persistAudioSettings,
        getAudioLabSettings: () => ({ ...audioLabSettings }),
        setAudioLabSettings: (newSettings) => {
          audioLabSettings = { ...audioLabSettings, ...newSettings };
          persistAudioSettings();
        },
        triggerDataHubConnect: triggerHubConnect
      };
    }
  }

  const timeBadge = document.getElementById('todayHeaderTimeBadge');
  if (timeBadge) {
    const handleTimeBadgeClick = () => {
      switchTopTab('tracking');
    };
    timeBadge.addEventListener('click', handleTimeBadgeClick);
    timeBadge.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleTimeBadgeClick();
      }
    });
  }

  const btnReconnectWs = document.getElementById('btnReconnectWs') || document.getElementById('btnConnectHud');
  if (btnReconnectWs) {
    btnReconnectWs.addEventListener('click', handleConnectOrLaunchHUD);
  }

  // 3. Switch to Active Media Tab (टैब स्विच) Button
  const btnSwitchMediaTab = document.getElementById('btnSwitchMediaTab');
  if (btnSwitchMediaTab) {
    btnSwitchMediaTab.addEventListener('click', () => {
      const pm = (activeMediaCached && activeMediaCached.tabId)
        ? activeMediaCached
        : (dashboardData && dashboardData.globalMediaState && dashboardData.globalMediaState.primaryMedia);
      const targetTabId = (pm && pm.tabId) ? pm.tabId : undefined;
      const targetWindowId = (pm && pm.windowId) ? pm.windowId : undefined;
      safePopupRuntimeSendMessage({
        type: 'JUMP_TO_MEDIA_TAB',
        tabId: targetTabId,
        windowId: targetWindowId
      }, (res) => {
        if (res && res.success) {
          showPopupToast(t('toast_switched_tab'), 'success');
        } else {
          showPopupToast(t('toast_no_media_tab'), 'danger');
        }
      });
    });
  }

  // 4. Open Full Dashboard
  const btnOpenDashboard = document.getElementById('btnOpenDashboard');
  if (btnOpenDashboard) {
    btnOpenDashboard.addEventListener('click', () => {
      const dashboardUrl = browserAPI.runtime.getURL('dashboard/dashboard.html');
      browserAPI.tabs.create({ url: dashboardUrl });
    });
  }

  // 5. Global Media Toggle Across Tabs
  const btnGlobalMediaToggle = document.getElementById('btnGlobalMediaToggle');
  if (btnGlobalMediaToggle) {
    btnGlobalMediaToggle.addEventListener('click', () => {
      safePopupRuntimeSendMessage({ type: 'TOGGLE_GLOBAL_MEDIA' }, (res) => {
        if (res && res.action) {
          showPopupToast(res.action === 'PAUSE_ALL' ? 'Paused all media' : 'Resumed media', 'info');
        }
        refreshDashboard(true);
      });
    });
  }

  // 5b. Time Tracking Pause / Resume Button
  const btnToggleTrackingPause = document.getElementById('btnToggleTrackingPause');
  if (btnToggleTrackingPause) {
    btnToggleTrackingPause.addEventListener('click', () => {
      safePopupRuntimeSendMessage({ type: 'TOGGLE_TRACKING_PAUSE' }, (res) => {
        if (res && typeof res.isTrackingPaused === 'boolean') {
          isTrackingPaused = res.isTrackingPaused;
          updateTrackingPauseButtonUI(isTrackingPaused);
          if (isTrackingPaused) {
            showPopupToast(t('toast_tracking_paused'), 'info');
          } else {
            showPopupToast(t('toast_tracking_resumed'), 'success');
          }
        }
        refreshDashboard(true);
      });
    });
  }

  // 6. Sleep Timer Launcher & Popover Management
  const btnSleepTrigger = document.getElementById('btnSleepTimerTrigger');
  const sleepPopover = document.getElementById('sleepTimerPopover');
  const btnCloseSleepPopover = document.getElementById('btnCloseSleepPopover');

  const toggleSleepPopover = (forceOpen) => {
    if (!sleepPopover) return;
    const shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : sleepPopover.classList.contains('hidden');
    if (shouldOpen) {
      sleepPopover.classList.remove('hidden');
      if (btnSleepTrigger) btnSleepTrigger.setAttribute('aria-expanded', 'true');
      syncSleepTimerState();
    } else {
      sleepPopover.classList.add('hidden');
      if (btnSleepTrigger) btnSleepTrigger.setAttribute('aria-expanded', 'false');
    }
  };

  if (btnSleepTrigger) {
    btnSleepTrigger.addEventListener('click', (e) => {
      e.stopPropagation();
      // Smooth navigation to dedicated 7th Sleep Tab
      switchTopTab('sleep', true);
      toggleSleepPopover(false);
    });
  }

  if (btnCloseSleepPopover) {
    btnCloseSleepPopover.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleSleepPopover(false);
    });
  }

  document.addEventListener('click', (e) => {
    if (sleepPopover && !sleepPopover.classList.contains('hidden')) {
      if (!sleepPopover.contains(e.target) && (!btnSleepTrigger || !btnSleepTrigger.contains(e.target))) {
        toggleSleepPopover(false);
      }
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sleepPopover && !sleepPopover.classList.contains('hidden')) {
      toggleSleepPopover(false);
    }
  });

  // Preset Buttons (15m, 30m, 45m, 60m)
  const presetBtns = document.querySelectorAll('.preset-pill-btn');
  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const minutes = parseInt(btn.getAttribute('data-minutes'), 10) || 15;
      const fadeToggle = document.getElementById('toggleSleepFade');
      const enableFade = fadeToggle ? fadeToggle.checked : true;

      safePopupRuntimeSendMessage({
        type: 'SET_SLEEP_TIMER',
        durationMinutes: minutes,
        enableFade: enableFade
      }, (res) => {
        if (res && res.success && res.state) {
          renderSleepTimerUI(res.state);
          showPopupToast(`Sleep timer set for ${minutes}m`, 'success');
        }
      });
    });
  });

  // Custom Timer
  const btnSetCustom = document.getElementById('btnSetCustomTimer');
  const customInput = document.getElementById('customTimerInput');
  const handleSetCustomTimer = () => {
    if (!customInput) return;
    const mins = parseInt(customInput.value, 10);
    if (isNaN(mins) || mins < 1 || mins > 1440) {
      showPopupToast('Enter valid minutes (1-1440)', 'danger');
      return;
    }
    const fadeToggle = document.getElementById('toggleSleepFade');
    const enableFade = fadeToggle ? fadeToggle.checked : true;

    safePopupRuntimeSendMessage({
      type: 'SET_SLEEP_TIMER',
      durationMinutes: mins,
      enableFade: enableFade
    }, (res) => {
      if (res && res.success && res.state) {
        renderSleepTimerUI(res.state);
        showPopupToast(`Sleep timer set for ${mins}m`, 'success');
        customInput.value = '';
      }
    });
  };

  if (btnSetCustom) {
    btnSetCustom.addEventListener('click', handleSetCustomTimer);
  }
  if (customInput) {
    customInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleSetCustomTimer();
    });
  }

  // Cancel Timer
  const btnCancelActive = document.getElementById('btnCancelActiveTimer');
  if (btnCancelActive) {
    btnCancelActive.addEventListener('click', () => {
      safePopupRuntimeSendMessage({ type: 'CANCEL_SLEEP_TIMER' }, (res) => {
        if (res && res.success) {
          renderSleepTimerUI({ state: 'IDLE' });
          showPopupToast('Sleep timer cancelled', 'info');
        }
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Dedicated Tab 7: Sleep Timer & Bedtime Automation Event Listeners
  // ---------------------------------------------------------------------------
  const btnSleepExtend5m = document.getElementById('btnSleepExtend5m') || document.getElementById('btnSleepExtend5');
  if (btnSleepExtend5m) {
    btnSleepExtend5m.addEventListener('click', () => extendSleepTimerMinutes(5));
  }

  const btnSleepExtend15m = document.getElementById('btnSleepExtend15m') || document.getElementById('btnSleepExtend15');
  if (btnSleepExtend15m) {
    btnSleepExtend15m.addEventListener('click', () => extendSleepTimerMinutes(15));
  }

  const btnSleepReset = document.getElementById('btnSleepReset');
  if (btnSleepReset) {
    btnSleepReset.addEventListener('click', () => {
      const sent = safePopupRuntimeSendMessage({ type: 'CANCEL_SLEEP_TIMER' }, () => {
        renderSleepTimerUI({ state: 'IDLE' });
        showPopupToast('Sleep timer cancelled', 'info');
      });
      if (!sent) {
        renderSleepTimerUI({ state: 'IDLE' });
      }
    });
  }

  const btnSleepToggleRun = document.getElementById('btnSleepToggleRun');
  if (btnSleepToggleRun) {
    btnSleepToggleRun.addEventListener('click', () => {
      if (currentSleepTimer && (currentSleepTimer.state === 'RUNNING' || currentSleepTimer.state === 'FADING')) {
        const sentPause = safePopupRuntimeSendMessage({ type: 'PAUSE_SLEEP_TIMER', action: 'PAUSE_SLEEP_TIMER' }, (res) => {
          if (res && res.success && res.state) {
            currentSleepTimer = res.state;
            renderSleepTimerUI(currentSleepTimer);
          } else {
            const now = Date.now();
            const rem = Math.max(0, currentSleepTimer.targetTime - now);
            currentSleepTimer.state = 'PAUSED';
            currentSleepTimer.remainingMs = rem;
            currentSleepTimer.pausedAt = now;
            browserAPI.storage.local.set({ sentinel_sleep_timer: currentSleepTimer }, () => {
              renderSleepTimerUI(currentSleepTimer);
            });
          }
          showPopupToast('Sleep timer paused', 'info');
        });
        if (!sentPause) {
          const now = Date.now();
          const rem = Math.max(0, currentSleepTimer.targetTime - now);
          currentSleepTimer.state = 'PAUSED';
          currentSleepTimer.remainingMs = rem;
          currentSleepTimer.pausedAt = now;
          browserAPI.storage.local.set({ sentinel_sleep_timer: currentSleepTimer }, () => {
            renderSleepTimerUI(currentSleepTimer);
            showPopupToast('Sleep timer paused', 'info');
          });
        }
      } else if (currentSleepTimer && currentSleepTimer.state === 'PAUSED') {
        const sentResume = safePopupRuntimeSendMessage({ type: 'RESUME_SLEEP_TIMER', action: 'RESUME_SLEEP_TIMER' }, (res) => {
          if (res && res.success && res.state) {
            currentSleepTimer = res.state;
            renderSleepTimerUI(currentSleepTimer);
          } else {
            const now = Date.now();
            const rem = currentSleepTimer.remainingMs || 60000;
            currentSleepTimer.state = 'RUNNING';
            currentSleepTimer.targetTime = now + rem;
            delete currentSleepTimer.remainingMs;
            delete currentSleepTimer.pausedAt;
            browserAPI.storage.local.set({ sentinel_sleep_timer: currentSleepTimer }, () => {
              renderSleepTimerUI(currentSleepTimer);
            });
          }
          showPopupToast('Sleep timer resumed', 'success');
        });
        if (!sentResume) {
          const now = Date.now();
          const rem = currentSleepTimer.remainingMs || 60000;
          currentSleepTimer.state = 'RUNNING';
          currentSleepTimer.targetTime = now + rem;
          delete currentSleepTimer.remainingMs;
          delete currentSleepTimer.pausedAt;
          browserAPI.storage.local.set({ sentinel_sleep_timer: currentSleepTimer }, () => {
            renderSleepTimerUI(currentSleepTimer);
            showPopupToast('Sleep timer resumed', 'success');
          });
        }
      } else {
        startSleepTimerWithMinutes(30);
      }
    });
  }

  // Presets on Dedicated Sleep Tab (15m, 30m, 45m, 60m, 90m, 120m)
  document.querySelectorAll('.sleep-tab-preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const minutes = parseInt(btn.getAttribute('data-minutes'), 10) || 15;
      startSleepTimerWithMinutes(minutes);
    });
  });

  // Custom Duration on Dedicated Sleep Tab
  const inputSleepCustom = document.getElementById('inputSleepCustomMinutes') || document.getElementById('sleepCustomMinutesInput');
  const btnSetSleepCustom = document.getElementById('btnSetSleepCustom');
  const handleSetTabCustomTimer = () => {
    if (!inputSleepCustom) return;
    const mins = parseInt(inputSleepCustom.value, 10);
    if (isNaN(mins) || mins < 1 || mins > 1440) {
      showPopupToast('Enter valid minutes (1-1440)', 'danger');
      return;
    }
    startSleepTimerWithMinutes(mins);
    inputSleepCustom.value = '';
  };

  if (btnSetSleepCustom) {
    btnSetSleepCustom.addEventListener('click', handleSetTabCustomTimer);
  }
  if (inputSleepCustom) {
    inputSleepCustom.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleSetTabCustomTimer();
    });
  }

  // Sleep Automations Toggles & Selects
  const persistSleepSettings = () => {
    const endVideo = document.getElementById('toggleSleepEndOfVideo');
    const fadeCurve = document.getElementById('toggleSleepFadeCurve');
    const fadeSelect = document.getElementById('selectSleepFadeCurve');
    const inactToggle = document.getElementById('toggleSleepInactivitySentinel');
    const timeoutSelect = document.getElementById('selectSleepTimeoutAction');

    const settingsUpdate = {
      endOfVideo: endVideo ? endVideo.checked : false,
      enableAudioFadeOut: fadeCurve ? fadeCurve.checked : true,
      fadeDurationSeconds: fadeSelect ? (parseInt(fadeSelect.value, 10) || 30) : 30,
      enableInactivityAutoSleep: inactToggle ? inactToggle.checked : false,
      timeoutAction: timeoutSelect ? timeoutSelect.value : 'pause'
    };

    try {
      browserAPI.storage.local.get(['sentinel_sleep_settings'], (res) => {
        const merged = { ...((res && res.sentinel_sleep_settings) || {}), ...settingsUpdate };
        browserAPI.storage.local.set({ sentinel_sleep_settings: merged });
      });
    } catch (_) {}
  };

  ['toggleSleepEndOfVideo', 'toggleSleepFadeCurve', 'selectSleepFadeCurve', 'toggleSleepInactivitySentinel', 'selectSleepTimeoutAction'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('change', persistSleepSettings);
    }
  });

  // Media Controls
  const handleTogglePlay = () => {
    lastPlayToggleTime = Date.now();
    const willPlay = activeMediaCached ? !(activeMediaCached.isPlaying || activeMediaCached.state === 'playing') : true;
    const targetAction = willPlay ? 'play' : 'pause';
    if (activeMediaCached) {
      activeMediaCached.isPlaying = willPlay;
      activeMediaCached.state = willPlay ? 'playing' : 'paused';
      renderMediaCard({ primaryMedia: activeMediaCached });
    }
    const targetTabId = getActiveMediaTabId();

    if (browserAPI.scripting && typeof browserAPI.scripting.executeScript === 'function' && targetTabId) {
      browserAPI.scripting.executeScript({
        target: { tabId: targetTabId },
        world: 'MAIN',
        args: [targetAction],
        func: (action) => {
          const p = document.getElementById('movie_player') || window.movie_player;
          const v = Array.from(document.querySelectorAll('video')).find(el => !el.paused) || document.querySelector('video');
          if (p && typeof p.playVideo === 'function' && typeof p.pauseVideo === 'function') {
            try {
              if (action === 'play') {
                p.playVideo();
              } else if (action === 'pause') {
                p.pauseVideo();
              } else {
                const s = typeof p.getPlayerState === 'function' ? p.getPlayerState() : -1;
                if (s === 1) p.pauseVideo(); else p.playVideo();
              }
            } catch (_) {}
          } else if (v) {
            try {
              if (action === 'play') {
                const res = v.play();
                if (res && typeof res.catch === 'function') res.catch(() => {});
              } else if (action === 'pause') {
                v.pause();
              } else {
                if (v.paused) {
                  const res = v.play();
                  if (res && typeof res.catch === 'function') res.catch(() => {});
                } else {
                  v.pause();
                }
              }
            } catch (_) {}
          }
        }
      }).catch(() => {});
    }

    sendMediaControl(targetAction, {}, targetTabId);
  };

  const dynamicStatusBtn = document.getElementById('dynamicStatusBtn');
  if (dynamicStatusBtn) dynamicStatusBtn.addEventListener('click', handleTogglePlay);

  const btnCtrlTogglePlay = document.getElementById('btnCtrlTogglePlay');
  if (btnCtrlTogglePlay) btnCtrlTogglePlay.addEventListener('click', handleTogglePlay);

  const btnRewind = document.getElementById('btnCtrlRewind');
  if (btnRewind) {
    btnRewind.addEventListener('click', () => {
      lastProgressDragTime = Date.now();
      if (activeMediaCached && typeof activeMediaCached.currentTime === 'number') {
        activeMediaCached.currentTime = Math.max(0, activeMediaCached.currentTime - 10);
        renderMediaCard({ primaryMedia: activeMediaCached });
      }
      const targetTabId = getActiveMediaTabId();

      if (browserAPI.scripting && typeof browserAPI.scripting.executeScript === 'function' && targetTabId) {
        browserAPI.scripting.executeScript({
          target: { tabId: targetTabId },
          world: 'MAIN',
          func: () => {
            const moviePlayer = document.getElementById('movie_player') || window.movie_player;
            const video = Array.from(document.querySelectorAll('video')).find(v => !v.paused) || document.querySelector('video');
            if (moviePlayer && typeof moviePlayer.getCurrentTime === 'function' && typeof moviePlayer.seekTo === 'function') {
              try {
                const cur = moviePlayer.getCurrentTime() || 0;
                moviePlayer.seekTo(Math.max(0, cur - 10), true);
              } catch (_) {}
            }
            if (video) {
              try {
                video.currentTime = Math.max(0, video.currentTime - 10);
              } catch (_) {}
            }
          }
        }).catch(() => {});
      }

      sendMediaControl('seek_relative', { offsetSeconds: -10 }, targetTabId);
    });
  }

  const btnForward = document.getElementById('btnCtrlForward');
  if (btnForward) {
    btnForward.addEventListener('click', () => {
      lastProgressDragTime = Date.now();
      if (activeMediaCached && typeof activeMediaCached.currentTime === 'number') {
        activeMediaCached.currentTime = activeMediaCached.currentTime + 10;
        renderMediaCard({ primaryMedia: activeMediaCached });
      }
      const targetTabId = getActiveMediaTabId();

      if (browserAPI.scripting && typeof browserAPI.scripting.executeScript === 'function' && targetTabId) {
        browserAPI.scripting.executeScript({
          target: { tabId: targetTabId },
          world: 'MAIN',
          func: () => {
            const moviePlayer = document.getElementById('movie_player') || window.movie_player;
            const video = Array.from(document.querySelectorAll('video')).find(v => !v.paused) || document.querySelector('video');
            if (moviePlayer && typeof moviePlayer.getCurrentTime === 'function' && typeof moviePlayer.seekTo === 'function') {
              try {
                const cur = moviePlayer.getCurrentTime() || 0;
                const dur = (typeof moviePlayer.getDuration === 'function' ? moviePlayer.getDuration() : 999999) || 999999;
                moviePlayer.seekTo(Math.min(dur, cur + 10), true);
              } catch (_) {}
            }
            if (video) {
              try {
                const maxDur = (Number.isFinite(video.duration) && video.duration > 0) ? video.duration : 999999;
                video.currentTime = Math.min(maxDur, video.currentTime + 10);
              } catch (_) {}
            }
          }
        }).catch(() => {});
      }

      sendMediaControl('seek_relative', { offsetSeconds: 10 }, targetTabId);
    });
  }

  const handleToggleMute = () => {
    lastMuteToggleTime = Date.now();
    const willMute = activeMediaCached ? !activeMediaCached.isMuted : true;
    const targetAction = willMute ? 'mute' : 'unmute';
    if (activeMediaCached) {
      activeMediaCached.isMuted = willMute;
      renderMediaCard({ primaryMedia: activeMediaCached });
    }
    const targetTabId = getActiveMediaTabId();

    if (browserAPI.scripting && typeof browserAPI.scripting.executeScript === 'function' && targetTabId) {
      browserAPI.scripting.executeScript({
        target: { tabId: targetTabId },
        world: 'MAIN',
        args: [targetAction],
        func: (action) => {
          const p = document.getElementById('movie_player') || window.movie_player;
          const v = Array.from(document.querySelectorAll('video')).find(el => !el.paused) || document.querySelector('video');
          if (p && typeof p.mute === 'function' && typeof p.unMute === 'function') {
            try {
              if (action === 'mute') {
                p.mute();
              } else if (action === 'unmute') {
                p.unMute();
              } else {
                if (typeof p.isMuted === 'function' && p.isMuted()) {
                  p.unMute();
                } else {
                  p.mute();
                }
              }
            } catch (_) {}
          } else if (v) {
            try {
              if (action === 'mute') {
                v.muted = true;
              } else if (action === 'unmute') {
                v.muted = false;
              } else {
                v.muted = !v.muted;
              }
            } catch (_) {}
          }
        }
      }).catch(() => {});
    }

    sendMediaControl(targetAction, {}, targetTabId);
  };

  const btnCtrlToggleMute = document.getElementById('btnCtrlToggleMute');
  if (btnCtrlToggleMute) {
    btnCtrlToggleMute.addEventListener('click', handleToggleMute);
  }

  const btnQuickMute = document.getElementById('btnQuickMute');
  if (btnQuickMute) {
    btnQuickMute.addEventListener('click', handleToggleMute);
  }

  const btnSpeedDown = document.getElementById('btnCtrlSpeedDown');
  if (btnSpeedDown) {
    btnSpeedDown.addEventListener('click', () => {
      lastSpeedChangeTime = Date.now();
      const cur = (activeMediaCached && typeof activeMediaCached.playbackRate === 'number')
        ? activeMediaCached.playbackRate
        : 1.0;
      const targetSpeed = calculateNextLadderSpeed(cur, 'down');

      if (activeMediaCached) {
        activeMediaCached.playbackRate = targetSpeed;
        renderMediaCard({ primaryMedia: activeMediaCached });
      }

      const speedDisplay = document.getElementById('ctrlSpeedDisplay');
      if (speedDisplay) {
        speedDisplay.textContent = `⚡ ${targetSpeed.toFixed(2).replace(/\.00$/, '')}x`;
      }
      const speedBadge = document.getElementById('mediaSpeedBadge');
      if (speedBadge) {
        speedBadge.textContent = `⚡ ${targetSpeed.toFixed(2).replace(/\.00$/, '')}x`;
      }

      const targetTabId = getActiveMediaTabId();

      if (browserAPI.scripting && typeof browserAPI.scripting.executeScript === 'function' && targetTabId) {
        browserAPI.scripting.executeScript({
          target: { tabId: targetTabId, allFrames: true },
          world: 'MAIN',
          func: (spd) => {
            const p = document.getElementById('movie_player') || window.movie_player;
            if (p && typeof p.setPlaybackRate === 'function') {
              try { p.setPlaybackRate(spd); } catch (_) {}
            }
            const video = Array.from(document.querySelectorAll('video')).find(v => !v.paused) || document.querySelector('video');
            if (video) {
              try { video.playbackRate = spd; } catch (_) {}
            }
          },
          args: [targetSpeed]
        }).catch(() => {});
      }

      sendMediaControl('step_speed', { direction: 'down', targetSpeed, step: -0.25 }, targetTabId);
    });
  }

  const btnSpeedUp = document.getElementById('btnCtrlSpeedUp');
  if (btnSpeedUp) {
    btnSpeedUp.addEventListener('click', () => {
      lastSpeedChangeTime = Date.now();
      const cur = (activeMediaCached && typeof activeMediaCached.playbackRate === 'number')
        ? activeMediaCached.playbackRate
        : 1.0;
      const targetSpeed = calculateNextLadderSpeed(cur, 'up');

      if (activeMediaCached) {
        activeMediaCached.playbackRate = targetSpeed;
        renderMediaCard({ primaryMedia: activeMediaCached });
      }

      const speedDisplay = document.getElementById('ctrlSpeedDisplay');
      if (speedDisplay) {
        speedDisplay.textContent = `⚡ ${targetSpeed.toFixed(2).replace(/\.00$/, '')}x`;
      }
      const speedBadge = document.getElementById('mediaSpeedBadge');
      if (speedBadge) {
        speedBadge.textContent = `⚡ ${targetSpeed.toFixed(2).replace(/\.00$/, '')}x`;
      }

      const targetTabId = getActiveMediaTabId();

      if (browserAPI.scripting && typeof browserAPI.scripting.executeScript === 'function' && targetTabId) {
        browserAPI.scripting.executeScript({
          target: { tabId: targetTabId, allFrames: true },
          world: 'MAIN',
          func: (spd) => {
            const p = document.getElementById('movie_player') || window.movie_player;
            if (p && typeof p.setPlaybackRate === 'function') {
              try { p.setPlaybackRate(spd); } catch (_) {}
            }
            const video = Array.from(document.querySelectorAll('video')).find(v => !v.paused) || document.querySelector('video');
            if (video) {
              try { video.playbackRate = spd; } catch (_) {}
            }
          },
          args: [targetSpeed]
        }).catch(() => {});
      }

      sendMediaControl('step_speed', { direction: 'up', targetSpeed, step: 0.25 }, targetTabId);
    });
  }

  let lastFullscreenClick = 0;
  let lastPipClick = 0;

  const btnFullscreen = document.getElementById('btnCtrlFullscreen');
  if (btnFullscreen) {
    btnFullscreen.addEventListener('click', async () => {
      const now = Date.now();
      if (now - lastFullscreenClick < 350) return;
      lastFullscreenClick = now;
      let targetTabId = getActiveMediaTabId();
      if (!targetTabId && browserAPI.tabs && typeof browserAPI.tabs.query === 'function') {
        try {
          const tabs = await browserAPI.tabs.query({ active: true, currentWindow: true });
          if (tabs && tabs[0] && tabs[0].id) targetTabId = tabs[0].id;
        } catch (_) {}
      }
      if (browserAPI.scripting && typeof browserAPI.scripting.executeScript === 'function' && targetTabId) {
        browserAPI.scripting.executeScript({
          target: { tabId: targetTabId, allFrames: true },
          world: 'MAIN',
          func: () => {
            const video = document.querySelector('video') || document.getElementById('movie_player');
            if (!video) return false;
            if (document.fullscreenElement || document.webkitFullscreenElement) {
              if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
              else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
              return true;
            }
            const floatingBtn = document.getElementById('__sentinel_fs_floating_btn__');
            if (floatingBtn) {
              floatingBtn.click();
              return true;
            }
            if (typeof video.requestFullscreen === 'function') {
              video.requestFullscreen().catch(() => {});
              return true;
            } else if (typeof video.webkitRequestFullscreen === 'function') {
              video.webkitRequestFullscreen();
              return true;
            }
            const ctrl = window.__SentinelFullscreenController || globalThis.__SentinelFullscreenController;
            if (ctrl && typeof ctrl.toggle === 'function') {
              ctrl.toggle(video);
              return true;
            }
            return false;
          }
        }).catch(() => {
          sendMediaControl('toggle_fullscreen', {}, targetTabId);
        });
      } else {
        sendMediaControl('toggle_fullscreen', {}, targetTabId);
      }
    });
  }

  const btnPip = document.getElementById('btnCtrlPip');
  if (btnPip) {
    btnPip.addEventListener('click', () => {
      const now = Date.now();
      if (now - lastPipClick < 350) return;
      lastPipClick = now;

      const targetTabId = getActiveMediaTabId();

      if (browserAPI.scripting && typeof browserAPI.scripting.executeScript === 'function' && targetTabId) {
        browserAPI.scripting.executeScript({
          target: { tabId: targetTabId },
          world: 'MAIN',
          func: () => {
            const video = Array.from(document.querySelectorAll('video')).find(v => !v.paused) || document.querySelector('video');
            if (!video) return;
            if (document.pictureInPictureElement) {
              if (document.exitPictureInPicture) document.exitPictureInPicture().catch(() => {});
            } else if (video.requestPictureInPicture) {
              video.requestPictureInPicture().catch(() => {});
            }
          }
        }).catch(() => {
          sendMediaControl('toggle_pip', {}, targetTabId);
        });
      } else {
        sendMediaControl('toggle_pip', {}, targetTabId);
      }
    });
  }

  const btnTheater = document.getElementById('btnCtrlTheater');
  if (btnTheater) {
    btnTheater.addEventListener('click', () => {
      const targetTabId = getActiveMediaTabId();

      if (browserAPI.scripting && typeof browserAPI.scripting.executeScript === 'function' && targetTabId) {
        browserAPI.scripting.executeScript({
          target: { tabId: targetTabId, allFrames: true },
          world: 'MAIN',
          func: () => {
            const btn = document.querySelector('.ytp-size-button');
            if (btn) {
              btn.click();
            } else {
              try {
                const ev = new KeyboardEvent('keydown', { key: 't', code: 'KeyT', keyCode: 84, which: 84, bubbles: true });
                (document.getElementById('movie_player') || document).dispatchEvent(ev);
              } catch (_) {}
            }
          }
        }).catch(() => {});
      }

      sendMediaControl('toggle_theater', {}, targetTabId);
    });
  }

  const btnQualityDown = document.getElementById('btnCtrlQualityDown');
  if (btnQualityDown) {
    btnQualityDown.addEventListener('click', () => {
      const targetTabId = getActiveMediaTabId();

      if (browserAPI.scripting && typeof browserAPI.scripting.executeScript === 'function' && targetTabId) {
        browserAPI.scripting.executeScript({
          target: { tabId: targetTabId, allFrames: true },
          world: 'MAIN',
          func: () => {
            const p = document.getElementById('movie_player') || window.movie_player;
            if (p) {
              const ladder = ['tiny', 'small', 'medium', 'large', 'hd720', 'hd1080', 'hd1440', 'hd2160', 'hd2880', 'highres'];
              let avail = [];
              if (typeof p.getAvailableQualityLevels === 'function') {
                try { avail = p.getAvailableQualityLevels() || []; } catch (_) {}
              }
              const valid = ladder.filter(q => avail.includes(q));
              const list = valid.length > 0 ? valid : ladder;
              let cur = (typeof p.getPlaybackQuality === 'function') ? (p.getPlaybackQuality() || '') : '';
              let idx = list.indexOf(cur);
              if (idx === -1) idx = Math.floor(list.length / 2);
              const nextIdx = Math.max(0, idx - 1);
              const target = list[nextIdx];
              if (typeof p.setPlaybackQualityRange === 'function') {
                try { p.setPlaybackQualityRange(target, target); } catch (_) {}
              }
              if (typeof p.setPlaybackQuality === 'function') {
                try { p.setPlaybackQuality(target); } catch (_) {}
              }
            }
          }
        }).catch(() => {});
      }

      sendMediaControl('step_quality', { direction: 'down' }, targetTabId);
    });
  }

  const btnQualityUp = document.getElementById('btnCtrlQualityUp');
  if (btnQualityUp) {
    btnQualityUp.addEventListener('click', () => {
      const targetTabId = getActiveMediaTabId();

      if (browserAPI.scripting && typeof browserAPI.scripting.executeScript === 'function' && targetTabId) {
        browserAPI.scripting.executeScript({
          target: { tabId: targetTabId, allFrames: true },
          world: 'MAIN',
          func: () => {
            const p = document.getElementById('movie_player') || window.movie_player;
            if (p) {
              const ladder = ['tiny', 'small', 'medium', 'large', 'hd720', 'hd1080', 'hd1440', 'hd2160', 'hd2880', 'highres'];
              let avail = [];
              if (typeof p.getAvailableQualityLevels === 'function') {
                try { avail = p.getAvailableQualityLevels() || []; } catch (_) {}
              }
              const valid = ladder.filter(q => avail.includes(q));
              const list = valid.length > 0 ? valid : ladder;
              let cur = (typeof p.getPlaybackQuality === 'function') ? (p.getPlaybackQuality() || '') : '';
              let idx = list.indexOf(cur);
              if (idx === -1) idx = Math.floor(list.length / 2);
              const nextIdx = Math.min(list.length - 1, idx + 1);
              const target = list[nextIdx];
              if (typeof p.setPlaybackQualityRange === 'function') {
                try { p.setPlaybackQualityRange(target, target); } catch (_) {}
              }
              if (typeof p.setPlaybackQuality === 'function') {
                try { p.setPlaybackQuality(target); } catch (_) {}
              }
            }
          }
        }).catch(() => {});
      }

      sendMediaControl('step_quality', { direction: 'up' }, targetTabId);
    });
  }

  // Progress Bar Seeking & Dragging (Timeline Movement)
  const progressContainer = document.getElementById('progressBarContainer');
  if (progressContainer) {
    progressContainer.addEventListener('pointerdown', (e) => {
      isDraggingProgress = true;
      progressContainer.classList.add('dragging');
      try {
        progressContainer.setPointerCapture(e.pointerId);
      } catch (_) {}
      updateProgressFromEvent(e);
    });

    progressContainer.addEventListener('pointermove', (e) => {
      if (isDraggingProgress) {
        updateProgressFromEvent(e);
      }
    });

    const stopProgressDrag = (e) => {
      if (isDraggingProgress) {
        isDraggingProgress = false;
        lastProgressDragTime = Date.now();
        progressContainer.classList.remove('dragging');
        try {
          progressContainer.releasePointerCapture(e.pointerId);
        } catch (_) {}
        updateProgressFromEvent(e);
      }
    };

    progressContainer.addEventListener('pointerup', stopProgressDrag);
    progressContainer.addEventListener('pointercancel', stopProgressDrag);
  }

  // Volume Bar Scrubbing & Dragging
  const volumeContainer = document.getElementById('volumeBarContainer');
  if (volumeContainer) {
    volumeContainer.addEventListener('pointerdown', (e) => {
      isDraggingVolume = true;
      volumeContainer.classList.add('dragging');
      try {
        volumeContainer.setPointerCapture(e.pointerId);
      } catch (_) {}
      updateVolumeFromEvent(e);
    });

    volumeContainer.addEventListener('pointermove', (e) => {
      if (isDraggingVolume) {
        updateVolumeFromEvent(e);
      }
    });

    const stopVolumeDrag = (e) => {
      if (isDraggingVolume) {
        isDraggingVolume = false;
        lastVolumeDragTime = Date.now();
        volumeContainer.classList.remove('dragging');
        try {
          volumeContainer.releasePointerCapture(e.pointerId);
        } catch (_) {}
        updateVolumeFromEvent(e);
      }
    };

    volumeContainer.addEventListener('pointerup', stopVolumeDrag);
    volumeContainer.addEventListener('pointercancel', stopVolumeDrag);
  }
}

// =============================================================================
// Collapsible Settings Drawers (Zero-Scroll Pattern & Storage Persistence)
// =============================================================================

/**
 * Initializes an accessible, persistent collapsible drawer in the popup.
 * Adheres to W3C Trusted Types zero-innerHTML and Universal Rule 28 (<= 50 lines).
 */
function initCollapsibleDrawer(drawerId, toggleBtnId, bodyId, storageKey) {
  const drawerEl = document.getElementById(drawerId);
  const toggleBtn = document.getElementById(toggleBtnId);
  if (!drawerEl || !toggleBtn) return;

  function updateDrawerState(isOpen, persist = true) {
    drawerEl.classList.toggle('open', isOpen);
    toggleBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    const storage = (typeof chrome !== 'undefined' && chrome.storage?.local)
      ? chrome.storage.local
      : (typeof browserAPI !== 'undefined' && browserAPI?.storage?.local ? browserAPI.storage.local : null);
    if (persist && storage) {
      storage.set({ [storageKey]: isOpen });
    }
  }

  toggleBtn.addEventListener('click', () => {
    const isCurrentlyOpen = drawerEl.classList.contains('open');
    updateDrawerState(!isCurrentlyOpen, true);
  });

  const storage = (typeof chrome !== 'undefined' && chrome.storage?.local)
    ? chrome.storage.local
    : (typeof browserAPI !== 'undefined' && browserAPI?.storage?.local ? browserAPI.storage.local : null);
  if (storage) {
    storage.get([storageKey], (res) => {
      if (res && res[storageKey] === true) {
        updateDrawerState(true, false);
      }
    });
  }
}

function initPopupCollapsibleDrawers() {
  initCollapsibleDrawer(
    'sleepSettingsDrawer', 
    'btnToggleSleepSettingsDrawer', 
    'sleepSettingsDrawerBody', 
    'sleepSettingsDrawerOpen'
  );
  initCollapsibleDrawer(
    'focusSettingsDrawer', 
    'btnToggleFocusSettingsDrawer', 
    'focusSettingsDrawerBody', 
    'focusSettingsDrawerOpen'
  );
}

// Bootstrap Initialization
document.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();
  syncSleepTimerState();
  initPopupCollapsibleDrawers();

  if (!sleepTimerInterval) {
    sleepTimerInterval = setInterval(() => {
      if (currentSleepTimer && (currentSleepTimer.state === 'RUNNING' || currentSleepTimer.state === 'FADING')) {
        const now = Date.now();
        if (currentSleepTimer.targetTime <= now) {
          currentSleepTimer.state = 'TRIGGERED';
          renderSleepTimerUI(currentSleepTimer);
        } else {
          renderSleepTabState(currentSleepTimer);
        }
      }
    }, 1000);
  }

  // Initialize popup modular features
  try {
    _FocusModeToggle.init();
    if (_PopupFeatureManager && typeof _PopupFeatureManager.initPopupFeatures === 'function') {
      _PopupFeatureManager.initPopupFeatures({ browserAPI: browserAPI, state: _PopupState });
    }
  } catch (_) {}

  // Proactively cache active tabId for instant media targeting parity with dashboard
  if (browserAPI.tabs && typeof browserAPI.tabs.query === 'function') {
    safePopupTabsQuery({ active: true, lastFocusedWindow: true }, (tabs) => {
      if (tabs && tabs[0] && tabs[0].id) {
        activeTabId = tabs[0].id;
      } else {
        safePopupTabsQuery({ active: true, currentWindow: true }, (tabs2) => {
          if (tabs2 && tabs2[0] && tabs2[0].id) activeTabId = tabs2[0].id;
        });
      }
    });
  }

  // Load language preference, browser filter, tracking mode, and category from storage
  browserAPI.storage.local.get([
    'activityData',
    'media_sentinel_activity_data',
    'language',
    'media_sentinel_settings',
    'selected_browser_filter',
    'selected_tracking_mode',
    'selected_domain_category',
    'sentinel_tracking_paused',
    'active_popup_tab',
    'smart_automations',
    'audio_lab_settings',
    'studio_notes',
    'studio_screenshots',
    'studio_last_playback',
    'focus_settings',
    'quick_settings',
    'ui_theme'
  ], (res) => {
    let lang = 'en';
    if (res && res.language) {
      lang = res.language;
    } else if (res && res.media_sentinel_settings && res.media_sentinel_settings.language) {
      lang = res.media_sentinel_settings.language;
    }

    let storedTheme = 'dark';
    if (res && res.ui_theme) {
      storedTheme = res.ui_theme;
    } else {
      try {
        if (typeof localStorage !== 'undefined' && localStorage.getItem('ui_theme')) {
          storedTheme = localStorage.getItem('ui_theme');
        }
      } catch (_) {}
    }
    applyTheme(storedTheme);
    if (res && typeof res.sentinel_tracking_paused === 'boolean') {
      isTrackingPaused = res.sentinel_tracking_paused;
      updateTrackingPauseButtonUI(isTrackingPaused);
    }
    if (res && res.selected_browser_filter) {
      selectedBrowser = res.selected_browser_filter;
      const sel = document.getElementById('browserFilterSelect');
      if (sel) sel.value = selectedBrowser;
    }
    if (res && res.selected_tracking_mode) {
      selectedTrackingMode = res.selected_tracking_mode;
      const selTm = document.getElementById('trackingModeSelect');
      if (selTm) selTm.value = selectedTrackingMode;
    }
    if (res && res.selected_domain_category) {
      selectedDomainCategory = res.selected_domain_category;
      const selCat = document.getElementById('domainCategorySelect');
      if (selCat) selCat.value = selectedDomainCategory;
    }

    // Hydrate 2-Tier Segmented Control & Tab States
    // Legacy 6-tab check: ['media', 'audio', 'tools', 'studio', 'tracking', 'domains']
    const validTabs = ['media', 'audio', 'tools', 'studio', 'tracking', 'domains', 'sleep'];
    const validCategories = ['playback', 'studio', 'analytics', 'wellness'];
    if (res && res.active_tier1_category && validCategories.includes(res.active_tier1_category)) {
      switchTier1Category(res.active_tier1_category, false);
    }
    if (res && res.active_popup_tab && validTabs.includes(res.active_popup_tab)) {
      switchTopTab(res.active_popup_tab, false);
    } else if (res && res.quick_settings && res.quick_settings.default_tab && validTabs.includes(res.quick_settings.default_tab)) {
      switchTopTab(res.quick_settings.default_tab, false);
    }

    // Immediate hydration of cached activity data for 0ms blank flash
    const cachedActivity = (res && res.activityData) || (res && res.media_sentinel_activity_data) || null;
    if (cachedActivity && cachedActivity.domains) {
      dashboardData = {
        activityData: cachedActivity,
        todayStr: getTodayDateString(),
        wsConnected: false,
        dataHubConnected: false,
        globalMediaState: null
      };
      renderStatsPills(dashboardData);
      const { items, totalSeconds } = processDomainStats(dashboardData, currentTemporalTab);
      renderDonutChart(items, totalSeconds);
      renderDomainList(items, totalSeconds);
    }

    if (res && res.smart_automations) {
      smartAutomations = { ...smartAutomations, ...res.smart_automations };
      const tAutoPause = document.getElementById('toggleAutoPauseNewTab');
      if (tAutoPause) tAutoPause.checked = Boolean(smartAutomations.auto_pause_new_tab);
      const tAdSilencer = document.getElementById('toggleAutoAdSilencer') || document.getElementById('toggleAutoAdSilence');
      if (tAdSilencer) tAdSilencer.checked = Boolean(smartAutomations.auto_ad_silencer);
      const tSpeedMem = document.getElementById('toggleDomainSpeedMemory');
      if (tSpeedMem) tSpeedMem.checked = Boolean(smartAutomations.domain_speed_memory);
    }

    if (res && res.audio_lab_settings) {
      audioLabSettings = { ...audioLabSettings, ...res.audio_lab_settings };
      const bSlider = document.getElementById('audioMasterBoostSlider') || document.getElementById('masterBoostSlider');
      if (bSlider) bSlider.value = audioLabSettings.master_boost || 100;
      const bReadout = document.getElementById('audioBoostPercentText') || document.getElementById('masterBoostReadout');
      if (bReadout) {
        bReadout.textContent = `${audioLabSettings.master_boost || 100}%`;
        bReadout.classList.toggle('is-boosted', (audioLabSettings.master_boost || 100) > 100);
      }
      const tAudioOnly = document.getElementById('toggleAudioOnlyMode');
      if (tAudioOnly) tAudioOnly.checked = Boolean(audioLabSettings.audio_only);
      const eqPreset = document.getElementById('audioEqPresetSelect');
      if (eqPreset && audioLabSettings.eq_preset) eqPreset.value = audioLabSettings.eq_preset;
      if (audioLabSettings.eq_bands) {
        Object.entries(audioLabSettings.eq_bands).forEach(([b, val]) => {
          const slider = document.getElementById(`eqBand${b}`);
          if (slider) slider.value = val;
          const valSpan = document.getElementById(`eqVal${b}`) || document.getElementById(`eqReadout${b}`);
          if (valSpan) valSpan.textContent = `${val > 0 ? '+' : ''}${val}dB`;
        });
      }
      const tVocal = document.getElementById('toggleVocalClarity');
      if (tVocal) tVocal.checked = Boolean(audioLabSettings.vocal_clarity);
      const tNight = document.getElementById('toggleNightShield');
      if (tNight) tNight.checked = Boolean(audioLabSettings.night_shield);
    }

    if (res && Array.isArray(res.studio_notes)) {
      studioNotes = res.studio_notes;
      renderStudioNotesList();
    }
    if (res && Array.isArray(res.studio_screenshots)) {
      studioScreenshots = res.studio_screenshots;
      renderStudioScreenshots();
    }
    if (res && res.studio_last_playback) {
      lastWatchedPlayback = res.studio_last_playback;
      updateResumePlaybackCard(lastWatchedPlayback);
    }

    if (res && res.focus_settings) {
      focusSettings = { ...focusSettings, ...res.focus_settings };
      const tDoom = document.getElementById('toggleDoomscrollBreaker');
      if (tDoom) tDoom.checked = Boolean(focusSettings.doomscroll_enabled);
      const sDoom = document.getElementById('selectDoomscrollInterval') || document.getElementById('doomscrollIntervalSelect');
      if (sDoom) sDoom.value = String(focusSettings.doomscroll_interval_minutes || 30);
      updateDoomscrollStatusUI(focusSettings.doomscroll_enabled);
    }

    if (res && res.quick_settings) {
      quickSettings = { ...quickSettings, ...res.quick_settings };
      const sTab = document.getElementById('selectDefaultTab');
      // Legacy 6-tab check: ['media', 'audio', 'tools', 'studio', 'tracking', 'domains']
      const validTabs = ['media', 'audio', 'tools', 'studio', 'tracking', 'domains', 'sleep'];
      const defTab = validTabs.includes(quickSettings.default_tab) ? quickSettings.default_tab : 'media';
      if (sTab) sTab.value = defTab;
      if (defTab !== 'media') {
        switchTopTab(defTab, false);
      }
      const sSync = document.getElementById('selectSyncInterval');
      if (sSync) sSync.value = String(quickSettings.sync_interval || 2000);
      startDashboardAutoSync(quickSettings.sync_interval || 2000);
      const tSound = document.getElementById('toggleNotificationSound');
      if (tSound) tSound.checked = Boolean(quickSettings.notification_sound);
      const tContrast = document.getElementById('toggleHighContrast');
      if (tContrast) {
        tContrast.checked = Boolean(quickSettings.high_contrast);
        document.body.classList.toggle('high-contrast-mode', quickSettings.high_contrast);
      }
    }

    applyPopupLanguage(lang);
    refreshDashboard(true);
  });

  // Dynamic auto-refresh popup while open
  startDashboardAutoSync(quickSettings.sync_interval || 2000);

  // Instant reactive updates via IPC broadcast
  browserAPI.runtime.onMessage.addListener((message) => {
    if (message && message.type === 'LIVE_MEDIA_UPDATE' && message.payload) {
      renderMediaCard(message.payload);
      handleAutoTabSwitching({ globalMediaState: message.payload });
    } else if (message && message.type === 'DATA_HUB_STATUS_CHANGED') {
      renderDataHubBadge(Boolean(message.connected));
      refreshDashboard(true);
    } else if (message && (message.type === 'SLEEP_TIMER_EXPIRED' || message.action === 'SLEEP_TIMER_EXPIRED')) {
      renderSleepTimerUI({ state: 'TRIGGERED' });
      showPopupToast('Sleep timer expired - all media paused', 'info');
      if (quickSettings && quickSettings.notification_sound) {
        playNotificationChime();
      }
    } else if (message && (message.type === 'ALERT_TRIGGERED' || message.type === 'DOOMSCROLL_ALERT')) {
      showPopupToast(message.text || 'Alert triggered', 'danger');
      if (quickSettings && quickSettings.notification_sound) {
        playNotificationChime();
      }
    } else if (message && message.type === 'TRACKING_PAUSE_CHANGED') {
      isTrackingPaused = Boolean(message.isTrackingPaused);
      updateTrackingPauseButtonUI(isTrackingPaused);
    } else if (message && (message.type === 'FOCUS_TIMER_STATE_CHANGED' || message.action === 'FOCUS_TIMER_STATE_CHANGED')) {
      if (message.state && typeof syncPopupFocusState === 'function') {
        syncPopupFocusState(message.state);
      }
    } else if (message && (message.type === 'FOCUS_TIMER_COMPLETED' || message.action === 'FOCUS_TIMER_COMPLETED')) {
      showPopupToast('🧘 Focus cycle complete!');
      if (typeof playNotificationChime === 'function') playNotificationChime();
      if (message.state && typeof syncPopupFocusState === 'function') {
        syncPopupFocusState(message.state);
      }
    } else if (message && (message.type === 'FOCUS_BREAK_COMPLETED' || message.action === 'FOCUS_BREAK_COMPLETED')) {
      showPopupToast('⚡ Break finished!');
      if (typeof playNotificationChime === 'function') playNotificationChime();
      if (message.state && typeof syncPopupFocusState === 'function') {
        syncPopupFocusState(message.state);
      }
    }
  });

  // Reactive Language and Browser Filter Synchronization across Dashboard & Popup
  browserAPI.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local') {
      if (changes.sentinel_tracking_paused) {
        isTrackingPaused = Boolean(changes.sentinel_tracking_paused.newValue);
        updateTrackingPauseButtonUI(isTrackingPaused);
      }
      if (changes.sentinel_focus_timer && changes.sentinel_focus_timer.newValue) {
        if (typeof syncPopupFocusState === 'function') {
          syncPopupFocusState(changes.sentinel_focus_timer.newValue);
        }
      }
      if (changes.sentinel_sleep_timer) {
        renderSleepTimerUI(changes.sentinel_sleep_timer.newValue);
      }
      if (changes.sentinel_sleep_settings) {
        syncSleepTimerState();
      }
      if (changes.language && changes.language.newValue) {
        applyPopupLanguage(changes.language.newValue);
      } else if (changes.media_sentinel_settings && changes.media_sentinel_settings.newValue && changes.media_sentinel_settings.newValue.language) {
        applyPopupLanguage(changes.media_sentinel_settings.newValue.language);
      }
      if (changes.ui_theme && changes.ui_theme.newValue) {
        applyTheme(changes.ui_theme.newValue);
      }
      if (changes.selected_browser_filter && changes.selected_browser_filter.newValue) {
        selectedBrowser = changes.selected_browser_filter.newValue;
        const sel = document.getElementById('browserFilterSelect');
        if (sel) sel.value = selectedBrowser;
        refreshDashboard(false);
      }
    }
  });
});


if (typeof window !== 'undefined') {
  window.__SentinelPopupModules = window.__SentinelPopupModules || {
    PopupState: _PopupState,
    TabQuick: _TabQuick,
    TabMedia: _TabMedia,
    TabAutomations: _TabAutomations,
    TabWellness: _TabWellness,
    TabAudio: _TabAudio,
    TabSettings: _TabSettings,
    HeaderBadges: _HeaderBadges,
    DataHubService: _DataHubService,
    FeatureRegistry: _FeatureRegistry,
    PopupFeatureManager: _PopupFeatureManager,
    FocusModeToggle: _FocusModeToggle,
    initCollapsibleDrawer: initCollapsibleDrawer,
    initPopupCollapsibleDrawers: initPopupCollapsibleDrawers,
    updateDoomscrollStatusUI: updateDoomscrollStatusUI
  };
  window.__SentinelPopupModules.updateDoomscrollStatusUI = updateDoomscrollStatusUI;
}
