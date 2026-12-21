/*
 * Optional access code for the Netlify functions.
 * Set FBC_ACCESS_CODE in Netlify and only people who type that code in the app can use
 * the AI (and the API voice/microphone, if you turned them on). This keeps strangers who
 * find the link from spending on your API key. Without the variable, anyone with the link can use it.
 */
import { createHash, timingSafeEqual } from 'node:crypto';

const digest = (v: string) => createHash('sha256').update(v, 'utf8').digest();

export function codeRequired(): boolean {
  return !!(process.env.FBC_ACCESS_CODE || '').trim();
}

/** True when no code is configured, or the request carries the right one. */
export function codeOk(req: Request): boolean {
  const want = (process.env.FBC_ACCESS_CODE || '').trim();
  if (!want) return true;
  const got = (req.headers.get('x-fbc-code') || '').trim().slice(0, 100);
  if (!got) return false;
  return timingSafeEqual(digest(got), digest(want));
}
