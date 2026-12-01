# Milestone 3 — Facility, Product & Inventory-Lot Registry

## Outcome
Introduce tenant-scoped cold-chain facilities, product handling requirements and traceable inventory lots. The registry establishes the operational records required before shipment creation; it does not represent live telemetry, custody or release certification.

## Domain records

### Facility
- Organization-unique facility code, name, facility type and active/inactive state.
- Supported types: warehouse, cold storage, distribution center, manufacturer, pharmacy, carrier depot and other.
- Optional structured address, IANA timezone and supported minimum/maximum temperature capability in Celsius.
- Compound organization/code uniqueness and organization/type/status index.

### Product
- Organization-unique SKU, name, category, description and active/inactive state.
- Categories: pharmaceutical, biologic, vaccine, food and other.
- Required minimum/maximum storage temperatures in Celsius, unit of measure and optional handling instructions.
- Temperature bounds are range-checked and minimum cannot exceed maximum.

### Inventory lot
- Organization, product, facility, lot number, manufacture/expiry dates, quantity, unit of measure, status and notes.
- Statuses: released, quarantined, expired and depleted.
- Compound organization/product/lot-number uniqueness; indexes support facility/status/expiry and expiry/status queries.
- Lot product and facility references must resolve to active records in the same organization. Lot unit of measure must match the product's configured unit.

## API
All routes require authenticated active organization membership.

| Method | Route | Permission | Purpose |
|---|---|---|---|
| GET | `/api/v1/organizations/:organizationId/facilities` | `facilities:read` | Paginated facility list/search |
| POST | `.../facilities` | `facilities:manage` | Register facility |
| PATCH | `.../facilities/:facilityId` | `facilities:manage` | Update facility metadata/status |
| GET | `.../products` | `products:read` | Paginated product list/search |
| POST | `.../products` | `products:manage` | Create product catalog entry |
| PATCH | `.../products/:productId` | `products:manage` | Update product metadata/status |
| GET | `.../lots` | `lots:read` | Paginated lot list/search/status filter |
| POST | `.../lots` | `lots:manage` | Register lot |
| PATCH | `.../lots/:lotId` | `lots:manage` | Update lot facility, quantity, notes or status |

List routes accept `page`, `limit` (1–100), `search` and relevant status filters.

## Role permissions
- Owner and operations administrator: read/manage facilities, products and lots.
- Dispatcher: read facilities, products and lots.
- Warehouse operator: read/manage facilities and lots; read products.
- Quality reviewer: read facilities/products and manage lot release/quarantine status.
- Auditor and read-only analyst: read-only registry access.
- Carrier user: no organization-wide registry access.

The permission middleware remains authoritative; the frontend only hides controls that the actor cannot use.

## Tenant and validation boundaries
- Organization scope is derived from the authenticated actor's active membership, never from a client-provided role or tenant claim.
- Every product, facility and lot query is organization-scoped.
- Lot creation verifies that product and facility are active and owned by the same organization.
- Temperature ranges, date order, quantity bounds, country codes and unit-of-measure consistency are validated.
- Compound unique indexes enforce facility codes, product SKUs and product/lot identifiers at the database layer.
- Cross-tenant records are concealed with not-found responses; invalid references return validation errors.

## Frontend
The authenticated workspace provides facility registration, product catalog entry, storage temperature display, lot registration, expiry visibility and explicit quarantine/release controls. No live shipment, sensor or temperature excursion data is fabricated.

## Verification
MongoDB-backed integration tests cover tenant isolation, temperature range validation, cross-tenant facility rejection, unit mismatch and unique facility/product identifiers. CI runs typecheck, tests and builds.

## Out of scope
No shipment records, partner-level shipment grants, chain-of-custody, sensor telemetry, automated excursion detection, quarantine automation, regulatory certification, batch recall execution or release approval evidence is included in this milestone.
