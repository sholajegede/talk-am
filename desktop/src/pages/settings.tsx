import { useEffect, useState } from 'react';
import { disable, enable, isEnabled } from '@tauri-apps/plugin-autostart';
import { openUrl } from '@tauri-apps/plugin-opener';
import { api, errorText, HOLD_KEYS, LANGUAGES, WRITE_IN } from '../api';
import { KeyField } from '../components/key-field';
import { ModelSettings } from '../components/model-settings';
import { ShortcutField } from '../components/shortcut-field';
import { PageHead, Row, Toggle } from '../components/ui';
import { useApp } from '../context';

export function SettingsPage() {
  const { view, save, setKey } = useApp();
  const { settings, platform } = view;
  const [atLogin, setAtLogin] = useState(false);
  const [shortcutError, setShortcutError] = useState<string | null>(null);

  useEffect(() => {
    isEnabled()
      .then(setAtLogin)
      .catch(() => undefined);
  }, []);

  const shortcut = (field: 'dictateShortcut' | 'commandShortcut' | 'readShortcut') => async (value: string) => {
    setShortcutError(null);
    try {
      await save({ [field]: value });
    } catch (e) {
      setShortcutError(errorText(e));
    }
  };

  return (
    <div className="narrow settings">
      <PageHead title="Settings">
        Your keys stay in your {platform === 'macos' ? 'Keychain' : 'Credential Manager'}. Talk Am sends your voice
        straight to the services you pick, nowhere else.
      </PageHead>

      <section className="group">
        <h2>Plotweaver</h2>
        <p className="row-detail">
          Hears English, Pidgin, Yorùbá, Hausa and Igbo, even mixed in one sentence, and translates between them.{' '}
          <button className="text-button" onClick={() => void openUrl('https://plotweaver.app')}>
            Get a key at plotweaver.app
          </button>
        </p>
        <KeyField
          saved={view.hasPlotweaverKey}
          placeholder="Paste your Plotweaver key"
          onSave={(value) => setKey('plotweaver', value)}
        />
      </section>

      <section className="group">
        <h2>Writing model</h2>
        <p className="row-detail">
          Turns what you said into clean text and runs command mode. Bring a key from any of these.
        </p>
        <ModelSettings />
      </section>

      <section className="group">
        <h2>Write it in</h2>
        <div className="segmented" role="radiogroup" aria-label="Write it in">
          {WRITE_IN.map((option) => (
            <button
              key={option.code}
              role="radio"
              aria-checked={settings.writeIn === option.code}
              lang={option.code === 'spoken' || option.code === 'en' ? undefined : option.code}
              onClick={() => void save({ writeIn: option.code })}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="row-detail">You can also switch this from the menu bar icon.</p>
      </section>

      <section className="group">
        <h2>Read aloud in</h2>
        <div className="segmented" role="radiogroup" aria-label="Read aloud in">
          {LANGUAGES.map((option) => (
            <button
              key={option.code}
              role="radio"
              aria-checked={settings.readIn === option.code}
              lang={option.code === 'en' ? undefined : option.code}
              onClick={() => void save({ readIn: option.code })}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="row-detail">
          Plotweaver translates the selected text into this language first when it is written in another one, then reads
          it in a native voice.
        </p>
      </section>

      <section className="group">
        <h2>Shortcuts</h2>
        {platform !== 'linux' && (
          <div className="hold-key">
            <p className="row-title">Hold one key to talk</p>
            <p className="row-detail">
              Hold it and talk, or tap it once for hands-free. Pressed with another key, it is left alone, so your key
              combinations still work.
            </p>
            <div className="segmented" role="radiogroup" aria-label="Hold one key to talk">
              {HOLD_KEYS[platform].map((option) => (
                <button
                  key={option.code}
                  role="radio"
                  aria-checked={settings.holdKey === option.code}
                  onClick={() => void save({ holdKey: option.code })}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {view.globeKeyBusy && (
              <p className="row-detail">
                Fn also opens the emoji picker or switches your input source right now.{' '}
                <button className="text-button" onClick={() => void api.askPermission('keyboard')}>
                  Open Keyboard settings
                </button>{' '}
                and set “Press 🌐 key to” to Do Nothing.
              </p>
            )}
          </div>
        )}
        <Row title="Talk" detail="Hold to talk, or tap once for hands-free. Works alongside the key above.">
          <ShortcutField value={settings.dictateShortcut} platform={platform} onChange={shortcut('dictateShortcut')} />
        </Row>
        <Row title="Command" detail="Select text, hold and say what to do with it.">
          <ShortcutField value={settings.commandShortcut} platform={platform} onChange={shortcut('commandShortcut')} />
        </Row>
        <Row title="Read aloud" detail="Select text and press it once to hear it. Press again to stop.">
          <ShortcutField value={settings.readShortcut} platform={platform} onChange={shortcut('readShortcut')} />
        </Row>
        {shortcutError && <p className="field-error">{shortcutError}</p>}
      </section>

      <section className="group">
        <h2>General</h2>
        <Row title="Live words" detail="Show your words above the pill while you talk.">
          <Toggle
            checked={settings.liveWords}
            onChange={(value) => void save({ liveWords: value })}
            label="Live words"
          />
        </Row>
        <Row title="Sounds" detail="A soft click when listening starts and stops.">
          <Toggle checked={settings.sounds} onChange={(value) => void save({ sounds: value })} label="Sounds" />
        </Row>
        <Row title="Open at login" detail="Start Talk Am when you sign in.">
          <Toggle
            checked={atLogin}
            label="Open at login"
            onChange={(value) => {
              void (value ? enable() : disable()).then(() => setAtLogin(value));
            }}
          />
        </Row>
        {platform === 'macos' && (
          <Row
            title="Typing for you"
            detail={view.canType ? 'Allowed.' : 'Needed to paste text and read your selection.'}
          >
            {view.canType ? (
              <span className="ok">Allowed</span>
            ) : (
              <button className="button" onClick={() => void api.askPermission('typing')}>
                Allow
              </button>
            )}
          </Row>
        )}
        <Row title="Microphone" detail="Talk Am only listens while you hold or tap your shortcut.">
          <button className="button ghost" onClick={() => void api.askPermission('microphone')}>
            Open settings
          </button>
        </Row>
      </section>

      <p className="about">
        Talk Am {view.version}. Free and open source.{' '}
        <button className="text-button" onClick={() => void openUrl('https://github.com/sholajegede/talk-am')}>
          Source on GitHub
        </button>
      </p>
    </div>
  );
}
