# Milestones 7–8 — Recall Traceability & Cold-Chain Performance Intelligence

## Milestone 7 — Product Recall & End-to-End Traceability

### Scope delivered
- Tenant-scoped recall campaigns linked to one product and an explicit set of its inventory lots.
- At draft creation, the API resolves all selected lots inside the active organization and snapshots the shipments that reference those lots.
- Recall register supports severity, source, rationale, draft/active/closed lifecycle and organization-scoped pagination/filtering.
- Controlled transitions: draft → active → closed. Closing requires a reasoned closure summary.
- Append-only, actor-attributed recall event history for campaign creation/activation/closure and operator-recorded containment, partner-contact, return and disposal actions.
- Detail view includes affected lots, a bounded sample of impacted shipments and the audit timeline.
- Role-gated API and responsive React recall command workspace.

### Security and integrity
- Organization identity is derived from authenticated active membership; client-supplied tenant identifiers are never trusted.
- Product, lot and shipment references are resolved within the authorized tenant.
- Every selected lot must belong to the selected product and tenant.
- Action events can reference only a lot or shipment included in the campaign snapshot.
- Recall event records reject update and delete operations.
- Recall creation does not mutate inventory, shipment lifecycle or quality disposition. It preserves an impact snapshot for controlled response.

### Explicit operational boundaries
- No automated regulator, customer or carrier notifications.
- No automatic shipment interception, stock destruction, return processing or physical containment.
- Partner contact and containment entries are operator-recorded events, not evidence that an external party executed the action.
- This is an operational traceability workflow, not a validated regulatory recall system or legal determination.

## Milestone 8 — Cold-Chain Performance & SLA Intelligence

### Scope delivered
- Organization-scoped analytics endpoint with date filtering and a maximum 366-day reporting window.
- Server-side MongoDB aggregations for shipment cohort, delivery status, on-time/late delivery, average delivery variance, average transit duration, temperature observation/excursion counts and quality incident disposition.
- Monthly shipment and temperature-observation trend series.
- Dashboard metrics and explicit denominator/coverage explanations.

### Metric definitions
- Shipment cohort is based on planned pickup date within the selected reporting window.
- On-time delivery rate = delivered shipments delivered at or before expected delivery ÷ delivered shipments.
- Late delivery rate = delivered shipments delivered after expected delivery ÷ delivered shipments.
- Temperature excursion observation rate = out-of-range observations ÷ all recorded observations. It is not time-weighted and does not measure unobserved periods.
- Quality incident rate = quality incidents recorded in the reporting window ÷ shipments in the planned-pickup cohort. The two event populations use their own timestamps, so this is a directional operational indicator rather than a causal rate.
- Delivery variance is actual delivery timestamp minus expected delivery timestamp; negative values indicate early delivery.

### Validation boundaries
- Metrics are operational management indicators, not audited service-level commitments, validated quality-system reports or regulatory submissions.
- The analytics do not infer temperatures where no observation exists and do not represent live IoT/SCADA telemetry.
- No predictive model, automated carrier score, route optimization or compliance certification is claimed.


## Automated integration validation
MongoDB-backed API tests cover tenant-owned product/lot/shipment recall snapshots, action references constrained to the snapshot, required closure summary, append-only recall events, shipment/temperature/quality analytics and cross-tenant denial. The exact PR head passed CI before merge. No external notifications, physical interception, destruction or regulatory certification is implied.
