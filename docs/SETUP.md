# Setup

## Local fallback mode

Serve `dist/` with any static server. With no Supabase variables the app uses sample data in the browser and accepts the demo sign-ins in the README.

## Supabase

1. Create a Supabase project and run `supabase/migrations/0001_schema.sql` in the SQL editor. It creates the sites, zones, workers, credentials, SWMS, equipment, documents, members, access-request and audit tables, the account functions, row-level security and a private `construction-documents` storage bucket.
2. Before the first admin signs up, set who becomes admin automatically:
   `alter database postgres set app.default_admins = 'owner@example.com';`
   (comma-separate several emails), or insert a row into `public.members` with `role = 'admin'`.
3. In Supabase Auth, add your site URL to the redirect allow-list and enable the Google provider if you want Google sign-in.

## Cloudflare Pages

Deploy with output directory `dist` and no build command. Set `SUPABASE_URL` and `SUPABASE_ANON_KEY` as secrets; `/api/public-config` serves them to the browser.

## Roles and access

Members are admitted through `public.members`; new people can request access and an admin approves them in Settings. Admins can lock and unlock zones and delete records; other members can create and edit.

## Checks

`npm run check` syntax-checks the main scripts.
