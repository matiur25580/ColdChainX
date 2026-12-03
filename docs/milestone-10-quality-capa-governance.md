# Milestone 10 — Quality corrective and preventive action governance

## Purpose

Milestone 10 adds a controlled CAPA workflow after a quality incident has been reviewed and dispositioned. It records a structured root-cause analysis, corrective and preventive actions, accountable owner, target date, completion summary and evidence references. Closure requires a reviewer who is independent of both the CAPA creator and assigned action owner.

## Workflow and controls

- A CAPA must reference a reviewed quality incident from the same organization.
- Each organization may create only one CAPA per incident; case numbers are unique within the organization.
- The assigned action owner must be an active organization member with an eligible operational role.
- The action owner or creator may move a submitted/rework CAPA into progress and submit an in-progress record for verification.
- A completion summary is mandatory before verification. Up to ten evidence metadata pointers are accepted, using non-empty `vault://`, `s3://` or `gs://` keys. This feature does not upload, fetch, expose or validate the underlying files.
- A quality manager can independently verify or request rework. The creator and assigned owner cannot verify the same CAPA. Rework is bounded to ten cycles.
- A closed CAPA must retain a verified decision, reviewer identity, timestamp and verification notes.
- CAPA lifecycle events are actor-attributed and append-only. CAPA records are changed only through controlled application transitions; direct query updates/deletes are blocked.
- List endpoints are tenant-scoped and bounded with pagination. Tenant identity comes from authenticated membership, not a client-supplied organization claim.

## API

- `GET /api/v1/organizations/:organizationId/quality-capa` — paginated CAPA register; optional status and incident filters.
- `POST /api/v1/organizations/:organizationId/quality-capa` — create a CAPA from a reviewed incident.
- `POST /api/v1/organizations/:organizationId/quality-capa/:capaId/progress` — start work or submit completion for verification.
- `POST /api/v1/organizations/:organizationId/quality-capa/:capaId/verification` — independently verify or request rework.
- `GET /api/v1/organizations/:organizationId/quality-capa/:capaId/events` — actor-attributed event history.

## Role boundaries

CAPA creation and independent verification require `quality:manage`. Progress updates require the dedicated `quality:capa:progress` permission and are additionally restricted to the record creator or assigned action owner. Eligible assignees are active owners, operations administrators, dispatchers, warehouse operators and quality reviewers. Carrier, auditor and read-only analyst roles cannot be assigned CAPA work through this workflow.

## Operational boundaries

This is an internal action-tracking and review workflow. It is not a validated quality-management system, regulatory CAPA submission, electronic signature, legal determination, supplier notification, product release authorization or proof that an action was physically completed. Evidence values are references only; no upload or storage integration is implemented. Effectiveness verification is a human-entered decision and does not constitute independent laboratory or regulatory certification.
