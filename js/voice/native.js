// Browser Native Local engine: Web Speech API, strictly on-device
// (processLocally = true). There is no cloud fallback: if on-device recognition
// or the language pack is unavailable, the engine stays disabled.
import { VoiceError, nativeError } from './errors.js';
import { openMic, releaseMic } from './recorder.js';

export const PACK_LABELS = { available: 'Installed', downloadable: 'Download required', downloading: 'Downloading', unavailable: 'Unavailable', blocked: 'Permission blocked', unsupported: 'Not supported by this browser' };

/** The on-device SpeechRecognition constructor, or a reason why there is none. */
export function nativeSupport(win = globalThis) {
  const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
  if (!SR) return { SR: null, reason: 'This browser has no Web Speech recognition (SpeechRecognition). Use Whisper Local or type.' };
  if (typeof SR.available !== 'function' || !('processLocally' in (SR.prototype || {}))) {
    return { SR: null, reason: 'This browser’s speech recognition cannot be restricted to on-device processing (no processLocally / available()). It is disabled to avoid cloud recognition.' };
  }
  return { SR, reason: null };
}

/** Language-pack state for `lang`: available | downloadable | downloading | unavailable | blocked | unsupported. */
export async function packStatus(SR, lang) {
  if (!SR) return 'unsupported';
  try {
    const s = await SR.available({ langs: [lang], processLocally: true });
    return PACK_LABELS[s] ? s : 'unavailable';
  } catch (e) {
    return e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'blocked' : 'unavailable';
  }
}

/** Asks the browser to install the on-device pack. Resolves to the state the browser reports afterwards. */
export async function installPack(SR, lang) {
  if (typeof SR?.install !== 'function') throw new VoiceError('native-install', 'This browser cannot install speech language packs from a web page.');
  let ok;
  try { ok = await SR.install({ langs: [lang], processLocally: true }); } catch (e) { throw new VoiceError('native-install', `Language pack installation failed: ${e?.message || e?.name}`); }
  const state = await packStatus(SR, lang);
  if (!ok && state !== 'available') throw new VoiceError('native-install', 'The browser did not install the language pack.');
  return state;
}

export class NativeEngine {
  constructor({ win = globalThis } = {}) {
    this.id = 'native-local'; this.name = 'Browser Native Local';
    this.win = win; this.rec = null; this.stream = null; this.language = 'en-US';
  }

  async isSupported() { return !!nativeSupport(this.win).SR; }

  async prepare(language) {
    const { SR, reason } = nativeSupport(this.win);
    if (!SR) throw new VoiceError('native-unsupported', reason);
    const state = await packStatus(SR, language);
    if (state !== 'available') {
      throw new VoiceError('native-pack', state === 'downloadable' ? 'The on-device language pack is not installed yet. Install it in Voice settings.'
        : state === 'downloading' ? 'The on-device language pack is still downloading.'
          : state === 'blocked' ? 'The browser blocked on-device speech recognition for this page.'
            : `On-device recognition is unavailable for ${language} in this browser.`);
    }
    this.language = language;
  }

  /** Starts live recognition. `stream` may be shared (comparison mode); the engine stops it on finish. */
  /** `onEnd` fires when the recogniser stops by itself (silence, error) so the caller can finish the take. */
  async start({ stream = null, onInterim = () => {}, onFinalChunk = () => {}, onEnd = () => {} } = {}) {
    const { SR } = nativeSupport(this.win);
    const rec = new SR();
    rec.lang = this.language;
    rec.processLocally = true;
    if (rec.processLocally !== true) throw new VoiceError('native-unsupported', 'The browser refused on-device processing; recognition was not started.');
    rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
    this.finals = []; this.error = null; this.rec = rec;
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) { this.finals.push(r[0].transcript.trim()); onFinalChunk(this.finals.join(' ')); } else interim += r[0].transcript;
      }
      onInterim(interim.trim());
    };
    rec.onerror = (e) => { if (e.error !== 'aborted') this.error = nativeError(e.error, e.message); };
    this.stopping = false;
    this.ended = new Promise((res) => { rec.onend = () => { res(); if (!this.stopping && this.rec === rec) onEnd(); }; });
    this.stream = stream || await openMic(true); // unprocessed input, as the recogniser expects
    const track = this.stream.getAudioTracks()[0];
    try { rec.start(track); } catch (e) {
      if (e?.name !== 'TypeError') throw nativeError('start', e?.message);
      rec.start(); // browsers without MediaStreamTrack input capture the default microphone themselves
    }
  }

  async stop() {
    if (!this.rec) return { text: '' };
    this.stopping = true;
    this.rec.stop();
    await this.ended;
    this.finish();
    if (this.error && this.error.code !== 'no-speech') throw this.error;
    const text = this.finals.join(' ').replace(/\s+/g, ' ').trim();
    if (!text) throw this.error || nativeError('no-speech');
    return { engine: this.id, language: this.language, text, isFinal: true };
  }

  async cancel() { if (this.rec) { this.stopping = true; this.rec.abort(); this.finish(); } }

  finish() { releaseMic(this.stream); this.stream = null; this.rec = null; }

  async dispose() { await this.cancel(); }
}
