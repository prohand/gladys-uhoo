// -----------------------------------------------------------------------------
// Scene actions (SDK v0.14+, Gladys 5.1+).
//
// Each action declared in the manifest `scene_actions` field is handled here,
// keyed by that same `key`; index.js registers every entry with
// `gladys.onSceneAction(key, ...)`.
//
//   - `fields` arrive RESOLVED (scene variables substituted, defaults
//     applied); a `"source": "devices"` field is the chosen device external_id;
//   - the resolved object holds the declared `outputs` (scalars only);
//   - throwing fails THIS action only, the scene continues;
//   - no scene event is fired as a consequence of an action (see
//     service.refresh): a scene bound to that event would loop.
//
// The scene TRIGGERS are fired by the poll, see src/devices/index.js.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { POLLUTANTS } from './alerts.js';
import { SENSORS } from './devices/airMonitor.js';

const logger = createLogger({ name: 'scenes' });

// Readings exposed as outputs of `get_air_quality` (feature keys).
export const READING_OUTPUTS = [
  'temperature',
  'humidity',
  'co2',
  'pm25',
  'tvoc',
  'co',
  'virus_index',
  'mold_index',
];

export const SCENE_ACTIONS = {
  // Read now one monitor, or every created monitor without a device chosen.
  async refresh(service, { fields }) {
    logger.info(`Scene action refresh <- ${fields.device || 'all monitors'}`);
    return service.refresh(fields.device || undefined);
  },

  // The latest readings of one monitor, for the next actions of the scene.
  async get_air_quality(service, { fields }) {
    logger.info(`Scene action get_air_quality <- ${fields.device}`);
    let snapshot = service.snapshot(fields.device);
    if (!snapshot) {
      throw new Error(`Not a uHoo monitor: ${fields.device}`);
    }
    if (!snapshot.reading) {
      // Not read since the start of the integration: read it now.
      await service.refresh(fields.device);
      snapshot = service.snapshot(fields.device);
    }
    const { reading, above } = snapshot;
    const outputs = { online: reading.online, alerts: above.length };
    if (reading.online) {
      for (const key of READING_OUTPUTS) {
        const sensor = SENSORS.find((candidate) => candidate.key === key);
        const value = reading.values[sensor.api];
        if (Number.isFinite(value)) {
          outputs[key] = sensor.integer ? Math.round(value) : value;
        }
      }
    }
    // The pollutants in alert, comma-separated ('' when none).
    outputs.pollutants = POLLUTANTS.filter((pollutant) => above.includes(pollutant.key))
      .map((pollutant) => pollutant.key)
      .join(',');
    return outputs;
  },
};
