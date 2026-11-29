export interface SpeechCallbacks {
  onModeChange: (mode: 'web-speech' | 'local-recorder') => void;
  onTranscript: (text: string, isFinal: boolean) => void;
  onStatus: (status: 'idle' | 'listening' | 'transcribing') => void;
  onError: (msg: string) => void;
}

export interface SpeechController {
  supported: boolean;
  start: (lang: string, callbacks: SpeechCallbacks) => void;
  stop: () => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  }
}

function downsampleBuffer(buffer: Float32Array, inputRate: number, outputRate: number): Float32Array {
  if (outputRate >= inputRate) return buffer;
  const ratio = inputRate / outputRate;
  const newLen = Math.round(buffer.length / ratio);
  const result = new Float32Array(newLen);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
      accum += buffer[i];
      count++;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

function encodeWav16k(chunks: Float32Array[], inputSampleRate: number): Blob {
  let totalLen = 0;
  for (const c of chunks) totalLen += c.length;
  const merged = new Float32Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }

  const samples = downsampleBuffer(merged, inputSampleRate, 16000);
  const dataBytes = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (pos: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(pos + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, 16000, true);
  view.setUint32(28, 16000 * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let writePos = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(writePos, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    writePos += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

// Remember if browser Web Speech API fails with network/service error (e.g. Electron webviews)
// so subsequent taps jump straight to local microphone + Whisper STT without delay.
let webSpeechBlockedInBrowser = false;

export function createSpeechController(): SpeechController {
  const RecognitionCtor =
    typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : undefined;

  let recognition: SpeechRecognitionLike | null = null;
  let activeStream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let processor: ScriptProcessorNode | null = null;
  let sourceNode: MediaStreamAudioSourceNode | null = null;
  let pcmChunks: Float32Array[] = [];
  let currentLang = 'hi-en';
  let currentCallbacks: SpeechCallbacks | null = null;
  let isRecordingWav = false;

  const startLocalWavRecorder = async (lang: string, callbacks: SpeechCallbacks) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      callbacks.onStatus('idle');
      callbacks.onError('Microphone capture is unavailable in this browser. Please type your list or tap a sample below.');
      return;
    }

    try {
      callbacks.onModeChange('local-recorder');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      activeStream = stream;
      const AudioContextCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtx = new AudioContextCtor();
      sourceNode = audioCtx.createMediaStreamSource(stream);
      processor = audioCtx.createScriptProcessor(4096, 1, 1);
      pcmChunks = [];
      isRecordingWav = true;

      processor.onaudioprocess = (e) => {
        if (!isRecordingWav) return;
        const input = e.inputBuffer.getChannelData(0);
        pcmChunks.push(new Float32Array(input));
      };

      sourceNode.connect(processor);
      processor.connect(audioCtx.destination);
      callbacks.onStatus('listening');
    } catch {
      callbacks.onStatus('idle');
      callbacks.onError(
        'Microphone permission was denied or no mic was found. Allow mic access in your browser/OS settings, or type/tap a sample below.'
      );
    }
  };

  const stopLocalWavRecorder = async () => {
    if (!isRecordingWav) return;
    isRecordingWav = false;
    const sampleRate = audioCtx?.sampleRate || 48000;
    const captured = [...pcmChunks];
    pcmChunks = [];

    try {
      processor?.disconnect();
      sourceNode?.disconnect();
      activeStream?.getTracks().forEach((t) => t.stop());
      await audioCtx?.close();
    } catch {
      // ignore cleanup errors
    }
    processor = null;
    sourceNode = null;
    activeStream = null;
    audioCtx = null;

    if (!currentCallbacks) return;
    if (captured.length === 0) {
      currentCallbacks.onStatus('idle');
      return;
    }

    currentCallbacks.onStatus('transcribing');
    try {
      const wavBlob = encodeWav16k(captured, sampleRate);
      const fd = new FormData();
      fd.append('audio', wavBlob, 'voice.wav');
      fd.append('language', currentLang);
      const resp = await fetch('/api/voice/transcribe', { method: 'POST', body: fd });
      if (!resp.ok) throw new Error('Transcription failed');
      const data = (await resp.json()) as { transcript?: string; provider?: string };
      if (data.transcript && data.transcript.trim()) {
        currentCallbacks.onTranscript(data.transcript.trim(), true);
      } else {
        currentCallbacks.onError('Could not hear clear speech. Please try speaking closer to the mic.');
      }
    } catch {
      currentCallbacks.onError('Voice transcription failed. Please type your list or tap a sample.');
    } finally {
      currentCallbacks.onStatus('idle');
    }
  };

  return {
    supported:
      Boolean(RecognitionCtor) ||
      (typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia)),
    start(lang, callbacks) {
      currentLang = lang;
      currentCallbacks = callbacks;

      if (RecognitionCtor && !webSpeechBlockedInBrowser) {
        try {
          callbacks.onModeChange('web-speech');
          const rec = new RecognitionCtor();
          recognition = rec;
          rec.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
          rec.continuous = true;
          rec.interimResults = true;
          let switchedToFallback = false;

          rec.onresult = (event) => {
            let fullText = '';
            let isFinal = false;
            for (let i = 0; i < event.results.length; i++) {
              fullText += event.results[i][0].transcript + ' ';
              if (event.results[i].isFinal) isFinal = true;
            }
            callbacks.onTranscript(fullText.trim(), isFinal);
          };

          rec.onerror = (ev) => {
            if (ev.error === 'network' || ev.error === 'service-not-allowed' || ev.error === 'language-not-supported') {
              // Seamless automatic fallback to Local Whisper WAV Recorder!
              webSpeechBlockedInBrowser = true;
              switchedToFallback = true;
              recognition = null;
              startLocalWavRecorder(lang, callbacks);
              return;
            }
            callbacks.onStatus('idle');
            if (ev.error === 'not-allowed') {
              callbacks.onError('Microphone permission denied. Please allow mic access or use typing / sample clips below.');
            } else if (ev.error !== 'aborted') {
              callbacks.onError(`Voice recognition issue (${ev.error}). You can keep typing or tap a sample.`);
            }
          };

          rec.onend = () => {
            if (!switchedToFallback && recognition === rec) {
              recognition = null;
              callbacks.onStatus('idle');
            }
          };

          callbacks.onStatus('listening');
          rec.start();
          return;
        } catch {
          webSpeechBlockedInBrowser = true;
        }
      }

      startLocalWavRecorder(lang, callbacks);
    },
    stop() {
      if (recognition) {
        const rec = recognition;
        recognition = null;
        try {
          rec.stop();
        } catch {
          // ignore
        }
        currentCallbacks?.onStatus('idle');
      }
      if (isRecordingWav) {
        void stopLocalWavRecorder();
      }
    },
  };
}
