# uHoo

Bring your [uHoo](https://getuhoo.com) air quality monitors into Gladys: temperature, humidity, CO2, PM2.5, TVOC, carbon monoxide, air pressure, ozone, nitrogen dioxide, and uHoo's virus, mold and influenza indexes. The integration reads them from the uHoo cloud, like the Home Assistant uHoo integration.

## Before you start

The uHoo cloud API is reserved for **uHoo Premium** accounts. You need:

1. the uHoo app, an account, and at least one monitor registered in it;
2. a uHoo Premium subscription;
3. an API key: log in to the [uHoo web dashboard](https://premium.getuhoo.com/), click the **Account** icon at the bottom left, open **API Key**, enter your password and create the key.

uHoo has no local API: Gladys needs internet access to read the monitors.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **uHoo** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab of the integration:

- **uHoo API key**: paste the key created in the uHoo web dashboard (required);
- **Refresh interval**: how often each monitor is read, in seconds (5 minutes by default, 1 minute minimum);
- **Alert thresholds**: CO2 (1000 ppm), PM2.5 (35 µg/m³), TVOC (400 ppb) and carbon monoxide (9 ppm) by default. They drive the scene triggers below.

Save, then click **Test the connection**: the message tells how many monitors were found. The connection status of the integration shows an invalid key or an unreachable cloud.

## Usage

Open the **Discovery** tab: every monitor of your uHoo account is listed with its name from the uHoo app. Add the ones you want. Each monitor has twelve read-only features, with their history, to place on dashboards and in scenes. A reading a model does not measure (ozone on a uHoo Aura without that sensor, for example) stays empty.

The values are the average of the last five minutes sent by the monitor. The temperature is always in Celsius, whatever the unit chosen in the uHoo app.

## Scenes and dashboards

**Scene triggers**

- **Air quality alert**: a pollutant (CO2, PM2.5, TVOC or carbon monoxide) rose above its threshold. Filter by monitor and pollutant. Variables: monitor name, pollutant, measured value, threshold.
- **Air quality back to normal**: a pollutant in alert fell back below 90% of its threshold (the margin avoids an alert at every refresh around the threshold). Same filters and variables.
- **Monitor offline**: a monitor sent no reading to the uHoo cloud for 15 minutes. Variables: monitor name, date of the last reading.

Each event fires once per change, not at every refresh.

**Scene actions**

- **Refresh uHoo readings**: reads one monitor now, or all of them when none is chosen. Outputs: number of monitors read, number of pollutants above their threshold.
- **Get the air quality**: the latest readings of a monitor (temperature, humidity, CO2, PM2.5, TVOC, carbon monoxide, virus and mold indexes), whether it is online, and the pollutants in alert, to use in the next actions (a message, a condition…).

**Dashboard widget**

- **uHoo air quality**: live CO2, PM2.5, TVOC, temperature, humidity and virus index of a monitor (the first one by default, or the one chosen in the widget settings), the pollutants above their threshold, whether the monitor is online, the age of the last reading, and a **Refresh** button.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/prohand/gladys-uhoo/issues).
