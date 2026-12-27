# Clutchie setup

1. Create an API key at https://console.groq.com/keys. Review data controls and enable Zero Data Retention in the Groq organisation settings before handling customer traffic.
2. Open backend/.env.local in VS Code. This ignored file belongs on the server only. Add GROQ_API_KEY= followed by the key on the same line. Never put it in a VITE_ variable or commit it.
3. From the repository root run `npm run clutchie:check --prefix backend`. This makes one live test request with a synthetic menu and displays no credentials.
4. Restart the local application using the normal start command. In production set GROQ_API_KEY in the backend host environment and restart the API.
5. Ask for a budget recommendation. The Groq AI label identifies validated provider responses. Checkout, proof of payment, order status and feedback use local workflows. Check menu prices before adding items.

Clutchie sends a menu question, up to six recent AI conversation entries, public kitchen status and menu names and prices. Automated filters catch common private data patterns but cannot catch every detail. Avoid sharing private information. Chat context is in memory on the current page. Customer messages are not saved to the database as chats.

A missing key, timeout, rejected response or provider quota error leaves the local assistant available. The route limits requests per IP and across the running server process. These counters reset on restart. Provider limits also apply.

## Free pilot

Keep the Groq organization on Free. Create a dedicated Clutchie key at https://console.groq.com/keys and store it only in the backend environment. On Render, choose the combined web service, then Environment and add GROQ_API_KEY. Save and restart. Never put the key in the frontend build. Check the current limits at https://console.groq.com/docs/rate-limits. The app also caps requests per running backend process. Limits are shared by visitors.

For a local no-key regression check, build the storefront and run node --env-file=.env.local scripts/clutchie-qa.js from backend with Playwright and Edge available. This uses the connected menu and simulated provider replies on mobile and desktop. Test a live request separately with the check command above. A single stated budget applies to each recommended base dish. Extras, multiple selections and delivery charges are calculated at checkout.
