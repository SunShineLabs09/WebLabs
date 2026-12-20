# LUMIVO — Release-candidate status

**Build type:** secure local-development / demonstration release candidate. This is not a production-ready commerce deployment.

## Included and present in this archive
- React + TypeScript + Vite storefront with the LUMIVO design, custom shade configurator and server-calculated demo quote.
- Separate cart page, cart persistence in browser storage, quantity changes and removal.
- Horizontal category navigation / dropdown styling from the submitted project.
- Express API with health, product catalogue, server-side pricing and custom-shade quote routes.
- PostgreSQL + Prisma schema for categories, products, coupons, orders, order items and admin users.
- Admin app currently provides a read-only product catalogue / API status view.
- Seed data now covers all eight requested categories: zebra blinds, roller blinds, vertical blinds, Venetian blinds, custom doors, ready-made doors, curtains and blackout curtains. Each seeded item is marked as demo data and has illustrative pricing.
- Shared pricing library uses integer paise and includes unit tests.

## Not implemented — do not treat these as working features
- Customer registration, login, password reset, customer sessions or account pages.
- Server-persisted cart and checkout/order creation workflow.
- Razorpay test-mode order creation, payment signature verification, webhook handling or refunds.
- GST administration UI, place-of-supply logic, CGST/SGST vs IGST, invoice numbering, immutable tax snapshots or PDF tax invoices.
- Admin authentication/authorization, product editing, order management, approval workflow or fulfilment workflow.
- Google Sheets production export / synchronization.
- Live product photography, complete product detail pages, and production-approved catalogue / manufacturing price matrix.

These items require additional implementation and verification. Payment and tax features are deliberately not represented as operational when they are not present in the source code.

## Demo catalogue
`apps/api/prisma/seed.ts` seeds eight categories and sixteen sample products. All records are `isDemo = true`; prices and tax rates are placeholders only. Product tax rates must be confirmed against the correct HSN classification by the business/tax professional before sale.

## Security changes in this handoff
- Removed the uploaded `apps/api/.env` from the release archive.
- Removed generated `dist` output and `node_modules`; these are recreated locally.
- Environment files contain placeholders, not the uploaded database credential.
- Demo admin seeding now requires an explicit email and a password of at least 16 characters.
- Never commit `.env` files, gateway secrets, Google service-account keys or production credentials.

## Verification
The uploaded archive's prebuilt dependencies were not portable in this Linux verification environment: workspace symlink resolution failed for `@lumivo/pricing`, and the archived Prisma executable returned permission denied. Therefore a clean typecheck/build has **not** been certified in this environment. Run the Windows commands in `FINAL-HANDOFF.md` after `npm install`.
