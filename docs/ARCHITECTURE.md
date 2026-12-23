# Clutch Kitchen: Architecture (text version of the images)

Images: `images/01-system-architecture.png`, `02-database-tables.png`, `03-order-flow.png`, `04-pages-and-api-map.png`.

## 1. Goal
Customers browse the menu, order, and pay by bank transfer. They can also send catering requests. The owner manages menu, orders, payment confirmation and catering quotes from a private admin page.

## 2. Users
- Customer: public, no login. Tracks an order with its order number.
- Owner/Admin: logs in with email and password.

## 3. Stack and hosting
| Part | Choice |
|---|---|
| Frontend | React (Vite) + Tailwind CSS, on Vercel |
| Backend | Node.js serverless functions in `/api`, on Vercel |
| Database | PostgreSQL on Supabase (use the pooled connection string) |
| Images | Cloudinary (food photos and payment proof screenshots) |
| Email | Resend or Nodemailer |
| WhatsApp | click-to-chat link first; WhatsApp Business API later |
| Payment (Phase 1) | Manual bank transfer, confirmed by the owner |
| Payment (Phase 2, later) | Paystack with automatic confirmation |

Note: Vercel Hobby is for personal, non-commercial use. Use it while building. The live business site needs the Vercel Pro plan (check current pricing).

## 4. Proposed folder structure
```
clutch-kitchen/
  AGENTS.md  README.md  .env.example
  docs/              (this folder)
  api/               (Vercel serverless functions)
    products.js
    orders/index.js              POST create order
    orders/[number]/index.js     GET track order
    orders/[number]/proof.js     POST payment proof
    catering-packages.js
    catering-requests.js
    admin/login.js
    admin/orders/...             list, confirm-payment, status
    admin/products/...  admin/categories/...
    admin/catering-requests/...  admin/catering-packages/...
    admin/settings.js
    cron/expire-orders.js        cancels unpaid expired orders
  lib/               db.js, auth.js (JWT, bcrypt), notify.js, validate.js, cloudinary.js
  src/               React app
    pages/  components/  context/ (cart)  api/ (fetch helpers)
  public/
```

## 5. Order flow (Phase 1, bank transfer)
1. Customer opens site; frontend asks `GET /api/products`; backend reads the database.
2. Customer adds items to the cart (browser only).
3. Checkout sends name, phone, delivery or pickup, address and cart items to `POST /api/orders`.
4. Backend loads real prices from the database, calculates the total, creates the customer, the order (`status=received`, `payment_status=awaiting_payment`, `payment_expires_at=now+30min`) and order_items (saving `unit_price`). Returns the order number.
5. Frontend goes to `/pay/:orderNumber` and shows the owner's bank details (from `settings`), the exact total, the order number as the transfer reference, and a countdown.
6. Customer pays in OPay or a bank app, uploads a screenshot (optional), taps "I have paid". Backend saves proof URL, sets `payment_status=proof_uploaded`, alerts the owner (WhatsApp + email).
7. Owner checks the bank app, opens `/admin/orders`, taps Confirm. `PATCH /api/admin/orders/:id/confirm-payment` sets `payment_status=paid` and `status=confirmed`.
8. Customer's pay and track pages show "Payment confirmed" (poll every ~15 seconds, or refresh).
9. Owner updates status: preparing, out_for_delivery or ready_for_pickup, completed. Customer sees it on `/track`.
10. If unpaid after 30 minutes: scheduled cleanup sets `payment_status=expired` and `status=cancelled`.

## 6. Catering flow
Customer submits the form (event date, guests, location, notes, optional package) to `POST /api/catering-requests` (status `new`, owner alerted). Owner reviews, sets `quote_amount`, status `quote_sent`; customer is contacted by WhatsApp or email. Later statuses: `accepted`, `deposit_paid`, `completed` or `declined`. In Phase 1 the deposit is paid by bank transfer and marked by the owner.

## 7. Statuses
- orders.status: received, confirmed, preparing, out_for_delivery, ready_for_pickup, completed, cancelled
- orders.payment_status: awaiting_payment, proof_uploaded, paid, expired
- catering_requests.status: new, quote_sent, accepted, deposit_paid, completed, declined

## 8. API summary (full table in image 04)
Public: `GET /api/products`, `POST /api/orders`, `GET /api/orders/:number`, `POST /api/orders/:number/proof`, `GET /api/catering-packages`, `POST /api/catering-requests`.
Admin (JWT required): `POST /api/admin/login`, `GET /api/admin/orders`, `PATCH /api/admin/orders/:id/confirm-payment`, `PATCH /api/admin/orders/:id/status`, products and categories CRUD, catering requests list and update, catering packages CRUD, `GET/PATCH /api/admin/settings`.

## 9. Security and rules
- Hash admin passwords with bcrypt. Protect every `/api/admin/*` route with a JWT check.
- Validate all input on the backend.
- Totals come from database prices, never from the browser.
- Only confirm-payment may set `paid`.
- Secrets live in environment variables only.
- The public order endpoint must not reveal other customers' data. Tracking by order number returns only status, items and payment state.
- Rate-limit order creation and proof upload to reduce spam.
- Because the order number is the only key for tracking, make it hard to guess (for example CK-8 random characters).

## 10. Open questions for the owner
Budget and deadline; delivery areas and fees; bank account details; logo and colors; professional food photos; Vercel Pro and domain cost; catering quote set manually (recommended).
