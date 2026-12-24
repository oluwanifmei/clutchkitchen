# Clutch Kitchen

Online ordering, catering requests, and owner dashboard for **Clutch Kitchen** — combined into one repository containing the **frontend**, **backend**, **database files**, and **architecture docs**.

## Repository Layout

| Folder | What's inside |
|---|---|
| [`frontend/`](frontend/) | React (Vite) + Tailwind CSS storefront, checkout, tracking, catering, and owner dashboard |
| [`backend/`](backend/) | Node.js / Express API, Supabase PostgreSQL integration, authentication, tests, and active database migrations |
| [`database/`](database/) | Database guide + original [`schema.sql`](database/schema.sql) design schema (links directly to the active migrations in [`backend/supabase/migrations/`](backend/supabase/migrations/)) |
| [`docs/`](docs/) | Architecture plan, build plan, and original system/database/order-flow diagrams |

## Database (Supabase + SQL Migrations)

The **live database** runs on **Supabase (PostgreSQL)**. GitHub stores the SQL files that define its tables and policies—never live customer data or passwords:

- **Active migrations (source of truth):** [`backend/supabase/migrations/`](backend/supabase/migrations/) (9 chronological SQL migrations, including the official 12-item menu)
- **Original reference schema:** [`database/schema.sql`](database/schema.sql)
- See [`database/README.md`](database/README.md) for the full list of migrations and how they map to the app.

## Running Locally

1. Install dependencies once:
   ```bash
   npm.cmd run setup
   ```
2. Copy `backend/.env.example` to `backend/.env.local` and fill in your local Supabase credentials (never commit `.env.local`).
3. Start both backend and frontend together with one command:
   ```bash
   npm.cmd run dev
   ```
   - Frontend: `http://127.0.0.1:5173` (Vite proxies `/api` to the backend)
   - Owner dashboard: `http://127.0.0.1:5173/admin#orders`
   - Backend API: `http://127.0.0.1:3001/api/health`
   - (Or run separately with `npm run dev:backend` and `npm run dev:frontend`.)
   - You can also double-click `clutchkitchen.code-workspace` to open the project in VS Code / Antigravity.
4. Run isolated backend tests (no external database needed):
   ```bash
   npm.cmd run test:backend
   ```

## Deployment (Monorepo Settings)

- **Vercel (Frontend):** Set **Root Directory** to `frontend`. Set `VITE_API_URL` to your deployed backend HTTPS URL (no trailing slash).
- **Render (Backend):** Uses [`backend/render.yaml`](backend/render.yaml) with `rootDir: backend`. Set required environment variables in Render (never commit secrets).

## Security

Secrets and local-only files are excluded via [`.gitignore`](.gitignore): `.env*` (except `.env.example`), `*.pem`, `*.crt`, `node_modules/`, `dist/`, and `supabase/.temp/`.
