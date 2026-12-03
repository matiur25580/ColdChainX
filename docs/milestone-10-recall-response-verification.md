# Milestone 11 — Recall response verification governance

## Purpose

Milestone 9 introduced target-linked operator response events and reconciliation. Milestone 11 adds an independent review layer so those entries do not count toward campaign closure until a separate authorized reviewer accepts them.

## Workflow and controls

- Reviewers must have the tenant-scoped `recalls:review` permission (owner, operations administrator or quality reviewer).
- The response author cannot review their own event.
- Only target-linked shipment-hold, inventory-secured, return-received and disposal-recorded events are eligible.
- Reviews are append-only. A later rework-required decision supersedes an earlier acceptance; a later accepted decision can restore eligibility.
- Review records are scoped to the same organization and recall campaign as the response event.
- Campaign reconciliation and closure use only the latest accepted review for each eligible response event.
- Review lists are bounded and tenant-scoped; review notes are validated and required.

## API

- `GET /api/v1/organizations/:organizationId/recalls/:recallId/response-reviews` — list review history.
- `POST /api/v1/organizations/:organizationId/recalls/:recallId/response-reviews/:eventId` — append an independent review decision.

## Boundaries

This is an internal workflow-control and evidence-review record. It does not verify physical stock segregation, shipment interception, return receipt, disposal execution, partner communications, regulator notification, or regulatory recall completion. Evidence itself remains in the organization's approved external vault; this milestone stores review notes and references only.
