// -----------------------------------------------------------------------------
// uHoo cloud API client.
//
// The same API as `uhooapi`, the official client uHoo publishes and Home
// Assistant uses: three form-encoded POST endpoints under
// https://api.uhooinc.com/integration.
//   - generatetoken  { code: <API key> }          -> { access_token, refresh_token }
//   - getdeviceslist (Bearer)                     -> [{ serialNumber, deviceName, ... }]
//   - getdata        { serialNumber, mode, limit } -> { data: [...], usersettings: {...} }
//
// The access token expires: a 401/403 on a data call means "log in again",
// once, then the call is retried. The API key itself is never logged.
// -----------------------------------------------------------------------------

export const UHOO_API_URL = 'https://api.uhooinc.com/integration';

// Like the official client: the last five one-minute records, averaged. It
// smooths a single noisy reading without lagging behind the room.
const DATA_MODE = 'minute';
const DATA_LIMIT = 5;

const REQUEST_TIMEOUT_MS = 15_000;

// Readings the API returns, by their API field name (camelCase).
export const API_FIELDS = [
  'temperature',
  'humidity',
  'pm25',
  'tvoc',
  'co2',
  'co',
  'airPressure',
  'ozone',
  'no2',
  'virusIndex',
  'moldIndex',
  'influenzaIndex',
];

/** The uHoo cloud refused the API key (401/403 even after a fresh login). */
export class UhooAuthError extends Error {
  constructor(message = 'uHoo refused the API key') {
    super(message);
    this.name = 'UhooAuthError';
  }
}

/** No API key in the configuration yet. */
export class UhooMissingKeyError extends UhooAuthError {
  constructor() {
    super('No uHoo API key configured');
    this.name = 'UhooMissingKeyError';
  }
}

/** Any other failure of the uHoo cloud (network, 5xx, unexpected answer). */
export class UhooApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'UhooApiError';
    this.status = status;
  }
}

/**
 * Average the records of a `getdata` answer, field by field, over the records
 * carrying a number (a field missing from a model stays `null`).
 * The temperature is always returned in Celsius: the API sends it in the unit
 * the user chose in the uHoo app (`usersettings.temp`: 'c' or 'f').
 *
 * @returns {{ values: Record<string, number|null>, timestamp: number|null }}
 *   `timestamp` is the last record's, in milliseconds (null without records).
 */
export function summarizeData(payload) {
  const records = Array.isArray(payload?.data) ? payload.data : [];
  const values = {};
  for (const field of API_FIELDS) {
    const numbers = records.map((record) => record?.[field]).filter(Number.isFinite);
    values[field] =
      numbers.length > 0 ? numbers.reduce((sum, value) => sum + value, 0) / numbers.length : null;
  }
  if (values.temperature !== null && payload?.usersettings?.temp === 'f') {
    values.temperature = ((values.temperature - 32) * 5) / 9;
  }
  for (const field of API_FIELDS) {
    if (values[field] !== null) {
      values[field] = Math.round(values[field] * 10) / 10;
    }
  }
  const last = records.at(-1)?.timestamp;
  let timestamp = null;
  if (Number.isFinite(last)) {
    // Seconds since the epoch; tolerate milliseconds too.
    timestamp = last > 1e12 ? last : last * 1000;
  }
  return { values, timestamp };
}

/**
 * Create a client for ONE uHoo account.
 * @param {{ apiKey: string, fetch?: typeof fetch, baseUrl?: string }} options
 *   `fetch` is injectable so the tests never touch the network.
 */
export function createUhooClient({
  apiKey,
  fetch: fetchFn = globalThis.fetch,
  baseUrl = UHOO_API_URL,
}) {
  let accessToken = null;

  async function post(endpoint, form) {
    const headers = { Accept: 'application/json' };
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }
    let response;
    try {
      response = await fetchFn(`${baseUrl}/${endpoint}`, {
        method: 'POST',
        headers,
        body: new URLSearchParams(form ?? {}),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new UhooApiError(`uHoo cloud unreachable (${endpoint}): ${err.message}`);
    }
    if (response.status === 401 || response.status === 403) {
      throw new UhooAuthError(`uHoo refused the request (${endpoint}, HTTP ${response.status})`);
    }
    if (!response.ok) {
      throw new UhooApiError(
        `uHoo answered HTTP ${response.status} (${endpoint})`,
        response.status,
      );
    }
    try {
      return await response.json();
    } catch {
      throw new UhooApiError(`uHoo sent an unreadable answer (${endpoint})`, response.status);
    }
  }

  async function login() {
    if (!apiKey) {
      throw new UhooMissingKeyError();
    }
    accessToken = null;
    const token = await post('generatetoken', { code: apiKey });
    if (!token?.access_token) {
      throw new UhooAuthError('uHoo did not return an access token');
    }
    accessToken = token.access_token;
  }

  // A call with the current token; on a 401/403, one fresh login then retry.
  async function authorized(endpoint, form) {
    if (!accessToken) {
      await login();
      return post(endpoint, form);
    }
    try {
      return await post(endpoint, form);
    } catch (err) {
      if (!(err instanceof UhooAuthError)) {
        throw err;
      }
      await login();
      return post(endpoint, form);
    }
  }

  return {
    login,

    /** The monitors of the account: `[{ serialNumber, deviceName, roomName, ... }]`. */
    async listDevices() {
      const list = await authorized('getdeviceslist');
      if (!Array.isArray(list)) {
        throw new UhooApiError('uHoo sent an unexpected device list');
      }
      return list.filter(
        (device) => typeof device?.serialNumber === 'string' && device.serialNumber,
      );
    },

    /** The latest readings of one monitor, see summarizeData. */
    async getLatestData(serialNumber) {
      const payload = await authorized('getdata', {
        serialNumber,
        mode: DATA_MODE,
        limit: String(DATA_LIMIT),
      });
      return summarizeData(payload);
    },
  };
}
