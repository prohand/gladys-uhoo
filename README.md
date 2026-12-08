# uHoo

uHoo air quality monitors in [Gladys Assistant](https://gladysassistant.com): temperature, humidity, CO2, PM2.5, TVOC, carbon monoxide, air pressure, ozone, nitrogen dioxide and uHoo's virus, mold and influenza indexes, read from the uHoo cloud (a uHoo Premium API key is required). Alerts on pollutant thresholds and offline monitors as scene triggers, scene actions and a dashboard widget.

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

> Status: in development. Follow the progress in the [issues](https://github.com/prohand/gladys-uhoo/issues).

## Install

From Gladys: **Integrations** → external integrations store → **uHoo** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/prohand/gladys-uhoo · Open in a codespace: https://codespaces.new/prohand/gladys-uhoo

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-uhoo:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
