/*
 * Server side of the Supabase account (Netlify functions only).
 *
 * Environment variables (Netlify > Site configuration > Environment variables):
 *   SUPABASE_URL               the project address, https://<project>.supabase.co
 *   SUPABASE_ANON_KEY          the public anon key (also used by the app)
 *   SUPABASE_SERVICE_ROLE_KEY  secret. Used here only to delete an account. Never sent to the browser
 *                              and never written into public/config.js.
 */
const env = (k: string) => (process.env[k] || '').trim();

export function supaReady(): boolean { return /^https:\/\//.test(env('SUPABASE_URL')) && !!env('SUPABASE_ANON_KEY') && !!env('SUPABASE_SERVICE_ROLE_KEY'); }

/** The id and e-mail of the person who owns this access token, checked by Supabase itself. */
export async function whoIs(token: string, f: typeof fetch = fetch): Promise<{ id: string; email: string } | null> {
  if (!token || token.length > 4000) return null;
  const r = await f(env('SUPABASE_URL').replace(/\/$/, '') + '/auth/v1/user', { headers: { apikey: env('SUPABASE_ANON_KEY'), authorization: 'Bearer ' + token } });
  if (!r.ok) return null;
  const u = (await r.json().catch(() => null)) as { id?: string; email?: string } | null;
  return u && typeof u.id === 'string' && /^[0-9a-f-]{36}$/i.test(u.id) ? { id: u.id, email: String(u.email || '') } : null;
}

/** Deletes every case of this person and then the account (the cases also go by the foreign key). */
export async function deleteAccount(id: string, f: typeof fetch = fetch): Promise<boolean> {
  const base = env('SUPABASE_URL').replace(/\/$/, ''), key = env('SUPABASE_SERVICE_ROLE_KEY');
  const h = { apikey: key, authorization: 'Bearer ' + key };
  const a = await f(base + '/rest/v1/cases?owner=eq.' + encodeURIComponent(id), { method: 'DELETE', headers: h });
  if (!a.ok && a.status !== 404) return false;
  const b = await f(base + '/auth/v1/admin/users/' + encodeURIComponent(id), { method: 'DELETE', headers: h });
  return b.ok || b.status === 404;
}
