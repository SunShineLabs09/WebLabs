# LUMIVO final handoff — read before running

## Important scope note
This package is a cleaned, secure local-development release candidate based on the supplied ZIP. It includes the working storefront/cart/configurator foundation and the eight-category demo catalogue. It does **not** yet contain a complete customer commerce lifecycle. See `STATUS.md` for the exact implemented / unimplemented boundary. Do not enable real sales or accept real payments from this build.

## Windows 11 setup
1. Extract this ZIP to a new folder, for example `D:\SST\LUMIVO-FINAL`.
2. Install Node.js 22 LTS and PostgreSQL 16+ (or Docker Desktop if you prefer the included Compose setup).
3. Open PowerShell in the extracted project root.
4. Run:

```powershell
npm install
npm run setup:env
```

5. Open `.env` and `apps\api\.env`. Set the **same unique local PostgreSQL password** in both files. Set `SEED_ADMIN_EMAIL` and a unique `SEED_ADMIN_PASSWORD` of at least 16 characters in `apps\api\.env`. Do not reuse any credential from the uploaded archive or previous chats.
6. Start PostgreSQL. With Docker Desktop:

```powershell
npm run db:up
```

7. Apply the existing Prisma migrations and seed the demo catalogue:

```powershell
npm run db:migrate
npm run db:seed
```

8. Verify and start:

```powershell
npm test
npm run typecheck
npm run build
npm run dev
```

Storefront: http://localhost:5173  
Admin read-only catalogue: http://localhost:5174  
API health: http://localhost:4000/health

## If you use an existing local PostgreSQL service
Do not start Docker on the same port. Set the root `.env` `POSTGRES_PORT` only if using Docker, and make `DATABASE_URL` in `apps/api/.env` point to the actual local PostgreSQL port and credentials.

## Security checklist before any deployment
- Rotate the database password previously used with the uploaded project.
- Use a managed database and a least-privilege DB account.
- Set `NODE_ENV=production`, exact CORS origins, HTTPS, secure cookie/session settings and rate limiting.
- Add proper customer/admin authentication and authorization before exposing admin routes.
- Keep Razorpay key secret, webhook secret and Google credentials server-side only. Never add them to `VITE_*` variables.
- Complete payment order creation, signature verification and webhook idempotency before accepting money.
- Complete GST configuration, HSN validation, invoice snapshots and invoice PDF generation before issuing tax invoices.
- Replace all demo products, images, prices, stock and tax classifications with approved business data.
- Configure backups, monitoring, privacy policy, terms, shipping, cancellation and refund policies.

## Current route / feature boundaries
- API routes currently include `/health`, `/api/products`, `/api/pricing/quote` and `/api/shades/quote`.
- The admin interface is read-only. A seeded admin user does not imply that a secure admin login exists.
- Payment choices shown in the storefront are a preview only; no money is collected.
- The cart persists in browser storage; checkout/order creation is not connected.
