// -----------------------------------------------------------------------------
// Integration configuration.
//
// The configuration is filled in by the user in Gladys, from the `config_schema`
// declared in `gladys-assistant-integration.json`. The SDK fetches it for you
// (`gladys.getConfig()`) and notifies you of every change through
// `gladys.onConfigUpdated()`.
//
// This module only provides defaults and normalizes the received object, so the
// rest of the code never has to deal with `undefined`.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest.
export const DEFAULT_CONFIG = {
  // Secret: never logged.
  api_key: '',
  // Seconds between two reads of a monitor (Home Assistant reads every 5
  // minutes). Gladys polls at most once a minute: slower intervals are applied
  // by skipping polls (see createPoller in src/devices/index.js).
  poll_frequency: 300,
  // Alert thresholds of the `air_quality_alert` scene trigger.
  co2_threshold: 1000, // ppm
  pm25_threshold: 35, // µg/m³
  tvoc_threshold: 400, // ppb
  co_threshold: 9, // ppm
};

const NUMERIC_KEYS = [
  'poll_frequency',
  'co2_threshold',
  'pm25_threshold',
  'tvoc_threshold',
  'co_threshold',
];

// The poll interval the manifest allows (seconds).
const MIN_POLL_FREQUENCY = 60;
const MAX_POLL_FREQUENCY = 3600;

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const config = { ...DEFAULT_CONFIG, ...raw };
  // Force the types: config may arrive as strings from a form, or empty.
  for (const key of NUMERIC_KEYS) {
    const value = raw[key] === '' || raw[key] === null ? undefined : Number(raw[key]);
    config[key] = Number.isFinite(value) ? value : DEFAULT_CONFIG[key];
  }
  config.poll_frequency = Math.min(
    MAX_POLL_FREQUENCY,
    Math.max(MIN_POLL_FREQUENCY, config.poll_frequency),
  );
  config.api_key = typeof raw.api_key === 'string' ? raw.api_key.trim() : '';
  return config;
}
