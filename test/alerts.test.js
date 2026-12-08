import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAlerts, pollutantsAbove, POLLUTANTS, POLLUTANT_LABELS } from '../src/alerts.js';
import { normalizeConfig } from '../src/config.js';

const config = normalizeConfig();

test('a pollutant above its threshold raises an alert, once', () => {
  const first = evaluateAlerts(new Set(), { co2: 1250 }, config);
  assert.deepEqual(first.raised, [{ pollutant: 'co2', value: 1250, threshold: 1000 }]);
  assert.deepEqual([...first.active], ['co2']);
  const second = evaluateAlerts(first.active, { co2: 1300 }, config);
  assert.deepEqual(second.raised, [], 'still above: no new alert');
});

test('the alert clears only below 90 % of the threshold', () => {
  const active = new Set(['co2']);
  assert.deepEqual(evaluateAlerts(active, { co2: 950 }, config).cleared, []);
  const cleared = evaluateAlerts(active, { co2: 850 }, config);
  assert.deepEqual(cleared.cleared, [{ pollutant: 'co2', value: 850, threshold: 1000 }]);
  assert.equal(cleared.active.size, 0);
});

test('a missing reading leaves the alert state as it is', () => {
  const active = new Set(['pm25']);
  const result = evaluateAlerts(active, { pm25: null, co: undefined }, config);
  assert.deepEqual([...result.active], ['pm25']);
  assert.deepEqual(result.raised, []);
  assert.deepEqual(result.cleared, []);
});

test('the thresholds come from the configuration', () => {
  const strict = normalizeConfig({ pm25_threshold: 10 });
  assert.deepEqual(pollutantsAbove({ pm25: 12 }, strict), ['pm25']);
  assert.deepEqual(pollutantsAbove({ pm25: 12 }, config), []);
});

test('every pollutant has a label in the four languages', () => {
  for (const { key } of POLLUTANTS) {
    for (const lang of ['en', 'fr', 'de', 'es']) {
      assert.ok(POLLUTANT_LABELS[key]?.[lang], `${key}.${lang}`);
    }
  }
});
