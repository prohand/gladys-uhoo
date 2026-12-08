import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { buildDevice, monitorIds } from '../src/devices/airMonitor.js';
import { AIR_QUALITY_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { BEDROOM, LIVING_ROOM, NOW, cleanValues, setup } from './fakeUhoo.js';

const widget = WIDGETS[AIR_QUALITY_WIDGET];

// What the SDK passes to onWidgetGet, plus the clock of the test.
const getContent = (service, settings = {}) =>
  widget.get(service, { settings, language: 'en', units: 'metric', now: NOW });

const statusOf = (content) => content.components.find((c) => c.type === 'status');

test('the content is rendered exactly as sent, before and after a reading', async () => {
  const { gladys, service } = setup();
  assert.deepEqual(validateWidgetContent(await getContent(service)), []);
  await service.poll({ external_id: monitorIds(gladys, LIVING_ROOM.serialNumber).device });
  assert.deepEqual(validateWidgetContent(await getContent(service)), []);
});

test('the live tiles reference features the monitor publishes', async () => {
  const { gladys, service } = setup();
  const featureIds = new Set(buildDevice(gladys, LIVING_ROOM).features.map((f) => f.external_id));
  const tiles = (await getContent(service)).components.filter((c) => c.device_feature);
  assert.equal(tiles.length, 6);
  for (const tile of tiles) {
    assert.ok(featureIds.has(tile.device_feature), `unknown feature ${tile.device_feature}`);
  }
});

test('the widget shows the monitor chosen in its settings', async () => {
  const { gladys, service } = setup();
  const bedroom = monitorIds(gladys, BEDROOM.serialNumber);
  const content = await getContent(service, { device: bedroom.device });
  assert.ok(content.components.some((c) => c.device_feature === bedroom.feature('co2')));
  assert.equal(statusOf(content).items[1].label, 'Bedroom');
});

test('the pollutants above their threshold are shown in red', async () => {
  const { gladys, service, account } = setup();
  account.values[LIVING_ROOM.serialNumber] = cleanValues({ co2: 1600, pm25: 60 });
  await service.poll({ external_id: monitorIds(gladys, LIVING_ROOM.serialNumber).device });
  const content = await getContent(service);
  assert.deepEqual(validateWidgetContent(content), []);
  const [quality, connection, last] = statusOf(content).items;
  assert.equal(quality.color, 'danger');
  assert.equal(quality.value.en, 'CO2, PM2.5');
  assert.equal(quality.value.fr, 'CO2, PM2,5');
  assert.equal(connection.value.en, 'Online');
  assert.equal(last.value.en, '1 min ago');
});

test('an offline monitor is shown as such', async () => {
  const { gladys, service, account } = setup();
  account.timestamp[LIVING_ROOM.serialNumber] = NOW - 3 * 3600_000;
  await service.poll({ external_id: monitorIds(gladys, LIVING_ROOM.serialNumber).device });
  const [quality, connection, last] = statusOf(await getContent(service)).items;
  assert.equal(quality.color, 'neutral');
  assert.equal(connection.value.en, 'Offline');
  assert.equal(last.value.fr, 'il y a 3 h');
});

test('without any monitor, the widget explains how to add one', async () => {
  const { service } = setup({ created: false, devices: [] });
  const content = await getContent(service);
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components.length, 1);
  assert.match(content.components[0].text.en, /Discovery/);
});

test('the refresh button reads the monitor and answers a short toast', async () => {
  const { gladys, service, account } = setup();
  const button = (await getContent(service)).components.find((c) => c.type === 'button');
  const message = await widget.action(service, {
    actionKey: button.action.key,
    params: button.action.params,
    settings: {},
  });
  assert.ok(message.en.length <= 200);
  for (const lang of ['fr', 'de', 'es']) assert.ok(message[lang]);
  assert.deepEqual(account.calls, [`getLatestData:${LIVING_ROOM.serialNumber}`]);
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('an unknown widget action fails, so the user sees the error', async () => {
  const { service } = setup();
  await assert.rejects(
    widget.action(service, { actionKey: 'unknown', params: {}, settings: {} }),
    /Unknown widget action/,
  );
});

test('refreshWidgets nudges every widget', () => {
  const { gladys } = setup();
  refreshWidgets(gladys);
  assert.deepEqual(gladys.fake.widgetRefreshes, Object.keys(WIDGETS));
});
