# Clutch Kitchen pilot on Render and Resend

## Free Render pilot

1. In Render, choose New → Blueprint and connect the combined clutchkitchen GitHub repository on main. Select the root render.yaml. Review the single Free web service before creating it. The older backend/render.yaml is for API-only deployments with a separately hosted frontend.
2. Copy DATABASE_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and SUPABASE_CA_PEM from the private backend/.env.local into the matching Render settings. Render generates JWT_SECRET. Keep keys out of GitHub, screenshots and VITE_ variables. Add GROQ_API_KEY separately if available. Leave PAYSTACK_SECRET_KEY unset.
3. Render builds React and Express together. The temporary Render HTTPS URL serves both. Leave FRONTEND_URL unset on the initial pilot so the API uses RENDER_EXTERNAL_URL. Do not set VITE_API_URL, VITE_BASE or VITE_STATIC_PREVIEW. Keep only one free web service running for the pilot.
4. Check /api/health, /menu, /checkout, /admin and /reset-password over HTTPS. Test login, cookies and request limits from more than one device. Confirm the host's reverse proxy configuration and client addresses before relying on per-IP limits. The combined website can take about a minute to wake after 15 minutes of inactivity. Render advises against production use of free instances. See [free service limits](https://render.com/docs/free).
5. After purchasing a domain, add it in Render Settings → Custom Domains, copy Render's DNS records to the registrar, verify HTTPS, and set FRONTEND_URL to the primary HTTPS origin without a trailing slash. Use that canonical address for sign-in and recovery. Preserve all existing mail records.

## Resend

1. Use a business-controlled [Resend account](https://resend.com/domains) on the free plan. Add a subdomain you own, for example mail.clutchkitchenventures.com.ng only after confirming that spelling and registration. Add the exact verification records Resend shows. Wait for verification. Keep link tracking disabled for private tracking and reset links.
2. Create a [sending-only API key](https://resend.com/api-keys) scoped to the verified domain. In Render Environment add RESEND_API_KEY and EMAIL_FROM. Use a plain address such as orders@mail.clutchkitchenventures.com.ng on the verified domain. Never set a Gmail address as the sender. EMAIL_REPLY_TO and OWNER_ALERT_EMAIL are set to the kitchen Gmail inbox. Dashboard → Business info → Owner alert email takes priority over OWNER_ALERT_EMAIL.
3. Redeploy. For a local configuration check, enter the corresponding settings in backend/.env.local and run npm run email:check --prefix backend. For a [Resend test address](https://resend.com/docs/dashboard/emails/send-test-emails) run npm run email:check --prefix backend -- --sandbox. It sends a synthetic message only to delivered@resend.dev. Neither command proves delivery to a real inbox. Keep local FRONTEND_URL blank for normal HTTP development. Use the HTTPS site setting only for the hosted server or a separate configuration check.
4. Verify actual receipt and spam placement with controlled test accounts before launch. Review Resend logs for bounces and quota errors. Account recovery requires a configured sender and HTTPS. Notifications are best effort with one retry for transient failures using the same idempotency key. There is no durable queue. Orders and owner decisions remain visible in the dashboard if email fails.
5. Watch [Resend quotas](https://resend.com/docs/knowledge-base/account-quotas-and-limits). A typical completed order with a customer email and owner alerts uses seven sends. Allow headroom for recovery, resubmissions, welcome messages, reviews and catering. Do not use this account for bulk marketing.

## Reproduce checks

Build with npm run build:frontend and run npm run test:backend. From backend, use node --env-file=.env.local scripts/render-qa.js for local combined-site checks. Use scripts/notification-qa.js and scripts/recovery-qa.js with the same Node flags against a test database for simulated email and rolled-back fixtures. Recovery QA requires Playwright and Edge.
