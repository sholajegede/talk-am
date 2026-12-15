import { encodeWav, fromBase64, toBase64 } from './engine/wav';
import { MAX_SECONDS, type Failure, type OffscreenEvent, type OffscreenMessage, type Recording } from './messages';

const RATE = 16_000;
const LEVEL_EVERY_MS = 50;

interface Take {
  stream: MediaStream;
  context: AudioContext;
  chunks: Float32Array[];
  length: number;
}

let take: Take | null = null;

function emit(event: OffscreenEvent) {
  chrome.runtime.sendMessage(event).catch(() => undefined);
}

function close() {
  if (!take) return;
  take.stream.getTracks().forEach((track) => track.stop());
  void take.context.close();
  take = null;
}

async function record(): Promise<{ ok: true } | Failure> {
  close();
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch (error) {
    const denied =
      error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'SecurityError');
    return denied
      ? { ok: false, permission: true, message: 'Talk Am needs your microphone. Allow it in Talk Am settings.' }
      : { ok: false, message: 'No microphone found. Plug one in and try again.' };
  }

  const context = new AudioContext({ sampleRate: RATE });
  await context.audioWorklet.addModule(chrome.runtime.getURL('tap.js'));
  const source = context.createMediaStreamSource(stream);
  const tap = new AudioWorkletNode(context, 'tap', { numberOfOutputs: 1 });
  const mute = context.createGain();
  mute.gain.value = 0;
  source.connect(tap).connect(mute).connect(context.destination);

  const current: Take = { stream, context, chunks: [], length: 0 };
  take = current;
  let lastLevel = 0;
  let peak = 0;
  tap.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
    if (take !== current || current.length >= MAX_SECONDS * RATE) return;
    current.chunks.push(data);
    current.length += data.length;
    let sum = 0;
    for (const sample of data) sum += sample * sample;
    peak = Math.max(peak, Math.sqrt(sum / data.length));
    const now = performance.now();
    if (now - lastLevel >= LEVEL_EVERY_MS) {
      emit({ type: 'level', value: Math.min(1, peak * 6) });
      lastLevel = now;
      peak = 0;
    }
  };
  return { ok: true };
}

function finish(): Recording | Failure {
  if (!take) return { ok: false, message: 'Not listening.' };
  const samples = new Float32Array(take.length);
  let offset = 0;
  for (const chunk of take.chunks) {
    samples.set(chunk, offset);
    offset += chunk.length;
  }
  close();
  return { ok: true, audio: toBase64(encodeWav(samples, RATE)), seconds: samples.length / RATE };
}

const queue: string[] = [];
let player: HTMLAudioElement | null = null;
let allQueued = false;

function playNext() {
  if (player) return;
  const clip = queue.shift();
  if (!clip) {
    if (allQueued) {
      allQueued = false;
      emit({ type: 'done-playing' });
    }
    return;
  }
  const url = URL.createObjectURL(new Blob([fromBase64(clip)], { type: 'audio/wav' }));
  const audio = new Audio(url);
  player = audio;
  const next = () => {
    URL.revokeObjectURL(url);
    if (player === audio) player = null;
    playNext();
  };
  audio.onended = next;
  audio.onerror = next;
  void audio.play().catch(next);
}

function silence() {
  queue.length = 0;
  allQueued = false;
  if (player) {
    player.pause();
    player = null;
  }
}

chrome.runtime.onMessage.addListener((message: OffscreenMessage, _sender, reply) => {
  if (message.target !== 'offscreen') return false;
  switch (message.type) {
    case 'record':
      void record().then(reply);
      return true;
    case 'finish':
      reply(finish());
      return false;
    case 'discard':
      close();
      reply({ ok: true });
      return false;
    case 'play':
      queue.push(message.clip);
      playNext();
      reply({ ok: true });
      return false;
    case 'played-all':
      allQueued = true;
      playNext();
      reply({ ok: true });
      return false;
    case 'silence':
      silence();
      reply({ ok: true });
      return false;
  }
});
