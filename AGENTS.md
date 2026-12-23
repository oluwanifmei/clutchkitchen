# Instructions for the coding agent (Codex)

Project: Clutch Kitchen website (online ordering + catering requests), built by a CS student for a food business in Nigeria.
Read these first, in this order:
1. docs/ARCHITECTURE.md  (the full plan in text)
2. docs/images/  (01 system, 02 database, 03 order flow, 04 pages and API map)
3. docs/schema.sql  (database tables, source of truth for fields)
4. docs/BUILD_PLAN.md  (what to build, in order)

Rules
- Work ONE step of docs/BUILD_PLAN.md at a time. Stop after each step and summarize what changed and how to test it.
- Stack: React (Vite) + Tailwind CSS frontend, Node.js serverless functions in /api, PostgreSQL (Supabase), deployed on Vercel. Do not add other frameworks without asking.
- Phase 1 payment is MANUAL BANK TRANSFER confirmed by the owner. Do not add Paystack until asked (Phase 2).
- Prices and totals are always calculated on the backend from database prices.
- Only the admin confirm-payment endpoint may set payment_status to 'paid'.
- Never put secrets in code. Use environment variables (see .env.example).
- Mobile first: most customers use phones.
- Explain things in plain language. The owner of this repo is a student learning step by step.
