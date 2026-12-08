import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { monitorIds } from '../src/devices/airMonitor.js';
import { OFFLINE_AFTER_MS, SCENE_TRIGGER_KEYS } from '../src/devices/index.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { BEDROOM, LIVING_ROOM, NOW, cleanValues, setup } from './fakeUhoo.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);

const declarationOf = (list, key) => manifest[list].find((entry) => entry.key === key);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);
const externalIdOf = (gladys, info) => monitorIds(gladys, info.serialNumber).device;

function assertDeclaredOutputs(key, outputs) {
  const declared = keysOf(declarationOf('scene_actions', key).outputs);
  for (const [output, value] of Object.entries(outputs)) {
    assert.ok(declared.includes(output), `${key}: output "${output}" is not declared`);
    assert.ok(
      value === null || typeof value !== 'object',
      `${key}: output "${output}" is a scalar`,
    );
  }
}

test('every event the triggers fire only carries keys their declaration knows', async () => {
  const { gladys, service, account, clock } = setup({ config: { poll_frequency: 60 } });
  // Fire all three triggers: an alert, its clear, and a monitor offline.
  const living = { external_id: externalIdOf(gladys, LIVING_ROOM) };
  account.values[LIVING_ROOM.serialNumber] = cleanValues({ pm25: 80 });
  await service.poll(living);
  account.values[LIVING_ROOM.serialNumber] = cleanValues();
  clock.now += 60_000;
  account.timestamp[LIVING_ROOM.serialNumber] = clock.now;
  await service.poll(living);
  account.timestamp[BEDROOM.serialNumber] = NOW - OFFLINE_AFTER_MS - 1;
  await service.poll({ external_id: externalIdOf(gladys, BEDROOM) });

  const fired = gladys.fake.sceneEvents.map((event) => event.key);
  assert.deepEqual([...new Set(fired)].sort(), [...SCENE_TRIGGER_KEYS].sort());
  for (const { key, data } of gladys.fake.sceneEvents) {
    const trigger = declarationOf('scene_triggers', key);
    // The core keeps the `fields` keys (filters) and the `variables` keys:
    // any other key would be silently dropped.
    const declared = [...keysOf(trigger.fields), ...keysOf(trigger.variables)];
    for (const [dataKey, value] of Object.entries(data)) {
      assert.ok(declared.includes(dataKey), `${key}: data.${dataKey} is not declared`);
      assert.ok(
        value === null || typeof value !== 'object',
        `${key}: data.${dataKey} is a primitive`,
      );
    }
    const pollutantField = trigger.fields.find((field) => field.key === 'pollutant');
    if (pollutantField) {
      assert.ok(pollutantField.options.some((option) => option.value === data.pollutant));
    }
  }
});

test('refresh reads one monitor and returns the declared outputs', async () => {
  const { gladys, service, account } = setup();
  account.values[LIVING_ROOM.serialNumber] = cleanValues({ co2: 1800 });
  const outputs = await SCENE_ACTIONS.refresh(service, {
    fields: { device: externalIdOf(gladys, LIVING_ROOM) },
  });
  assert.deepEqual(outputs, { refreshed: 1, alerts: 1 });
  assertDeclaredOutputs('refresh', outputs);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'an action never fires a scene event');
});

test('refresh without a monitor reads every created monitor', async () => {
  const { service } = setup();
  assert.deepEqual(await SCENE_ACTIONS.refresh(service, { fields: {} }), {
    refreshed: 2,
    alerts: 0,
  });
});

test('get_air_quality reads a monitor not read yet and returns its values', async () => {
  const { gladys, service, account } = setup();
  account.values[LIVING_ROOM.serialNumber] = cleanValues({ tvoc: 650, virusIndex: 6.6 });
  const outputs = await SCENE_ACTIONS.get_air_quality(service, {
    fields: { device: externalIdOf(gladys, LIVING_ROOM) },
  });
  assertDeclaredOutputs('get_air_quality', outputs);
  assert.equal(outputs.online, true);
  assert.equal(outputs.co2, 620);
  assert.equal(outputs.tvoc, 650);
  assert.equal(outputs.virus_index, 7);
  assert.equal(outputs.alerts, 1);
  assert.equal(outputs.pollutants, 'tvoc');
});

test('get_air_quality uses the latest poll without a new request', async () => {
  const { gladys, service, account } = setup();
  const device = externalIdOf(gladys, LIVING_ROOM);
  await service.poll({ external_id: device });
  const calls = account.calls.length;
  await SCENE_ACTIONS.get_air_quality(service, { fields: { device } });
  assert.equal(account.calls.length, calls);
});

test('get_air_quality of an offline monitor only says it is offline', async () => {
  const { gladys, service, account } = setup();
  account.timestamp[BEDROOM.serialNumber] = null;
  const outputs = await SCENE_ACTIONS.get_air_quality(service, {
    fields: { device: externalIdOf(gladys, BEDROOM) },
  });
  assert.deepEqual(outputs, { online: false, alerts: 0, pollutants: '' });
});

test('get_air_quality fails on a device that is not a uHoo monitor', async () => {
  const { service } = setup();
  await assert.rejects(
    SCENE_ACTIONS.get_air_quality(service, { fields: { device: 'ext:test-integration:x' } }),
    /Not a uHoo monitor/,
  );
});
