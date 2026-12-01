# Milestone 4 — Shipment Lifecycle, Partner Grants & Custody

## Outcome
Add a tenant-owned shipment lifecycle over the Milestone 3 facility/product/lot registry. Shippers can create and manage shipments; external carrier organizations receive access only through an explicit per-shipment grant. Custody events are append-only records attributed to the acting user and organization.

## Shipment record
- Organization-unique shipment reference.
- Product, released inventory lot, origin and destination facilities.
- Quantity and unit, planned pickup and expected delivery, product-bounded temperature envelope.
- Lifecycle: draft → planned → ready → in transit → delivered; draft/planned/ready may be cancelled. Terminal states cannot be reopened.
- Actual pickup/delivery timestamps are assigned by lifecycle transitions, not client input.
- Creation verifies all references are active and tenant-owned, the lot is at the origin facility, the lot belongs to the selected product, and the temperature envelope is within product requirements.
- Inventory lot quantity is reserved atomically when a shipment is created. Cancellation releases the reservation; delivery consumes the reserved quantity.

## Partner access
- Shipper owner/operations administrator can grant an existing active organization shipment-specific permissions: `shipment:read` and/or `custody:record`.
- Grants can be revoked. Revoked grants no longer expose the shipment or accept partner custody events.
- Partner users must also be active members of the partner organization.
- Partner listing is scoped to active grants for the selected partner organization. There is no implicit organization-wide shipment visibility.

## Custody history
- Events: pickup, handoff, checkpoint, delivery and exception.
- Each event captures shipment, shipper organization, actor organization, actor user, event time, optional location, optional observed temperature and notes.
- Event history is append-only; update/delete hooks reject mutation.
- In-transit and delivered lifecycle transitions append system-attributed pickup/delivery events.
- Carrier users with a shipment-specific custody grant may append partner custody events. Events are visible to the shipper and authorized partners.

## API
All routes require bearer authentication and active organization membership.

| Method | Route | Purpose |
|---|---|---|
| GET/POST | `/api/v1/organizations/:organizationId/shipments` | List/create shipper shipments |
| PATCH | `.../shipments/:shipmentId/status` | Validated lifecycle transition |
| POST | `.../shipments/:shipmentId/partners` | Grant partner permissions |
| PATCH | `.../shipments/:shipmentId/partners/:partnerOrganizationId` | Revoke partner grant |
| GET/POST | `.../shipments/:shipmentId/custody` | Read/append shipper custody history |
| GET | `.../partner-shipments` | List shipments shared with partner organization |
| GET/POST | `.../partner-shipments/:shipmentId/custody` | Read/append partner-authorized custody history |

## Role boundaries
- Owner/operations administrator: manage shipments and partner grants; read/append shipper custody.
- Dispatcher: manage shipment lifecycle and append custody; cannot grant partner organizations.
- Warehouse operator: read shipments and append shipper custody.
- Carrier user: read only shipments explicitly granted to their organization and append custody only when granted.
- Quality reviewer, auditor and analyst: read-only shipment visibility within their own organization, subject to the role permissions.

The API is authoritative; frontend visibility does not replace server-side checks.

## Verification
MongoDB integration tests cover shipment creation from tenant-owned records, shipment-specific carrier visibility, partner custody attribution, invalid lifecycle transitions and grant revocation. CI runs typecheck, lint, tests and production builds.

## Explicit limitations
No GPS tracking, live sensor telemetry, temperature excursion detection, automated quarantine/release, route optimization, proof-of-delivery documents, regulatory certification or cross-organization data sharing beyond explicit shipment grants is implemented.
