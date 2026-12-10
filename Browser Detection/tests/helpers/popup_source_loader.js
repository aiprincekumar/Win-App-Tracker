/**
 * Shared test helper for reading the modularized popup/popup.js + src/popup/** bundle.
 */
const fs = require('fs');
const path = require('path');

const POPUP_MODULE_PATHS = [
  'src/popup/state/popup_state.js',
  'src/popup/services/ipc_service.js',
  'src/popup/services/storage_service.js',
  'src/popup/services/i18n_dictionary.js',
  'src/popup/services/i18n_service.js',
  'src/popup/services/data_hub_service.js',
  'src/popup/components/header_badges.js',
  'src/popup/components/stats_pills.js',
  'src/popup/features/tier1_navigation_feature.js',
  'src/popup/features/focus_mode_toggle.js',
  'src/popup/features/popup_feature_manager.js',
  'src/popup/features/navigation_controller.js',
  'src/popup/features/ui_mode_and_theme.js',
  'src/popup/tabs/tab_tracking.js',
  'src/popup/tabs/tab_media.js',
  'src/popup/tabs/tab_media_controls.js',
  'src/popup/tabs/tab_audio.js',
  'src/popup/tabs/tab_automations.js',
  'src/popup/tabs/tab_studio.js',
  'src/popup/tabs/tab_wellness.js',
  'src/popup/tabs/tab_focus.js',
  'src/popup/tabs/tab_settings.js',
  'src/popup/services/popup_sync_service.js',
  'popup/popup.js'
];

function readAllPopupJs(baseDir) {
  const root = baseDir || path.resolve(__dirname, '..', '..');
  return POPUP_MODULE_PATHS
    .map((rel) => {
      const full = path.join(root, rel);
      return fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : '';
    })
    .join('\n');
}

module.exports = {
  POPUP_MODULE_PATHS,
  readAllPopupJs
};
