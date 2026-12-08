// -----------------------------------------------------------------------------
// Dashboard widgets (SDK v0.14+, Gladys 5.1+).
//
// `air_quality`: the essentials of one uHoo monitor on the dashboard — live
// tiles of its main readings, a status list (pollutants above the alert
// thresholds, online or not, age of the last reading) and a "Refresh" button.
//
// Each entry of WIDGETS is keyed by the widget `key` of the manifest and
// exposes `get` (registered with `gladys.onWidgetGet`) and `action`
// (registered with `gladys.onWidgetAction`). The contents are checked in the
// tests with the SDK's `validateWidgetContent`.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { POLLUTANT_LABELS } from './alerts.js';
import { monitorIds } from './devices/airMonitor.js';

const logger = createLogger({ name: 'widgets' });

export const AIR_QUALITY_WIDGET = 'air_quality';

// Keys of the `button` actions the content declares.
const ACTIONS = { REFRESH: 'refresh' };

const LANGUAGES = ['en', 'fr', 'de', 'es'];

// The live tiles, in display order (feature keys of src/devices/airMonitor.js).
const TILES = [
  { key: 'co2', icon: 'wind', label: { en: 'CO2', fr: 'CO2', de: 'CO2', es: 'CO2' } },
  { key: 'pm25', icon: 'cloud', label: { en: 'PM2.5', fr: 'PM2,5', de: 'PM2,5', es: 'PM2,5' } },
  { key: 'tvoc', icon: 'droplet', label: { en: 'TVOC', fr: 'COVT', de: 'TVOC', es: 'COVT' } },
  {
    key: 'temperature',
    icon: 'thermometer',
    label: { en: 'Temperature', fr: 'Température', de: 'Temperatur', es: 'Temperatura' },
  },
  {
    key: 'humidity',
    icon: 'droplet',
    label: { en: 'Humidity', fr: 'Humidité', de: 'Luftfeuchtigkeit', es: 'Humedad' },
  },
  {
    key: 'virus_index',
    icon: 'shield',
    label: { en: 'Virus index', fr: 'Indice virus', de: 'Virenindex', es: 'Índice de virus' },
  },
];

const TEXTS = {
  empty: {
    en: 'No uHoo monitor yet: add your monitors from the Discovery tab of the integration.',
    fr: 'Aucun capteur uHoo pour l’instant : ajoutez vos capteurs depuis l’onglet Découverte de l’intégration.',
    de: 'Noch kein uHoo-Messgerät: Fügen Sie Ihre Geräte über den Reiter Erkennung der Integration hinzu.',
    es: 'Aún no hay ningún monitor uHoo: añada sus monitores desde la pestaña Descubrimiento de la integración.',
  },
  airQuality: {
    en: 'Air quality',
    fr: 'Qualité de l’air',
    de: 'Luftqualität',
    es: 'Calidad del aire',
  },
  good: {
    en: 'Below the thresholds',
    fr: 'Sous les seuils',
    de: 'Unter den Schwellenwerten',
    es: 'Bajo los umbrales',
  },
  unknown: { en: 'Unknown', fr: 'Inconnue', de: 'Unbekannt', es: 'Desconocida' },
  online: { en: 'Online', fr: 'En ligne', de: 'Online', es: 'En línea' },
  offline: { en: 'Offline', fr: 'Hors ligne', de: 'Offline', es: 'Sin conexión' },
  lastReading: {
    en: 'Last reading',
    fr: 'Dernière mesure',
    de: 'Letzte Messung',
    es: 'Última medición',
  },
  never: { en: 'None yet', fr: 'Aucune', de: 'Noch keine', es: 'Ninguna' },
  refresh: { en: 'Refresh', fr: 'Rafraîchir', de: 'Aktualisieren', es: 'Actualizar' },
  refreshed: {
    en: 'Readings refreshed.',
    fr: 'Mesures rafraîchies.',
    de: 'Messwerte aktualisiert.',
    es: 'Mediciones actualizadas.',
  },
};

// "3 min ago", in every language.
function ago(timestamp, now) {
  const minutes = Math.max(0, Math.round((now - timestamp) / 60_000));
  if (minutes < 120) {
    return {
      en: `${minutes} min ago`,
      fr: `il y a ${minutes} min`,
      de: `vor ${minutes} Min.`,
      es: `hace ${minutes} min`,
    };
  }
  const hours = Math.round(minutes / 60);
  return {
    en: `${hours} h ago`,
    fr: `il y a ${hours} h`,
    de: `vor ${hours} Std.`,
    es: `hace ${hours} h`,
  };
}

// "CO2, PM2.5" in every language.
function pollutantList(keys) {
  return Object.fromEntries(
    LANGUAGES.map((lang) => [lang, keys.map((key) => POLLUTANT_LABELS[key][lang]).join(', ')]),
  );
}

function statusItems(snapshot, now) {
  const { reading, above } = snapshot;
  let quality;
  if (!reading || !reading.online) {
    quality = { value: TEXTS.unknown, color: WIDGET_COLORS.NEUTRAL };
  } else if (above.length > 0) {
    quality = { value: pollutantList(above), color: WIDGET_COLORS.DANGER };
  } else {
    quality = { value: TEXTS.good, color: WIDGET_COLORS.SUCCESS };
  }
  let connection = { value: TEXTS.unknown, color: WIDGET_COLORS.NEUTRAL };
  if (reading) {
    connection = reading.online
      ? { value: TEXTS.online, color: WIDGET_COLORS.SUCCESS }
      : { value: TEXTS.offline, color: WIDGET_COLORS.WARNING };
  }
  return [
    { label: TEXTS.airQuality, icon: 'activity', ...quality },
    // The monitor's name labels its connection row (status labels: 40 max).
    { label: snapshot.name.slice(0, 40), icon: 'wifi', ...connection },
    {
      label: TEXTS.lastReading,
      icon: 'clock',
      value: reading?.timestamp ? ago(reading.timestamp, now) : TEXTS.never,
      color: WIDGET_COLORS.NEUTRAL,
    },
  ];
}

export const WIDGETS = {
  [AIR_QUALITY_WIDGET]: {
    // `settings.device`: the monitor chosen for this widget instance (a
    // `"source": "devices"` select), the first created monitor by default.
    async get(service, { settings = {}, now = Date.now() } = {}) {
      logger.debug(`onWidgetGet <- ${AIR_QUALITY_WIDGET}`);
      const snapshot = service.snapshot(settings.device || undefined);
      if (!snapshot) {
        return { ttl_seconds: 300, components: [{ type: 'text', text: TEXTS.empty }] };
      }
      const ids = monitorIds(service.gladys, snapshot.serial);
      return {
        // The tiles are live; the TTL keeps the status list (age of the last
        // reading, alerts) fresh.
        ttl_seconds: 60,
        components: [
          ...TILES.map((tile) => ({
            type: 'value',
            label: tile.label,
            icon: tile.icon,
            device_feature: ids.feature(tile.key),
          })),
          { type: 'status', items: statusItems(snapshot, now) },
          {
            type: 'button',
            label: TEXTS.refresh,
            icon: 'refresh-cw',
            style: 'secondary',
            // `params` are declared here and sent back as-is: never user input.
            action: { key: ACTIONS.REFRESH, params: { device: snapshot.externalId } },
          },
        ],
      };
    },

    // After a successful action the core drops the cached content and every
    // open dashboard refetches it: no nudge needed.
    async action(service, { actionKey, params }) {
      logger.info(`onWidgetAction <- ${AIR_QUALITY_WIDGET}.${actionKey}`);
      if (actionKey === ACTIONS.REFRESH) {
        await service.refresh(params.device);
        return TEXTS.refreshed;
      }
      // Throwing acks the action as failed: the message reaches the user.
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};

/**
 * Freshness nudge: ask the core to re-pull every widget now (after a poll
 * changed the alerts, or a reconnection). Rate-limited core-side, dropped
 * silently while disconnected.
 */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
