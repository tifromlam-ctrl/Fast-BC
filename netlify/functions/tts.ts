/*
 * Fast BC narration voice (Netlify Function, ttsService mode 'api').
 *
 * Environment variables:
 *   TTS_PROVIDER         "elevenlabs" or "openai".
 *   ELEVENLABS_API_KEY   + ELEVENLABS_VOICE_ID (+ optional ELEVENLABS_MODEL)   when provider is elevenlabs.
 *   FBC_TTS_VOICES       optional JSON mapping each board chair to a voice, e.g. {"vp":"<voice id>","fin":"<voice id>"}
 *                        (roles: vp, eng, ops, fin, risk, consult, pess, pm, rm, narr). Falls back to the voice above.
 *   OPENAI_API_KEY       + OPENAI_TTS_MODEL (+ optional OPENAI_TTS_VOICE)      when provider is openai.
 *   FBC_ALLOWED_ORIGIN   optional, same as the agent function.
 *
 * Returns audio/mpeg. Keys stay on the server. Text is capped so the endpoint can't be
 * used to synthesize long arbitrary audio.
 */
import { codeOk } from '../../src/server/access';
import { allow } from '../../src/server/usage';
import { usageStore } from '../../src/server/usageStore';

const MAX_CHARS = 600;

const fail = (status: number, code: string) => new Response(JSON.stringify({ ok: false, code }), { status, headers: { 'content-type': 'application/json' } });

export default async (req: Request): Promise<Response> => {
  const allowed = process.env.FBC_ALLOWED_ORIGIN || '';
  const origin = req.headers.get('origin') || '';
  if (allowed && origin && origin !== allowed) return fail(403, 'forbidden');
  if (req.method !== 'POST') return fail(405, 'method');
  if (!codeOk(req)) return fail(401, 'need_code');
  if (!(await allow(req, usageStore()))) return fail(429, 'rate_limited');
  let body: { text?: unknown; lang?: unknown; voice?: unknown };
  try { body = await req.json(); } catch { return fail(400, 'bad_request'); }
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, MAX_CHARS) : '';
  const role = typeof body.voice === 'string' && /^[a-z]{2,8}$/.test(body.voice) ? body.voice : '';
  let roleVoice = '';
  try { const m = JSON.parse(process.env.FBC_TTS_VOICES || '{}'); if (role && typeof m[role] === 'string') roleVoice = m[role]; } catch { /* bad JSON: use the default voice */ }
  if (!text) return fail(400, 'bad_request');
  const provider = process.env.TTS_PROVIDER;
  let r: Response;
  if (provider === 'elevenlabs') {
    const key = process.env.ELEVENLABS_API_KEY, voice = roleVoice || process.env.ELEVENLABS_VOICE_ID;
    if (!key || !voice) return fail(503, 'unavailable');
    r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}`, {
      method: 'POST',
      headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify({ text, model_id: process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2' }),
    });
  } else if (provider === 'openai') {
    const key = process.env.OPENAI_API_KEY, model = process.env.OPENAI_TTS_MODEL;
    if (!key || !model) return fail(503, 'unavailable');
    r = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model, voice: roleVoice || process.env.OPENAI_TTS_VOICE || 'alloy', input: text, response_format: 'mp3' }),
    });
  } else return fail(503, 'unavailable');
  if (!r.ok || !r.body) return fail(502, 'provider');
  return new Response(r.body, { status: 200, headers: { 'content-type': 'audio/mpeg', 'cache-control': 'no-store' } });
};
