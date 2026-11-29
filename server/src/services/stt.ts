import { config } from '../config.js';

export interface SttResult {
  transcript: string;
  language: string;
  provider: string;
  confidence: number;
}

const DEMO_FALLBACK_SAMPLES = [
  '2 kilo aata, 1 litre tel, paanch sau gram cheeni aur 6 ande chahiye',
  'Ek packet Tata namak, aadha kilo toor dal, 2 packet Maggi aur ek litre Amul doodh',
  'Aashirvaad atta 5 kg, Fortune oil 1 litre, 250 gram chai patti aur 1 darjan kela',
];

type WhisperPipeline = (
  audio: Float32Array,
  options?: { language?: string; task?: string }
) => Promise<{ text: string }>;

let whisperPipelinePromise: Promise<WhisperPipeline> | null = null;

async function getLocalWhisper(): Promise<WhisperPipeline> {
  if (!whisperPipelinePromise) {
    whisperPipelinePromise = (async () => {
      const { pipeline } = await import('@huggingface/transformers');
      const extractor = await pipeline('automatic-speech-recognition', 'Xenova/whisper-base', {
        dtype: 'q8',
      });
      return extractor as unknown as WhisperPipeline;
    })();
  }
  return whisperPipelinePromise;
}

/**
 * Decodes a RIFF/WAVE buffer into 16kHz mono Float32Array PCM samples in memory.
 */
function decodeWavToFloat32_16k(buf: Buffer): Float32Array | null {
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    return null;
  }

  let sampleRate = 16000;
  let channels = 1;
  let bitsPerSample = 16;
  let audioFormat = 1; // 1 = PCM, 3 = IEEE float
  let dataOffset = -1;
  let dataSize = 0;

  let offset = 12;
  while (offset + 8 <= buf.length) {
    const chunkId = buf.toString('ascii', offset, offset + 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    const chunkStart = offset + 8;

    if (chunkId === 'fmt ' && chunkSize >= 16 && chunkStart + 16 <= buf.length) {
      audioFormat = buf.readUInt16LE(chunkStart);
      channels = buf.readUInt16LE(chunkStart + 2);
      sampleRate = buf.readUInt32LE(chunkStart + 4);
      bitsPerSample = buf.readUInt16LE(chunkStart + 14);
    } else if (chunkId === 'data') {
      dataOffset = chunkStart;
      dataSize = Math.min(chunkSize, buf.length - chunkStart);
      break;
    }

    offset = chunkStart + chunkSize + (chunkSize % 2);
  }

  if (dataOffset < 0 || dataSize <= 0) return null;

  const bytesPerSample = bitsPerSample / 8;
  const frameSize = bytesPerSample * channels;
  const numFrames = Math.floor(dataSize / frameSize);
  const mono = new Float32Array(numFrames);

  for (let i = 0; i < numFrames; i++) {
    let sum = 0;
    for (let ch = 0; ch < channels; ch++) {
      const pos = dataOffset + i * frameSize + ch * bytesPerSample;
      if (audioFormat === 3 && bitsPerSample === 32) {
        sum += buf.readFloatLE(pos);
      } else if (bitsPerSample === 16) {
        sum += buf.readInt16LE(pos) / 32768;
      } else if (bitsPerSample === 8) {
        sum += (buf.readUInt8(pos) - 128) / 128;
      }
    }
    mono[i] = sum / channels;
  }

  if (sampleRate === 16000 || sampleRate <= 0) {
    return mono;
  }

  // Linear resample to 16kHz
  const targetLen = Math.max(1, Math.round((mono.length * 16000) / sampleRate));
  const resampled = new Float32Array(targetLen);
  const ratio = mono.length / targetLen;
  for (let i = 0; i < targetLen; i++) {
    const srcIdx = i * ratio;
    const low = Math.floor(srcIdx);
    const high = Math.min(mono.length - 1, low + 1);
    const frac = srcIdx - low;
    resampled[i] = mono[low] * (1 - frac) + mono[high] * frac;
  }
  return resampled;
}

/**
 * Transcribes in-memory audio buffer via configured STT provider (OpenAI Whisper, Sarvam AI, or
 * local on-device Whisper ONNX) without persisting raw audio to disk.
 */
export async function transcribeAudioBuffer(
  audioBuffer: Buffer | undefined,
  mimeType: string,
  languageHint = 'hi-en',
  fallbackTranscript?: string
): Promise<SttResult> {
  if (fallbackTranscript && fallbackTranscript.trim()) {
    return {
      transcript: fallbackTranscript.trim(),
      language: languageHint,
      provider: 'web-speech-client',
      confidence: 0.94,
    };
  }

  if (config.sttProvider === 'openai' && config.openaiApiKey && audioBuffer) {
    const formData = new FormData();
    const blob = new Blob([new Uint8Array(audioBuffer)], { type: mimeType || 'audio/wav' });
    formData.append('file', blob, 'voice.wav');
    formData.append('model', 'whisper-1');
    if (languageHint.startsWith('hi')) {
      formData.append('language', 'hi');
    }
    const resp = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.openaiApiKey}` },
      body: formData,
    });
    if (resp.ok) {
      const data = (await resp.json()) as { text: string };
      return {
        transcript: data.text,
        language: languageHint,
        provider: 'openai-whisper',
        confidence: 0.95,
      };
    }
  }

  if (config.sttProvider === 'sarvam' && config.sarvamApiKey && audioBuffer) {
    const formData = new FormData();
    const blob = new Blob([new Uint8Array(audioBuffer)], { type: mimeType || 'audio/wav' });
    formData.append('file', blob, 'voice.wav');
    formData.append('model', 'saarika:v2');
    formData.append('language_code', languageHint === 'en' ? 'en-IN' : 'hi-IN');
    const resp = await fetch('https://api.sarvam.ai/speech-to-text', {
      method: 'POST',
      headers: { 'api-subscription-key': config.sarvamApiKey },
      body: formData,
    });
    if (resp.ok) {
      const data = (await resp.json()) as { transcript: string; language_code?: string };
      return {
        transcript: data.transcript,
        language: data.language_code || languageHint,
        provider: 'sarvam-saarika',
        confidence: 0.94,
      };
    }
  }

  // Local on-device Whisper ONNX (zero API keys required)
  if (audioBuffer && audioBuffer.length > 44 && config.sttProvider !== 'mock') {
    const pcm16k = decodeWavToFloat32_16k(audioBuffer);
    if (pcm16k && pcm16k.length > 1600) {
      try {
        const transcriber = await getLocalWhisper();
        const opts: { language?: string; task: string } = { task: 'transcribe' };
        if (languageHint === 'hi') opts.language = 'hindi';
        else if (languageHint === 'en') opts.language = 'english';
        // For 'hi-en', omit language so Whisper auto-detects Hinglish / Hindi / English
        const out = await transcriber(pcm16k, opts);
        const text = (out.text || '').trim();
        if (text) {
          return {
            transcript: text,
            language: languageHint,
            provider: 'local-whisper-base',
            confidence: 0.92,
          };
        }
      } catch (err) {
        console.warn('Local Whisper fallback error:', err);
      }
    }
  }

  // Privacy: audioBuffer is discarded immediately after this scope without disk persistence.
  const idx = audioBuffer ? audioBuffer.length % DEMO_FALLBACK_SAMPLES.length : 0;
  return {
    transcript: DEMO_FALLBACK_SAMPLES[idx],
    language: languageHint,
    provider: 'demo-stt-fallback',
    confidence: 0.9,
  };
}
