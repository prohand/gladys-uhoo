// -----------------------------------------------------------------------------
// uHoo account: the monitors, their latest readings and their alerts.
//
// One service per integration process (index.js creates it). It owns:
//   - the uHoo cloud client (recreated when the API key changes);
//   - discovery: one Gladys device per monitor of the account;
//   - polling: Gladys polls each created monitor once a minute, the service
//     reads it at the interval the user chose, publishes the readings, and
//     fires the scene triggers on the transitions (alert raised, back to
//     normal, monitor offline);
//   - an on-demand refresh, for the scene action and the dashboard widget.
//     It publishes the readings but never fires a scene event: a scene bound
//     to that event would loop through the integration. The next poll fires
//     the transitions it saw.
// -----------------------------------------------------------------------------

import { createLogger, DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { createUhooClient, UhooAuthError, UhooMissingKeyError } from '../uhoo.js';
import { evaluateAlerts, pollutantsAbove } from '../alerts.js';
import {
  buildDevice,
  buildStates,
  monitorIds,
  monitorName,
  serialFromExternalId,
} from './airMonitor.js';

const logger = createLogger({ name: 'uhoo' });

// Scene trigger keys, as declared in the manifest `scene_triggers` field.
// Keys are forever: scenes store them, a published key is never renamed.
export const TRIGGERS = {
  ALERT: 'air_quality_alert',
  NORMAL: 'air_quality_normal',
  OFFLINE: 'device_offline',
};
export const SCENE_TRIGGER_KEYS = Object.values(TRIGGERS);

// A monitor uploads a record every minute: without a record for that long,
// it is offline (unplugged, Wi-Fi lost).
export const OFFLINE_AFTER_MS = 15 * 60 * 1000;

// Gladys' poll ticks drift by a few milliseconds: a read due within the next
// half-minute runs now, so a 300 s interval does not slip to 360 s.
const POLL_TOLERANCE_MS = DEVICE_POLL_FREQUENCIES.EVERY_MINUTES / 2;

// Re-send an unchanged reading every 30 minutes, so a stable value stays
// recently dated in Gladys (publishChangedStates skips the others).
const STATE_HEARTBEAT_MS = 30 * 60 * 1000;

const STATUS_MESSAGES = {
  noKey: {
    en: 'Enter your uHoo API key in the configuration.',
    fr: 'Saisissez votre clé d’API uHoo dans la configuration.',
    de: 'Geben Sie Ihren uHoo-API-Schlüssel in der Konfiguration ein.',
    es: 'Introduzca su clave de API de uHoo en la configuración.',
  },
  auth: {
    en: 'uHoo refused the API key: check it in the configuration.',
    fr: 'uHoo a refusé la clé d’API : vérifiez-la dans la configuration.',
    de: 'uHoo hat den API-Schlüssel abgelehnt: Prüfen Sie ihn in der Konfiguration.',
    es: 'uHoo rechazó la clave de API: compruébela en la configuración.',
  },
  unreachable: {
    en: 'The uHoo cloud cannot be reached, new attempt at the next refresh.',
    fr: 'Le cloud uHoo est injoignable, nouvel essai au prochain rafraîchissement.',
    de: 'Die uHoo-Cloud ist nicht erreichbar, neuer Versuch bei der nächsten Aktualisierung.',
    es: 'No se puede acceder a la nube de uHoo, nuevo intento en la próxima actualización.',
  },
};

/**
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {{ createClient?: Function, now?: () => number }} [options]
 *   `createClient` is injectable so the tests never touch the network.
 */
export function createUhooService(
  gladys,
  { createClient = createUhooClient, now = Date.now } = {},
) {
  let config = null;
  let client = null;
  let connected = null; // last status sent to Gladys (null: none yet)
  let statusMessage = null;
  const monitors = new Map(); // serial -> entry of getdeviceslist
  const readings = new Map(); // serial -> { values, timestamp, online }
  const alerts = new Map(); // serial -> Set of pollutants in alert
  const online = new Map(); // serial -> last online state seen by a poll
  const lastReads = new Map(); // device external_id -> ms of the last poll read

  function getClient() {
    if (!config?.api_key) {
      throw new UhooMissingKeyError();
    }
    client ??= createClient({ apiKey: config.api_key });
    return client;
  }

  async function setStatus(ok, message) {
    // Each failed poll would repeat the same status: send changes only.
    if (connected === ok && (ok || statusMessage === message)) {
      return;
    }
    connected = ok;
    statusMessage = ok ? null : message;
    await gladys.setConnectionStatus(ok, ok ? undefined : message).catch((err) => {
      logger.warn(`setConnectionStatus failed: ${err.message}`);
    });
  }

  // Report a failed cloud call in the Configuration screen, then rethrow it.
  async function fail(err) {
    if (err instanceof UhooMissingKeyError) {
      await setStatus(false, STATUS_MESSAGES.noKey);
    } else if (err instanceof UhooAuthError) {
      await setStatus(false, STATUS_MESSAGES.auth);
    } else {
      await setStatus(false, STATUS_MESSAGES.unreachable);
    }
    throw err;
  }

  // Name of a monitor for the scene variables: the one the user gave the
  // device in Gladys, else the uHoo one.
  function deviceName(serial) {
    const externalId = monitorIds(gladys, serial).device;
    const created = (gladys.devices ?? []).find((device) => device.external_id === externalId);
    if (created?.name) {
      return created.name;
    }
    return monitorName(monitors.get(serial) ?? { serialNumber: serial });
  }

  // Read one monitor and publish its values. No scene event here.
  async function readMonitor(serial) {
    let data;
    try {
      data = await getClient().getLatestData(serial);
    } catch (err) {
      return fail(err);
    }
    await setStatus(true);
    const isOnline = data.timestamp !== null && now() - data.timestamp <= OFFLINE_AFTER_MS;
    const reading = { ...data, online: isOnline };
    readings.set(serial, reading);
    if (isOnline) {
      const states = buildStates(gladys, serial, data.values);
      if (states.length > 0) {
        await gladys.publishChangedStates(states, { heartbeat: STATE_HEARTBEAT_MS });
      }
    }
    return reading;
  }

  // Read one monitor, then fire the scene triggers on what changed since the
  // previous poll.
  async function pollMonitor(serial) {
    const reading = await readMonitor(serial);
    const device = monitorIds(gladys, serial).device;
    const name = deviceName(serial);

    // Unknown at startup counts as online: a monitor found offline at the
    // first poll is reported.
    const wasOnline = online.get(serial) ?? true;
    online.set(serial, reading.online);
    if (!reading.online) {
      if (wasOnline) {
        logger.info(`Monitor ${serial} is offline`);
        await gladys.publishSceneEvent(TRIGGERS.OFFLINE, {
          device,
          device_name: name,
          last_seen: reading.timestamp === null ? null : new Date(reading.timestamp).toISOString(),
        });
      }
      return reading;
    }

    const result = evaluateAlerts(alerts.get(serial) ?? new Set(), reading.values, config);
    alerts.set(serial, result.active);
    for (const [key, events] of [
      [TRIGGERS.ALERT, result.raised],
      [TRIGGERS.NORMAL, result.cleared],
    ]) {
      for (const event of events) {
        logger.info(`Monitor ${serial}: ${key} (${event.pollutant} ${event.value})`);
        await gladys.publishSceneEvent(key, { device, device_name: name, ...event });
      }
    }
    return reading;
  }

  // Serials of the monitors the user created in Gladys.
  function createdSerials() {
    return (gladys.devices ?? [])
      .map((device) => serialFromExternalId(gladys, device.external_id))
      .filter(Boolean);
  }

  return {
    gladys,

    setConfig(newConfig) {
      if (config?.api_key !== newConfig.api_key) {
        client = null;
        connected = null;
      }
      config = newConfig;
    },

    /** Check the API key: log in and count the monitors (manifest action). */
    async testConnection() {
      try {
        const list = await getClient().listDevices();
        await setStatus(true);
        return list.length;
      } catch (err) {
        return fail(err);
      }
    },

    /**
     * List the monitors of the account and publish them in the Discovery
     * screen. Resolves the number of monitors; on a failure nothing is
     * published (an empty list would hide the monitors already discovered).
     */
    async publishDiscovered() {
      let list;
      try {
        list = await getClient().listDevices();
      } catch (err) {
        return fail(err);
      }
      await setStatus(true);
      for (const info of list) {
        monitors.set(info.serialNumber, info);
      }
      await gladys.publishDiscoveredDevices(list.map((info) => buildDevice(gladys, info)));
      return list.length;
    },

    /**
     * The `onPoll` handler: read the polled monitor at the interval the user
     * chose (`poll_frequency`, seconds), skipping the polls in between.
     * Resolves `true` when the monitor was read, `false` when skipped.
     */
    async poll(device) {
      const serial = serialFromExternalId(gladys, device.external_id);
      if (!serial) {
        return false;
      }
      const lastRead = lastReads.get(device.external_id);
      const current = now();
      if (
        lastRead !== undefined &&
        current - lastRead < config.poll_frequency * 1000 - POLL_TOLERANCE_MS
      ) {
        return false;
      }
      await pollMonitor(serial);
      lastReads.set(device.external_id, current);
      return true;
    },

    /**
     * Read now one monitor (device external id) or, without one, every
     * created monitor. Publishes the readings, fires no scene event.
     * Resolves `{ refreshed, alerts }`: monitors read, pollutants above
     * their threshold among them.
     */
    async refresh(externalId) {
      let serials;
      if (externalId) {
        const serial = serialFromExternalId(gladys, externalId);
        if (!serial) {
          throw new Error(`Not a uHoo monitor: ${externalId}`);
        }
        serials = [serial];
      } else {
        serials = createdSerials();
      }
      let alertCount = 0;
      for (const serial of serials) {
        const reading = await readMonitor(serial);
        if (reading.online) {
          alertCount += pollutantsAbove(reading.values, config).length;
        }
      }
      return { refreshed: serials.length, alerts: alertCount };
    },

    /**
     * What the integration knows of one monitor, for the widget and the
     * scene action: `{ serial, name, reading, above }`, `reading` null
     * before the first read. Without an external id: the first created
     * monitor (null when there is none).
     */
    snapshot(externalId) {
      const serial = externalId
        ? serialFromExternalId(gladys, externalId)
        : (createdSerials()[0] ?? [...monitors.keys()][0]);
      if (!serial) {
        return null;
      }
      const reading = readings.get(serial) ?? null;
      return {
        serial,
        externalId: monitorIds(gladys, serial).device,
        name: deviceName(serial),
        reading,
        above: reading?.online ? pollutantsAbove(reading.values, config) : [],
      };
    },
  };
}
