# Garnprjón operations notes

## One-time Supabase setup

1. Create project at supabase.com → New project → region **eu-central-1 (Frankfurt)**.
   Record: Project URL and the **publishable key** (`sb_publishable_...`, Settings → API keys).
   Use the new-style keys, not the legacy anon/service_role JWTs (those are deprecated,
   removal planned for late 2026). NEVER put the secret key (`sb_secret_...`) in the app or repo.
2. SQL editor → run `supabase/migrations/0001_init.sql`.
3. Authentication → Providers:
   - **Email**: enabled, "Confirm email" OFF (magic link IS the confirmation). Passwords are never used.
   - **Google**: create an OAuth client (Google Cloud console → APIs & Services → Credentials →
     OAuth client ID, type Web). Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`.
     Paste client ID + secret into the Supabase Google provider form.
4. Authentication → URL Configuration:
   - Site URL: `https://<username>.github.io/garnprjon/`
   - Additional redirect URLs: `http://localhost:5173/garnprjon/` (dev).
5. Authentication → Emails → SMTP: configure **Brevo** (free tier, EU) — host
   `smtp-relay.brevo.com`, port 587, the Brevo SMTP login + key, sender = your address.
   Without this, magic links are limited to a couple of internal emails per hour.
6. Edge Function: `npx supabase functions deploy delete-account --project-ref <ref>`.
7. GitHub repo settings:
   - Variables (Settings → Secrets and variables → Actions → Variables):
     `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (used at build time; the publishable key is public by design).
8. Free-tier note: the project pauses after ~7 days without API activity; the
   keepalive workflow pings it weekly. If it ever pauses anyway, unpause from the dashboard.

## Local development

Copy `.env.example` to `.env.local` and fill in the two values. Without them the
app builds and runs in anonymous-only mode (account corner shows no sign-in).
