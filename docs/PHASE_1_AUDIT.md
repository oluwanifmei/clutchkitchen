# Clutch Kitchen production readiness review

## Decision

Ready for further pre-launch work. Public sales remain on hold until the deployment checks below pass. This was a defensive code, configuration and functional review of the combined repository and connected Supabase schema. It was not an independent penetration test or a production load test.

## Completed

- Frontend production build and npm advisory scans for both packages. No known advisories reported at review time.
- The checkout retains one retry key for an unchanged bank transfer submission while the form remains mounted. The server serializes retries and stores a unique digest plus a payload digest. Matching retries return the existing reference without sending another notification. A changed payload under the same key returns 409. A new tab, a reload, edits or an older client without a key can still produce a separate order.
- Production checkout stops when payments are unavailable. Demo checkout remains local to development. Production API startup requires HTTPS origins, a signing secret of at least 32 characters, database configuration and no Paystack key. The existing Paystack integration is test-only.
- API health checks now exercise the PostgreSQL connection. Default API responses prevent caching, framing and MIME sniffing. Frontend referrers are suppressed. Media endpoints retain their own scoped cache rules.
- The connected backend uses ck_backend without superuser, role creation, database creation or RLS bypass. All 17 public tables have row-level security enabled. Anonymous table grants are SELECT only on categories, available products and active catering packages. No anonymous executable security-definer functions were found in the public schema.
- The migration 20261226172703_transfer_checkout_retry was applied to the connected project. Apply it before releasing the API to another environment.

## Test evidence

- 27 backend tests passed. The database checker verified the runtime role, RLS and checkout retry columns.
- Built frontend in Edge at 390 and 1440 pixels. Tested unavailable payment settings with a simulated storefront response. A single disabled checkout action appeared at both widths.
- Ran backend/scripts/upload-qa.js against the built frontend and Express with rolled-back fixtures. Checked admin photo upload, homepage, About, catering and menu layout, pickup and delivery, bank details, retry reference and conflict, private proof upload, owner confirmation, preparation and fulfilment.
- Ran backend/scripts/recovery-qa.js with simulated mail and temporary accounts. Verified customer and owner resets, session invalidation and expiry at both widths. No bank transactions or real email delivery were tested.
- Reproduce from the root with npm run build:frontend, npm run test:backend and npm run db:check --prefix backend. In backend, with Edge and Playwright available and an isolated test database configured, use node --env-file=.env.local scripts/upload-qa.js and node --env-file=.env.local scripts/recovery-qa.js. Never use real customer credentials in fixtures.

## Before public launch

1. Deploy to staging using HTTPS and same-site storefront/API domains. Set VITE_API_URL at build time and FRONTEND_URL as the exact public origin. Keep VITE_STATIC_PREVIEW off. Configure SPA rewrites. Verify cookies, allowed origins, site security headers, deep links, tracking URL log redaction and password reset links on actual phones.
2. Verify proxy handling and per-customer rate limits on the chosen host, monitoring, alerts and uptime. Perform a capacity check with realistic upload sizes and dashboard polling. The Render blueprint still selects the free instance.
3. Configure private media retention and storage limits, automated backups, and rehearse restoration and migration replay on an isolated database.
4. Verify mail delivery, owner alerts, staff access and recovery. Independently confirm bank details and run a controlled transfer, rejection, cancellation and refund reconciliation with the owner. A screenshot alone cannot confirm settlement.
5. Confirm the menu, delivery areas, fees, service terms and privacy notices. Rerun the full release checklist including promotions, saved items, history, reviews, stories and catering after deployment. Review access to historical data before onboarding staff.
