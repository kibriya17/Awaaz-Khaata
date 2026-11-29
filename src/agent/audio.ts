/**
 * Browser audio helpers.
 *
 * MediaRecorder produces webm/opus or mp4 depending on the browser, but Gemini
 * accepts WAV/MP3/OGG/AAC/FLAC. We therefore decode the recording and re-encode
 * it as 16 kHz mono 16-bit WAV in the browser — no server, no dependencies.
 */
import type { Lang } from '../types'

export function isAudioRecordingSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  )
}

export interface RecordingResult {
  blob: Blob
  durationMs: number
}

export class VoiceRecorder {
  private recorder: MediaRecorder | null = null
  private stream: MediaStream | null = null
  private chunks: Blob[] = []
  private startedAt = 0

  get isRecording(): boolean {
    return this.recorder?.state === 'recording'
  }

  async start(): Promise<void> {
    if (!isAudioRecordingSupported()) throw new Error('unsupported')

    // 48 kHz + automatic gain keeps quiet shop-counter speech audible; echo and
    // noise suppression matter far more than stereo for a single speaker.
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
        sampleRate: 48_000,
      },
    })

    const preferred = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
    const mimeType = preferred.find((type) => MediaRecorder.isTypeSupported?.(type))
    this.recorder = mimeType
      ? new MediaRecorder(this.stream, { mimeType })
      : new MediaRecorder(this.stream)

    this.chunks = []
    this.recorder.ondataavailable = (event) => {
      if (event.data.size > 0) this.chunks.push(event.data)
    }
    this.startedAt = Date.now()
    this.recorder.start()
  }

  async stop(): Promise<RecordingResult> {
    const recorder = this.recorder
    if (!recorder) throw new Error('not_recording')

    const stopped = new Promise<Blob>((resolve) => {
      recorder.onstop = () =>
        resolve(new Blob(this.chunks, { type: recorder.mimeType || 'audio/webm' }))
    })

    recorder.stop()
    const blob = await stopped
    const durationMs = Date.now() - this.startedAt
    this.cleanup()
    return { blob, durationMs }
  }

  cancel(): void {
    try {
      this.recorder?.stop()
    } catch {
      // already stopped
    }
    this.cleanup()
  }

  private cleanup(): void {
    this.stream?.getTracks().forEach((track) => track.stop())
    this.recorder = null
    this.stream = null
    this.chunks = []
  }
}

/** 16-bit PCM WAV encoder for an AudioBuffer. */
function encodeWav(buffer: AudioBuffer): ArrayBuffer {
  const samples = buffer.getChannelData(0)
  const bytesPerSample = 2
  const dataSize = samples.length * bytesPerSample
  const arrayBuffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(arrayBuffer)

  const writeString = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i))
  }

  writeString(0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeString(8, 'WAVE')
  writeString(12, 'fmt ')
  view.setUint32(16, 16, true) // PCM chunk size
  view.setUint16(20, 1, true) // audio format: PCM
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, buffer.sampleRate, true)
  view.setUint32(28, buffer.sampleRate * bytesPerSample, true)
  view.setUint16(32, bytesPerSample, true)
  view.setUint16(34, 16, true)
  writeString(36, 'data')
  view.setUint32(40, dataSize, true)

  let offset = 44
  for (let i = 0; i < samples.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true)
    offset += bytesPerSample
  }

  return arrayBuffer
}

function base64FromArrayBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  const chunkSize = 0x8000
  let binary = ''
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

/** Converts any recorded blob into Gemini-friendly base64 WAV. */
export async function toWavBase64(blob: Blob): Promise<{ data: string; mimeType: string }> {
  const arrayBuffer = await blob.arrayBuffer()
  const decodingContext = new AudioContext()
  try {
    const decoded = await decodingContext.decodeAudioData(arrayBuffer)
    const targetRate = 16000
    const frames = Math.max(Math.ceil(decoded.duration * targetRate), 1)
    const offline = new OfflineAudioContext(1, frames, targetRate)
    const source = offline.createBufferSource()
    source.buffer = decoded
    source.connect(offline.destination)
    source.start(0)
    const rendered = await offline.startRendering()
    return { data: base64FromArrayBuffer(encodeWav(rendered)), mimeType: 'audio/wav' }
  } finally {
    await decodingContext.close().catch(() => undefined)
  }
}

/** Speaks the agent reply when the shopkeeper has voice replies enabled. */
export function speak(text: string, lang: Lang): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
  const clean = text.trim()
  if (!clean) return
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(clean)
  utterance.lang = lang === 'ur' ? 'ur-PK' : 'en-PK'
  utterance.rate = 0.95
  window.speechSynthesis.speak(utterance)
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel()
  }
}
