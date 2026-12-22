# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-22

- Maintenance release, no functional change.

## [1.1.0] - 2026-12-08

### Added

- First version of the uHoo integration, created from the Gladys JavaScript template.
- uHoo cloud connection with the API key of a uHoo Premium account, and a "Test the connection" button.
- One device per uHoo monitor of the account, with twelve readings: temperature, humidity, CO2, PM2.5, TVOC, carbon monoxide, air pressure, ozone, nitrogen dioxide, virus, mold and influenza indexes.
- Configurable refresh interval (5 minutes by default) and alert thresholds for CO2, PM2.5, TVOC and carbon monoxide.
- Scene triggers: air quality alert, air quality back to normal, monitor offline.
- Scene actions: refresh the uHoo readings, get the air quality of a monitor.
- Dashboard widget "uHoo air quality".
- Documentation in English, French, German and Spanish, and a cover image.

### Changed

- `@gladysassistant/integration-sdk` checked at its latest version (0.16.1).

### Removed

- The example devices, weather provider, actions, scene entries and widget of the template.

[Unreleased]: https://github.com/prohand/gladys-uhoo/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/prohand/gladys-uhoo/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-uhoo/releases/tag/v1.1.0
