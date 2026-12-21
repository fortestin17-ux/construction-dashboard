# Construction Site Readiness Dashboard

A site-readiness gate for small and medium construction contractors: it checks, per work zone, that everyone and everything entering a site is compliant, and locks zones that are not.

## Features

- **Site Readiness Gate**: each zone is pre-checked against five conditions and shown as ready (green), partial (amber) or locked (red, manually locked by an admin):
  1. every worker holds a White Card;
  2. zone-specific credentials are valid (for example Working at Heights and Scaffolding for a scaffold zone);
  3. required SWMS are signed and in date (high-risk zones);
  4. equipment inspections are in date;
  5. a spotter and today's toolbox talk are recorded (high-risk zones).
- **Sites and zones** with traffic-light status, gate details and lock/unlock.
- **Workers and credentials**: register with certificate files and expiry tracking.
- **SWMS register** by category with expiry.
- **Equipment register** with automatic inspection intervals (for example scaffold 7 days, EWP 30 days, harness 180 days).
- **Compliance**: incident and near-miss log.
- **Reports**: readiness percentage, equipment status, incidents and reportable incidents.
- **Document attachments**, global search, notifications, audit log and change log.
- **Roles**: admin, manager, supervisor and staff (read-only), with admin-approved access requests.
- Multi-language interface, light/dark themes, beginner help and metric glossary.
- **Runs without a database**: with no Supabase configuration it starts in local fallback mode with sample data in the browser.

## Stack

| Layer | Technology |
|---|---|
| Front end | Static SPA: HTML, CSS and vanilla JavaScript in `dist/` (no build step) |
| Backend | Supabase (Postgres, Auth, Storage, Row Level Security) when configured |
| API | Cloudflare Pages Function `functions/api/public-config.js` |

## Quick start (no database)

```bash
npm run serve          # serves dist/ ; or any static server
```

Sign in with a demo account (local fallback mode only):

| User | Password | Role |
|---|---|---|
| `admin` | `admin1234` | admin |
| `manager` | `manager1234` | site manager |
| `supervisor` | `super1234` | supervisor |
| `staff` | `Staff1234` | worker (read-only) |

## Connect Supabase

Apply `supabase/migrations/0001_schema.sql`, then set `SUPABASE_URL` and `SUPABASE_ANON_KEY` on the host. See [docs/SETUP.md](docs/SETUP.md).

## Layout

```
dist/                 the site (index.html, app.js, supabaseClient.js, styles, vendor/skills)
functions/api/        Cloudflare Pages Function
supabase/migrations/  database schema
```

## Scripts

| Command | Purpose |
|---|---|
| `npm run serve` | Serve `dist/` locally |
| `npm run check` | Syntax check of the main scripts |
