# M13 — Shipment Excursion Disposition & Product Release Review

## Outcome
Provide a documented, independent disposition process for temperature excursions before affected shipment lots are internally released, rejected, or quarantined.

## Acceptance criteria
- Create tenant-scoped excursion cases linked to shipment, logger observations already recorded, product/lot, and applicable versioned handling profile.
- Snapshot excursion duration, magnitude, missing-data intervals, profile version, and affected quantities with explicit calculation boundaries.
- Capture quality assessment, supporting evidence references, disposition rationale, and authorized reviewer.
- Support controlled outcomes: release-approved, reject, quarantine, or further-investigation; require rationale for each.
- Block shipment/lot release where an unresolved excursion case exists; preserve historical decisions and amendments.
- Use conditional updates, append-only actor events, and tenant-derived authorization.
- Add bounded APIs, quality review queue/detail UI, and tests for threshold calculation, missing data, stale decisions, and tenant isolation.

## Boundaries
No real-time logger ingestion, food/pharma safety certification, automatic product suitability determination, or transport-control integration.