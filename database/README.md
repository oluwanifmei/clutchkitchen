# Clutch Kitchen Database

The live database is hosted on **Supabase (PostgreSQL)**. This folder gives you one clear place to understand the database schema while keeping a single source of truth for Supabase CLI migrations.

## Active SQL Migrations (Source of Truth)

All 9 migrations live in [`../backend/supabase/migrations/`](../backend/supabase/migrations/) (so Supabase CLI tools inside `backend/` keep working without duplicate SQL files):

1. [`20261222150226_initial.sql`](../backend/supabase/migrations/20261222150226_initial.sql) — Core tables and initial schema
2. [`20261222150322_sample_catalog.sql`](../backend/supabase/migrations/20261222150322_sample_catalog.sql) — Sample catalog products and catering packages
3. [`20261222150459_checkout_options.sql`](../backend/supabase/migrations/20261222150459_checkout_options.sql) — Checkout options
4. [`20261222151324_backend_access.sql`](../backend/supabase/migrations/20261222151324_backend_access.sql) — Restricted backend database role/policies
5. [`20261222152602_admin_password_change.sql`](../backend/supabase/migrations/20261222152602_admin_password_change.sql) — Admin password change support
6. [`20261222153143_storefront_profile.sql`](../backend/supabase/migrations/20261222153143_storefront_profile.sql) — Public business profile settings
7. [`20261222174425_public_contact_email.sql`](../backend/supabase/migrations/20261222174425_public_contact_email.sql) — Editable public contact email
8. [`20261222180603_storefront_accounts.sql`](../backend/supabase/migrations/20261222180603_storefront_accounts.sql) — Customer accounts and shared sessions
9. [`20261224010000_official_menu.sql`](../backend/supabase/migrations/20261224010000_official_menu.sql) — Official 12-item menu, category display order, and catering descriptions

The official-menu migration keeps historical product rows for existing orders and hides only the named sample-catalog products. The connected London database has this migration applied.

## Original Design Schema

- [`schema.sql`](schema.sql) — The original planned SQL schema from the architecture docs (kept for reference).

## Verifying Connectivity

From `backend/` (with `DATABASE_URL` configured in `backend/.env.local`), run:

```bash
npm run db:check
```
