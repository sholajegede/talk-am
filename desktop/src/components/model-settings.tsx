import { useState } from 'react';
import { openUrl } from '@tauri-apps/plugin-opener';
import { api, errorText } from '../api';
import { useApp } from '../context';
import { KeyField } from './key-field';

export function ModelSettings() {
  const { view, save, setKey } = useApp();
  const { settings, providers } = view;
  const [models, setModels] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const provider = providers.find((p) => p.id === settings.provider);
  const none = settings.provider === 'none';
  const editableUrl = settings.provider === 'custom' || settings.provider === 'ollama';
  const needsKey = provider?.needsKey || settings.provider === 'custom';

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.models();
      setModels(list);
      if (list.length === 0) setError('No models came back for this key.');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="model-settings">
      <div className="providers" role="radiogroup" aria-label="Model provider">
        {providers.map((p) => (
          <button
            key={p.id}
            role="radio"
            aria-checked={settings.provider === p.id}
            className="provider"
            onClick={() => {
              setModels(null);
              setError(null);
              void save({ provider: p.id, model: '', baseUrl: '' });
            }}
          >
            {p.name}
          </button>
        ))}
        <button
          role="radio"
          aria-checked={none}
          className="provider"
          onClick={() => void save({ provider: 'none', model: '', baseUrl: '' })}
        >
          No model
        </button>
      </div>

      {none ? (
        <p className="row-detail">
          Talk Am types what Plotweaver heard, with its punctuation and numbers, and uses Plotweaver to translate. Command
          mode needs a model.
        </p>
      ) : (
        <div className="model-fields">
          {editableUrl && (
            <label className="field">
              <span>Server address</span>
              <input
                defaultValue={settings.baseUrl || provider?.baseUrl}
                placeholder="https://example.com/v1"
                onBlur={(e) => void save({ baseUrl: e.target.value.trim() })}
              />
            </label>
          )}
          {needsKey && (
            <div className="field">
              <span>
                {provider?.name} key
                {provider?.keyUrl && (
                  <button className="text-button" onClick={() => void openUrl(provider.keyUrl!)}>
                    Get a key
                  </button>
                )}
              </span>
              <KeyField
                key={settings.provider}
                saved={view.hasModelKey}
                placeholder="Paste your key"
                onSave={(value) => setKey('model', value)}
              />
            </div>
          )}
          <div className="field">
            <span>Model</span>
            <div className="model-pick">
              {models && models.length > 0 ? (
                <select value={settings.model} onChange={(e) => void save({ model: e.target.value })}>
                  <option value="">Choose a model</option>
                  {models.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  key={settings.provider}
                  defaultValue={settings.model}
                  placeholder={provider?.defaultModel ?? 'Model name'}
                  onBlur={(e) => void save({ model: e.target.value.trim() })}
                />
              )}
              <button className="button ghost" onClick={() => void load()} disabled={loading}>
                {loading ? 'Loading' : 'Load models'}
              </button>
            </div>
            <small>
              {provider?.defaultModel && !settings.model
                ? `Uses ${provider.defaultModel} unless you choose another. A fast, small model is best, because you wait on every dictation.`
                : 'A fast, small model is best, because you wait on every dictation.'}
            </small>
            {error && <p className="field-error">{error}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
