import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, DEFAULT_CONFIG } from '../src/config.js';

test('normalizeConfig returns the defaults when called with no argument', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig keeps user values over the defaults', () => {
  const config = normalizeConfig({ api_key: 'abc', co2_threshold: 1200, poll_frequency: 600 });
  assert.equal(config.api_key, 'abc');
  assert.equal(config.co2_threshold, 1200);
  assert.equal(config.poll_frequency, 600);
});

test('normalizeConfig coerces numeric strings coming from a form', () => {
  const config = normalizeConfig({ pm25_threshold: '25', poll_frequency: '120' });
  assert.equal(config.pm25_threshold, 25);
  assert.equal(config.poll_frequency, 120);
});

test('normalizeConfig falls back to the default for an empty or invalid number', () => {
  const config = normalizeConfig({ tvoc_threshold: '', co_threshold: 'abc', co2_threshold: null });
  assert.equal(config.tvoc_threshold, DEFAULT_CONFIG.tvoc_threshold);
  assert.equal(config.co_threshold, DEFAULT_CONFIG.co_threshold);
  assert.equal(config.co2_threshold, DEFAULT_CONFIG.co2_threshold);
});

test('normalizeConfig keeps the refresh interval between one minute and one hour', () => {
  assert.equal(normalizeConfig({ poll_frequency: 5 }).poll_frequency, 60);
  assert.equal(normalizeConfig({ poll_frequency: 99999 }).poll_frequency, 3600);
});

test('normalizeConfig trims the API key and ignores a non-string one', () => {
  assert.equal(normalizeConfig({ api_key: '  key  ' }).api_key, 'key');
  assert.equal(normalizeConfig({ api_key: 42 }).api_key, '');
});
