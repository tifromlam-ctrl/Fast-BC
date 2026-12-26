/*
 * Fast BC: events from the payment company (Stripe > Developers > Webhooks).
 * Endpoint: https://<your site>/.netlify/functions/stripe-webhook
 * Events: checkout.session.completed, customer.subscription.created, customer.subscription.updated,
 *         customer.subscription.deleted, invoice.paid, invoice.payment_failed
 * Every event is checked with STRIPE_WEBHOOK_SECRET; unsigned or old ones are refused.
 * Only this function (with the service role key) writes the subscriptions table.
 */
import { handleEvent } from '../../src/server/billing';
import { stripeReady, verifySignature } from '../../src/server/stripe';
import { supaReady } from '../../src/server/supa';

const res = (status: number, body: string) => new Response(body, { status, headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' } });

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') return res(405, 'method');
  if (!supaReady() || !stripeReady() || !process.env.STRIPE_WEBHOOK_SECRET) return res(503, 'not configured');
  const raw = await req.text();
  if (raw.length > 512000) return res(413, 'too large');
  if (!verifySignature(raw, req.headers.get('stripe-signature') || '')) return res(400, 'bad signature');
  let ev: Record<string, unknown>;
  try { ev = JSON.parse(raw); } catch { return res(400, 'bad json'); }
  if (ev.object !== 'event') return res(400, 'not an event');
  try { return res(200, await handleEvent(ev)); }
  catch { return res(500, 'retry'); }
};
