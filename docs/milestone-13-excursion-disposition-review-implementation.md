# M13 implementation — Shipment excursion disposition & product release review

## Delivered
- Tenant-scoped, immutable handling-profile versions per product. A profile snapshots temperature bounds, maximum observation gap, effective date and source reference; new profiles increment the version rather than editing prior criteria.
- Excursion cases are created only from previously recorded observations for a shipment and a profile applicable to the shipment product. Analysis windows are limited to 31 days.
- Each case snapshots shipment, lot, product, profile version, source reference, observation IDs, window, affected shipment quantity and unit.
- Deterministic calculations report readings outside the selected profile, peak deviation in °C, observed excursion duration, degree-minutes and observation gaps greater than the profile's maximum interval. Duration/degree-minute calculations do not bridge missing-data gaps or gaps beyond the configured maximum.
- Creating a case places a released affected lot on quarantine/quality hold.
- Independent reviewers record release-approved, rejected, quarantined or further-investigation outcomes with rationale. The creator cannot review their own case. Revision-conditional updates reject stale decisions.
- Decisions and case events are append-only. A later investigation decision remains in history rather than overwriting prior decisions.
- Unresolved cases block lot release through both the direct lot registry status API and the existing quality-incident disposition API. Release approval also checks expiry, depleted status and other unresolved cases for the same lot.
- Added paginated case APIs, profile APIs, decision/event history and a React quality-review workspace.

## API
- GET/POST /api/v1/organizations/:organizationId/shipment-handling-profiles
- GET /api/v1/organizations/:organizationId/shipment-excursion-cases
- POST /api/v1/organizations/:organizationId/shipments/:shipmentId/excursion-cases
- GET /api/v1/organizations/:organizationId/shipment-excursion-cases/:caseId/decisions
- POST /api/v1/organizations/:organizationId/shipment-excursion-cases/:caseId/decision

All endpoints require authenticated organization membership and the existing quality:read or quality:manage permission. Organization identity is derived by the existing organization-access middleware; request bodies cannot select a tenant.

## Calculation boundaries
- Observations are sorted by recorded observation time.
- Peak magnitude is the largest per-reading distance outside the profile's minimum/maximum boundary.
- Observed duration and degree-minutes sum intervals only when both adjacent readings are outside the profile and the interval is positive and no longer than maxObservationGapMinutes.
- Any adjacent interval longer than maxObservationGapMinutes is listed as a missing-data interval; it is not counted as observed excursion duration.
- No interpolation, inferred sensor stream, continuous exposure claim, validated excursion model or product suitability determination is made.

## Validation
Pure unit tests cover peak magnitude, duration, degree-minute calculation, missing-data gaps, ordering and in-range readings. Run npm run typecheck, npm test and npm run build; the exact-head Actions run is the source of truth for CI status.

## Explicit boundaries
This is an internal quality-governance record. It does not provide real-time logger ingestion, automated product-safety or pharmaceutical/food suitability decisions, regulatory certification, electronic signatures, external transport controls or a validated QMS. Qualified quality staff must verify profile authority, source records, product handling requirements and release decisions. Evidence is based on recorded observation references; no binary evidence upload or retrieval is implemented.
