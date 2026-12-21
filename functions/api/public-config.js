// GET /api/public-config -> JSON { SUPABASE_URL, SUPABASE_ANON_KEY }
//
// Reads the Cloudflare Pages environment variables (set via
// `wrangler pages secret put ...`) and returns ONLY the two values the browser
// is allowed to see. Never expose SERVICE_ROLE_KEY from here.
//
// If a secret is missing, returns {} so the client falls back to local mode
// instead of crashing.

export const onRequestGet = async ({ env }) => {
  const url = env.SUPABASE_URL || '';
  const key = env.SUPABASE_ANON_KEY || '';
  const body = (url && key) ? { SUPABASE_URL: url, SUPABASE_ANON_KEY: key } : {};
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store'
    }
  });
};
