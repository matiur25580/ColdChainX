# Milestone 9 — Recall response reconciliation

## Scope

Milestone 9 strengthens the existing tenant-scoped recall workflow with explicit response reconciliation for each impacted inventory lot and known shipment. A campaign cannot be closed merely by entering a narrative summary: the audit stream must contain the required target-linked operator response records.

## Response requirements

- Every impacted lot requires at least one linked `inventory_secured`, `return_received`, or `disposal_recorded` event.
- Every known impacted shipment requires a linked `shipment_hold_confirmed` event.
- Those action types require the corresponding lot or shipment identifier. The API verifies that each target belongs to the campaign's immutable impact snapshot.
- Reconciliation is derived from append-only recall events; it does not mutate inventory or shipment state.
- The close transition checks all snapshotted target IDs server-side and returns `409 RECALL_RESPONSE_INCOMPLETE` until every target has a qualifying event.
- A closure summary remains mandatory after response coverage is complete.

## API

- `GET /api/v1/organizations/:organizationId/recalls/:recallId/reconciliation` — tenant-scoped response coverage for the campaign's lots and known shipments. The response includes bounded target lists (up to 100 each), totals, per-target response flags, and truncation indicators.
- `POST /api/v1/organizations/:organizationId/recalls/:recallId/actions` — append a target-linked response event.
- `PATCH /api/v1/organizations/:organizationId/recalls/:recallId/status` — closing an active campaign requires complete target coverage and a closure summary.

The organization ID in the route is only a lookup selector; authorization and data scope are derived from the caller's active membership and permission.

## Operational boundaries

Response events are operator-entered records. They are not proof of external partner execution, physical stock segregation, shipment interception, return completion, or destruction. This milestone does not send partner notifications, change stock or shipment lifecycle state, integrate with regulators, or claim regulatory recall certification. A quality operator remains responsible for validating source evidence and following applicable procedures.
