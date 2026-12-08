// -----------------------------------------------------------------------------
// Test helper: an in-memory uHoo account, in place of the cloud client (the
// tests never touch the network). Not a test file: it declares no test.
// -----------------------------------------------------------------------------

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { createUhooService } from '../src/devices/index.js';
import { normalizeConfig } from '../src/config.js';
import { monitorIds } from '../src/devices/airMonitor.js';

export const NOW = Date.parse('2026-12-08T12:00:00Z');

export const LIVING_ROOM = {
  serialNumber: 'A1B2C3D4E5',
  deviceName: 'Living room',
  roomName: 'Living',
};
export const BEDROOM = { serialNumber: 'F6G7H8I9J0', deviceName: 'Bedroom' };

// A clean reading, all values below the default thresholds.
export function cleanValues(overrides = {}) {
  return {
    temperature: 21.4,
    humidity: 45.2,
    pm25: 4.1,
    tvoc: 120,
    co2: 620,
    co: 0.4,
    airPressure: 1013.2,
    ozone: 12,
    no2: 8,
    virusIndex: 2.2,
    moldIndex: 3,
    influenzaIndex: 1,
    ...overrides,
  };
}

/**
 * A uHoo account the test drives: `account.values[serial]` is the next
 * reading, `account.timestamp[serial]` its date, `account.fail` an error to
 * throw from every call.
 */
export function createFakeAccount(devices = [LIVING_ROOM, BEDROOM]) {
  const account = {
    devices,
    values: Object.fromEntries(devices.map((d) => [d.serialNumber, cleanValues()])),
    timestamp: Object.fromEntries(devices.map((d) => [d.serialNumber, NOW - 60_000])),
    fail: null,
    calls: [],
    apiKeys: [],
  };
  account.createClient = ({ apiKey }) => {
    account.apiKeys.push(apiKey);
    return {
      async login() {
        account.calls.push('login');
        if (account.fail) throw account.fail;
      },
      async listDevices() {
        account.calls.push('listDevices');
        if (account.fail) throw account.fail;
        return account.devices;
      },
      async getLatestData(serial) {
        account.calls.push(`getLatestData:${serial}`);
        if (account.fail) throw account.fail;
        return { values: account.values[serial], timestamp: account.timestamp[serial] };
      },
    };
  };
  return account;
}

/**
 * A fake Gladys with the monitors created, and the service under test.
 * `clock.now` drives the service's time.
 */
export function setup({ config = {}, devices, created = true } = {}) {
  const account = createFakeAccount(devices);
  const clock = { now: NOW };
  const gladysDevices = created
    ? account.devices.map((info) => ({
        name: info.deviceName,
        external_id: null,
        _serial: info.serialNumber,
      }))
    : [];
  const gladys = createFakeGladys({ config: { api_key: 'secret-key', ...config } });
  for (const device of gladysDevices) {
    device.external_id = monitorIds(gladys, device._serial).device;
    delete device._serial;
  }
  gladys.fake.devices = gladysDevices;
  gladys.devices = gladysDevices;
  const service = createUhooService(gladys, {
    createClient: account.createClient,
    now: () => clock.now,
  });
  service.setConfig(normalizeConfig({ api_key: 'secret-key', ...config }));
  return { gladys, service, account, clock };
}
