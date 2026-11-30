# ColdChainX

**Temperature-Controlled Logistics & Cold-Chain Traceability Platform**

ColdChainX supports pharmaceutical distributors, food logistics operators, cold-storage facilities and quality teams coordinating temperature-sensitive shipments and custody events.

## Milestone 1 — Enterprise foundation
- npm workspaces with React + TypeScript + Vite frontend and Express + TypeScript API
- MongoDB/Mongoose connection configuration and Zod environment validation
- Helmet, explicit CORS origin, bounded JSON parsing and centralized error handling
- Versioned API, health endpoint and API tests
- Dockerfiles, Docker Compose and GitHub Actions CI
- Responsive cold-chain operations dashboard shell

## Local development
Requirements: Node.js 20.18+ and MongoDB 7+.

```bash
cp .env.example .env
npm install
npm run dev
```
Web: http://localhost:5173  
API: http://localhost:4000/api/v1  
Health: http://localhost:4000/api/v1/health

Or run `docker compose up --build`.

## Validation
```bash
npm run typecheck
npm test
npm run build
```

## Security and product boundaries
This milestone does not implement authentication, organization membership, RBAC, tenant isolation, shipment/lot records, carrier or warehouse partner access, live sensor ingestion, temperature excursion decisions, quarantine/release workflows or regulatory certification. Milestone 2 must establish server-derived tenant identity and explicit partner grants before tenant data is introduced. No live logistics or device data is included; no automated product-release decision is made.
