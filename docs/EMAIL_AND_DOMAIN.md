# Kitchen email and domain setup

## Gmail

1. Sign into the kitchen Google account. Enable [2-Step Verification](https://myaccount.google.com/signinoptions/two-step-verification), then create a [Google app password](https://myaccount.google.com/apppasswords) named Clutch Kitchen. If the option is missing, check [Google eligibility](https://support.google.com/accounts/answer/185833).
2. In the private backend/.env.local file, set GMAIL_USER to the kitchen Gmail address and GMAIL_APP_PASSWORD to the generated 16-character value. Never use the normal Google password. Keep both settings on the backend. Never use a VITE_ prefix for credentials.
3. From the combined project folder run `npm run email:check --prefix backend`. This checks SMTP login without sending mail. A missing HTTPS origin is reported separately. Gmail takes precedence over Resend when both are configured.
4. For production enter these same private settings in the backend host's environment. Restart the API when values change. Revoke the app password in Google if it is exposed.

## Website domain

1. A deployed HTTPS site address works before you buy a custom domain. For a custom name, check availability, first-year cost and renewal price with a registrar. Keep registration in a business-controlled account with two-step verification.
2. In the storefront Vercel project open Settings → Domains. Add the chosen domain and its www version, choose the primary one and redirect the other. At the registrar enter only the DNS records Vercel displays for those names. Preserve existing mail records. Follow [Vercel's guide](https://vercel.com/docs/domains/working-with-domains/add-a-domain).
3. Wait until HTTPS works. Ensure /reset-password serves the storefront and /api/account/session reaches the Express backend through a same-origin API proxy. The frontend rewrite alone does not connect the API.
4. Set FRONTEND_URL on the hosted backend to the exact primary HTTPS origin without a trailing slash. Keep the local development origin unchanged. Run the email check in the hosted environment and restart the backend.
5. Test with a controlled customer account first. Request a reset, check the sender and link domain, set a new password, check the old session is revoked and confirm the link cannot be used again. Verify the owner can receive email before relying on recovery.

Website DNS does not change the sender address. Gmail sends as the kitchen Gmail address. Sending from a custom address requires a mailbox or verified sending service for that domain.
