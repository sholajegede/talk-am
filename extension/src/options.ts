import './options.css';
import { LANGUAGES, WRITE_IN, type Language, type WriteIn } from './engine/languages';
import { listModels, PROVIDERS } from './engine/model';
import { messageOf } from './engine/errors';
import { loadSettings, saveSettings, toPublic, type PublicSettings, type Settings } from './settings';
import { isMac, shortcutsFor } from './shortcuts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> & { lang?: string } = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children);
  return element;
}

let toastTimer = 0;
function toast(message: string) {
  const box = $('toast');
  box.textContent = message;
  box.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => box.classList.remove('on'), 1800);
}

let settings: PublicSettings;

async function save(changes: Partial<Settings>, note = 'Saved') {
  await saveSettings(changes);
  settings = toPublic(await loadSettings());
  render();
  toast(note);
}

function segmented<T extends string>(
  box: HTMLElement,
  options: readonly { code: T; label: string }[],
  value: T,
  pick: (code: T) => void,
) {
  box.replaceChildren(
    ...options.map((option) => {
      const button = el('button', { type: 'button', textContent: option.label });
      button.setAttribute('role', 'radio');
      button.setAttribute('aria-checked', String(option.code === value));
      if (!['spoken', 'en', 'none'].includes(option.code)) button.lang = option.code;
      button.onclick = () => pick(option.code);
      return button;
    }),
  );
}

function keyField(saved: boolean, placeholder: string, onSave: (value: string) => Promise<void>): HTMLElement {
  if (saved) {
    const replace = el('button', { type: 'button', className: 'text-button', textContent: 'Replace' });
    const remove = el('button', { type: 'button', className: 'text-button danger', textContent: 'Remove' });
    const row = el(
      'div',
      { className: 'key-saved' },
      el('span', { className: 'key-dot' }),
      el('span', { textContent: 'Key saved' }),
      replace,
      remove,
    );
    replace.onclick = () => row.replaceWith(keyField(false, placeholder, onSave));
    remove.onclick = () => void onSave('');
    return row;
  }
  const input = el('input', { type: 'password', placeholder, autocomplete: 'off', spellcheck: false });
  const form = el(
    'form',
    { className: 'key-form' },
    input,
    el('button', { className: 'button', type: 'submit', textContent: 'Save key' }),
  );
  form.onsubmit = (event) => {
    event.preventDefault();
    if (input.value.trim()) void onSave(input.value.trim());
  };
  return form;
}

function renderShortcuts() {
  const mac = isMac();
  const details = {
    dictate: ['Talk', 'Hold to talk, let go to type it. Tap once for hands-free.'],
    command: ['Command', 'Select text, hold and say what to do with it, like “translate this to Hausa”.'],
    read: ['Read aloud', 'Select text and press once to hear it. Press again to stop. Or right-click the selection.'],
  } as const;
  const rows = shortcutsFor(mac).map((shortcut) => {
    const [title, detail] = details[shortcut.action];
    return el(
      'div',
      { className: 'row' },
      el(
        'div',
        {},
        el('p', { className: 'row-title', textContent: title }),
        el('p', { className: 'row-detail', textContent: detail }),
      ),
      el('span', { className: 'keycaps' }, ...shortcut.keys.map((key) => el('kbd', { textContent: key }))),
    );
  });
  $('shortcuts').append(
    ...rows,
    el('p', {
      className: 'row-detail',
      textContent:
        'Works in any website you can type in. If the Talk Am desktop app is running, it gets these shortcuts first.',
    }),
  );
}

async function renderMicrophone() {
  const status = $('mic-status');
  const button = $<HTMLButtonElement>('mic-allow');
  const state = await navigator.permissions.query({ name: 'microphone' as PermissionName }).catch(() => null);
  const show = (value: PermissionState | undefined) => {
    button.hidden = value === 'granted';
    status.textContent =
      value === 'granted'
        ? 'Allowed. Talk Am only listens while you hold or tap the shortcut.'
        : value === 'denied'
          ? 'Blocked. Click the icon at the right of the address bar to allow it for Talk Am, then reload this page.'
          : 'Chrome asks once. Talk Am only listens while you hold or tap the shortcut.';
  };
  show(state?.state);
  if (state) state.onchange = () => show(state.state);
  button.onclick = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      show('granted');
    } catch {
      show('denied');
    }
  };
}

function renderModel() {
  const preset = PROVIDERS.find((p) => p.id === settings.provider);
  const options = [{ code: 'none', label: 'None' }, ...PROVIDERS.map((p) => ({ code: p.id, label: p.name }))];
  segmented($('providers'), options, settings.provider, (provider) => {
    if (provider !== settings.provider) void save({ provider, model: '', baseUrl: '', modelKey: '' });
  });

  const fields = $('model-fields');
  fields.hidden = !preset;
  if (!preset) {
    fields.replaceChildren();
    return;
  }
  const parts: HTMLElement[] = [];

  if (preset.id === 'custom' || preset.id === 'ollama') {
    const input = el('input', {
      value: settings.baseUrl || preset.baseUrl,
      placeholder: 'https://example.com/v1',
      spellcheck: false,
    });
    const form = el(
      'form',
      { className: 'key-form' },
      input,
      el('button', { className: 'button ghost', type: 'submit', textContent: 'Save' }),
    );
    form.onsubmit = async (event) => {
      event.preventDefault();
      let origin: string;
      try {
        origin = new URL(input.value.trim()).origin;
      } catch {
        return toast('That address is not a URL');
      }
      const granted = await chrome.permissions.request({ origins: [`${origin}/*`] });
      if (!granted) return toast('Talk Am needs permission to reach that server');
      await save({ baseUrl: input.value.trim() });
    };
    parts.push(el('label', { className: 'field' }, el('span', { textContent: 'Server address' }), form));
  }

  if (preset.needsKey || preset.id === 'custom') {
    const link = preset.keyUrl
      ? el('a', { href: preset.keyUrl, target: '_blank', rel: 'noreferrer', textContent: 'Get a key' })
      : '';
    parts.push(
      el(
        'div',
        { className: 'field' },
        el('span', {}, `${preset.name} key `, link),
        keyField(settings.hasModelKey, 'Paste your key', (value) =>
          save({ modelKey: value }, value ? 'Key saved' : 'Key removed'),
        ),
      ),
    );
  }

  const modelInput = el('input', {
    value: settings.model,
    placeholder: preset.defaultModel ?? 'Model name',
    spellcheck: false,
  });
  modelInput.setAttribute('list', 'model-list');
  const list = el('datalist', { id: 'model-list' });
  const load = el('button', { className: 'button ghost', type: 'button', textContent: 'Load models' });
  load.onclick = async () => {
    load.disabled = true;
    try {
      const all = await loadSettings();
      const models = await listModels({
        provider: all.provider,
        key: all.modelKey,
        model: all.model,
        baseUrl: all.baseUrl,
      });
      list.replaceChildren(...models.map((id) => el('option', { value: id })));
      toast(models.length ? `${models.length} models. Start typing to pick one.` : 'No models found');
      modelInput.focus();
    } catch (error) {
      toast(messageOf(error));
    } finally {
      load.disabled = false;
    }
  };
  modelInput.onchange = () => void save({ model: modelInput.value.trim() });
  parts.push(
    el(
      'label',
      { className: 'field' },
      el('span', { textContent: 'Model' }),
      el('div', { className: 'model-pick' }, modelInput, load, list),
    ),
  );
  if (preset.id === 'ollama') {
    parts.push(
      el('small', {
        className: 'row-detail',
        textContent:
          'If Ollama refuses Talk Am, start it with OLLAMA_ORIGINS=chrome-extension://* so it accepts requests from extensions.',
      }),
    );
  }
  fields.replaceChildren(...parts);
}

function renderSnippets() {
  $('snippets').replaceChildren(
    ...settings.snippets.map((snippet, index) => {
      const remove = el('button', { type: 'button', className: 'text-button danger', textContent: 'Remove' });
      remove.onclick = () =>
        void save({ snippets: settings.snippets.filter((_, i) => i !== index) }, 'Snippet removed');
      return el(
        'li',
        {},
        el('strong', { textContent: snippet.trigger }),
        el('span', { textContent: snippet.text }),
        remove,
      );
    }),
  );
}

function render() {
  $('plotweaver-key').replaceChildren(
    keyField(settings.hasPlotweaverKey, 'Paste your Plotweaver key', (value) =>
      save({ plotweaverKey: value }, value ? 'Key saved' : 'Key removed'),
    ),
  );
  renderModel();
  segmented<WriteIn>($('write-in'), WRITE_IN, settings.writeIn, (writeIn) => void save({ writeIn }));
  segmented<Language>($('read-in'), LANGUAGES, settings.readIn, (readIn) => void save({ readIn }));
  const words = $<HTMLTextAreaElement>('words');
  if (document.activeElement !== words) words.value = settings.words.join('\n');
  renderSnippets();
}

async function init() {
  settings = toPublic(await loadSettings());
  renderShortcuts();
  void renderMicrophone();
  render();

  const words = $<HTMLTextAreaElement>('words');
  words.onchange = () =>
    void save({
      words: words.value
        .split('\n')
        .map((w) => w.trim())
        .filter(Boolean),
    });

  const form = $<HTMLFormElement>('snippet-form');
  form.onsubmit = (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const trigger = String(data.get('trigger') ?? '').trim();
    const text = String(data.get('text') ?? '').trim();
    if (!trigger || !text) return;
    form.reset();
    void save({ snippets: [...settings.snippets, { trigger, text }] }, 'Snippet added');
  };
}

void init();
