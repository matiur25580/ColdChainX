# Milestone 10 — Recall response verification governance

## Purpose

Milestone 9 introduced target-linked operator response events and reconciliation. Milestone 10 adds an independent review layer so those entries do not count toward campaign closure until a different authorized user has reviewed and accepted them.

## Workflow

- Authorized owner, operations administrator, or quality reviewer can review eligible response events.
- Eligible responses are shipment hold confirmation, inventory secured, return received, and disposal recorded.
- The response author cannot review their own event.
- Decisions are `accepted` or `rework_required`; every decision requires a reasoned note.
- Review records are append-only and actor-attributed. A later review supersedes the earlier decision for closure evaluation.
- A campaign can close only when every snapshotted impacted lot and known shipment has a qualifying response event whose latest independent review is accepted.
- Rework does not erase the original operator event or prior review; the full history remains inspectable.

## API

- `GET /api/v1/organizations/:organizationId/recalls/:recallId/response-reviews` — bounded review history (up to 250).
- `POST /api/v1/organizations/:organizationId/recalls/:recallId/response-reviews/:eventId` — append an independent acceptance or rework decision.
- Existing reconciliation and close endpoints now count only response events with a latest accepted review.

The route organization ID is a selector only. Membership and the new `recalls:review` permission are resolved server-side. The response event and campaign must belong to the same tenant and recall snapshot.

## Boundaries

This is an internal workflow-control and evidence-review record. It does not verify physical stock segregation, shipment interception, return receipt, disposal execution, partner communications, regulator notification, or regulatory recall completion. Evidence itself remains in the organization's approved external vault; this milestone stores review notes and references only.
