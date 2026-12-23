# Build plan (do one step at a time, test, then continue)

Step 1. Project setup: Vite + React + Tailwind, `/api` folder, `lib/`, `.env.example`, deploy an empty page to Vercel (Hobby for development). Test: the page loads on the Vercel URL.
Step 2. Database: create a Supabase project, run `docs/schema.sql`, add sample categories and products. Add `lib/db.js` with the pooled connection. Test: a health endpoint returns rows.
Step 3. Menu: `GET /api/products`; Home and Menu pages with product cards, mobile first. Test: menu shows real data.
Step 4. Cart: cart context (browser only), cart drawer, quantity controls, total preview.
Step 5. Checkout and orders: `POST /api/orders` with backend price calculation and `unit_price` saving; Checkout page. Test: order and order_items appear in Supabase with the correct total.
Step 6. Pay by transfer page: `/pay/:orderNumber`, bank details from `settings`, countdown, proof upload to Cloudinary, "I have paid" button.
Step 7. Order tracking: `GET /api/orders/:number`, `/track` page, auto-refresh.
Step 8. Admin login: `POST /api/admin/login`, JWT, bcrypt, protected admin routes and layout. Seed one admin.
Step 9. Admin orders: list, view proof, confirm payment, change status. Test the full flow end to end.
Step 10. Notifications: owner alert (WhatsApp link + email) on new order and on proof upload; customer receipt email.
Step 11. Admin menu manager and settings: add, edit, hide items, upload photos, bank details.
Step 12. Catering: packages, request form, admin catering page with quotes and statuses.
Step 13. Expiry job: cron function that expires unpaid orders after 30 minutes.
Step 14. Polish and testing: mobile layout, slow network, error messages, security checklist, real-phone test.
Step 15. Launch: owner upgrades Vercel to Pro, custom domain, set production env vars, owner training.

Phase 2 (later, only when asked): Paystack automatic payments, customer accounts, discount codes, sales reports.
