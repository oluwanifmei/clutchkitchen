# Clutch Kitchen release review

Scope covers the Internal Developer Project Guide (pages 4, 6 and 9), Architecture Design (pages 4–7), architecture drawing and database drawing. The current ordering method is manual bank transfer. A successful local test does not certify a production service.

## Functional requirements

| Guide | Current evidence | Remaining acceptance work |
| --- | --- | --- |
| FR-01 | Home, services, business profile and About & Contact are present. | Confirm opening hours, pickup directions and each delivery zone with the owner. |
| FR-02 | Menu has categories, search, price, description, photos and availability filtering. | Check each real food photo and price against the kitchen menu. |
| FR-03 | Browser bag supports additions, quantity changes, removal and totals. | Check on physical devices and after availability changes during checkout. |
| FR-04–05 | Checkout captures customer and fulfilment details. Express prices the submitted items. Orders preserve references and historical line prices. | Confirm the bank recipient independently and reconcile a controlled payment before public orders. |
| FR-06 | Catering collects event details, guests, service needs and contact information. Requests are subject to review. | Walk a request through with staff, including date availability. |
| FR-07 | Admin manages categories, products, prices, visibility and images. | Verify final catalogue with staff. |
| FR-08 | Protected owner dashboard reviews receipts and confirms and advances orders. | Test late deposits and train owners on the resolution steps below. A screenshot is never evidence of settlement by itself. |
| FR-09 | Staff record a quote, notes and status. | Sending the quote, customer acceptance and deposit collection are manual. No integrated customer approval or deposit checkout was verified. |
| FR-10 | Backend validation, role checks, authentication and private receipt routes exist. | Test production access, rate limits, session expiry and error handling. |

## Differences from the drawings

All eight core tables were found in Supabase. Categories and products provide the catalogue. Customers, orders and order_items retain purchases. Catering_packages and catering_requests store offers and enquiries. Admins supports owner access. Additional tables support sessions, settings, reviews and images.

- Orders use order_number for the payment reference. The separate payment_reference column in the drawing is absent.
- The package editor supports minimum and maximum guests and an optional starting price per package. The customer still needs a final quote.
- The backend uses Express with a combined admin dashboard response and POST actions. Several URLs and methods differ from the sample API map.
- Paystack is test-only and currently disabled. The bank transfer path uses manual confirmation. Decide whether automated checkout is required for launch.
- Menu uploads can use database storage. Cloudinary delivery is unverified. Private receipts must stay out of the public catalogue.
- The notification helper prepares a WhatsApp link. It does not automatically send WhatsApp messages. Verify actual email delivery for orders, receipts and catering.

## Before accepting public traffic

1. Confirm real prices, service hours, delivery areas and fees. Reconcile the receiving account and train staff to check deposits.
2. Agree on dispute and late transfer handling. Agree on a retention period for receipts and personal details.
3. Check Vercel and Render configuration, production secrets, HTTPS, cookie behaviour, domain and allowed origins. Test the deployed checkout and private uploads from a separate browser.
4. Verify error monitoring and backup restoration. Exercise slow connections, retry behaviour, keyboard navigation and physical iOS and Android devices.
5. Demonstrate the complete flow to the owner and record acceptance before launch.
## Notification readiness

- Set RESEND_API_KEY and EMAIL_FROM in the backend environment. Use a verified sending address and set FRONTEND_URL to the HTTPS storefront origin. Restart the backend. The business settings panel reports configuration only.
- In Admin → Business info confirm the private owner email and public WhatsApp contact. The private owner WhatsApp field is reserved for owner links, never published as the customer destination.
- WhatsApp uses click-to-chat. Open the draft in tracking, the enquiry confirmation or an admin order or enquiry, verify the recipient and contents, then send manually. No automatic WhatsApp service is enabled.
- Customer email is optional. Order receipts and paid status updates use the checkout email. Catering acknowledgements and changed quotes or statuses use the enquiry email. Owner alerts cover new transfer orders, payment notices, enquiries and feedback.
- Email is best effort. A provider failure does not undo the order or automatically retry. Check server warnings and provider delivery logs. Keep the owner dashboard open for operational alerts.
- From backend run node --env-file=.env.local scripts/notification-qa.js against a configured test database. The script intercepts outbound messages and rolls back database rows. Before launch test delivery to authorized real inboxes, including spam placement and HTTPS tracking links.

## Resolving bank transfer orders

- Check deposits directly in the bank. If a receipt is unclear, choose Reject payment proof and explain what is missing. Tracking requests a new screenshot without asking the customer to pay again.
- If funds arrived, confirm payment before cancellation. Cancelling an unpaid order closes it without refunding. Cancelling a verified active order creates a pending full refund.
- Return funds through the bank first. Record the full refund against the cancelled or completed order, enter the private bank reference, and confirm the exact amount. The app never moves money. Reasons are visible to the customer. Keep private information out of reasons.
- Pending and completed refunds are excluded from verified sales. The dashboard separately flags pending refunds. Tracking polls every 15 seconds.
- From backend, run node --env-file=.env.local scripts/upload-qa.js --resolutions with Playwright and Edge after building the frontend. Run scripts/notification-qa.js separately to avoid concurrent fixture locks.
