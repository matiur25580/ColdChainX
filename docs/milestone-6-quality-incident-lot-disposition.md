# Milestone 6 — Quality Incidents & Lot Disposition

## Behaviour
- Each excursion creates one organization-scoped quality incident linked to its shipment, inventory lot and immutable temperature observation.
- Affected released stock is automatically quarantined when an excursion is recorded.
- Quality-authorized reviewers can record a disposition: quarantine, continued hold or release. Review notes are required and the decision is recorded with reviewer and timestamp.
- Expired lots cannot be released. Release is permitted only from quarantine.
- Every detection and disposition writes a separate append-only quality audit event.
- Incident and audit-history APIs are tenant-scoped and paginated.

## API
- `GET /api/v1/organizations/:organizationId/quality-incidents`
- `GET /api/v1/organizations/:organizationId/quality-incidents/:incidentId/audit`
- `POST /api/v1/organizations/:organizationId/quality-incidents/:incidentId/disposition`

## Boundaries
No legal/regulatory release certification, electronic signature, validated QMS, CAPA, recall, automatic alerting or clinical/product safety determination is implemented. The workflow records operational review decisions only.
