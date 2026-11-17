// Human-readable diagnostics for microphone, native recognition and Whisper failures.
// Messages never include transcripts, audio or API keys.
export class VoiceError extends Error {
  constructor(code, message) { super(message); this.name = 'VoiceError'; this.code = code; }
}

export function micError(e) {
  const n = e?.name || '';
  if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError') return new VoiceError('mic-denied', 'Microphone permission denied. Allow microphone access for this site in the browser’s site settings, then try again.');
  if (n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'DevicesNotFoundError') return new VoiceError('mic-missing', 'No microphone found. Connect a microphone or choose one in the system settings.');
  if (n === 'NotReadableError' || n === 'AbortError') return new VoiceError('mic-busy', 'The microphone could not be opened; another app may be using it.');
  if (!globalThis.navigator?.mediaDevices?.getUserMedia) return new VoiceError('mic-unsupported', 'This browser does not offer microphone access here (it needs HTTPS or localhost).');
  return new VoiceError('mic-failed', `Microphone failed: ${e?.message || n || 'no details from the browser'}`);
}

const NATIVE = {
  'not-allowed': ['mic-denied', 'Microphone or speech-recognition permission denied.'],
  'service-not-allowed': ['native-blocked', 'The browser blocked on-device speech recognition for this page.'],
  'audio-capture': ['mic-missing', 'The recogniser could not capture audio from the microphone.'],
  'language-not-supported': ['native-pack', 'No on-device language pack for this language. Install it in Voice settings or use Whisper Local.'],
  network: ['native-network', 'The browser tried to use the network for recognition. This engine only runs on-device, so the result was discarded.'],
  'no-speech': ['no-speech', 'No speech was detected. Speak closer to the microphone and try again.'],
  aborted: ['aborted', 'Recording cancelled.'],
};
export function nativeError(code, message = '') {
  const [c, m] = NATIVE[code] || ['native-failed', `On-device recognition failed (${code || 'unknown reason'}${message ? `: ${message}` : ''}).`];
  return new VoiceError(c, m);
}

export function whisperError(e, phase = 'load') {
  const msg = String(e?.message || e || '');
  if (/out of memory|memory|allocation|bad_alloc|RangeError/i.test(msg) || e?.name === 'RangeError') return new VoiceError('memory', 'Not enough device memory for this Whisper model. Choose Tiny, close other tabs, or use Browser Native Local.');
  if (/webgpu|gpu adapter|no available backend.*webgpu/i.test(msg)) return new VoiceError('webgpu', 'WebGPU is unavailable on this device or browser. Choose “WASM / CPU” or “Automatic”.');
  if (phase === 'load' && /fetch|network|NetworkError|Failed to fetch|404|403|could not locate file|load failed/i.test(msg)) return new VoiceError('download', `Model download failed. Check the connection to huggingface.co (the model host) and try again. (${msg.slice(0, 160)})`);
  if (phase === 'load') return new VoiceError('load', `Whisper model failed to load: ${msg.slice(0, 200) || 'no details'}`);
  return new VoiceError('transcribe', `Transcription failed: ${msg.slice(0, 200) || 'no details'}`);
}
