# Milestone 2 — Identity & Cold-Chain Tenant Access Plan

## Status and dependency
- Depends on Milestone 1 enterprise foundation on `main`.
- This is an implementation plan only; it does not claim identity, authorization, or tenant isolation is already implemented.
- Stack direction: React + TypeScript + Vite, Express + TypeScript, MongoDB/Mongoose, Zod validation.

## Outcome
Establish secure identity and tenant boundaries for this temperature-controlled logistics and traceability platform. Users authenticate as individuals, join an shipper, carrier, warehouse operator or quality organization workspace, and receive only the capabilities granted by active membership and any narrower domain scope.

## Core identity model
- **User:** normalized unique email, display name, status, password hash, timestamps. Never return password hashes.
- **Organization:** normalized unique slug, name, status, timestamps.
- **Membership:** user, organization, role, active/invited/suspended state; unique compound index on organization + user.
- **Refresh session:** hash-only opaque refresh token, session family, expiry, rotation and revocation metadata.
- Add database unique indexes and supporting query indexes; application-only duplicate checks are insufficient.

## Authentication and session requirements
- Hash passwords with bcrypt and validate a documented password policy.
- Use short-lived access JWTs with signature, issuer, audience, subject and expiry validation.
- Store only hashes of opaque refresh tokens; rotate on use, revoke on logout, and detect reuse of rotated tokens.
- Deliver refresh credentials in HttpOnly cookies with Secure in production, explicit SameSite/path/expiry settings, and CSRF/Origin protections for cookie-authenticated writes.
- Implement registration, login, refresh, current-session logout, logout-all, and authenticated profile endpoints.
- Rate-limit authentication endpoints separately. Redact passwords, cookies, authorization headers and tokens from logs.
- Keep real secrets out of source control and validate required auth configuration at startup.

## Tenant resolution and authorization
- Derive actor identity from verified authentication, not request body fields.
- Resolve tenant membership server-side for every organization-scoped endpoint.
- Centralize role-to-permission mapping and require explicit permission middleware.
- Never trust client-supplied organization IDs, roles, permissions or user IDs as authorization context.
- Return a consistent non-disclosing response for inaccessible cross-tenant resources.
- Apply tenant-scoped query helpers to every organization-owned read/write and test reference ownership.
- Protect owner/admin management actions and prevent removal or demotion of the last active owner.

## Product-specific authorization boundaries
Support organization memberships across business partners without implicit cross-tenant visibility. Shipment access must be explicitly granted to partner organizations; quality release/quarantine actions are separately permissioned.

Suggested organization roles: owner, operations administrator, dispatcher, warehouse operator, carrier user, quality reviewer, auditor, read-only analyst.

## API and frontend scope
- Public auth endpoints: register, login, refresh, logout.
- Authenticated identity endpoint: current user and active memberships.
- Organization endpoints: create, list memberships, view organization, list/manage members under permission checks.
- Add Zod validation for body, params and query; use consistent error envelopes and safe serializers.
- Frontend: accessible login/register, session bootstrap, organization chooser, protected workspace shell, role-aware navigation, and safe expired-session handling.
- Do not store access or refresh credentials in localStorage.

## Implementation sequence
1. Add validated auth configuration and User, Organization, Membership and RefreshSession schemas/indexes.
2. Implement password and access-token services plus refresh rotation/revocation.
3. Add auth routes, serializers, rate limits and integration tests.
4. Add membership resolution, centralized RBAC and tenant query helpers.
5. Add organization/member administration with last-owner safeguards.
6. Add frontend session provider, forms, organization chooser and protected routes.
7. Add API documentation, security notes and CI checks.

## Acceptance criteria
- Duplicate normalized emails and organization slugs are blocked by database indexes.
- Passwords and refresh tokens are never stored or logged in plaintext.
- Access tokens validate signature, issuer, audience and expiry.
- Refresh rotation, logout, revocation and replay detection are tested.
- Every tenant endpoint requires active membership and explicit permission.
- Changing organization/resource IDs cannot expose another tenant's records.
- Product-specific scopes above are enforced server-side.
- Tests cover unauthenticated requests, inactive users/memberships, permission denial, cross-tenant access, refresh replay and last-owner protection.
- `npm ci`, typecheck, lint, tests, build and Docker smoke checks pass.

## Out of scope
No external SSO, MFA, email delivery, payments, sensor/instrument/AI integrations or legal/regulatory certification is implied. Add those only through separately reviewed integrations and acceptance criteria.

## Next domain milestone
After identity and tenant access, proceed to **facility, product, batch, carrier and shipment registry**.
