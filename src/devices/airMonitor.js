// -----------------------------------------------------------------------------
// Device type: uHOO AIR QUALITY MONITOR
//
// One Gladys device per monitor of the uHoo account, keyed on its serial
// number (the id uHoo gives the device: external ids are forever). Its
// features are the twelve readings Home Assistant exposes, all read-only and
// refreshed by polling.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';

export const DEVICE_TYPE = 'uhoo';

// `key` is the feature key (part of the external id: never rename it), `api`
// the field of the uHoo answer. Ranges are the sensor's measuring range.
export const SENSORS = [
  {
    key: 'temperature',
    api: 'temperature',
    name: 'Temperature',
    category: DEVICE_FEATURE_CATEGORIES.TEMPERATURE_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
    unit: DEVICE_FEATURE_UNITS.CELSIUS,
    min: -40,
    max: 85,
  },
  {
    key: 'humidity',
    api: 'humidity',
    name: 'Humidity',
    category: DEVICE_FEATURE_CATEGORIES.HUMIDITY_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
    unit: DEVICE_FEATURE_UNITS.PERCENT,
    min: 0,
    max: 100,
  },
  {
    key: 'co2',
    api: 'co2',
    name: 'CO2',
    category: DEVICE_FEATURE_CATEGORIES.CO2_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
    unit: DEVICE_FEATURE_UNITS.PPM,
    min: 0,
    max: 10000,
  },
  {
    key: 'pm25',
    api: 'pm25',
    name: 'PM2.5',
    category: DEVICE_FEATURE_CATEGORIES.PM25_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
    unit: DEVICE_FEATURE_UNITS.MICROGRAM_PER_CUBIC_METER,
    min: 0,
    max: 1000,
  },
  {
    key: 'tvoc',
    api: 'tvoc',
    name: 'TVOC',
    category: DEVICE_FEATURE_CATEGORIES.VOC_SENSOR,
    type: DEVICE_FEATURE_TYPES.VOC_SENSOR.DECIMAL,
    unit: DEVICE_FEATURE_UNITS.PPB,
    min: 0,
    max: 10000,
  },
  {
    key: 'co',
    api: 'co',
    name: 'Carbon monoxide',
    category: DEVICE_FEATURE_CATEGORIES.CO_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
    unit: DEVICE_FEATURE_UNITS.PPM,
    min: 0,
    max: 1000,
  },
  {
    key: 'air_pressure',
    api: 'airPressure',
    name: 'Air pressure',
    category: DEVICE_FEATURE_CATEGORIES.PRESSURE_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
    unit: DEVICE_FEATURE_UNITS.HECTO_PASCAL,
    min: 300,
    max: 1100,
  },
  {
    key: 'ozone',
    api: 'ozone',
    name: 'Ozone',
    category: DEVICE_FEATURE_CATEGORIES.O3_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
    unit: DEVICE_FEATURE_UNITS.PPB,
    min: 0,
    max: 1000,
  },
  {
    key: 'no2',
    api: 'no2',
    name: 'Nitrogen dioxide',
    category: DEVICE_FEATURE_CATEGORIES.NO2_SENSOR,
    type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
    unit: DEVICE_FEATURE_UNITS.PPB,
    min: 0,
    max: 1000,
  },
  // uHoo's own indexes, from 1 (low risk) to 10 (high risk), no unit.
  {
    key: 'virus_index',
    api: 'virusIndex',
    name: 'Virus index',
    category: DEVICE_FEATURE_CATEGORIES.RISK,
    type: DEVICE_FEATURE_TYPES.RISK.INTEGER,
    min: 0,
    max: 10,
    integer: true,
  },
  {
    key: 'mold_index',
    api: 'moldIndex',
    name: 'Mold index',
    category: DEVICE_FEATURE_CATEGORIES.RISK,
    type: DEVICE_FEATURE_TYPES.RISK.INTEGER,
    min: 0,
    max: 10,
    integer: true,
  },
  {
    key: 'influenza_index',
    api: 'influenzaIndex',
    name: 'Influenza index',
    category: DEVICE_FEATURE_CATEGORIES.RISK,
    type: DEVICE_FEATURE_TYPES.RISK.INTEGER,
    min: 0,
    max: 10,
    integer: true,
  },
];

/** External ids of one monitor. */
export function monitorIds(gladys, serialNumber) {
  return gladys.externalIds(DEVICE_TYPE, serialNumber);
}

/**
 * Serial number behind a device external id, or null when the id is not one
 * of a uHoo monitor of this integration.
 */
export function serialFromExternalId(gladys, externalId) {
  const prefix = monitorIds(gladys, '').device;
  if (typeof externalId !== 'string' || !externalId.startsWith(prefix)) {
    return null;
  }
  const serial = externalId.slice(prefix.length);
  return serial.length > 0 && !serial.includes(':') ? serial : null;
}

/** Name shown in Gladys: the one given in the uHoo app, else the serial. */
export function monitorName(info) {
  const name = typeof info.deviceName === 'string' ? info.deviceName.trim() : '';
  return name || `uHoo ${info.serialNumber}`;
}

/**
 * Discovery payload of one monitor (`info` is an entry of `getdeviceslist`).
 */
export function buildDevice(gladys, info) {
  const ids = monitorIds(gladys, info.serialNumber);
  const params = [{ name: 'serial_number', value: info.serialNumber }];
  if (typeof info.roomName === 'string' && info.roomName) {
    params.push({ name: 'room', value: info.roomName });
  }
  return {
    name: monitorName(info),
    external_id: ids.device,
    // Gladys polls at most once a minute; the user's refresh interval is
    // applied by the poller (createPoller in ./index.js) by skipping polls.
    should_poll: true,
    poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
    params,
    features: SENSORS.map((sensor) => ({
      name: sensor.name,
      external_id: ids.feature(sensor.key),
      category: sensor.category,
      type: sensor.type,
      ...(sensor.unit ? { unit: sensor.unit } : {}),
      min: sensor.min,
      max: sensor.max,
      read_only: true,
      has_feedback: false,
      keep_history: true,
    })),
  };
}

/**
 * `publishStates` entries of one reading: one per value the monitor measured
 * (a model without an ozone sensor simply publishes no ozone).
 */
export function buildStates(gladys, serialNumber, values) {
  const ids = monitorIds(gladys, serialNumber);
  return SENSORS.filter((sensor) => Number.isFinite(values[sensor.api])).map((sensor) => ({
    device_feature_external_id: ids.feature(sensor.key),
    state: sensor.integer ? Math.round(values[sensor.api]) : values[sensor.api],
  }));
}
