# WebLabs

Project related Web Based AI.

---

# LUMIVO – Room Designer & Commerce Platform

LUMIVO is a monorepo-based commerce platform with a customer-facing storefront, administration dashboard, backend API, and shared pricing engine.

## Project Structure

| Component | Path | Technology |
|---|---|---|
| Storefront | `apps/storefront` | React, TypeScript, Vite |
| Admin Dashboard | `apps/admin` | React, TypeScript, Vite |
| Backend API | `apps/api` | Node.js, Express, TypeScript |
| Pricing Engine | `packages/pricing` | TypeScript |
| Database | `apps/api/prisma` | PostgreSQL, Prisma |

## Development URLs

- Storefront: http://localhost:5173
- Admin: http://localhost:5174
- API: http://localhost:4000

## Key Features

- Customer registration and authentication.
- Product and shade configuration.
- Shopping cart and checkout.
- Customer order history.
- Admin order management.
- Order approval and rejection.
- Proforma invoice generation and PDF downloads.
- Google Sheets order synchronization.
- Customer-specific order and invoice access.

## Technology Stack

- Frontend: React, TypeScript, Vite.
- Backend: Node.js, Express.
- Database: PostgreSQL.
- ORM: Prisma.
- Integration: Google Apps Script and Google Sheets.
- Version Control: Git and GitHub.

## Local Development

Run the following commands from the project root:

```powershell
npm install
npm run dev
```

For individual services:

```powershell
npm run dev -w @lumivo/api
npm run dev -w @lumivo/admin
npm run dev -w @lumivo/storefront
```

## Validation

```powershell
npm run typecheck
npm run build
```

## Repository Structure

```text
LUMIVO/
  apps/
    api/
    admin/
    storefront/
  packages/
    pricing/
```

**Note:** Environment variables, credentials, and private configuration files must not be committed to GitHub.

---

WebLabs – Company Project Repository.