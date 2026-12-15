import { downsample, encodeWav } from './wav';

const TARGET_RATE = 16_000;
export const MAX_SECONDS = 30;
const MIN_SECONDS = 0.4;

const WORKLET = `
class Tap extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel) this.port.postMessage(channel.slice(0));
    return true;
  }
}
registerProcessor('tap', Tap);
`;

/**
 * Push-to-talk microphone recorder that writes 16 kHz WAV. Browsers record WebM or MP4 by
 * default, which Plotweaver's transcription does not take, so it taps raw samples instead.
 */
export class Recorder {
  #stream: MediaStream | null = null;
  #context: AudioContext | null = null;
  #source: MediaStreamAudioSourceNode | null = null;
  #node: AudioWorkletNode | null = null;
  #chunks: Float32Array[] = [];
  #length = 0;

  /** Asks for the microphone once, so the first press starts recording straight away. */
  async prepare(): Promise<void> {
    if (this.#context) return;
    this.#stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    });
    this.#context = new AudioContext();
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
    await this.#context.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    this.#source = this.#context.createMediaStreamSource(this.#stream);
  }

  /** `onLevel` gets the loudness of each chunk, 0 to 1. `onLimit` fires at the time limit. */
  async start(onLevel: (level: number) => void, onLimit: () => void): Promise<void> {
    await this.prepare();
    const context = this.#context!;
    await context.resume();
    this.#chunks = [];
    this.#length = 0;
    const limit = context.sampleRate * MAX_SECONDS;
    this.#node = new AudioWorkletNode(context, 'tap');
    this.#node.port.onmessage = (event: MessageEvent<Float32Array>) => {
      const chunk = event.data;
      this.#chunks.push(chunk);
      this.#length += chunk.length;
      let sum = 0;
      for (let i = 0; i < chunk.length; i++) sum += chunk[i]! * chunk[i]!;
      onLevel(Math.min(1, Math.sqrt(sum / chunk.length) * 6));
      if (this.#length >= limit) onLimit();
    };
    this.#source!.connect(this.#node);
  }

  /** Stops and returns the WAV, or null when the press was too short to hold any speech. */
  stop(): Uint8Array | null {
    if (!this.#context || !this.#node) return null;
    this.#source?.disconnect(this.#node);
    this.#node.port.onmessage = null;
    this.#node = null;
    const rate = this.#context.sampleRate;
    if (this.#length / rate < MIN_SECONDS) return null;
    const samples = new Float32Array(this.#length);
    let offset = 0;
    for (const chunk of this.#chunks) {
      samples.set(chunk, offset);
      offset += chunk.length;
    }
    this.#chunks = [];
    return encodeWav(downsample(samples, rate, TARGET_RATE), TARGET_RATE);
  }

  close(): void {
    this.#stream?.getTracks().forEach((track) => track.stop());
    void this.#context?.close();
    this.#stream = null;
    this.#context = null;
    this.#source = null;
  }
}
