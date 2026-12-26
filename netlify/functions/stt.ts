/*
 * Fast BC: speech to text on the server, for <meta name="fbc-stt" content="api">.
 * Receives the recorded audio (raw body, audio/webm or audio/mp4) and returns {ok, text}.
 * Env: STT_PROVIDER = openai | elevenlabs
 *      openai:     OPENAI_API_KEY, OPENAI_STT_MODEL (default whisper-1)
 *      elevenlabs: ELEVENLABS_API_KEY, ELEVENLABS_STT_MODEL (default scribe_v1)
 *      FBC_ALLOWED_ORIGIN (optional): only this origin may call.
 * The key never leaves the server.
 */
import { codeOk } from '../../src/server/access';
import { allow } from '../../src/server/usage';
import { usageStore } from '../../src/server/usageStore';

const MAX_BYTES = 5 * 1024 * 1024;

function json(status: number, body: unknown, origin?: string | null): Response {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'cache-control': 'no-store' };
  if (origin) { headers['access-control-allow-origin'] = origin; headers.vary = 'Origin'; }
  return new Response(JSON.stringify(body), { status, headers });
}

export default async (req: Request): Promise<Response> => {
  const allowed = process.env.FBC_ALLOWED_ORIGIN || '';
  const origin = req.headers.get('origin');
  if (allowed && origin && origin !== allowed) return json(403, { ok: false, code: 'forbidden' });
  const provider = (process.env.STT_PROVIDER || '').toLowerCase();
  const ready = provider === 'openai' ? !!process.env.OPENAI_API_KEY : provider === 'elevenlabs' ? !!process.env.ELEVENLABS_API_KEY : false;
  if (req.method === 'GET') return json(200, { ready }, allowed || null);
  if (req.method !== 'POST') return json(405, { ok: false, code: 'method' });
  if (!ready) return json(503, { ok: false, code: 'unavailable' }, allowed || null);
  if (!codeOk(req)) return json(401, { ok: false, code: 'need_code' }, allowed || null);
  if (!(await allow(req, usageStore()))) return json(429, { ok: false, code: 'rate_limited', limit: 'daily' }, allowed || null);

  const type = (req.headers.get('content-type') || 'audio/webm').split(';')[0].trim();
  if (!/^audio\//.test(type)) return json(415, { ok: false, code: 'bad_type' }, allowed || null);
  const buf = await req.arrayBuffer();
  if (!buf.byteLength) return json(400, { ok: false, code: 'empty' }, allowed || null);
  if (buf.byteLength > MAX_BYTES) return json(413, { ok: false, code: 'too_large' }, allowed || null);
  const lang = new URL(req.url).searchParams.get('lang') === 'en' ? 'en' : 'pt';
  const ext = type.includes('mp4') ? 'mp4' : type.includes('ogg') ? 'ogg' : type.includes('wav') ? 'wav' : 'webm';
  const form = new FormData();
  form.append('file', new Blob([buf], { type }), 'speech.' + ext);

  try {
    let res: Response;
    if (provider === 'openai') {
      form.append('model', process.env.OPENAI_STT_MODEL || 'whisper-1');
      form.append('language', lang);
      res = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { authorization: 'Bearer ' + process.env.OPENAI_API_KEY }, body: form });
    } else {
      form.append('model_id', process.env.ELEVENLABS_STT_MODEL || 'scribe_v1');
      form.append('language_code', lang === 'pt' ? 'por' : 'eng');
      res = await fetch('https://api.elevenlabs.io/v1/speech-to-text', { method: 'POST', headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY as string }, body: form });
    }
    if (res.status === 429) return json(429, { ok: false, code: 'rate_limited' }, allowed || null);
    if (!res.ok) return json(502, { ok: false, code: 'upstream_error' }, allowed || null);
    const data = (await res.json()) as { text?: unknown };
    const text = typeof data.text === 'string' ? data.text.slice(0, 15000) : '';
    return json(200, { ok: true, text }, allowed || null);
  } catch {
    return json(502, { ok: false, code: 'upstream_error' }, allowed || null);
  }
};
