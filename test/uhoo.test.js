import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createUhooClient,
  summarizeData,
  UhooApiError,
  UhooAuthError,
  UhooMissingKeyError,
  UHOO_API_URL,
} from '../src/uhoo.js';

// A fetch that answers from a queue of `{ status, body }`, recording the
// requests: the tests never touch the network.
function fakeFetch(responses) {
  const requests = [];
  const fetch = async (url, init) => {
    requests.push({ url, headers: init.headers, body: Object.fromEntries(init.body) });
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return {
      status: next.status ?? 200,
      ok: (next.status ?? 200) < 400,
      json: async () => {
        if (next.body === undefined) throw new SyntaxError('not json');
        return next.body;
      },
    };
  };
  return { fetch, requests };
}

const TOKEN = { body: { access_token: 'tok-1', refresh_token: 'ref-1' } };

test('listDevices logs in with the API key, then sends the bearer token', async () => {
  const { fetch, requests } = fakeFetch([TOKEN, { body: [{ serialNumber: 'S1' }, { foo: 1 }] }]);
  const client = createUhooClient({ apiKey: 'my-key', fetch });
  assert.deepEqual(await client.listDevices(), [{ serialNumber: 'S1' }]);
  assert.equal(requests[0].url, `${UHOO_API_URL}/generatetoken`);
  assert.deepEqual(requests[0].body, { code: 'my-key' });
  assert.equal(requests[1].url, `${UHOO_API_URL}/getdeviceslist`);
  assert.equal(requests[1].headers.Authorization, 'Bearer tok-1');
});

test('an expired token is renewed once, then the call is retried', async () => {
  const { fetch, requests } = fakeFetch([
    TOKEN,
    { body: [] },
    { status: 401, body: {} },
    { body: { access_token: 'tok-2' } },
    { body: { data: [{ co2: 700, timestamp: 1_800_000_000 }], usersettings: { temp: 'c' } } },
  ]);
  const client = createUhooClient({ apiKey: 'my-key', fetch });
  await client.listDevices();
  const { values } = await client.getLatestData('S1');
  assert.equal(values.co2, 700);
  assert.equal(requests.at(-1).headers.Authorization, 'Bearer tok-2');
  assert.deepEqual(requests.at(-1).body, { serialNumber: 'S1', mode: 'minute', limit: '5' });
});

test('a refused API key is a UhooAuthError', async () => {
  const { fetch } = fakeFetch([{ status: 401, body: { error: 'invalid' } }]);
  const client = createUhooClient({ apiKey: 'bad', fetch });
  await assert.rejects(client.listDevices(), UhooAuthError);
});

test('no API key is a UhooMissingKeyError, without any request', async () => {
  const { fetch, requests } = fakeFetch([]);
  await assert.rejects(createUhooClient({ apiKey: '', fetch }).listDevices(), UhooMissingKeyError);
  assert.equal(requests.length, 0);
});

test('network failures, server errors and unreadable answers are UhooApiError', async () => {
  for (const response of [
    new TypeError('fetch failed'),
    { status: 500, body: {} },
    { status: 200 },
  ]) {
    const { fetch } = fakeFetch([response]);
    await assert.rejects(createUhooClient({ apiKey: 'k', fetch }).login(), UhooApiError);
  }
});

test('the error messages never contain the API key', async () => {
  const { fetch } = fakeFetch([{ status: 403, body: {} }]);
  await assert.rejects(createUhooClient({ apiKey: 'super-secret', fetch }).login(), (err) => {
    assert.ok(!err.message.includes('super-secret'));
    return true;
  });
});

test('summarizeData averages the records and rounds to one decimal', () => {
  const { values, timestamp } = summarizeData({
    data: [
      { co2: 600, pm25: 4, timestamp: 1_800_000_000 },
      { co2: 601, pm25: null, timestamp: 1_800_000_060 },
    ],
    usersettings: { temp: 'c' },
  });
  assert.equal(values.co2, 600.5);
  assert.equal(values.pm25, 4, 'a null record is ignored');
  assert.equal(values.ozone, null, 'a field without data is null');
  assert.equal(timestamp, 1_800_000_060_000, 'the last record, in milliseconds');
});

test('summarizeData converts a Fahrenheit temperature to Celsius', () => {
  const { values } = summarizeData({ data: [{ temperature: 71.6 }], usersettings: { temp: 'f' } });
  assert.equal(values.temperature, 22);
});

test('summarizeData without records has no timestamp', () => {
  const { values, timestamp } = summarizeData({ data: [], usersettings: {} });
  assert.equal(timestamp, null);
  assert.equal(values.co2, null);
});
