# ColdChainX

**Temperature-Controlled Logistics & Cold-Chain Traceability Platform**

ColdChainX is designed for pharmaceutical distributors, food logistics operators, cold-storage facilities, carriers and quality teams coordinating temperature-sensitive shipments and custody events.

## Milestone 1 — Enterprise foundation
- React + TypeScript + Vite frontend and Express + TypeScript API in npm workspaces
- MongoDB/Mongoose configuration and Zod environment validation
- Helmet, explicit CORS origin, bounded JSON parsing and centralized error handling
- Versioned API, health endpoint, Docker and GitHub Actions CI

## Milestone 2 — Identity & cold-chain tenant access
- Individual accounts, organizations and explicit memberships for shipper, carrier, warehouse and quality partners
- bcrypt password hashing, short-lived HS256 access JWTs and hash-only opaque refresh sessions
- HttpOnly refresh cookies, rotation, logout/revocation and refresh-reuse family invalidation
- Server-derived organization membership and role permissions; no client-supplied role or tenant identity is trusted
- Organization/member administration with last-owner and administrator safeguards
- Session-aware React sign-in, registration and organization workspace selection

## Local development
Requirements: Node.js 20.19+ and MongoDB 7+.

```bash
cp .env.example .env
# Replace JWT_SECRET with a unique random value for any shared environment.
npm install
npm run dev
```

Web: http://localhost:5173  
API: http://localhost:4000/api/v1  
Health: http://localhost:4000/api/v1/health

Or run `docker compose up --build` for the local development stack.

## Validation
```bash
npm run typecheck
npm test
npm run build
```

CI provisions MongoDB and runs dependency audit, TypeScript checks, API and MongoDB integration tests, and production builds.

## Authentication API
- `POST /api/v1/auth/register` — create an account
- `POST /api/v1/auth/login` — authenticate
- `POST /api/v1/auth/refresh` — rotate the HttpOnly refresh cookie (trusted Origin required)
- `POST /api/v1/auth/logout` — revoke current refresh session (trusted Origin required)
- `POST /api/v1/auth/logout-all` — revoke all refresh sessions for the authenticated user
- `GET /api/v1/auth/me` — authenticated profile and active memberships
- `GET/POST /api/v1/organizations` — list memberships / create an organization
- `GET /api/v1/organizations/:organizationId` — view a tenant after membership resolution
- `GET/POST /api/v1/organizations/:organizationId/members` — permission-gated member management
- `DELETE /api/v1/organizations/:organizationId/members/:membershipId` — suspend membership

## Security configuration
Production must set a unique `JWT_SECRET` (at least 32 characters) and `COOKIE_SECURE=true`, serve the API over HTTPS, and set `CLIENT_ORIGIN` to the exact trusted frontend origin. Do not commit real secrets. Access tokens are held in frontend memory; refresh tokens are HttpOnly cookies and are never stored in localStorage.

## Roles and product boundaries
Roles: owner, operations administrator, dispatcher, warehouse operator, carrier user, quality reviewer, auditor and read-only analyst. Membership grants access only to the organization itself. Shipment visibility is not implicit: partner organizations receive only shipment-specific read/custody permissions explicitly granted by the shipper.

Member addition currently requires an existing active account; email invitation delivery is not implemented. SSO, MFA, owner transfer, live sensor ingestion, automated temperature excursion decisions, quarantine/release automation and regulatory certification remain out of scope. No real shipment, device or regulated product data is included.

## Milestone 3 — Facility, product & inventory-lot registry
- Tenant-scoped facility records for warehouses, cold stores, distribution centers, manufacturers, pharmacies and carrier depots.
- Facility capability metadata includes structured location, timezone and supported temperature range in Celsius.
- Product catalog entries define category, SKU, storage-temperature minimum/maximum, unit of measure and handling instructions.
- Inventory lots capture product, facility, lot number, expiry/manufacture dates, quantity, unit and released/quarantined/expired/depleted state.
- Organization-level unique indexes protect facility codes, product SKUs and product/lot identifiers.
- Lot creation verifies active same-tenant product/facility references and matching units of measure.
- Role permissions separate dispatcher read access, warehouse facility/lot management, quality lot controls and auditor read-only access.

See [Milestone 3 registry documentation](docs/milestone-3-facility-product-lot-registry.md).

## Milestone 4 — Shipment lifecycle, partner grants & custody
- Create tenant-owned shipments from active product, released lot and same-organization origin/destination facilities.
- Validate shipment temperature envelope against product storage requirements and reserve lot quantity atomically.
- Enforce controlled lifecycle transitions: draft → planned → ready → in transit → delivered, with cancellation before transit.
- Explicit per-shipment partner grants provide only shipment read and/or custody-record permissions; grants are revocable.
- Append-only custody events capture event type, timestamp, location, observed temperature, actor user and actor organization.
- Authorized carrier users can see only shipments granted to their organization and can append custody events only when granted.
- Cancellation releases reserved lot quantity; delivery consumes reserved stock.

See [Milestone 4 documentation](docs/milestone-4-shipment-lifecycle-partner-custody.md). GPS, live sensor telemetry and automated temperature-excursion handling are not included.

## Milestone 5 — Temperature monitoring & excursion detection
- Append-only Celsius observations scoped to an in-transit tenant shipment.
- Observation compared with shipment temperature envelope; below/above excursions are recorded deterministically.
- An excursion creates a linked quality incident and automatically quarantines released lot stock.
- Manual/imported source labels are explicit; no live sensor feed is implied.
- Paginated observation history and role-specific permissions.

See [Milestone 5 documentation](docs/milestone-5-temperature-monitoring-excursion-detection.md).

## Milestone 6 — Quality incidents & lot disposition
- Quality reviewers can inspect incident, shipment, lot and observation context.
- Dispositions: quarantine, continued hold or release; reviewer notes and identity are captured.
- Expired stock cannot be released; release requires an existing quarantine state.
- Detection and disposition events are maintained in a separate append-only audit history.

See [Milestone 6 documentation](docs/milestone-6-quality-incident-lot-disposition.md). No validated QMS, regulatory release certification or electronic signature is implemented; CAPA is tracked separately in Milestone 10.


## Milestone 7 — Product recall & end-to-end traceability
- Create tenant-scoped recall drafts for an explicit product and selected inventory lots.
- The API validates each lot against the product and organization, then snapshots all known shipment references associated with those lots.
- Controlled recall lifecycle: draft → active → closed, with a required closure summary.
- Append-only, actor-attributed event history for activation, closure, partner-contact records, shipment-hold confirmations, inventory securing, returns and disposal notes.
- Recall detail view exposes impacted lots, a bounded shipment sample and the event timeline.
- Recall permissions are separate from carrier shipment grants; no organization-wide recall data is exposed to carrier users.

See [Milestone 7–8 documentation](docs/milestone-7-8-recall-traceability-analytics.md). Recall actions are operator-entered records only: no external notifications, physical interception, returns, destruction or regulatory certification are performed.

## Milestone 8 — Cold-chain performance & SLA intelligence
- Date-filtered, server-side MongoDB aggregation for planned-pickup shipment cohorts, on-time/late delivery, transit duration, temperature observations/excursions and quality incidents.
- Monthly shipment and temperature-observation trend data with explicit metric denominators and coverage limitations.
- Analytics date range is limited to 366 days. Metrics are operational indicators, not audited SLAs, regulatory submissions or validated QMS reports.


## Milestone 9 — Recall response reconciliation
- Each impacted lot requires a target-linked inventory-secured, return-received or disposal-recorded event.
- Each snapshotted impacted shipment requires a target-linked shipment-hold-confirmed event.
- A tenant-scoped reconciliation endpoint shows per-target coverage; campaign closure is blocked until all snapshotted lots and known shipments have qualifying append-only response events and a closure summary.
- Action-specific target validation prevents unscoped response notes from satisfying reconciliation.

See [Milestone 9 documentation](docs/milestone-9-recall-response-reconciliation.md). Events are operator-entered records, not proof of external execution; no external notifications, physical interception, inventory mutation, returns processing, disposal or regulatory certification is implemented.


## Milestone 10 — Quality corrective & preventive action governance
- Create one tenant-scoped CAPA per reviewed quality incident, with structured root-cause analysis, corrective/preventive actions, accountable owner and target date.
- Restrict assignments to active operational members; action progress is limited to the creator or assigned owner.
- Require completion summary and bounded evidence metadata references before independent verification.
- Separate duties: neither the creator nor assigned owner can verify; reviewers can verify or request bounded rework.
- Enforce tenant-unique case numbers, tenant-scoped pagination, controlled transitions, append-only actor-attributed event history and closure validation.

See [Milestone 10 CAPA governance documentation](docs/milestone-10-quality-capa-governance.md). Evidence references are pointers only; no file upload, storage retrieval, validated QMS, regulatory submission or electronic signature is provided.

## Milestone 11 — Recall response verification governance
- Independent review by an authorized owner, operations administrator or quality reviewer is required before operator response events count toward recall closure.
- Response authors cannot review their own events; decisions are accepted or rework required with a reasoned note.
- Append-only review history preserves prior decisions; the latest review decision governs reconciliation.
- Campaign closure now requires every impacted lot and known shipment to have a qualifying response event with a latest accepted independent review.

See [Milestone 11 documentation](docs/milestone-10-recall-response-verification.md). Review notes do not establish physical execution, regulatory notification, partner acknowledgement or certified recall completion.

---

## Milestone 12 — CAPA portfolio deadline oversight

**Implemented on `main`** and documented in [`docs/milestone-12-portfolio-oversight.md`](docs/milestone-12-portfolio-oversight.md).

- **Portfolio endpoint:** `GET /api/v1/organizations/:organizationId/quality-capa/oversight`
- **Oversight:** Summarizes CAPA lifecycle states, overdue open actions, actions due within seven days and the oldest pending-verification case. Access uses the existing quality-read permission and organization scope.
- **Workspace:** The CAPA workspace presents portfolio-level verification backlog and deadline metrics alongside the existing case register.
- **Governance boundary:** The dashboard summarizes recorded CAPA workflow data. It does not prove physical corrective-action effectiveness, authorize product release or represent regulatory QMS certification.

The overview is derived from persisted tenant- or matter-scoped workflow records; it is an operational visibility feature, not an autonomous decision engine.

## Product brief and intended users
ColdChainX serves pharmaceutical and food distributors, cold-storage operators, carriers, warehouse teams, quality reviewers and logistics managers coordinating temperature-sensitive products and shipment custody.

## Enterprise capability map
- Facility, product and lot master data with temperature constraints.
- Shipment planning, quantity reservation, lifecycle transitions and explicit partner grants.
- Append-only custody and temperature observation records.
- Excursion-linked quality incidents and reviewed lot disposition.
- Recall traceability snapshots and bounded performance/SLA intelligence.

## Architecture and quality
React/TypeScript/Vite, Express/TypeScript and MongoDB/Mongoose with Zod validation, tenant-scoped APIs, Docker Compose and CI. Run `npm run typecheck`, `npm test` and `npm run build`; verify CI on the PR. Preserve source labels, event timestamps and custody provenance.

## Security, quality and operational boundaries
Shipment access for partner organizations must be explicitly granted and revocable; organization membership alone does not expose all shipments. Treat temperature readings and recall events as operator-entered unless an authenticated sensor integration exists. Use secure secret management, HTTPS, backups, monitoring and qualified quality review. No external recall notification, physical interception, regulatory release certification or live telemetry is implied.

## Illustrative dashboard gallery
The 12 vertically arranged screens are **illustrative mockups** using fictional shipments, temperatures and counts. They are not captured live product screens or connected device output.

![ColdChainX twelve illustrative dashboard screens](docs/assets/dashboard-gallery.svg)

1. **Cold-chain operations overview** — Shipment status, facility readiness and quality attention.
2. **Facility and product registry** — Temperature profiles, SKU and storage constraints.
3. **Inventory lot visibility** — Lot status, expiry and available quantity.
4. **Shipment planning board** — Shipment lifecycle, route and reserved inventory.
5. **Partner custody timeline** — Explicit partner grants and chronological custody records.
6. **Temperature observation review** — Recorded observations against shipment temperature envelopes.
7. **Excursion and quality incidents** — Below/above range events and linked quality cases.
8. **Lot disposition workspace** — Reviewer rationale, hold and release decisions.
9. **Recall traceability map** — Impacted lots, known shipments and recall event history.
10. **Shipment performance intelligence** — Transit duration, on-time delivery and exception rates.
11. **SLA and temperature trends** — Coverage-aware operational measures, not audited SLAs.
12. **M12 CAPA deadline oversight** — Open corrective actions, overdue deadlines and verification backlog.

## Roadmap and readiness
Existing milestone sections remain authoritative for delivered workflows. Future candidates include validated IoT ingestion, device identity/health monitoring, controlled alert delivery, secure evidence storage, partner integration adapters, resilience testing and independent food/pharma quality review. These are not claimed as implemented.
