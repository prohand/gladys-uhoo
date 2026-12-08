// -----------------------------------------------------------------------------
// Entry point of the uHoo integration for Gladys.
//
// Role of this file: wire the SDK to the uHoo service (src/devices/index.js).
// It holds no uHoo logic. It only:
//   1. instantiates the SDK (connection, auth, reconnection: handled for you);
//   2. registers the event handlers BEFORE connect();
//   3. connects, then lists the monitors of the uHoo account.
//
// Environment variables provided by the Gladys supervisor to the container:
//   - GLADYS_HOST_API_URL         (host API URL)
//   - GLADYS_INTEGRATION_TOKEN    (integration-scoped JWT)
//   - GLADYS_INTEGRATION_SELECTOR (integration identifier)
// The SDK reads them automatically: `new GladysIntegration()` is enough.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './src/config.js';
import { createUhooService } from './src/devices/index.js';
import { MANIFEST_ACTIONS } from './src/actions.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();
const service = createUhooService(gladys);
service.setConfig(normalizeConfig());

// List the monitors of the account in the Discovery screen. A failure is
// already reported in the Configuration screen by the service.
async function discover() {
  try {
    const count = await service.publishDiscovered();
    logger.info(`${count} uHoo monitor(s) found`);
  } catch (err) {
    logger.error(`Listing the uHoo monitors failed: ${err.message}`);
  }
}

// --- Discovery: Gladys asks for the list of devices --------------------------
gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> listing the uHoo monitors');
  await discover();
});

// --- Polling: Gladys asks to refresh a monitor -------------------------------
// Gladys polls every created monitor once a minute; the service reads it at
// the interval the user chose and fires the scene triggers.
gladys.onPoll(async (device) => {
  if (await service.poll(device)) {
    // The status list of the widget (alerts, last reading) may have changed.
    refreshWidgets(gladys);
  }
});

// --- Manifest actions: buttons in the Configuration screen -------------------
for (const [actionKey, handler] of Object.entries(MANIFEST_ACTIONS)) {
  gladys.onAction(actionKey, (fields) => handler(service, { fields }));
}

// --- Scene actions -----------------------------------------------------------
for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(actionKey, (fields) => handler(service, { fields }));
}

// --- Dashboard widgets -------------------------------------------------------
for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(widgetKey, (request) => widget.get(service, request));
  gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
    widget.action(service, { actionKey, params, settings }),
  );
}

// --- Configuration updated by the user ---------------------------------------
gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  service.setConfig(normalizeConfig(newConfig));
  // A new API key may be another account: list its monitors.
  await discover();
  // The alert thresholds drive the widget's status list.
  refreshWidgets(gladys);
});

// --- Connection lifecycle ----------------------------------------------------
// The SDK logs the WebSocket lifecycle itself under the `gladys-sdk` name.
gladys.on('connected', async () => {
  try {
    service.setConfig(normalizeConfig(await gladys.getConfig()));
    await discover();
    // The nudges sent while the socket was down were dropped.
    refreshWidgets(gladys);
  } catch (err) {
    logger.error('Post-connection initialization failed', err);
  }
});

// --- Graceful shutdown -------------------------------------------------------
gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
});

// --- Startup -----------------------------------------------------------------
logger.info('Starting the uHoo integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
