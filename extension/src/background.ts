import { messageOf, NO_PLOTWEAVER_KEY, TalkError } from './engine/errors';
import { languageLabel } from './engine/languages';
import { createModel } from './engine/model';
import { command, dictate } from './engine/pipeline';
import { createPlotweaver } from './engine/plotweaver';
import { readAloud } from './engine/speech';
import { styleForSite } from './engine/styles';
import { fromBase64, toBase64 } from './engine/wav';
import type {
  Failure,
  Mode,
  OffscreenEvent,
  OffscreenMessage,
  OffscreenRequest,
  PageMessage,
  PillState,
  Recording,
  WorkerMessage,
} from './messages';
import { loadSettings } from './settings';

const MIN_SECONDS = 0.3;
const READ_MENU = 'talk-am-read';

interface Target {
  tabId: number;
  frameId: number;
}

interface Session extends Target {
  mode: Mode;
  selection: string;
  host: string;
  path: string;
}

let session: Session | null = null;
let reading: (Target & { id: number }) | null = null;
let nextReading = 0;
let opening: Promise<void> | null = null;

function tell(target: Target, message: WorkerMessage) {
  chrome.tabs.sendMessage(target.tabId, message, { frameId: target.frameId }).catch(() => undefined);
}

function pill(target: Target, state: PillState) {
  tell(target, { type: 'pill', pill: state });
}

function same(a: Target | null, b: Target): boolean {
  return a !== null && a.tabId === b.tabId && a.frameId === b.frameId;
}

async function offscreen<T>(message: OffscreenRequest): Promise<T> {
  opening ??= (async () => {
    if (await chrome.offscreen.hasDocument()) return;
    await chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: [chrome.offscreen.Reason.USER_MEDIA, chrome.offscreen.Reason.AUDIO_PLAYBACK],
      justification: 'Records your voice while you hold the shortcut, and plays text read aloud.',
    });
  })().finally(() => {
    opening = null;
  });
  await opening;
  return chrome.runtime.sendMessage({ ...message, target: 'offscreen' } satisfies OffscreenMessage);
}

async function clients() {
  const settings = await loadSettings();
  if (!settings.plotweaverKey) throw new TalkError(NO_PLOTWEAVER_KEY);
  const plotweaver = createPlotweaver(settings.plotweaverKey, settings.plotweaverUrl);
  const model = createModel({
    provider: settings.provider,
    key: settings.modelKey,
    model: settings.model,
    baseUrl: settings.baseUrl,
  });
  return { settings, plotweaver, model };
}

async function start(target: Target, message: Extract<PageMessage, { type: 'start' }>) {
  if (session) await offscreen({ type: 'discard' });
  await stopReading();
  const settings = await loadSettings();
  if (!settings.plotweaverKey) {
    pill(target, { state: 'error', message: NO_PLOTWEAVER_KEY });
    void chrome.runtime.openOptionsPage();
    return;
  }
  session = { ...target, mode: message.mode, selection: message.selection, host: message.host, path: message.path };
  const started = await offscreen<{ ok: true } | Failure>({ type: 'record' });
  if (!started.ok) {
    session = null;
    pill(target, { state: 'error', message: started.message });
    if (started.permission) void chrome.runtime.openOptionsPage();
    return;
  }
  pill(target, { state: 'listening', mode: message.mode });
}

async function stop(target: Target) {
  if (!same(session, target) || !session) return;
  const current = session;
  session = null;
  const recording = await offscreen<Recording | Failure>({ type: 'finish' });
  if (!recording.ok) return pill(target, { state: 'error', message: recording.message });
  if (recording.seconds < MIN_SECONDS) return pill(target, { state: 'idle' });

  pill(target, { state: 'writing' });
  try {
    const { settings, plotweaver, model } = await clients();
    const audio = new Blob([fromBase64(recording.audio)], { type: 'audio/wav' });
    const result =
      current.mode === 'command'
        ? await command(audio, current.selection, settings.words, plotweaver, model)
        : await dictate(
            {
              audio,
              writeIn: settings.writeIn,
              words: settings.words,
              snippets: settings.snippets,
              style: styleForSite(current.host, current.path),
            },
            plotweaver,
            model,
          );
    tell(target, { type: 'write', text: result.text });
  } catch (error) {
    pill(target, { state: 'error', message: messageOf(error) });
  }
}

async function cancel(target: Target) {
  if (!same(session, target)) return;
  session = null;
  await offscreen({ type: 'discard' });
  pill(target, { state: 'idle' });
}

async function stopReading() {
  if (!reading) return;
  const done = reading;
  reading = null;
  await offscreen({ type: 'silence' });
  pill(done, { state: 'idle' });
}

async function read(target: Target, text: string) {
  if (same(reading, target)) return stopReading();
  await stopReading();
  if (!text.trim())
    return pill(target, { state: 'error', message: 'Select some text first, then press the shortcut.' });
  const id = ++nextReading;
  reading = { ...target, id };
  const live = () => reading?.id === id;
  try {
    const { settings, plotweaver } = await clients();
    pill(target, { state: 'reading', language: languageLabel(settings.readIn) });
    await readAloud(
      text,
      settings.readIn,
      plotweaver,
      async (clip) => {
        if (!live()) return;
        await offscreen({ type: 'play', clip: toBase64(new Uint8Array(await clip.arrayBuffer())) });
      },
      () => !live(),
    );
    if (live()) await offscreen({ type: 'played-all' });
  } catch (error) {
    if (!live()) return;
    reading = null;
    await offscreen({ type: 'silence' });
    pill(target, { state: 'error', message: messageOf(error) });
  }
}

chrome.runtime.onMessage.addListener((message: PageMessage | OffscreenEvent, sender) => {
  if (message.type === 'level') {
    if (session) tell(session, { type: 'level', value: message.value });
    return false;
  }
  if (message.type === 'done-playing') {
    if (reading) {
      const done = reading;
      reading = null;
      pill(done, { state: 'idle' });
    }
    return false;
  }
  const tabId = sender.tab?.id;
  if (tabId === undefined) return false;
  const target = { tabId, frameId: sender.frameId ?? 0 };
  const work = {
    start: () => (message.type === 'start' ? start(target, message) : undefined),
    stop: () => stop(target),
    cancel: () => cancel(target),
    read: () => (message.type === 'read' ? read(target, message.text) : undefined),
  }[message.type];
  void work?.()?.catch((error: unknown) => pill(target, { state: 'error', message: messageOf(error) }));
  return false;
});

chrome.runtime.onInstalled.addListener(({ reason }) => {
  chrome.contextMenus.create({ id: READ_MENU, title: 'Read aloud with Talk Am', contexts: ['selection'] });
  if (reason === chrome.runtime.OnInstalledReason.INSTALL) void chrome.runtime.openOptionsPage();
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== READ_MENU || tab?.id === undefined) return;
  void read({ tabId: tab.id, frameId: info.frameId ?? 0 }, info.selectionText ?? '');
});

chrome.action.onClicked.addListener(() => void chrome.runtime.openOptionsPage());

chrome.tabs.onRemoved.addListener((tabId) => {
  if (session?.tabId === tabId) {
    session = null;
    void offscreen({ type: 'discard' });
  }
  if (reading?.tabId === tabId) void stopReading();
});
