import { getStore } from '@netlify/blobs';
import type { CountStore } from './usage';

export function usageStore(): CountStore {
  const s = getStore({ name: 'fbc-usage' });
  return { get: (k) => s.get(k, { type: 'text' }), set: async (k, v) => { await s.set(k, v); } };
}
