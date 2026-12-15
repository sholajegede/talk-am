import { MAX_SECONDS, type Mode, type PageMessage, type WorkerMessage } from './messages';
import { Pill } from './pill';
import { isMac, shortcutsFor, type Shortcut } from './shortcuts';
import { remember, selectedText, writeAt, type Spot } from './write';

const TAP_MS = 350;
const mac = isMac();
const shortcuts = shortcutsFor(mac);
const keys = (action: Shortcut['action']) => shortcuts.find((s) => s.action === action)!.keys.join(' + ');

let pill: Pill | null = null;
let spot: Spot | null = null;
let holding: { mode: Mode; at: number; handsFree: boolean; timer: number } | null = null;
let reading = false;

const view = () => (pill ??= new Pill());

function send(message: PageMessage) {
  try {
    void chrome.runtime.sendMessage(message).catch(() => undefined);
  } catch {
    // The extension was updated or removed since this page loaded.
    holding = null;
    view().show({ state: 'error', message: 'Talk Am was updated. Reload this page to use it here.' });
  }
}

function start(mode: Mode) {
  spot = remember();
  const timer = window.setTimeout(stop, MAX_SECONDS * 1000);
  holding = { mode, at: performance.now(), handsFree: false, timer };
  send({
    type: 'start',
    mode,
    selection: mode === 'command' ? selectedText(spot) : '',
    host: location.hostname,
    path: location.pathname,
  });
}

function stop() {
  if (!holding) return;
  clearTimeout(holding.timer);
  holding = null;
  send({ type: 'stop' });
}

function cancel() {
  if (!holding) return;
  clearTimeout(holding.timer);
  holding = null;
  send({ type: 'cancel' });
}

function quiet(event: KeyboardEvent) {
  event.preventDefault();
  event.stopImmediatePropagation();
}

window.addEventListener(
  'keydown',
  (event) => {
    const shortcut = shortcuts.find((s) => s.matches(event));
    if (holding && event.key === 'Escape') {
      quiet(event);
      return cancel();
    }
    if (!shortcut) return;
    quiet(event);
    if (event.repeat) return;
    if (shortcut.action === 'read') {
      const text = window.getSelection()?.toString().trim() || selectedText(remember());
      return send({ type: 'read', text });
    }
    if (holding) return stop();
    start(shortcut.action);
  },
  true,
);

window.addEventListener(
  'keyup',
  (event) => {
    if (!holding || holding.handsFree) return;
    const released = event.code === 'Space' || event.key === 'Alt' || event.key === 'Control' || event.key === 'Shift';
    if (!released) return;
    quiet(event);
    if (performance.now() - holding.at < TAP_MS) {
      holding.handsFree = true;
      view().show({ state: 'listening', mode: holding.mode }, `Press ${keys(holding.mode)} to stop`);
      return;
    }
    stop();
  },
  true,
);

window.addEventListener('blur', () => {
  if (holding && !holding.handsFree) stop();
});

chrome.runtime.onMessage.addListener((message: WorkerMessage) => {
  switch (message.type) {
    case 'level':
      pill?.level(message.value);
      return;
    case 'pill': {
      const state = message.pill;
      if (state.state === 'listening' && holding?.handsFree) {
        view().show(state, `Press ${keys(state.mode)} to stop`);
        return;
      }
      if (state.state === 'error' && holding) {
        clearTimeout(holding.timer);
        holding = null;
      }
      reading = state.state === 'reading';
      view().show(state, reading ? `Press ${keys('read')} to stop` : '');
      return;
    }
    case 'write': {
      const target = spot;
      spot = null;
      void writeAt(target, message.text).then((result) => {
        if (result === 'written') return view().show({ state: 'idle' });
        view().show(
          result === 'copied'
            ? { state: 'note', message: `Copied. Click where it should go and press ${mac ? '⌘' : 'Ctrl'} V.` }
            : { state: 'error', message: 'Talk Am could not type here.' },
        );
      });
      return;
    }
  }
});
