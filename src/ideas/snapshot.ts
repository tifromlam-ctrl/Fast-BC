/*
 * Frozen, read-only copies of a Fast Redução de Custo one page (the link and QR code in its footer).
 *
 * A copy is written once and never changed: a new revision of the idea is a new copy (rev + 1).
 * Anyone with the link can read it and leave feedback (approved / adjust an assumption / question).
 * Feedback never changes the numbers. The key `s` is random, so a link cannot be guessed from the
 * protocol alone.
 */
export const SNAP = { id: 40, title: 120, form: 300000, fb: 50, name: 80, text: 600 } as const;
export type FeedbackKind = 'ok' | 'adjust' | 'question';
export interface SnapFeedback { kind: FeedbackKind; name: string; text: string; at: string }
export interface Snapshot { id: string; rev: number; s: string; title: string; form: Record<string, unknown>; at: string; feedback: SnapFeedback[] }

const clean = (v: unknown, max: number): string =>
  (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max) : '');

export function snapKey(id: unknown, rev: unknown, s: unknown): string | null {
  const i = clean(id, SNAP.id), r = Number(rev), k = typeof s === 'string' ? s : '';
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/.test(i) || !Number.isInteger(r) || r < 0 || r > 999 || !/^[a-z0-9]{8,16}$/.test(k)) return null;
  return `S-${k}-${r}`;
}

/** The copy to store, or null when it is not one. The form keeps no picture larger than ~200 KB. */
export function sanitizeSnap(raw: unknown, now = new Date()): Snapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (!snapKey(o.id, o.rev, o.s) || !o.form || typeof o.form !== 'object' || Array.isArray(o.form)) return null;
  const form = JSON.parse(JSON.stringify(o.form)) as Record<string, unknown>;
  delete form.snap; delete form.caseId;
  if (typeof form.img === 'string' && (form.img.length > 200000 || !/^data:image\/(jpeg|png|webp);base64,/.test(form.img))) form.img = '';
  if (JSON.stringify(form).length > SNAP.form) return null;
  return { id: clean(o.id, SNAP.id), rev: Number(o.rev), s: String(o.s), title: clean(o.title, SNAP.title), form, at: now.toISOString(), feedback: [] };
}

export function sanitizeFeedback(raw: unknown, now = new Date()): SnapFeedback | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const kind = o.kind === 'ok' || o.kind === 'adjust' || o.kind === 'question' ? o.kind : null;
  const text = clean(o.text, SNAP.text);
  if (!kind || (!text && kind !== 'ok')) return null;
  return { kind, name: clean(o.name, SNAP.name), text, at: now.toISOString() };
}

/** Adds a feedback without touching anything else; the oldest goes when the list is full. */
export function addFeedback(s: Snapshot, fb: SnapFeedback): Snapshot {
  const list = (Array.isArray(s.feedback) ? s.feedback : []).concat(fb).slice(-SNAP.fb);
  return { ...s, feedback: list };
}
