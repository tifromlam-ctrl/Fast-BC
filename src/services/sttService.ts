/*
 * Fast BC: voice input (speech to text) for the AI conversation.
 *
 * mode 'artifact': inside Claude, the platform's own dictation (`claude.use("dictation")`).
 *                  The platform holds the microphone and hands the page only the words.
 *                  Not offered in the Claude mobile apps, Safari or Firefox.
 * mode 'browser':  outside Claude (e.g. on Netlify), the browser's Web Speech recognition
 *                  (Chrome, Edge, Safari on iPhone/iPad).
 * mode 'api':      outside Claude, records with MediaRecorder and posts the audio to
 *                  /.netlify/functions/stt (OpenAI or ElevenLabs on the server, with your key).
 * Nothing here guesses words: when no mode is available, `available` is false and the app
 * says so.
 */

export type STTMode = 'artifact' | 'browser' | 'api';
export type STTState = 'idle' | 'starting' | 'listening' | 'finishing';
export type STTReason =
  | 'stopped' | 'viewer_stopped' | 'hidden' | 'time_limit' | 'not_granted' | 'dismissed'
  | 'unavailable' | 'rate_limited' | 'upstream_error' | 'no_speech';

export interface STTHandlers {
  onPartial?: (text: string) => void;
  /** A settled piece of text, to append (may start with a space). */
  onFinal?: (text: string) => void;
  onState?: (state: STTState, reason?: STTReason) => void;
}

export interface STT {
  readonly mode: STTMode | null;
  readonly available: boolean;
  /** Call straight from the user's click, before anything is awaited. */
  start(h: STTHandlers): Promise<void>;
  stop(): Promise<void>;
  active(): boolean;
}

/** The subset of the platform's dictation namespace that this service uses. */
export interface NativeDictation {
  start(o?: { language?: string }): Promise<void>;
  stop(): Promise<void>;
  active(): boolean;
  onPartial(h: (e: { text: string }) => void): () => void;
  onFinal(h: (e: { text: string }) => void): () => void;
  onState(h: (e: { state: STTState; reason?: string }) => void): () => void;
}

export interface STTOptions {
  mode?: STTMode | null;
  native?: NativeDictation | null;
  lang?: 'pt' | 'en';
  endpoint?: string;
  fetchImpl?: typeof fetch;
  win?: Window & typeof globalThis;
  maxRecordMs?: number;
}

interface SRResult { isFinal: boolean; 0: { transcript: string }; length: number }
interface SREvent { resultIndex: number; results: ArrayLike<SRResult> }
interface SRInstance {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  onresult: ((e: SREvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type SRCtor = new () => SRInstance;

const KNOWN: STTReason[] = ['stopped', 'viewer_stopped', 'hidden', 'time_limit', 'not_granted', 'dismissed', 'unavailable', 'rate_limited', 'upstream_error', 'no_speech'];
const asReason = (r: unknown): STTReason => (KNOWN.includes(r as STTReason) ? (r as STTReason) : 'upstream_error');

export function speechRecognitionCtor(win?: Window & typeof globalThis): SRCtor | null {
  const w = win as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor } | undefined;
  return (w && (w.SpeechRecognition || w.webkitSpeechRecognition)) || null;
}

/** Picks the mode this view can actually use, in order: platform, browser, api. */
export function pickSTTMode(o: { native?: NativeDictation | null; inClaude: boolean; win?: Window & typeof globalThis; doc?: Document }): STTMode | null {
  if (o.native) return 'artifact';
  if (o.inClaude) return null; // inside Claude the page has no microphone of its own
  const meta = o.doc && o.doc.querySelector('meta[name="fbc-stt"]');
  const forced = meta ? meta.getAttribute('content') : '';
  if (forced === 'off') return null;
  const hasRec = !!(o.win && 'MediaRecorder' in o.win && o.win.navigator && o.win.navigator.mediaDevices);
  if (forced === 'api') return hasRec ? 'api' : null;
  if (speechRecognitionCtor(o.win)) return 'browser';
  return null;
}

export function createSTT(o: STTOptions = {}): STT {
  const win = o.win || (typeof window !== 'undefined' ? window : undefined);
  const lang = o.lang || 'pt';
  const mode = o.mode === undefined ? (o.native ? 'artifact' : null) : o.mode;
  let h: STTHandlers = {};
  let state: STTState = 'idle';
  const set = (s: STTState, r?: STTReason) => { state = s; if (h.onState) h.onState(s, r); };

  /* ---- platform dictation ---- */
  if (mode === 'artifact' && o.native) {
    const n = o.native;
    n.onPartial((e) => { if (h.onPartial) h.onPartial(String(e.text || '')); });
    n.onFinal((e) => { if (h.onFinal) h.onFinal(String(e.text || '')); });
    n.onState((e) => { state = e.state; if (h.onState) h.onState(e.state, e.state === 'idle' ? asReason(e.reason || 'stopped') : undefined); });
    return {
      mode, available: true,
      start(handlers) { h = handlers || {}; return n.start(); },
      stop() { return n.stop(); },
      active() { return n.active(); },
    };
  }

  /* ---- browser Web Speech recognition ---- */
  if (mode === 'browser' && speechRecognitionCtor(win)) {
    const Ctor = speechRecognitionCtor(win) as SRCtor;
    const android = !!(win && /android/i.test(win.navigator.userAgent || ''));
    let rec: SRInstance | null = null, want = false, lastErr: STTReason | null = null, heard = false;
    const begin = () => {
      const r = new Ctor();
      r.lang = lang === 'pt' ? 'pt-BR' : 'en-US';
      // Chrome on Android repeats results in continuous mode, so it listens one phrase at a time and restarts.
      r.continuous = !android; r.interimResults = true; r.maxAlternatives = 1;
      r.onstart = () => set('listening');
      r.onresult = (e) => {
        let partial = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i], tx = res[0] ? res[0].transcript : '';
          if (res.isFinal) { heard = true; if (h.onFinal && tx.trim()) h.onFinal(' ' + tx.trim()); } else partial += tx;
        }
        if (h.onPartial) h.onPartial(partial.trim());
      };
      r.onerror = (e) => {
        const er = e && e.error;
        lastErr = er === 'not-allowed' || er === 'service-not-allowed' ? 'not_granted'
          : er === 'no-speech' ? (heard ? null : 'no_speech') : er === 'aborted' ? null : er === 'audio-capture' || er === 'network' ? 'upstream_error' : 'upstream_error';
        if (lastErr === 'not_granted' || lastErr === 'upstream_error') want = false;
      };
      r.onend = () => {
        if (h.onPartial) h.onPartial('');
        if (want && android) { try { begin(); return; } catch { /* falls through to idle */ } }
        rec = null; want = false;
        set('idle', lastErr || 'stopped');
      };
      rec = r;
      r.start();
    };
    return {
      mode, available: true,
      start(handlers) {
        h = handlers || {};
        if (rec) return Promise.resolve();
        want = true; lastErr = null; heard = false;
        set('starting');
        try { begin(); } catch (err) { want = false; rec = null; set('idle', 'upstream_error'); return Promise.reject({ code: 'upstream_error', message: String(err) }); }
        return Promise.resolve();
      },
      stop() {
        want = false;
        if (rec) { set('finishing'); try { rec.stop(); } catch { /* already ended */ } }
        return Promise.resolve();
      },
      active() { return state !== 'idle'; },
    };
  }

  /* ---- server transcription (Netlify Function) ---- */
  if (mode === 'api' && win && 'MediaRecorder' in win && win.navigator.mediaDevices) {
    let recorder: MediaRecorder | null = null, stream: MediaStream | null = null, chunks: Blob[] = [], cap: ReturnType<typeof setTimeout> | null = null;
    const release = () => { if (cap) clearTimeout(cap); cap = null; if (stream) stream.getTracks().forEach((tr) => tr.stop()); stream = null; recorder = null; };
    return {
      mode, available: true,
      start(handlers) {
        h = handlers || {};
        if (recorder) return Promise.resolve();
        set('starting');
        return win.navigator.mediaDevices.getUserMedia({ audio: true }).then((s) => {
          stream = s; chunks = [];
          const r = new win.MediaRecorder(s);
          recorder = r;
          r.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
          r.onstop = () => {
            const type = r.mimeType || 'audio/webm';
            const blob = new Blob(chunks, { type });
            release();
            if (!blob.size) { set('idle', 'no_speech'); return; }
            set('finishing');
            const f = o.fetchImpl || win.fetch.bind(win);
            f(o.endpoint || '/.netlify/functions/stt?lang=' + lang, { method: 'POST', headers: { 'content-type': type, 'x-fbc-code': (() => { try { return localStorage.getItem('fbc.code') || ''; } catch { return ''; } })() }, body: blob })
              .then((res) => res.json().then((j) => ({ ok: res.ok, j })))
              .then(({ ok, j }) => {
                const text = ok && j && j.ok && typeof j.text === 'string' ? j.text.trim() : '';
                if (text && h.onFinal) h.onFinal(' ' + text);
                set('idle', ok ? (text ? 'stopped' : 'no_speech') : j && j.code === 'rate_limited' ? 'rate_limited' : 'upstream_error');
              })
              .catch(() => set('idle', 'upstream_error'));
          };
          r.start();
          set('listening');
          cap = setTimeout(() => { if (recorder && recorder.state === 'recording') recorder.stop(); }, o.maxRecordMs || 120000);
        }, (err: { name?: string }) => {
          release();
          const code: STTReason = err && (err.name === 'NotAllowedError' || err.name === 'SecurityError') ? 'not_granted' : 'upstream_error';
          set('idle', code);
          return Promise.reject({ code, message: String(err && err.name) });
        });
      },
      stop() {
        if (recorder && recorder.state === 'recording') recorder.stop(); else if (state === 'starting') { release(); set('idle', 'stopped'); }
        return Promise.resolve();
      },
      active() { return state !== 'idle'; },
    };
  }

  return {
    mode: null, available: false,
    start() { return Promise.reject({ code: 'unavailable', message: 'no speech input in this view' }); },
    stop() { return Promise.resolve(); },
    active() { return false; },
  };
}
