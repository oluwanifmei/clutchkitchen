# Clutch Kitchen Express API

Run npm ci, copy .env.example to .env.local if absent and run npm run dev. The local API uses 127.0.0.1:3001. Use npm test for isolated tests. Render uses render.yaml and npm start. Set FRONTEND_URL to the exact frontend origin without a trailing slash.

## Catalog

The customer menu reads products, active catering packages and public business details from PostgreSQL through GET /api/storefront. GET /api/products, /api/catering-packages and /api/health also support the storefront. The official menu migration (`supabase/migrations/20261224010000_official_menu.sql`) seeds 12 priced choices and is applied to the connected London database. It preserves historical product rows and hides only the named sample-catalog items.

The runtime database role is intentionally restricted and cannot apply every catalog migration operation. For a fresh project or a reset database, apply the SQL migration using the Supabase project owner before launching the app. Do not broaden the runtime role or put database-owner credentials in the frontend.

## Test payments

Configure DATABASE_URL with a trusted pooled server role and URL-encoded password. Use npm run db:check to check the nine tables. Set SUPABASE_CA_PEM if needed for certificate verification. Never expose server credentials in Vite. Configure PAYSTACK_SECRET_KEY with an sk_test_ key only. Set PAYSTACK_WEBHOOK_SECRET when using Paystack-Signature. Otherwise the handler expects x-paystack-signature. Register the public HTTPS endpoint /api/payments/webhook in test mode. Restart after changes.

POST /api/payments/initialize validates the basket and creates a pending order before redirecting to hosted checkout. Only the signed webhook plus server verification can confirm a test payment. GET /api/orders/:reference returns limited status information. Test with synthetic customer data only. 

## Operations

Set a random JWT_SECRET with at least 32 characters on the server. The admin screen signs in through POST /api/admin/login. A valid short-lived bearer token is required for the dashboard and all administrative writes. Reloading signs out of the UI. Tokens expire after 30 minutes. The Windows profile that provisioned the owner account can run ./copy-admin-password.ps1 from PowerShell to copy the generated password from its encrypted local file. Clear the clipboard after use.

The backend_access migration creates a restricted role without a login. The London instance has been separately provisioned for login. Never commit role passwords. Separate test and production databases before launch. Do not use real customer data in test mode.

POST /api/catering-requests stores an enquiry. The owner can manage products, quotes and paid order progress. No external notifications are sent.

## Integration tests

scripts/integration.js and scripts/browser-qa.js use real database writes and mock Paystack only. Use an isolated test project and supply the test administrator JSON with email and password via stdin, never command arguments. Browser QA requires Playwright, Edge, and the local Vite app. Remove the synthetic data identified by the printed QA marker after testing. npm test requires no external services.

Use Change password beside Sign out to set a new owner password. The encrypted bootstrap file only contains the original password. Changing a password invalidates existing sessions and does not update that file.

GET /api/storefront reads the public catalog, active packages and allowlisted business details in one PostgreSQL snapshot. It requires DATABASE_URL. scripts/storefront-qa.js uses the existing administrator JSON input format and Playwright Edge against the local Vite site. It runs dashboard and customer checks using a dedicated transaction and rolls back test records. Pass --operations for fulfilment, payment filters, quotes and reporting. Sequence numbers may advance.
