import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  buildDevice,
  buildStates,
  monitorIds,
  serialFromExternalId,
  SENSORS,
} from '../src/devices/airMonitor.js';
import { OFFLINE_AFTER_MS, TRIGGERS } from '../src/devices/index.js';
import { UhooApiError, UhooAuthError } from '../src/uhoo.js';
import { normalizeConfig } from '../src/config.js';
import { BEDROOM, LIVING_ROOM, NOW, cleanValues, setup } from './fakeUhoo.js';

const deviceOf = (gladys, info) => ({ external_id: monitorIds(gladys, info.serialNumber).device });

test('discovery publishes one device per monitor, keyed on its serial number', async () => {
  const { gladys, service } = setup();
  assert.equal(await service.publishDiscovered(), 2);
  const devices = gladys.fake.discoveredDevices;
  assert.deepEqual(
    devices.map((d) => d.name),
    ['Living room', 'Bedroom'],
  );
  assert.equal(devices[0].external_id, `ext:test-integration:uhoo:${LIVING_ROOM.serialNumber}`);
  assert.deepEqual(devices[0].params, [
    { name: 'serial_number', value: LIVING_ROOM.serialNumber },
    { name: 'room', value: 'Living' },
  ]);
  assert.equal(gladys.fake.connectionStatus.connected, true);
});

test('a monitor without a name is named after its serial number', () => {
  const gladys = createFakeGladys();
  assert.equal(buildDevice(gladys, { serialNumber: 'XYZ', deviceName: ' ' }).name, 'uHoo XYZ');
});

test('every feature carries the columns Gladys needs to create it', () => {
  // Gladys stores these columns NOT NULL: a missing one fails only when the
  // user clicks "Add" (HTTP 422 "t_device_feature.min cannot be null").
  const gladys = createFakeGladys();
  const device = buildDevice(gladys, LIVING_ROOM);
  assert.equal(device.features.length, SENSORS.length);
  for (const feature of device.features) {
    assert.ok(feature.name, `${feature.external_id}: name`);
    assert.ok(
      Number.isFinite(feature.min) && Number.isFinite(feature.max),
      `${feature.name}: range`,
    );
    assert.ok(feature.min <= feature.max, `${feature.name}: min <= max`);
    assert.equal(feature.read_only, true, `${feature.name}: read_only`);
    assert.equal(feature.has_feedback, false, `${feature.name}: has_feedback`);
  }
});

test('the monitors are polled at a frequency Gladys accepts', () => {
  const device = buildDevice(createFakeGladys(), LIVING_ROOM);
  assert.equal(device.should_poll, true);
  assert.ok(Object.values(DEVICE_POLL_FREQUENCIES).includes(device.poll_frequency));
});

test('the feature external ids are stable (Gladys keys the history on them)', () => {
  const gladys = createFakeGladys();
  const ids = buildDevice(gladys, LIVING_ROOM).features.map((f) => f.external_id.split(':').at(-1));
  assert.deepEqual(ids, [
    'temperature',
    'humidity',
    'co2',
    'pm25',
    'tvoc',
    'co',
    'air_pressure',
    'ozone',
    'no2',
    'virus_index',
    'mold_index',
    'influenza_index',
  ]);
});

test('serialFromExternalId reads back the serial, and only ours', () => {
  const gladys = createFakeGladys();
  const { device, feature } = monitorIds(gladys, 'ABC123');
  assert.equal(serialFromExternalId(gladys, device), 'ABC123');
  assert.equal(serialFromExternalId(gladys, feature('co2')), null);
  assert.equal(serialFromExternalId(gladys, 'ext:other:uhoo:ABC123'), null);
  assert.equal(serialFromExternalId(gladys, undefined), null);
});

test('buildStates skips the readings a model does not measure, and rounds the indexes', () => {
  const gladys = createFakeGladys();
  const states = buildStates(gladys, 'S1', cleanValues({ ozone: null, virusIndex: 2.6 }));
  const byKey = Object.fromEntries(
    states.map((s) => [s.device_feature_external_id.split(':').at(-1), s.state]),
  );
  assert.equal(byKey.ozone, undefined);
  assert.equal(byKey.virus_index, 3);
  assert.equal(byKey.co2, 620);
});

test('a poll publishes the readings of the monitor', async () => {
  const { gladys, service } = setup();
  assert.equal(await service.poll(deviceOf(gladys, LIVING_ROOM)), true);
  const ids = monitorIds(gladys, LIVING_ROOM.serialNumber);
  assert.equal(gladys.fake.lastState(ids.feature('co2')), 620);
  assert.equal(gladys.fake.lastState(ids.feature('temperature')), 21.4);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'clean air: no event');
});

test('the poll skips the reads until the refresh interval elapsed', async () => {
  const { gladys, service, account, clock } = setup({ config: { poll_frequency: 300 } });
  const device = deviceOf(gladys, LIVING_ROOM);
  assert.equal(await service.poll(device), true);
  clock.now += 60_000;
  assert.equal(await service.poll(device), false);
  clock.now += 240_000;
  assert.equal(await service.poll(device), true);
  assert.equal(account.calls.filter((c) => c.startsWith('getLatestData')).length, 2);
});

test('a device that is not a uHoo monitor is not polled', async () => {
  const { service } = setup();
  assert.equal(await service.poll({ external_id: 'ext:test-integration:other' }), false);
});

test('a pollutant crossing its threshold fires air_quality_alert, then air_quality_normal', async () => {
  const { gladys, service, account, clock } = setup({ config: { poll_frequency: 60 } });
  const device = deviceOf(gladys, LIVING_ROOM);
  const serial = LIVING_ROOM.serialNumber;
  await service.poll(device);

  account.values[serial] = cleanValues({ co2: 1450 });
  clock.now += 60_000;
  account.timestamp[serial] = clock.now;
  await service.poll(device);
  assert.equal(gladys.fake.sceneEvents.length, 1);
  assert.deepEqual(gladys.fake.sceneEvents[0], {
    key: TRIGGERS.ALERT,
    data: {
      device: device.external_id,
      device_name: 'Living room',
      pollutant: 'co2',
      value: 1450,
      threshold: 1000,
    },
  });

  clock.now += 60_000;
  account.timestamp[serial] = clock.now;
  await service.poll(device);
  assert.equal(gladys.fake.sceneEvents.length, 1, 'still above: no second alert');

  account.values[serial] = cleanValues({ co2: 700 });
  clock.now += 60_000;
  account.timestamp[serial] = clock.now;
  await service.poll(device);
  assert.equal(gladys.fake.sceneEvents.length, 2);
  assert.equal(gladys.fake.sceneEvents[1].key, TRIGGERS.NORMAL);
  assert.equal(gladys.fake.sceneEvents[1].data.pollutant, 'co2');
});

test('a monitor without a recent reading fires device_offline once, and publishes nothing', async () => {
  const { gladys, service, account, clock } = setup({ config: { poll_frequency: 60 } });
  const device = deviceOf(gladys, BEDROOM);
  account.timestamp[BEDROOM.serialNumber] = NOW - OFFLINE_AFTER_MS - 60_000;
  await service.poll(device);
  assert.equal(gladys.fake.states.length, 0, 'stale values are not published');
  assert.deepEqual(gladys.fake.sceneEvents, [
    {
      key: TRIGGERS.OFFLINE,
      data: {
        device: device.external_id,
        device_name: 'Bedroom',
        last_seen: new Date(NOW - OFFLINE_AFTER_MS - 60_000).toISOString(),
      },
    },
  ]);
  clock.now += 60_000;
  await service.poll(device);
  assert.equal(gladys.fake.sceneEvents.length, 1, 'still offline: no second event');
});

test('a monitor without any record is offline too', async () => {
  const { gladys, service, account } = setup();
  account.timestamp[BEDROOM.serialNumber] = null;
  await service.poll(deviceOf(gladys, BEDROOM));
  assert.equal(gladys.fake.sceneEvents[0].data.last_seen, null);
});

test('a refused API key is reported in the Configuration screen', async () => {
  const { gladys, service, account } = setup();
  account.fail = new UhooAuthError();
  await assert.rejects(service.poll(deviceOf(gladys, LIVING_ROOM)), UhooAuthError);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /API key/);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'a cloud failure is not a monitor offline');
});

test('an unreachable cloud is reported, then cleared at the next success', async () => {
  const { gladys, service, account, clock } = setup({ config: { poll_frequency: 60 } });
  const device = deviceOf(gladys, LIVING_ROOM);
  account.fail = new UhooApiError('down');
  await assert.rejects(service.poll(device), UhooApiError);
  assert.match(gladys.fake.connectionStatus.message.en, /cannot be reached/);
  account.fail = null;
  clock.now += 60_000;
  await service.poll(device);
  assert.equal(gladys.fake.connectionStatus.connected, true);
});

test('without an API key, discovery publishes nothing and asks for the key', async () => {
  const { gladys, service, account } = setup({ config: { api_key: '' } });
  await assert.rejects(service.publishDiscovered());
  assert.equal(gladys.fake.discoveredDevices.length, 0);
  assert.equal(account.calls.length, 0);
  assert.match(gladys.fake.connectionStatus.message.fr, /clé d’API/);
});

test('a new API key gets a new client', async () => {
  const { service, account } = setup();
  await service.testConnection();
  service.setConfig(normalizeConfig({ api_key: 'other-key' }));
  await service.testConnection();
  assert.deepEqual(account.apiKeys, ['secret-key', 'other-key']);
});

test('refresh reads every created monitor without firing any scene event', async () => {
  const { gladys, service, account } = setup();
  account.values[LIVING_ROOM.serialNumber] = cleanValues({ co2: 1500, pm25: 50 });
  assert.deepEqual(await service.refresh(), { refreshed: 2, alerts: 2 });
  assert.equal(gladys.fake.sceneEvents.length, 0);
  const ids = monitorIds(gladys, LIVING_ROOM.serialNumber);
  assert.equal(gladys.fake.lastState(ids.feature('co2')), 1500);
});

test('refresh refuses a device that is not a uHoo monitor', async () => {
  const { service } = setup();
  await assert.rejects(service.refresh('ext:test-integration:other'), /Not a uHoo monitor/);
});
