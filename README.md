# LUMIVO

Monorepo for the LUMIVO commerce platform. **Phase 1: foundation only.**

| Part | Path | Stack | Dev URL |
| --- | --- | --- | --- |
| Storefront | `apps/storefront` | React 19 + TypeScript + Vite | http://localhost:5173 |
| Admin | `apps/admin` | React 19 + TypeScript + Vite | http://localhost:5174 |
| API | `apps/api` | Node.js + Express 5 + TypeScript | http://localhost:4000 |
| Pricing engine | `packages/pricing` | TypeScript, Vitest | (library) |
| Database | `docker-compose.yml` | PostgreSQL 16 + Prisma 6 | localhost:5432 |

## Prerequisites (Windows 11)

- **Node.js 22 LTS** (20.11+ works). Check with `node -v`.
- **Docker Desktop** (WSL 2 backend) running. Check with `docker --version`.
- **VS Code** (install the recommended extensions when prompted).

## First-time setup

Run these in the VS Code terminal (PowerShell) from the repo root. Full walkthrough with expected output is in "Commands" below.

```powershell
npm install
npm run setup:env
npm run db:up
npm run db:migrate
npm run db:seed
npm test
npm run dev
```

## Commands

| Command | What it does |
| --- | --- |
| `npm install` | Installs all workspaces, builds the pricing package, generates the Prisma client. |
| `npm run setup:env` | Creates each missing `.env` from its `.env.example`. Never overwrites. |
| `npm run db:up` | Starts PostgreSQL in Docker and waits until it is healthy. |
| `npm run db:down` | Stops PostgreSQL (data is kept in a Docker volume). |
| `npm run db:logs` | Follows PostgreSQL logs. |
| `npm run db:migrate` | Applies all migrations (`prisma migrate deploy`). |
| `npm run db:seed` | Loads the demo data. Safe to re-run. |
| `npm run db:reset` | **Destroys** all data, re-applies migrations, re-seeds. |
| `npm run db:studio` | Opens Prisma Studio, a browser UI for the data. |
| `npm run db:generate` | Regenerates the Prisma client. |
| `npm test` | Runs the pricing engine unit tests. |
| `npm run typecheck` | Type-checks every workspace. |
| `npm run build` | Production builds of the pricing package, API, storefront and admin. |
| `npm run dev` | Starts API, storefront and admin together. |
| `npm run dev:api` / `dev:storefront` / `dev:admin` | Starts one app on its own. |

To create a **new** migration after editing `apps/api/prisma/schema.prisma`:

```powershell
npm run db:migrate:dev -w @lumivo/api -- --name describe_your_change
```

## Environment files

| File | Used by | Purpose |
| --- | --- | --- |
| `.env` | Docker Compose | Postgres user, password, database, host port |
| `apps/api/.env` | API, Prisma, seed | `DATABASE_URL`, port, CORS, pricing config, demo admin |
| `apps/storefront/.env`, `apps/admin/.env` | Vite | Optional API proxy target |

`.env` files are git-ignored. Only the `.env.example` files are committed. If you change the Postgres credentials or port in the root `.env`, change `DATABASE_URL` in `apps/api/.env` to match.

## Project structure

```
LUMIVO/
  apps/
    api/          Express API, Prisma schema, migrations, seed
    storefront/   Customer-facing React app
    admin/        Back-office React app (separate from the storefront)
  packages/
    pricing/      Shared pricing engine + unit tests
  scripts/        Cross-platform helper scripts
  docker-compose.yml
  README.md
  STATUS.md
```

## API (Phase 1)

| Method | Path | Description |
| --- | --- | --- |
| GET | `/health` | API and database status |
| GET | `/api/products` | Active products (optional `?category=<slug>`) |
| GET | `/api/products/:slug` | One product |
| POST | `/api/pricing/quote` | Server-side price quote, see below |

Example quote request:

```powershell
curl.exe -X POST http://localhost:4000/api/pricing/quote -H "Content-Type: application/json" -d "{\"items\":[{\"sku\":\"DEMO-LAMP-001\",\"quantity\":1}],\"couponCode\":\"DEMO10\"}"
```

Prices always come from the database; the client only sends SKUs and quantities.

## Pricing engine

`packages/pricing` is a pure, deterministic library shared by the API and both frontends.

- All money is **integer minor units** (paise). Floats are rejected.
- Tax rates are **basis points** (1800 = 18%). Tax mode is `inclusive` (default) or `exclusive`.
- Coupons: `PERCENT` (basis points) or `FIXED` (minor units), with an optional minimum subtotal. The discount is capped at the subtotal and split across lines by the largest-remainder method, so line discounts always sum exactly to the total discount.
- Rounding is half-up, applied per line.
- Shipping is a flat rate, waived when the post-discount amount reaches the free-shipping threshold. Shipping is not taxed in Phase 1.

Tests live next to the source in `packages/pricing/src/*.test.ts`.

## Demo data

Everything the seed creates is demo data: product names start with `[DEMO]`, SKUs start with `DEMO-`, and rows have `isDemo = true`. Prices and tax rates are illustrative placeholders, not real LUMIVO pricing. The seed also creates a demo admin (`demo-admin@lumivo.local`, password from `SEED_ADMIN_PASSWORD`); there is no login in Phase 1.

## Troubleshooting

- **`docker` command not found / daemon not running**: start Docker Desktop and wait until it says "Engine running".
- **Port 5432 already in use** (a local PostgreSQL on Windows is common): set `POSTGRES_PORT=5433` in the root `.env`, update the port in `DATABASE_URL` in `apps/api/.env`, then run `npm run db:up` again.
- **`P1001: Can't reach database server`**: run `npm run db:up` and check `docker ps` shows `lumivo-postgres` as healthy.
- **`EPERM` while running `prisma generate` on Windows**: stop `npm run dev` (it holds the Prisma engine file open), then rerun.
- **Port 5173/5174/4000 already in use**: the Vite apps use `strictPort`, so they fail instead of silently moving. Stop whatever holds the port.
- **PowerShell blocks `npm`/scripts**: run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once.
- **Storefront/admin shows "Could not load products"**: the API is not running, or the database is not migrated and seeded.
