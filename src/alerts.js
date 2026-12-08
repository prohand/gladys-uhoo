// -----------------------------------------------------------------------------
// Air quality alerts: which pollutant is above the threshold the user set.
//
// Pure functions, no I/O: the poll (src/devices/index.js) keeps the previous
// state of each monitor and fires the scene triggers on the transitions these
// functions report.
// -----------------------------------------------------------------------------

// The pollutants a threshold applies to. `key` is the value of the
// `pollutant` filter and variable of the scene triggers (keys are forever),
// `api` the field of the uHoo reading, `config` the threshold key.
export const POLLUTANTS = [
  { key: 'co2', api: 'co2', config: 'co2_threshold', unit: 'ppm' },
  { key: 'pm25', api: 'pm25', config: 'pm25_threshold', unit: 'µg/m³' },
  { key: 'tvoc', api: 'tvoc', config: 'tvoc_threshold', unit: 'ppb' },
  { key: 'co', api: 'co', config: 'co_threshold', unit: 'ppm' },
];

// Labels of the pollutants, for the texts the code shows (widget).
export const POLLUTANT_LABELS = {
  co2: { en: 'CO2', fr: 'CO2', de: 'CO2', es: 'CO2' },
  pm25: { en: 'PM2.5', fr: 'PM2,5', de: 'PM2,5', es: 'PM2,5' },
  tvoc: { en: 'TVOC', fr: 'COVT', de: 'TVOC', es: 'COVT' },
  co: {
    en: 'Carbon monoxide',
    fr: 'Monoxyde de carbone',
    de: 'Kohlenmonoxid',
    es: 'Monóxido de carbono',
  },
};

// Back to normal only below 90 % of the threshold: a value hovering around the
// threshold does not fire an alert at every poll.
export const HYSTERESIS = 0.9;

/**
 * New alert state of one monitor.
 * @param {Set<string>} active pollutants currently in alert
 * @param {Record<string, number|null>} values the latest reading (API fields)
 * @param {Record<string, number>} config thresholds (see src/config.js)
 * @returns {{ active: Set<string>, raised: object[], cleared: object[] }}
 *   `raised` / `cleared`: `{ pollutant, value, threshold }` of the transitions.
 */
export function evaluateAlerts(active, values, config) {
  const next = new Set(active);
  const raised = [];
  const cleared = [];
  for (const pollutant of POLLUTANTS) {
    const value = values[pollutant.api];
    const threshold = config[pollutant.config];
    // No reading (sensor absent, or no data): the state is left as it is.
    if (!Number.isFinite(value) || !Number.isFinite(threshold) || threshold <= 0) {
      continue;
    }
    const event = { pollutant: pollutant.key, value, threshold };
    if (!next.has(pollutant.key) && value > threshold) {
      next.add(pollutant.key);
      raised.push(event);
    } else if (next.has(pollutant.key) && value < threshold * HYSTERESIS) {
      next.delete(pollutant.key);
      cleared.push(event);
    }
  }
  return { active: next, raised, cleared };
}

/** Pollutants of a reading above their threshold (no hysteresis: a snapshot). */
export function pollutantsAbove(values, config) {
  return POLLUTANTS.filter((pollutant) => {
    const value = values?.[pollutant.api];
    const threshold = config[pollutant.config];
    return (
      Number.isFinite(value) && Number.isFinite(threshold) && threshold > 0 && value > threshold
    );
  }).map((pollutant) => pollutant.key);
}
