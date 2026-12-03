# M12 — CAPA portfolio oversight

## Purpose
Provide quality managers with an organization-scoped view of corrective and preventive action workload and deadline risk.

## API
- `GET /api/v1/organizations/:organizationId/quality-capa/oversight`
- Requires the existing `quality:read` permission.
- Summarizes CAPA lifecycle states, overdue open actions, actions due within seven days and the oldest pending-verification case.

## Workspace
The CAPA workspace presents portfolio-level verification backlog and deadline metrics alongside the existing case register.

## Boundaries
The dashboard summarizes recorded CAPA workflow data. It does not prove physical corrective-action effectiveness, authorize product release or represent regulatory QMS certification.
