/*
 * Fast BC: narration voice for the Briefing.
 *
 * mode 'artifact': inside Claude, the platform's Claude voice (`claude.use("tts")`). Not
 *                  offered in the Claude mobile apps, Safari or Firefox.
 * mode 'browser':  the browser's own speech (Web Speech API), picking the best Brazilian
 *                  Portuguese voice the device has.
 * mode 'api':      POST /.netlify/functions/tts -> audio (ElevenLabs or OpenAI TTS on the
 *                  server). Same interface, so the UI does not change.
 * No voice (unsupported, muted, or blocked): a timer sized by the text length keeps the
 * captions and the auto-advance going.
 */

export type TTSMode = 'artifact' | 'browser' | 'api';

export interface SpeakOpts {
  onEnd?: () => void;
  /** charIndex into the spoken text, when the engine reports word boundaries. */
  onBoundary?: (charIndex: number) => void;
  /** Called when real speech is not available and a timer is used instead. */
  onFallback?: () => void;
  /** The listener stopped it (platform Stop button or Escape): do not auto-advance. */
  onCancel?: () => void;
  /** Per-chair voice: pitch and rate factors, which of the language's voices, and the role sent to the API. */
  voice?: VoiceProfile;
}

export interface VoiceProfile { role?: string; pitch?: number; rate?: number; idx?: number }

/** Distinct, gentle voice settings per chair of the board (browser speech) and role name for the API. */
export const VOICES: Record<string, VoiceProfile> = {
  vp: { role: 'vp', pitch: 0.9, rate: 0.97, idx: 0 },
  eng: { role: 'eng', pitch: 1.0, rate: 1.03, idx: 1 },
  ops: { role: 'ops', pitch: 1.12, rate: 1.05, idx: 2 },
  fin: { role: 'fin', pitch: 0.95, rate: 1.0, idx: 3 },
  mkt: { role: 'mkt', pitch: 1.08, rate: 1.04, idx: 5 },
  risk: { role: 'risk', pitch: 0.8, rate: 0.95, idx: 4 },
  consult: { role: 'consult', pitch: 1.05, rate: 1.0, idx: 0 },
  pess: { role: 'pess', pitch: 0.82, rate: 0.96, idx: 1 },
  pm: { role: 'pm', pitch: 1.0, rate: 1.02, idx: 0 },
  rm: { role: 'rm', pitch: 0.85, rate: 0.97, idx: 1 },
  narr: { role: 'narr', pitch: 1, rate: 1, idx: 0 },
};

/** The subset of the platform's tts namespace that this service uses. */
export interface NativeTTS {
  speak(what: string | { text: string; language?: string }[], o?: { rate?: number; language?: string }): Promise<{ playedMs: number }>;
  stop(): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  setRate?(r: number): Promise<void>;
  onPosition(h: (e: { ms: number; line: number }) => void): () => void;
}

export interface TTS {
  readonly mode: TTSMode;
  readonly supported: boolean;
  /** True when a real voice can be heard here (not only the silent timer). */
  readonly canSpeak: boolean;
  readonly muted: boolean;
  readonly rate: number;
  speak(text: string, o?: SpeakOpts): void;
  pause(): void;
  resume(): void;
  stop(): void;
  setMuted(m: boolean): void;
  setRate(r: number): void;
  voiceName(): string;
}

export interface TTSOptions { mode?: TTSMode; native?: NativeTTS | null; lang?: 'pt' | 'en'; endpoint?: string; fetchImpl?: typeof fetch; win?: Window & typeof globalThis }

/** Makes numbers and symbols read naturally. Display text is never changed. */
export function toSpeech(text: string, lang: 'pt' | 'en'): string {
  const pt = lang === 'pt';
  return text
    .replace(/[−–]\s?(?=[\dR$US€])/g, pt ? 'menos ' : 'minus ')
    .replace(/\ba\.a\./g, pt ? 'ao ano' : 'a year')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Ranks voices: Brazilian natural/neural voices first, never pt-PT when pt-BR exists. */
export function rankVoice(v: SpeechSynthesisVoice, lang: 'pt' | 'en'): number {
  const L = (v.lang || '').toLowerCase().replace('_', '-'), n = v.name || '';
  if (lang === 'pt') {
    if (!L.startsWith('pt')) return -1;
    let s = L === 'pt-br' ? 50 : L === 'pt' ? 20 : 5;
    if (/natural|neural|online|premium|enhanced|aprimorad/i.test(n)) s += 30;
    if (/google/i.test(n)) s += 22;
    if (/francisca|antonio|thalita|brenda|donato|elza|fabio|giovanna|humberto|julio|leila|leticia|manuela|nicolau|valerio|yara/i.test(n)) s += 18;
    if (/luciana|felipe|fernanda|joana|catarina/i.test(n)) s += 10;
    if (/compact|eloquence|espeak/i.test(n)) s -= 25;
    if (v.localService === false) s += 3;
    return s;
  }
  if (!L.startsWith('en')) return -1;
  let s = L === 'en-us' ? 40 : 25;
  if (/natural|neural|online|premium|enhanced/i.test(n)) s += 30;
  if (/google/i.test(n)) s += 20;
  if (/compact|eloquence|espeak/i.test(n)) s -= 25;
  return s;
}

export function estimateMs(text: string, rate: number): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(2500, (words / 2.6) * 1000 / Math.max(0.5, rate)) + 600;
}

/** Splits long text into lines of at most `max` characters, at sentence ends. */
export function chunkText(text: string, max = 1800): string[] {
  const out: string[] = [];
  let cur = '';
  for (const part of text.split(/(?<=[.!?…])\s+/)) {
    if ((cur + ' ' + part).trim().length <= max) { cur = (cur + ' ' + part).trim(); continue; }
    if (cur) out.push(cur);
    let p = part;
    while (p.length > max) { out.push(p.slice(0, max)); p = p.slice(max); }
    cur = p;
  }
  if (cur) out.push(cur);
  return out.slice(0, 100);
}

export function createTTS(o: TTSOptions = {}): TTS {
  const win = o.win || (typeof window !== 'undefined' ? window : undefined);
  const lang = o.lang || 'pt';
  let mode: TTSMode = o.mode || (o.native ? 'artifact' : 'browser');
  let native: NativeTTS | null = mode === 'artifact' ? o.native || null : null;
  if (mode === 'artifact' && !native) mode = 'browser';
  const synth: SpeechSynthesis | undefined = win && 'speechSynthesis' in win ? win.speechSynthesis : undefined;
  const hasUtter = !!(win && 'SpeechSynthesisUtterance' in win);
  let muted = false, rate = 1, voice: SpeechSynthesisVoice | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null, timerLeft = 0, timerStart = 0, timerEnd: (() => void) | null = null;
  let audio: HTMLAudioElement | null = null, audioUrl = '';
  let token = 0;

  /** Voices of the case language, best first, so each chair can take a different one. */
  function langVoices(): SpeechSynthesisVoice[] {
    if (!synth) return [];
    return (synth.getVoices() || []).map((v) => ({ v, s: rankVoice(v, lang) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s).map((x) => x.v);
  }
  function pickVoice(): SpeechSynthesisVoice | null {
    if (!synth) return null;
    const vs = synth.getVoices() || [];
    let best: SpeechSynthesisVoice | null = null, bs = -1;
    for (const v of vs) { const s = rankVoice(v, lang); if (s > bs) { bs = s; best = v; } }
    return bs >= 0 ? best : null;
  }
  if (synth) {
    voice = pickVoice();
    try { synth.addEventListener('voiceschanged', () => { voice = pickVoice(); }); } catch { /* old browsers */ }
  }

  function clearTimer() { if (timer) clearTimeout(timer); timer = null; timerEnd = null; }
  function runTimer(ms: number, end: () => void) {
    clearTimer();
    timerLeft = ms; timerStart = Date.now(); timerEnd = end;
    timer = setTimeout(() => { const f = timerEnd; clearTimer(); if (f) f(); }, ms);
  }
  function fallback(text: string, opts: SpeakOpts, my: number) {
    if (opts.onFallback) opts.onFallback();
    runTimer(estimateMs(text, rate), () => { if (my === token && opts.onEnd) opts.onEnd(); });
  }
  function stopAudio() {
    if (audio) { audio.pause(); audio.src = ''; audio = null; }
    if (audioUrl && win) { try { win.URL.revokeObjectURL(audioUrl); } catch { /* ignore */ } audioUrl = ''; }
  }

  function halt(nativeToo: boolean) {
    token++;
    clearTimer();
    stopAudio();
    if (native && nativeToo) { void native.stop().catch(() => undefined); }
    if (synth && mode === 'browser') { try { synth.cancel(); } catch { /* ignore */ } }
  }

  const api: TTS = {
    get mode() { return mode; },
    get supported() { return mode === 'api' || mode === 'artifact' ? true : !!(synth && hasUtter); },
    get canSpeak() { return !muted && (mode === 'api' || mode === 'artifact' || !!(synth && hasUtter)); },
    get muted() { return muted; },
    get rate() { return rate; },
    voiceName() { return mode === 'api' ? 'api' : mode === 'artifact' ? 'claude' : voice ? voice.name : ''; },
    speak(text, opts = {}) {
      halt(false); // the platform's speak() replaces any reading itself
      const my = ++token;
      const spoken = toSpeech(text, lang);
      if (muted || !text) return fallback(spoken || ' ', opts, my);
      if (mode === 'artifact' && native) {
        const n = native, words = spoken.split(/\s+/).filter(Boolean);
        const lines = chunkText(spoken).map((t) => ({ text: t, language: lang === 'pt' ? 'pt-BR' : 'en' }));
        const starts: number[] = []; let acc = 0;
        lines.forEach((l) => { starts.push(acc); acc += l.text.split(/\s+/).filter(Boolean).length; });
        let line = 0;
        const unl = n.onPosition((e) => { line = e.line; if (my === token && opts.onBoundary && starts[line] != null) { const wi = Math.min(words.length - 1, starts[line] + Math.floor((e.ms / 1000) * 2.6 * rate)); opts.onBoundary(words.slice(0, Math.max(0, wi)).join(' ').length + (wi > 0 ? 1 : 0)); } });
        n.speak(lines, { rate: Math.min(1.5, rate * ((opts.voice && opts.voice.rate) || 1)) })
          .then(() => { unl(); if (my === token && opts.onEnd) opts.onEnd(); })
          .catch((err: { code?: string; reason?: string }) => {
            unl();
            if (my !== token) return;
            const code = err && err.code;
            if (code === 'stopped') { if (err.reason === 'viewer_stopped' || err.reason === 'interrupted' || err.reason === 'hidden') { if (opts.onCancel) opts.onCancel(); } return; }
            // The listener turned Claude's voice off for this page: respect it, never switch to another voice.
            if (code === 'not_granted') { native = null; muted = true; }
            fallback(spoken, opts, my);
          });
        return;
      }
      if (mode === 'api') {
        const f = o.fetchImpl || (win && win.fetch.bind(win));
        if (!f || !win) return fallback(spoken, opts, my);
        f(o.endpoint || '/.netlify/functions/tts', { method: 'POST', headers: { 'content-type': 'application/json', 'x-fbc-code': (() => { try { return localStorage.getItem('fbc.code') || ''; } catch { return ''; } })() }, body: JSON.stringify({ text: spoken, lang, voice: (opts.voice && opts.voice.role) || undefined }) })
          .then((r) => (r.ok ? r.blob() : Promise.reject(new Error('tts ' + r.status))))
          .then((b) => {
            if (my !== token) return;
            audioUrl = win.URL.createObjectURL(b);
            const a = new win.Audio(audioUrl);
            audio = a;
            a.playbackRate = rate;
            a.onended = () => { if (my === token && opts.onEnd) opts.onEnd(); };
            return a.play();
          })
          .catch(() => { if (my === token) fallback(spoken, opts, my); });
        return;
      }
      if (!synth || !hasUtter || !win) return fallback(spoken, opts, my);
      const u = new win.SpeechSynthesisUtterance(spoken);
      const vp = opts.voice || {}, list = vp.idx ? langVoices() : [];
      const vv = list.length ? list[vp.idx! % list.length] : voice;
      u.lang = vv ? vv.lang : lang === 'pt' ? 'pt-BR' : 'en-US';
      if (vv) u.voice = vv;
      u.rate = Math.min(2, rate * (vp.rate || 1));
      u.pitch = Math.min(2, Math.max(0, vp.pitch || 1));
      let started = false;
      u.onstart = () => { started = true; };
      u.onboundary = (ev) => { if (my === token && opts.onBoundary && typeof ev.charIndex === 'number') opts.onBoundary(ev.charIndex); };
      u.onend = () => { if (my === token && opts.onEnd) opts.onEnd(); };
      u.onerror = (ev) => {
        if (my !== token) return;
        const err = (ev as SpeechSynthesisErrorEvent).error;
        if (err === 'interrupted' || err === 'canceled') return;
        fallback(spoken, opts, my);
      };
      try { synth.cancel(); synth.speak(u); } catch { return fallback(spoken, opts, my); }
      // Some phones never start (no voice installed, autoplay rules): fall back.
      setTimeout(() => { if (my === token && !started && !synth.speaking) { synth.cancel(); fallback(spoken, opts, my); } }, 2500);
    },
    pause() {
      if (timer) { clearTimeout(timer); timer = null; timerLeft = Math.max(0, timerLeft - (Date.now() - timerStart)); return; }
      if (native) { void native.pause().catch(() => undefined); return; }
      if (audio) { audio.pause(); return; }
      if (synth) synth.pause();
    },
    resume() {
      if (timerEnd && !timer) { const f = timerEnd; runTimer(timerLeft, f); return; }
      if (native) { void native.resume().catch(() => undefined); return; }
      if (audio) { void audio.play().catch(() => undefined); return; }
      if (synth) synth.resume();
    },
    stop() { halt(true); },
    setMuted(m) { if (!m && mode === 'artifact' && !native) return; muted = m; },
    setRate(r) { rate = Math.min(2, Math.max(0.5, r)); if (audio) audio.playbackRate = rate; if (native && native.setRate) void native.setRate(Math.min(1.5, rate)).catch(() => undefined); },
  };
  return api;
}
