// Deno Edge Function. Deployed via `npx supabase functions deploy delete-account`
// (see docs/OPS.md). Deleting an auth user requires the secret key, which
// must never ship in the browser bundle — hence this function.
import { createClient } from 'npm:@supabase/supabase-js@2';

// SUPABASE_PUBLISHABLE_KEYS / SUPABASE_SECRET_KEYS are auto-injected JSON
// dictionaries keyed by key name (the dashboard's initial keys are "default").
function apiKey(envVar: string): string {
  const keys: Record<string, string> = JSON.parse(Deno.env.get(envVar) ?? '{}');
  const key = keys['default'] ?? Object.values(keys)[0];
  if (!key) throw new Error(`no key found in ${envVar}`);
  return key;
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST')
    return new Response('method not allowed', { status: 405, headers: cors });

  const url = Deno.env.get('SUPABASE_URL')!;
  const authed = createClient(url, apiKey('SUPABASE_PUBLISHABLE_KEYS'), {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const {
    data: { user },
  } = await authed.auth.getUser();
  if (!user) return new Response('unauthorized', { status: 401, headers: cors });

  const admin = createClient(url, apiKey('SUPABASE_SECRET_KEYS'));
  await admin.from('patterns').delete().eq('user_id', user.id);
  await admin.from('profiles').delete().eq('user_id', user.id);
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return new Response('delete failed', { status: 500, headers: cors });

  return new Response(JSON.stringify({ ok: true }), {
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
});
