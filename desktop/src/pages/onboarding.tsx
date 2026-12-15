import { useState } from 'react';
import { openUrl } from '@tauri-apps/plugin-opener';
import { api } from '../api';
import { KeyField } from '../components/key-field';
import { ModelSettings } from '../components/model-settings';
import { Keycaps } from '../components/ui';
import { useApp } from '../context';

type Step = 'welcome' | 'plotweaver' | 'model' | 'typing' | 'try';

export function Onboarding() {
  const { view, save, setKey } = useApp();
  const steps: Step[] = view.platform === 'macos' ? ['welcome', 'plotweaver', 'model', 'typing', 'try'] : ['welcome', 'plotweaver', 'model', 'try'];
  const [step, setStep] = useState<Step>('welcome');
  const index = steps.indexOf(step);
  const next = () => setStep(steps[index + 1] ?? 'try');
  const { settings, platform } = view;

  return (
    <div className="onboarding">
      <div className="drag" data-tauri-drag-region />
      <ol className="steps" aria-label="Setup steps">
        {steps.slice(1).map((s, i) => (
          <li key={s} className={i + 1 <= index ? 'done' : undefined} />
        ))}
      </ol>

      {step === 'welcome' && (
        <section className="ob">
          <p className="wordmark big">
            Talk <span>Am</span>
          </p>
          <h1>Talk the way you talk.</h1>
          <p className="ob-lede">
            Hold a shortcut in any app, mix English, Pidgin, <span lang="yo">Yorùbá</span>, Hausa and Igbo however you
            like, and let go. Clean text appears where your cursor is.
          </p>
          <p className="ob-note">Free and open source. You bring your own keys, so there is no account and no subscription.</p>
          <button className="button big" onClick={next}>
            Set up Talk Am
          </button>
        </section>
      )}

      {step === 'plotweaver' && (
        <section className="ob">
          <h1>Add your Plotweaver key.</h1>
          <p className="ob-lede">
            Plotweaver hears Nigerian languages, mixed in one sentence, and translates between them. Your key is saved in
            your {platform === 'macos' ? 'Keychain' : 'Credential Manager'}.
          </p>
          <KeyField saved={view.hasPlotweaverKey} placeholder="Paste your Plotweaver key" onSave={(value) => setKey('plotweaver', value)} />
          <div className="ob-actions">
            <button className="text-button" onClick={() => void openUrl('https://plotweaver.app')}>
              Get a key at plotweaver.app
            </button>
            <button className="button big" disabled={!view.hasPlotweaverKey} onClick={next}>
              Continue
            </button>
          </div>
        </section>
      )}

      {step === 'model' && (
        <section className="ob wide">
          <h1>Pick a model to write with.</h1>
          <p className="ob-lede">
            It turns what you said into the message you meant: no "ehm", no false starts, and only your correction when
            you change your mind. Use any provider you already pay for.
          </p>
          <ModelSettings />
          <div className="ob-actions">
            <span />
            <button className="button big" onClick={next}>
              Continue
            </button>
          </div>
        </section>
      )}

      {step === 'typing' && (
        <section className="ob">
          <h1>Let Talk Am type for you.</h1>
          <p className="ob-lede">
            macOS asks before any app can type into other apps. Turn Talk Am on under Privacy &amp; Security, then
            Accessibility. The first time you talk, macOS also asks for the microphone.
          </p>
          <div className="ob-actions">
            <button className="button ghost" onClick={() => void api.askPermission('typing')}>
              Open System Settings
            </button>
            <button className="button big" onClick={next}>
              {view.canType ? 'Continue' : 'I have allowed it'}
            </button>
          </div>
        </section>
      )}

      {step === 'try' && (
        <section className="ob">
          <h1>
            Hold <Keycaps shortcut={settings.dictateShortcut} platform={platform} size="lg" /> and talk.
          </h1>
          <p className="ob-lede">Click the box, hold the keys, say something the way you'd say it to a friend, then let go.</p>
          <textarea className="ob-try" rows={4} autoFocus placeholder="Your words appear here" />
          <div className="ob-actions">
            <span />
            <button className="button big" onClick={() => void save({ onboarded: true })}>
              Finish
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
