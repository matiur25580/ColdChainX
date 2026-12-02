# Milestone 5 — Temperature Monitoring & Excursion Detection

## Scope
Adds an authenticated, tenant-scoped register of shipment temperature observations. An observation is explicitly labelled `manual` or `imported`; the API does not claim a live device connection or verify an external sensor signature.

## Behaviour
- Observations are accepted only for an in-transit shipment owned by the selected organization.
- Values and timestamps are validated; observed values are compared with the shipment's configured Celsius envelope.
- Observation records are append-only and indexed by organization, shipment and observation time.
- An out-of-range observation creates a quality incident and automatically places its related released inventory lot on hold (`quarantined`).
- Read APIs support pagination and shipment filtering; range filter supports `withinRange=true|false`.

## API
- `GET /api/v1/organizations/:organizationId/temperature-observations`
- `POST /api/v1/organizations/:organizationId/shipments/:shipmentId/temperature-observations`

The write body includes `observedAt`, `temperatureC`, optional `source`, `deviceReference`, `location` and `notes`. All temperatures are Celsius.

## Limitations
No device provisioning, MQTT/IoT ingestion, continuous telemetry, sensor calibration, geolocation verification, alert delivery or automated regulatory reporting is provided. Manually/imported observations are operational records, not certified measurements.
